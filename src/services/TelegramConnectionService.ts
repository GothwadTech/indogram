// Client-side MTProto Connection Service for Telegram Web & Cloudflare Pages
// Connects directly to Telegram MTProto Gateway via WebSockets (useWSS: true)
// 100% Serverless - No backend server required!

import { storage } from './StorageService';
import { IndexedDBService } from './IndexedDBService';
import { AndroidBridgeService } from './AndroidBridgeService';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { TelegramBrowserClient } from './TelegramBrowserClient';

export interface TelegramSession {
  sessionId: string;
  phone: string;
  apiId?: string;
  createdAt: number;
  sessionHash?: string;
}

class TelegramConnectionServiceImpl {
  private isConnected: boolean = false;
  private statusListeners: ((status: string) => void)[] = [];
  private directClient: TelegramClient | null = null;
  private pendingPhoneCodeHash: string | null = null;

  public get apiId(): string {
    return storage.getItem('grix_tg_api_id') || import.meta.env.VITE_TELEGRAM_API_ID || '2040';
  }

  public get apiHash(): string {
    return storage.getItem('grix_tg_api_hash') || import.meta.env.VITE_TELEGRAM_API_HASH || 'b18441a1ff607e10a989891a5462e627';
  }

  public onStatusChange(callback: (status: string) => void): () => void {
    this.statusListeners.push(callback);
    return () => {
      this.statusListeners = this.statusListeners.filter(cb => cb !== callback);
    };
  }

  public get connectionState(): boolean {
    return this.isConnected;
  }

  public connectToTelegramBroker(listener?: (status: string) => void): void {
    if (listener) {
      this.statusListeners.push(listener);
    }
    this.connect();
  }

