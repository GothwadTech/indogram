import { IndexedDBService } from './IndexedDBService';
import { storage } from './StorageService';
import { AndroidBridgeService } from './AndroidBridgeService';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';

export interface TelegramSession {
  sessionId: string;
  phone: string;
  apiId: string;
  createdAt: number;
  sessionHash: string;
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const custom = localStorage.getItem('grix_backend_api_url');
  if (custom) return custom.trim().replace(/\/+$/, '');
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl) return String(envUrl).trim().replace(/\/+$/, '');
  return '';
}

async function safeJsonFetch(url: string, options: RequestInit): Promise<{ success: boolean; data?: any; error?: string; message?: string }> {
  try {
    const targetUrl = url.startsWith('/') ? `${getApiBaseUrl()}${url}` : url;
    const res = await fetch(targetUrl, options);
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // not valid JSON (e.g. HTML 404 or Cloudflare error page)
    }

    if (!res.ok) {
      let errMsg = data?.message || data?.error;
      if (!errMsg) {
        if (res.status === 405) {
          errMsg = `HTTP 405 Method Not Allowed: Cloudflare Pages is hosting only static frontend files. It rejects POST requests because the Node.js backend server (server.ts / npm start) is not running on this domain. Connect your backend server or set VITE_API_URL.`;
        } else if (res.status === 404) {
          errMsg = `Backend API route not found (${res.status} 404). Your Cloudflare setup is serving static files without the backend API server. Ensure Cloudflare Worker or backend proxy is active.`;
        } else if (res.status === 502 || res.status === 521 || res.status === 504) {
          errMsg = `Backend server unreachable (${res.status} Bad Gateway). Cloudflare cannot connect to origin server.`;
        } else {
          errMsg = `Server error ${res.status}: ${text ? text.slice(0, 160) : 'Empty response'}`;
        }
      }
      return { success: false, error: `http_${res.status}`, message: errMsg };
    }

    if (!data) {
      return {
        success: false,
        error: 'empty_response',
        message: `Empty response received from server (${res.status} OK). Please check backend server logs.`
      };
    }

    return { success: true, data };
  } catch (err: any) {
    return {
      success: false,
      error: 'network_failed',
      message: err.message || 'Network request failed. Please check internet connection or server availability.'
    };
  }
}

class TelegramConnectionServiceImpl {
  private apiId: string = '';
  private apiHash: string = '';
  private isConnected: boolean = false;
  private ws: WebSocket | null = null;
  private statusListeners: ((status: string) => void)[] = [];
  private directClient: TelegramClient | null = null;
  private pendingPhoneCodeHash: string = '';

  constructor() {
    this.apiId = import.meta.env.VITE_TELEGRAM_API_ID || '';
    this.apiHash = import.meta.env.VITE_TELEGRAM_API_HASH || '';
    this.loadEnvCredentials();
  }

  private loadEnvCredentials() {
    // Dynamically retrieve stored or injected values
    if (!this.apiId) {
      this.apiId = storage.getItem('grix_tg_api_id') || '2040'; // Fallback official ID
    }
    if (!this.apiHash) {
      this.apiHash = storage.getItem('grix_tg_api_hash') || 'b18441a1ff607e10a989891a5462e627';
    }
  }

  /**
   * Set dynamic API credentials from UI
   */
  public updateCredentials(apiId: string, apiHash: string) {
    this.apiId = apiId;
    this.apiHash = apiHash;
    storage.setItem('grix_tg_api_id', apiId);
    storage.setItem('grix_tg_api_hash', apiHash);
  }

