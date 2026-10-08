// Service to handle communication between IndoGram Web and Android Native App (WebView Bridge)

export interface UpdateCheckData {
  hasUpdate: boolean;
  latestVersion: string;
  currentVersion: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

export interface AndroidNativeInterface {
  getFCMToken?: () => string;
  onUserLoggedIn?: (userId: string, phone: string, extraJson?: string) => void;
  onUserLoggedOut?: () => void;
  onCallStateChanged?: (state: string, callDataJson?: string) => void;
  showNotification?: (title: string, body: string, payloadJson?: string) => void;
  vibrateDevice?: (durationMs: number) => void;
  getAppVersion?: () => string;
  getAppVersionCode?: () => number | string;
  hasInstallPermission?: () => boolean;
  requestInstallPermission?: () => void;
  checkForUpdates?: () => void;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidNativeInterface;
    AndroidApp?: AndroidNativeInterface;
    DEVICE_FCM_TOKEN?: string;
    onAndroidNotificationClick?: (chatId: string) => void;
    setDeviceFCMToken?: (token: string) => void;
    onUpdateCheckResult?: (data: UpdateCheckData | string) => void;
  }
}

class AndroidBridgeServiceImpl {
  private fcmToken: string | null = null;
  private navigationListeners: ((chatId: string) => void)[] = [];
  private updateCheckListeners: ((data: UpdateCheckData) => void)[] = [];

  constructor() {
    this.setupGlobals();
  }