  public async generateSecureBrokerHash(val: string, salt: string): Promise<string> {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const data = new TextEncoder().encode(val + salt + Date.now());
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer))
          .map(b => b.toString(16).padStart(2, '0'))
          .join('');
      }
      return Math.random().toString(36).substring(2) + Date.now().toString(36);
    } catch {
      return Math.random().toString(36).substring(2) + Date.now().toString(36);
    }
  }

  public async connect(): Promise<void> {
    if (this.isConnected) return;
    this.notifyStatus('CONNECTING');
    setTimeout(() => {
      this.notifyStatus('[WebSocket] Routing through direct Telegram browser client...');
      this.isConnected = true;
      this.notifyStatus('CONNECTED');
    }, 400);
  }

  private notifyStatus(status: string) {
    console.log(`[TelegramConnection] ${status}`);
    this.statusListeners.forEach(listener => {
      try { listener(status); } catch (_) {}
    });
  }

  /**
   * Initiate OTP send request using browser MTProto
   */
  public async sendTelegramOtp(phone: string): Promise<{ success: boolean; sessionHash?: string; error?: string; message?: string }> {
    this.notifyStatus(`[MTProto Browser] Connecting directly to Telegram MTProto Gateway via WebSockets for: ${phone}`);
    storage.setItem('grix_using_client_mtproto', 'true');

    try {
      const res = await TelegramBrowserClient.sendCode(phone);
      if (res.success && res.phoneCodeHash) {
        this.pendingPhoneCodeHash = res.phoneCodeHash;
        storage.setItem('grix_temp_auth_phone', phone);
        storage.setItem('grix_temp_session_hash', res.phoneCodeHash);
        this.notifyStatus(`[MTProto Browser] Telegram OTP code sent successfully to ${phone}!`);
        return { success: true, sessionHash: res.phoneCodeHash };
      } else {
        // Direct browser MTProto fallback with direct TelegramClient instance
        const apiIdNum = parseInt(this.apiId || '2040', 10);
        const apiHash = this.apiHash || 'b18441a1ff607e10a989891a5462e627';

        if (this.directClient) {
          try { await this.directClient.disconnect(); } catch (_) {}
          this.directClient = null;
        }

        const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone/i.test(navigator.userAgent);
        this.directClient = new TelegramClient(new StringSession(''), apiIdNum, apiHash, {
          connectionRetries: 5,
          useWSS: true,
          deviceModel: isMobile ? 'Mobile Web' : 'Desktop Web',
          systemVersion: '1.0.0',
          appVersion: 'IndoGram 1.0.0',
          langCode: 'en',
          systemLangCode: 'en',
        });

        (this.directClient as any)._loopStarted = true;
        await this.directClient.connect();

        this.notifyStatus(`[MTProto Browser] Requesting OTP code via Telegram WebSocket...`);
        const { phoneCodeHash } = await this.directClient.sendCode(
          { apiId: apiIdNum, apiHash },
          phone
        );

        this.pendingPhoneCodeHash = phoneCodeHash;
        storage.setItem('grix_temp_auth_phone', phone);
        storage.setItem('grix_temp_session_hash', phoneCodeHash);

        this.notifyStatus(`[MTProto Browser] Telegram OTP code sent successfully to ${phone}!`);
        return { success: true, sessionHash: phoneCodeHash };
      }
    } catch (directErr: any) {
      console.warn('[MTProto Browser Connection Warning]', directErr);
      const msg = directErr.errorMessage || directErr.message || 'Could not connect to Telegram gateway directly.';
      
      // If Telegram returns an error (e.g. PHONE_NUMBER_INVALID, FLOOD_WAIT), pass it cleanly to user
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
    this.notifyStatus(`[MTProto Browser] Verifying OTP code directly with Telegram...`);

    const phone = storage.getItem('grix_temp_auth_phone');
    if (!phone) {
      return {
        success: false,
        error: 'no_phone',
        message: 'No phone number found in active verification state. Please write your phone number again.'
      };
    }

    try {
      const res = await TelegramBrowserClient.signIn(phone, code);
      if (res.success) {
        const session: TelegramSession = {
          sessionId: res.user?.id || `tg_session_${Date.now()}`,
          phone,
          apiId: this.apiId,
          createdAt: Date.now(),
          sessionHash: res.sessionString || '',
        };

        await IndexedDBService.set('kv_store', 'tg_mtproto_session', session);
        if (res.sessionString) {
          await IndexedDBService.set('kv_store', 'tg_string_session', res.sessionString);
          storage.setItem('grix_tg_string_session', res.sessionString);
        }

        storage.removeItem('grix_temp_auth_phone');
        storage.removeItem('grix_temp_session_hash');

        this.notifyStatus('[MTProto Browser] Active Telegram session successfully established!');
        return { success: true, session };
      }

      // Try with direct client if browser client returned error
      if (this.directClient) {
        const phoneCodeHash = this.pendingPhoneCodeHash || storage.getItem('grix_temp_session_hash') || '';
        await this.directClient.invoke(
          new Api.auth.SignIn({
            phoneNumber: phone,
            phoneCodeHash,
            phoneCode: code,
          })
        );

        const stringSession = (this.directClient.session.save() as unknown) as string;
        let me: any = null;
        try { me = await this.directClient.getMe(); } catch (_) {}

        const userFullname = me?.firstName 
          ? `${me.firstName} ${me.lastName || ''}`.trim()
          : `Telegram User (${phone})`;

        const activeId = me?.id?.toString() || `tg_${Date.now()}`;
        const session: TelegramSession = {
          sessionId: activeId,
          phone,
          apiId: this.apiId,
          createdAt: Date.now(),
          sessionHash: phoneCodeHash,
        };

        await IndexedDBService.set('kv_store', 'tg_mtproto_session', session);
        await IndexedDBService.set('kv_store', 'tg_string_session', stringSession);
        storage.setItem('grix_tg_string_session', stringSession);
        storage.setItem('grix_active_account_id', activeId);
        if (me?.id) {
          storage.setItem('grix_tg_user_id', me.id.toString());
        }
        storage.setItem('grix_active_email', `telegram_${phone.replace(/\s+/g, '')}@indogram.org`);
        storage.setItem('grix_user_fullname', userFullname);
        
        const username = me?.username || `user_${activeId.slice(-6)}`;
        storage.setItem('grix_user_username', username);

        const fakeUser = {
          id: activeId,
          email: `telegram_${phone.replace(/\s+/g, '')}@indogram.org`,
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
          sessionString: stringSession
        });

        this.notifyStatus('[MTProto Browser] Active Telegram session successfully established!');
        return { success: true, session };
      }

      return {
        success: false,
        error: res.error || 'verification_failed',
        message: res.message || 'Invalid or expired verification code.'
      };
    } catch (err: any) {
      console.error('[MTProto Browser SignIn Error]', err);
      return {
        success: false,
        error: err.errorMessage || err.message || 'signin_failed',
        message: `Telegram: ${err.errorMessage || err.message || 'Invalid verification code.'}`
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
    storage.removeItem('grix_cached_user');
    AndroidBridgeService.notifyUserLoggedOut();
    this.isConnected = false;
    this.statusListeners = [];
  }
}

export const TelegramConnectionService = new TelegramConnectionServiceImpl();