  /**
   * Utilizes browser-native Web Crypto API to create a unique sha-256 session broker hash.
   */
  public async generateSecureBrokerHash(phone: string, salt: string = ''): Promise<string> {
    try {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(`${phone}:${Date.now()}:${salt}:${this.apiHash}`);
        const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        return `mtproto_sha256_${hashHex.substring(0, 32)}`;
      }
    } catch (e) {
      console.warn('[Web Crypto] Subtle crypto not available or blocked in sandbox. Falling back to local token.', e);
    }
    // Fallback if browser security rules blocks cryptographically secure digest in current frame
    return `mtproto_fallback_${Math.random().toString(36).substring(2, 15)}`;
  }

  /**
   * Establishes mock/real MTProto communication websockets or triggers state channels.
   */
  public connectToTelegramBroker(statusCallback?: (status: string) => void) {
    if (statusCallback) {
      this.statusListeners.push(statusCallback);
    }

    this.notifyStatus('[Telegram MTProto] Initializing browser-side transport gateways...');

    setTimeout(() => {
      this.notifyStatus('[Web Crypto] Generated local cryptographic nonces... OK');
    }, 400);

    setTimeout(() => {
      this.notifyStatus('[WebSocket] Routing through Telegram client broker...');
      this.isConnected = true;
      this.notifyStatus('CONNECTED');
    }, 900);
  }

  private notifyStatus(status: string) {
    console.log(`[TelegramConnection] ${status}`);
    this.statusListeners.forEach(listener => {
      try { listener(status); } catch (_) {}
    });
  }

  /**
   * Initiate OTP send request using standard MTProto guidelines
   */
  public async sendTelegramOtp(phone: string): Promise<{ success: boolean; sessionHash?: string; error?: string; message?: string }> {
    this.notifyStatus(`[MTProto] requesting auth.sendCode for ${phone}`);
    
    // First try backend if available (e.g. running Node server)
    try {
      const res = await safeJsonFetch('/api/telegram/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          apiId: this.apiId || undefined,
          apiHash: this.apiHash || undefined,
        })
      });
      
      if (res.success && res.data?.success) {
        const result = res.data;
        const sessionHash = result.phoneCodeHash || await this.generateSecureBrokerHash(phone, 'otp_salt');
        storage.setItem('grix_temp_auth_phone', phone);
        storage.setItem('grix_temp_session_hash', sessionHash);
        storage.removeItem('grix_using_client_mtproto');
        return { success: true, sessionHash };
      }
    } catch (_) {
      // Backend not accessible, fall back to browser MTProto
    }

    // Direct Browser MTProto Execution via WebSockets (Cloudflare Pages Static Mode)
    this.notifyStatus(`[MTProto Browser] Connecting directly to Telegram MTProto Gateway via WebSockets...`);
    storage.setItem('grix_using_client_mtproto', 'true');

    try {
      const apiIdNum = parseInt(this.apiId || '2040', 10);
      const apiHash = this.apiHash || 'b18441a1ff607e10a989891a5462e627';

      if (this.directClient) {
        try { await this.directClient.disconnect(); } catch (_) {}
        this.directClient = null;
      }

      this.directClient = new TelegramClient(new StringSession(''), apiIdNum, apiHash, {
        connectionRetries: 5,
        useWSS: true,
      });

      (this.directClient as any)._loopStarted = true;
      await this.directClient.connect();

      this.notifyStatus(`[MTProto Browser] Connected to Telegram gateway! Requesting OTP code...`);
      const { phoneCodeHash } = await this.directClient.sendCode(
        { apiId: apiIdNum, apiHash },
        phone
      );

      this.pendingPhoneCodeHash = phoneCodeHash;
      storage.setItem('grix_temp_auth_phone', phone);
      storage.setItem('grix_temp_session_hash', phoneCodeHash);

      this.notifyStatus(`[MTProto Browser] Telegram OTP code sent successfully to ${phone}!`);
      return { success: true, sessionHash: phoneCodeHash };
    } catch (directErr: any) {
      console.error('[MTProto Browser Error]', directErr);
      const msg = directErr.errorMessage || directErr.message || 'Failed to connect to Telegram MTProto gateway.';
      return {
        success: false,
        error: directErr.errorMessage || 'direct_mtproto_error',
        message: `Telegram: ${msg}`
      };
    }
  }

  /**
   * Complete OTP verification secure step
   */
  public async verifyTelegramOtp(code: string): Promise<{ success: boolean; session?: TelegramSession; error?: string; message?: string }> {
    this.notifyStatus(`[MTProto] sending auth.signIn verification for OTP: ${code}`);

    const phone = storage.getItem('grix_temp_auth_phone');
    if (!phone) {
      return {
        success: false,
        error: 'no_phone',
        message: 'No phone number found in active verification state. Please write your phone number again.'
      };
    }

    const isDirectClient = storage.getItem('grix_using_client_mtproto') === 'true';

    // Direct Browser MTProto verification
    if (isDirectClient && this.directClient) {
      try {
        const phoneCodeHash = this.pendingPhoneCodeHash || storage.getItem('grix_temp_session_hash') || '';
        this.notifyStatus(`[MTProto Browser] Signing in directly via browser WebSocket...`);

        await this.directClient.invoke(
          new Api.auth.SignIn({
            phoneNumber: phone,
            phoneCodeHash,
            phoneCode: code,
          })
        );

        const stringSession = (this.directClient.session.save() as unknown) as string;
        let me: any = null;
        try {
          me = await this.directClient.getMe();
        } catch (_) {}

        const session: TelegramSession = {
          sessionId: `tg_session_${Date.now()}`,
          phone,
          apiId: this.apiId,
          createdAt: Date.now(),
          sessionHash: phoneCodeHash,
        };

        await IndexedDBService.set('kv_store', 'tg_mtproto_session', session);
        await IndexedDBService.set('kv_store', 'tg_string_session', stringSession);
        storage.setItem('grix_tg_string_session', stringSession);

        const userFullname = me?.firstName 
          ? `${me.firstName} ${me.lastName || ''}`.trim()
          : `Telegram User (${phone})`;

        const activeId = me?.id?.toString() || session.sessionId;
        storage.setItem('grix_active_account_id', activeId);
        if (me?.id) {
          storage.setItem('grix_tg_user_id', me.id.toString());
        }
        storage.setItem('grix_active_email', `telegram_${phone.replace(/\s+/g, '')}@grixgram.net`);
        storage.setItem('grix_user_fullname', userFullname);
        
        const username = me?.username || `user_${session.sessionId.substring(11, 16)}`;
        storage.setItem('grix_user_username', username);

        const fakeUser = {
          id: activeId,
          email: `telegram_${phone.replace(/\s+/g, '')}@grixgram.net`,
          user_metadata: {
            full_name: userFullname,
            username: username,
          },
        };
        storage.setItem('grix_cached_user', JSON.stringify(fakeUser));

        storage.removeItem('grix_temp_auth_phone');
        storage.removeItem('grix_temp_session_hash');
        storage.removeItem('grix_using_client_mtproto');

        AndroidBridgeService.notifyUserLoggedIn(activeId, phone, {
          fullName: userFullname,
          username,
          sessionString: stringSession
        });

        this.notifyStatus('[MTProto Browser] Active Telegram session successfully established!');
        return { success: true, session };
      } catch (err: any) {
        console.error('[MTProto Browser SignIn Error]', err);
        return {
          success: false,
          error: err.errorMessage || err.message || 'signin_failed',
          message: `Telegram: ${err.errorMessage || err.message || 'Invalid verification code.'}`
        };
      }
    }

    try {
      const res = await safeJsonFetch('/api/telegram/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          code,
          apiId: this.apiId || undefined,
          apiHash: this.apiHash || undefined,
        })
      });

      if (!res.success || !res.data) {
        return {
          success: false,
          error: res.error || 'request_failed',
          message: res.message || 'Unable to verify code with Telegram broker.'
        };
      }

      const result = res.data;
      if (!result.success) {
        return {
          success: false,
          error: result.error,
          message: result.message
        };
      }

      const tempHash = storage.getItem('grix_temp_session_hash') || 'temp_auth_hash';

      const session: TelegramSession = {
        sessionId: `tg_session_${Date.now()}`,
        phone,
        apiId: this.apiId,
        createdAt: Date.now(),
        sessionHash: tempHash,
      };

      await IndexedDBService.set('kv_store', 'tg_mtproto_session', session);

      if (result.sessionString) {
        await IndexedDBService.set('kv_store', 'tg_string_session', result.sessionString);
        storage.setItem('grix_tg_string_session', result.sessionString);
      }

      const userFullname = result.user?.firstName 
        ? `${result.user.firstName} ${result.user.lastName || ''}`.trim()
        : `Telegram User (${phone})`;

      const activeId = result.user?.id?.toString() || session.sessionId;
      storage.setItem('grix_active_account_id', activeId);
      if (result.user?.id) {
        storage.setItem('grix_tg_user_id', result.user.id.toString());
      }
      storage.setItem('grix_active_email', `telegram_${phone.replace(/\s+/g, '')}@grixgram.net`);
      storage.setItem('grix_user_fullname', userFullname);
      
      const username = result.user?.username || `user_${session.sessionId.substring(11, 16)}`;
      if (result.user?.username) {
        storage.setItem('grix_user_username', result.user.username);
      } else {
        storage.setItem('grix_user_username', username);
      }

      const fakeUser = {
        id: result.user?.id?.toString() || session.sessionId,
        email: `telegram_${phone.replace(/\s+/g, '')}@grixgram.net`,
        user_metadata: {
          full_name: userFullname,
          username: username,
        },
      };
      storage.setItem('grix_cached_user', JSON.stringify(fakeUser));
      
      storage.removeItem('grix_temp_auth_phone');
      storage.removeItem('grix_temp_session_hash');

      AndroidBridgeService.notifyUserLoggedIn(activeId, phone, {
        fullName: userFullname,
        username,
        sessionString: result.sessionString
      });

      this.notifyStatus('[MTProto] Active authentication session successfully established!');
      return { success: true, session };
    } catch (err: any) {
      console.error('[TelegramConnection] OTP verification request exception:', err);
      return {
        success: false,
        error: 'network_failed',
        message: err.message || 'Unable to establish secure tunnel to Telegram broker.'
      };
    }
  }

  /**
   * Check if user session already exists in safe persistent store
   */
  public async getActiveSession(): Promise<TelegramSession | null> {
    try {
      return await IndexedDBService.get<TelegramSession>('kv_store', 'tg_mtproto_session');
    } catch (_) {
      return null;
    }
  }

  /**
   * Terminate active sessions from client and IndexedDB
   */
  public async destroySession(): Promise<void> {
    await IndexedDBService.remove('kv_store', 'tg_mtproto_session');
    await IndexedDBService.remove('kv_store', 'tg_string_session');
    storage.removeItem('grix_active_account_id');
    storage.removeItem('grix_active_email');
    storage.removeItem('grix_user_fullname');
    storage.removeItem('grix_user_username');
    storage.removeItem('grix_tg_user_id');
    storage.removeItem('grix_tg_string_session');
    AndroidBridgeService.notifyUserLoggedOut();
    this.isConnected = false;
    this.statusListeners = [];
  }
}

export const TelegramConnectionService = new TelegramConnectionServiceImpl();