  public setupGlobals() {
    if (typeof window === 'undefined') return;

    // Check if Android app pre-injected DEVICE_FCM_TOKEN
    if (window.DEVICE_FCM_TOKEN) {
      this.fcmToken = window.DEVICE_FCM_TOKEN;
    }

    // 1. Define window.onAndroidNotificationClick = function(chatId) { ... }
    window.onAndroidNotificationClick = (chatId: string) => {
      console.log('[AndroidBridge] Native notification clicked for chatId:', chatId);
      this.navigationListeners.forEach(listener => {
        try { listener(chatId); } catch (e) { console.error(e); }
      });
      // Also dispatch a browser custom event for components to listen to
      window.dispatchEvent(new CustomEvent('android_open_chat', { detail: { chatId } }));
    };

    // 2. Define window.setDeviceFCMToken = function(token) { ... } to save the device FCM token to our database
    window.setDeviceFCMToken = (token: string) => {
      console.log('[AndroidBridge] Received dynamic FCM token from Android Native:', token ? `${token.substring(0, 10)}...` : 'none');
      this.fcmToken = token;
      window.DEVICE_FCM_TOKEN = token;
      this.saveDeviceFCMToken(token);
      this.registerDeviceWithTelegram(token);
    };

    // 3. Define window.onUpdateCheckResult = function(data) { ... }
    window.onUpdateCheckResult = (data: UpdateCheckData | string) => {
      console.log('[AndroidBridge] onUpdateCheckResult triggered:', data);
      let parsed: UpdateCheckData;
      if (typeof data === 'string') {
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = {
            hasUpdate: false,
            latestVersion: '1.0.0',
            currentVersion: '1.0.0'
          };
        }
      } else {
        parsed = data;
      }

      this.updateCheckListeners.forEach(listener => {
        try { listener(parsed); } catch (e) { console.error(e); }
      });
    };
  }

  /**
   * Save FCM token to local storage and database
   */
  public async saveDeviceFCMToken(token: string) {
    if (!token) return;
    try {
      localStorage.setItem('grix_device_fcm_token', token);
      const userCached = localStorage.getItem('grix_cached_user');
      const userId = userCached ? JSON.parse(userCached)?.id : null;
      if (userId) {
        // Send to backend / API to persist token in users table
        await fetch('/api/user/fcm-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, token })
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('[AndroidBridge] Error saving FCM token:', e);
    }
  }

  /**
   * Returns the native Android bridge interface if running inside Android WebView
   */
  public getBridge(): AndroidNativeInterface | null {
    if (typeof window === 'undefined') return null;
    return window.AndroidBridge || window.AndroidApp || null;
  }

  /**
   * Requirement 1:
   * const isAndroidApp = navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
   */
  public isAndroidApp(): boolean {
    if (typeof window === 'undefined') return false;
    return navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
  }

  /**
   * Current Version: window.AndroidBridge.getAppVersion() (e.g. "1.0.0")
   */
  public getAppVersion(): string {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.getAppVersion === 'function') {
      try {
        const v = bridge.getAppVersion();
        if (v) return String(v);
      } catch (e) {
        console.warn('[AndroidBridge] getAppVersion error:', e);
      }
    }
    return '1.0.0';
  }

  /**
   * Version Code: window.AndroidBridge.getAppVersionCode()
   */
  public getAppVersionCode(): string | number {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.getAppVersionCode === 'function') {
      try {
        const code = bridge.getAppVersionCode();
        if (code !== undefined && code !== null) return code;
      } catch (e) {
        console.warn('[AndroidBridge] getAppVersionCode error:', e);
      }
    }
    return 1;
  }

  /**
   * Check Unknown Sources / Install Permission status: window.AndroidBridge.hasInstallPermission()
   */
  public hasInstallPermission(): boolean {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.hasInstallPermission === 'function') {
      try {
        return Boolean(bridge.hasInstallPermission());
      } catch (e) {
        console.warn('[AndroidBridge] hasInstallPermission error:', e);
      }
    }
    return true; // Default to true if not on Android
  }

  /**
   * Request Install Permission: window.AndroidBridge.requestInstallPermission()
   */
  public requestInstallPermission(): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.requestInstallPermission === 'function') {
      try {
        bridge.requestInstallPermission();
      } catch (e) {
        console.warn('[AndroidBridge] requestInstallPermission error:', e);
      }
    }
  }

  /**
   * Trigger update check: window.AndroidBridge.checkForUpdates()
   */
  public checkForUpdates(): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.checkForUpdates === 'function') {
      try {
        bridge.checkForUpdates();
      } catch (e) {
        console.warn('[AndroidBridge] checkForUpdates error:', e);
      }
    } else {
      // Simulate or fallback response if bridge mock
      setTimeout(() => {
        if (typeof window.onUpdateCheckResult === 'function') {
          window.onUpdateCheckResult({
            hasUpdate: false,
            latestVersion: this.getAppVersion(),
            currentVersion: this.getAppVersion()
          });
        }
      }, 800);
    }
  }

  /**
   * Listen for native response from window.onUpdateCheckResult
   */
  public onUpdateCheckResult(callback: (data: UpdateCheckData) => void): () => void {
    this.updateCheckListeners.push(callback);
    return () => {
      this.updateCheckListeners = this.updateCheckListeners.filter(cb => cb !== callback);
    };
  }

  /**
   * Retrieves the FCM push token from native bridge or cached global
   */
  public getFCMToken(): string | null {
    if (this.fcmToken) return this.fcmToken;
    const bridge = this.getBridge();
    if (bridge && typeof bridge.getFCMToken === 'function') {
      try {
        const token = bridge.getFCMToken();
        if (token) {
          this.fcmToken = token;
          return token;
        }
      } catch (e) {
        console.warn('[AndroidBridge] Error calling bridge.getFCMToken():', e);
      }
    }
    return window.DEVICE_FCM_TOKEN || localStorage.getItem('grix_device_fcm_token') || null;
  }

  /**
   * Registers the Android device's FCM token directly with Telegram's push servers
   */
  public async registerDeviceWithTelegram(token?: string): Promise<boolean> {
    const fcm = token || this.getFCMToken();
    if (!fcm) {
      return false;
    }

    const sessionString = localStorage.getItem('grix_tg_string_session');
    if (!sessionString) {
      return false;
    }

    try {
      console.log('[AndroidBridge] Registering device with Telegram Push Gateway (Type 2 = FCM)...');
      const res = await fetch('/api/telegram/register-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionString,
          token: fcm,
          tokenType: 2 // 2 = Google FCM
        })
      });
      const data = await res.json();
      if (data.success) {
        console.log('[AndroidBridge] Telegram device registration successful!');
        return true;
      }
    } catch (e) {
      console.warn('[AndroidBridge] Failed to register device with Telegram:', e);
    }
    return false;
  }

  /**
   * Requirement 4: On successful user login:
   * window.AndroidBridge.onUserLoggedIn(userId, phone, JSON.stringify(userData))
   */
  public notifyUserLoggedIn(userId: string, phone: string, userData?: any): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.onUserLoggedIn === 'function') {
      try {
        const jsonStr = typeof userData === 'string' ? userData : JSON.stringify(userData || {});
        bridge.onUserLoggedIn(userId, phone, jsonStr);
        console.log('[AndroidBridge] Notified native Android app of user login:', { userId, phone });
      } catch (e) {
        console.warn('[AndroidBridge] Error calling onUserLoggedIn:', e);
      }
    }
    // Attempt device registration with Telegram once logged in
    this.registerDeviceWithTelegram();
  }

  /**
   * Requirement 4: On user logout:
   * window.AndroidBridge.onUserLoggedOut()
   */
  public notifyUserLoggedOut(): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.onUserLoggedOut === 'function') {
      try {
        bridge.onUserLoggedOut();
        console.log('[AndroidBridge] Notified native Android app of user logout.');
      } catch (e) {
        console.warn('[AndroidBridge] Error calling onUserLoggedOut:', e);
      }
    }
  }

  /**
   * Notify Android native app of call state changes (incoming, outgoing, connected, ended)
   */
  public notifyCallState(state: 'incoming' | 'outgoing' | 'connected' | 'ended', callData?: any): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.onCallStateChanged === 'function') {
      try {
        bridge.onCallStateChanged(state, JSON.stringify(callData || {}));
      } catch (e) {
        console.warn('[AndroidBridge] Error calling onCallStateChanged:', e);
      }
    }
  }

  /**
   * Trigger native notification banner if supported by bridge
   */
  public showNativeNotification(title: string, body: string, payload?: any): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.showNotification === 'function') {
      try {
        bridge.showNotification(title, body, JSON.stringify(payload || {}));
      } catch (e) {
        console.warn('[AndroidBridge] Error calling showNotification:', e);
      }
    }
  }

  /**
   * Subscribe to notification click navigations from Android
   */
  public onNotificationClick(callback: (chatId: string) => void): () => void {
    this.navigationListeners.push(callback);
    return () => {
      this.navigationListeners = this.navigationListeners.filter(cb => cb !== callback);
    };
  }
}

export const AndroidBridgeService = new AndroidBridgeServiceImpl();
