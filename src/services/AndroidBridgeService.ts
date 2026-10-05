// Service to handle communication between IndoGram Web and Android Native App (WebView Bridge)

export interface AndroidNativeInterface {
  getFCMToken?: () => string;
  onUserLoggedIn?: (userId: string, phone: string, extraJson?: string) => void;
  onUserLoggedOut?: () => void;
  onCallStateChanged?: (state: string, callDataJson?: string) => void;
  showNotification?: (title: string, body: string, payloadJson?: string) => void;
  vibrateDevice?: (durationMs: number) => void;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidNativeInterface;
    AndroidApp?: AndroidNativeInterface;
    DEVICE_FCM_TOKEN?: string;
    onAndroidNotificationClick?: (chatId: string) => void;
    setDeviceFCMToken?: (token: string) => void;
  }
}

class AndroidBridgeServiceImpl {
  private fcmToken: string | null = null;
  private navigationListeners: ((chatId: string) => void)[] = [];

  constructor() {
    this.setupGlobals();
  }

  private setupGlobals() {
    if (typeof window === 'undefined') return;

    // Check if Android app pre-injected DEVICE_FCM_TOKEN
    if (window.DEVICE_FCM_TOKEN) {
      this.fcmToken = window.DEVICE_FCM_TOKEN;
    }

    // Handler called by Android native code when user clicks an Android system notification
    window.onAndroidNotificationClick = (chatId: string) => {
      console.log('[AndroidBridge] Native notification clicked for chatId:', chatId);
      this.navigationListeners.forEach(listener => {
        try { listener(chatId); } catch (e) { console.error(e); }
      });
      // Also dispatch a browser custom event for components to listen to
      window.dispatchEvent(new CustomEvent('android_open_chat', { detail: { chatId } }));
    };

    // Handler called by Android native code to dynamically set FCM token
    window.setDeviceFCMToken = (token: string) => {
      console.log('[AndroidBridge] Received dynamic FCM token from Android Native:', token ? `${token.substring(0, 10)}...` : 'none');
      this.fcmToken = token;
      window.DEVICE_FCM_TOKEN = token;
      this.registerDeviceWithTelegram(token);
    };
  }

  /**
   * Returns the native Android bridge interface if running inside Android WebView
   */
  public getBridge(): AndroidNativeInterface | null {
    if (typeof window === 'undefined') return null;
    return window.AndroidBridge || window.AndroidApp || null;
  }

  /**
   * Detects if the current web app is running inside the native Android WebView wrapper
   */
  public isAndroidApp(): boolean {
    if (typeof window === 'undefined') return false;
    const hasBridge = !!(window.AndroidBridge || window.AndroidApp);
    const hasUserAgent = navigator.userAgent.includes('IndoGramAndroid') || navigator.userAgent.includes('wv');
    return hasBridge || hasUserAgent;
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
    return window.DEVICE_FCM_TOKEN || null;
  }

  /**
   * Registers the Android device's FCM token directly with Telegram's push servers
   */
  public async registerDeviceWithTelegram(token?: string): Promise<boolean> {
    const fcm = token || this.getFCMToken();
    if (!fcm) {
      console.log('[AndroidBridge] No FCM token available for Telegram device registration.');
      return false;
    }

    const sessionString = localStorage.getItem('grix_tg_string_session');
    if (!sessionString) {
      console.log('[AndroidBridge] User not authenticated yet; deferring device registration.');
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
   * Notify Android native app that user has logged in
   */
  public notifyUserLoggedIn(userId: string, phone: string, extra?: any): void {
    const bridge = this.getBridge();
    if (bridge && typeof bridge.onUserLoggedIn === 'function') {
      try {
        bridge.onUserLoggedIn(userId, phone, JSON.stringify(extra || {}));
        console.log('[AndroidBridge] Notified native Android app of user login:', { userId, phone });
      } catch (e) {
        console.warn('[AndroidBridge] Error calling onUserLoggedIn:', e);
      }
    }
    // Attempt device registration with Telegram once logged in
    this.registerDeviceWithTelegram();
  }

  /**
   * Notify Android native app that user has logged out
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
        console.log('[AndroidBridge] Notified native Android of call state change:', state);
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
