// 100% Client-Side Direct MTProto Client for Telegram Web / Cloudflare Pages
// No backend server required - connects directly via WebSockets (useWSS: true) to Telegram's gateways

import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { storage } from './StorageService';
import { IndexedDBService } from './IndexedDBService';
import { AndroidBridgeService } from './AndroidBridgeService';

export interface TelegramDialog {
  id: string;
  type: 'direct' | 'group' | 'channel';
  otherUserId: string;
  user: string;
  username: string;
  fullName: string;
  lastMsg: string;
  lastMsgAt: string;
  time: string;
  avatar: string;
  unread: boolean;
  unreadCount: number;
  isOnline: boolean;
  lastMsgStatus: string;
}

export interface TelegramMessage {
  id: string;
  text: string;
  created_at: string;
  sender_id: string;
  sender_name: string;
  senderName: string;
  avatar: string;
  media_url?: string | null;
  media_type?: string | null;
  reply_to?: string | null;
  deliveryFailed?: boolean;
}

export interface TelegramContact {
  uid: string;
  id: string;
  username: string;
  fullName: string;
  photoURL: string;
  isOnline: boolean;
  lastSeen: string | null;
}

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=150';

function isMockPeer(peerId: any): boolean {
  if (!peerId) return true;
  const peerStr = String(peerId).trim();
  const mockList = [
    'tg_news_channel', 'indo_ai_bot', 'indo_dev_group', 'pavel_durov', 'indo_support',
    'user_durov', 'user_alice', 'user_nikolai', 'user_elena', 'user_viktor', 'user_clara',
    'indogram_news', 'indogram_devs', 'ai_chat', 'initial', 'guest_user_id'
  ];
  if (mockList.includes(peerStr)) return true;
  if (peerStr.startsWith('user_') || peerStr.startsWith('msg_') || peerStr.startsWith('mock_') || peerStr.startsWith('gx_')) {
    return true;
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(peerStr)) {
    return true;
  }
  return false;
}

function preparePeer(peerId: any): any {
  if (!peerId) return peerId;
  const peerStr = String(peerId).trim();
  if (/^-?\d+$/.test(peerStr)) {
    try {
      return BigInt(peerStr);
    } catch {
      return Number(peerStr);
    }
  }
  return peerStr;
}

class TelegramBrowserClientImpl {
  private client: TelegramClient | null = null;
  private pendingClient: TelegramClient | null = null;
  private avatarCache = new Map<string, string>();
  private mediaCache = new Map<string, string>();
  private isConnecting: boolean = false;

  private getCredentials(): { apiId: number; apiHash: string } {
    const rawId = storage.getItem('grix_tg_api_id') || import.meta.env.VITE_TELEGRAM_API_ID || '2040';
    const apiHash = storage.getItem('grix_tg_api_hash') || import.meta.env.VITE_TELEGRAM_API_HASH || 'b18441a1ff607e10a989891a5462e627';
    return {
      apiId: parseInt(rawId, 10) || 2040,
      apiHash: apiHash.trim(),
    };
  }

  private getClientParams() {
    const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone/i.test(navigator.userAgent);
    return {
      connectionRetries: 5,
      useWSS: true,
      deviceModel: isMobile ? 'Mobile Web' : 'Desktop Web',
      systemVersion: '1.0.0',
      appVersion: 'IndoGram 1.0.0',
      langCode: 'en',
      systemLangCode: 'en',
    };
  }

  public getSessionString(): string {
    return storage.getItem('grix_tg_string_session') || '';
  }

  public async getClient(): Promise<TelegramClient | null> {
    const sessionStr = this.getSessionString();
    if (!sessionStr) return null;

    if (this.client && this.client.connected) {
      return this.client;
    }

    if (this.isConnecting) {
      // Wait for existing connection attempt
      let retries = 0;
      while (this.isConnecting && retries < 20) {
        await new Promise(r => setTimeout(r, 150));
        retries++;
      }
      if (this.client && this.client.connected) {
        return this.client;
      }
    }

    this.isConnecting = true;
    try {
      const { apiId, apiHash } = this.getCredentials();
      const client = new TelegramClient(new StringSession(sessionStr), apiId, apiHash, this.getClientParams());

      (client as any)._loopStarted = true;
      await client.connect();
      this.client = client;
      return this.client;
    } catch (err) {
      console.warn('[TelegramBrowserClient] Error connecting to Telegram gateway:', err);
      return null;
    } finally {
      this.isConnecting = false;
    }
  }

  // 1. Send OTP Code directly to phone
  public async sendCode(phone: string): Promise<{ success: boolean; phoneCodeHash?: string; error?: string; message?: string }> {
    try {
      const { apiId, apiHash } = this.getCredentials();

      if (this.pendingClient) {
        try { await this.pendingClient.disconnect(); } catch (_) {}
        this.pendingClient = null;
      }

      console.log(`[TelegramBrowserClient] Direct WSS connect to Telegram for: ${phone}...`);
      const client = new TelegramClient(new StringSession(''), apiId, apiHash, this.getClientParams());

      (client as any)._loopStarted = true;
      await client.connect();

      const { phoneCodeHash } = await client.sendCode(
        { apiId, apiHash },
        phone
      );

      this.pendingClient = client;
      storage.setItem('grix_temp_auth_phone', phone);
      storage.setItem('grix_temp_session_hash', phoneCodeHash);

      console.log(`[TelegramBrowserClient] Code successfully dispatched via MTProto to: ${phone}`);
      return { success: true, phoneCodeHash };
    } catch (err: any) {
      console.error('[TelegramBrowserClient] sendCode failure:', err);
      return {
        success: false,
        error: err.errorMessage || err.message || 'send_code_failed',
        message: err.errorMessage || err.message || 'Failed to dispatch Telegram code.'
      };
    }
  }

  // 2. Sign In with OTP Code
  public async signIn(phone: string, code: string): Promise<{ success: boolean; sessionString?: string; user?: any; error?: string; message?: string }> {
    try {
      const phoneCodeHash = storage.getItem('grix_temp_session_hash') || '';
      if (!phoneCodeHash) {
        return { success: false, error: 'no_hash', message: 'Verification session expired. Please request a new code.' };
      }

      let client = this.pendingClient;
      const { apiId, apiHash } = this.getCredentials();

      if (!client || !client.connected) {
        client = new TelegramClient(new StringSession(''), apiId, apiHash, this.getClientParams());
        (client as any)._loopStarted = true;
        await client.connect();
      }

      await client.invoke(
        new Api.auth.SignIn({
          phoneNumber: phone,
          phoneCodeHash,
          phoneCode: code,
        })
      );

      const sessionString = (client.session.save() as unknown) as string;
      this.client = client;
      this.pendingClient = null;

      let me: any = null;
      try {
        me = await client.getMe();
      } catch (_) {}

      // Save credentials in storage
      storage.setItem('grix_tg_string_session', sessionString);
      await IndexedDBService.set('kv_store', 'tg_string_session', sessionString);

      const userFullname = me?.firstName
        ? `${me.firstName} ${me.lastName || ''}`.trim()
        : `Telegram User (${phone})`;

      const activeId = me?.id?.toString() || `tg_${Date.now()}`;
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
          username,
        }
      };
      storage.setItem('grix_cached_user', JSON.stringify(fakeUser));

      AndroidBridgeService.notifyUserLoggedIn(activeId, phone, {
        fullName: userFullname,
        username,
        sessionString
      });

      return {
        success: true,
        sessionString,
        user: {
          id: activeId,
          firstName: me?.firstName || '',
          lastName: me?.lastName || '',
          username,
          phone,
        }
      };
    } catch (err: any) {
      console.error('[TelegramBrowserClient] signIn failure:', err);
      return {
        success: false,
        error: err.errorMessage || err.message || 'signin_failed',
        message: err.errorMessage || err.message || 'Invalid or expired verification code.'
      };
    }
  }

  // 3. Get Conversations / Dialogs directly from Telegram
  public async getDialogs(limit: number = 40): Promise<TelegramDialog[]> {
    try {
      const client = await this.getClient();
      if (!client) return [];

      const dialogs = await client.getDialogs({ limit });
      return dialogs.map((d: any) => {
        const id = d.id?.toString() || '';
        const name = d.name || 'Telegram User';
        const unreadCount = d.unreadCount || 0;

        let lastMsg = d.message?.message || '';
        if (!lastMsg && d.message) {
          if (d.message.action) {
            lastMsg = 'Action message';
          } else if (d.message.media) {
            lastMsg = 'Media attachment';
          } else {
            lastMsg = 'No messages';
          }
        }

        const lastMsgAt = d.message?.date ? new Date(d.message.date * 1000).toISOString() : new Date().toISOString();
        let type: 'direct' | 'group' | 'channel' = 'direct';
        if (d.isGroup) type = 'group';
        else if (d.isChannel) type = 'channel';

        return {
          id,
          type,
          otherUserId: id,
          user: name,
          username: d.peer?.username || '',
          fullName: name,
          lastMsg: lastMsg || 'No messages',
          lastMsgAt,
          time: d.message?.date ? new Date(d.message.date * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
          avatar: DEFAULT_AVATAR,
          unread: unreadCount > 0,
          unreadCount,
          isOnline: false,
          lastMsgStatus: 'Received'
        };
      });
    } catch (err) {
      console.warn('[TelegramBrowserClient] getDialogs error:', err);
      return [];
    }
  }

  // 4. Get Messages for Peer
  public async getMessages(peerId: string, limit: number = 50): Promise<TelegramMessage[]> {
    if (!peerId || isMockPeer(peerId)) return [];

    try {
      const client = await this.getClient();
      if (!client) return [];

      const cleanPeer = preparePeer(peerId);
      const messages = await client.getMessages(cleanPeer, { limit });

      return messages.map((m: any) => {
        const actualSenderId = m.senderId?.toString() || m.fromId?.toString() || '';
        const senderId = m.out ? 'me' : actualSenderId;
        const firstName = m.sender?.firstName || '';
        const lastName = m.sender?.lastName || '';
        const displayName = (firstName + ' ' + lastName).trim() || m.sender?.username || 'Telegram User';

        let mediaType: string | null = null;
        if (m.media) {
          const mediaAny = m.media as any;
          const className = mediaAny.className || mediaAny.constructor?.name || '';
          if (className === 'MessageMediaPhoto' || mediaAny.photo) {
            mediaType = 'image';
          } else if (className === 'MessageMediaDocument' || mediaAny.document) {
            const mime = mediaAny.document?.mimeType || '';
            if (mime.startsWith('image/')) mediaType = 'image';
            else if (mime.startsWith('video/')) mediaType = 'video';
            else if (mime.startsWith('audio/') || mime === 'application/ogg') mediaType = mime.includes('voice') ? 'voice' : 'audio';
            else mediaType = 'file';
          } else if (className === 'MessageMediaGeo' || mediaAny.geo) {
            mediaType = 'location';
          }
        }

        let replyToMsgId: string | null = null;
        if (m.replyTo) {
          const r = m.replyTo as any;
          replyToMsgId = (r.replyToMsgId || r.replyToHeader?.replyToMsgId || '')?.toString() || null;
        }

        return {
          id: m.id?.toString() || `msg_${Date.now()}_${Math.random()}`,
          text: m.message || '',
          created_at: new Date(m.date * 1000).toISOString(),
          sender_id: senderId,
          sender_name: displayName,
          senderName: displayName,
          avatar: DEFAULT_AVATAR,
          media_url: null,
          media_type: mediaType,
          reply_to: replyToMsgId
        };
      });
    } catch (err) {
      console.warn('[TelegramBrowserClient] getMessages error for peer:', peerId, err);
      return [];
    }
  }

  // 5. Send Message directly to Telegram via MTProto
  public async sendMessage(peerId: string, message: string, file?: any, replyToMsgId?: string): Promise<TelegramMessage | null> {
    if (!peerId) return null;

    if (isMockPeer(peerId)) {
      return {
        id: `mock_msg_${Date.now()}`,
        text: message,
        created_at: new Date().toISOString(),
        sender_id: 'me',
        sender_name: 'Me',
        senderName: 'Me',
        avatar: DEFAULT_AVATAR,
      };
    }

    try {
      const client = await this.getClient();
      if (!client) throw new Error('Not connected to Telegram');

      const cleanPeer = preparePeer(peerId);
      const parsedReplyTo = replyToMsgId ? parseInt(replyToMsgId, 10) : undefined;

      let sent: any;
      if (file) {
        sent = await client.sendFile(cleanPeer, {
          file,
          caption: message || '',
          replyTo: parsedReplyTo,
        });
      } else {
        sent = await client.sendMessage(cleanPeer, {
          message,
          replyTo: parsedReplyTo,
        });
      }

      const msgObj = Array.isArray(sent) ? sent[0] : sent;
      return {
        id: msgObj?.id?.toString() || `msg_${Date.now()}`,
        text: msgObj?.message || message,
        created_at: msgObj?.date ? new Date(msgObj.date * 1000).toISOString() : new Date().toISOString(),
        sender_id: 'me',
        sender_name: 'Me',
        senderName: 'Me',
        avatar: DEFAULT_AVATAR,
        reply_to: replyToMsgId || null,
      };
    } catch (err) {
      console.warn('[TelegramBrowserClient] sendMessage error for peer:', peerId, err);
      return {
        id: `failed_msg_${Date.now()}`,
        text: message,
        created_at: new Date().toISOString(),
        sender_id: 'me',
        sender_name: 'Me',
        senderName: 'Me',
        avatar: DEFAULT_AVATAR,
        deliveryFailed: true,
      };
    }
  }

  // 6. Edit Message
  public async editMessage(peerId: string, messageId: string, text: string): Promise<boolean> {
    if (isMockPeer(peerId)) return true;
    try {
      const client = await this.getClient();
      if (!client) return false;
      const cleanPeer = preparePeer(peerId);
      await client.editMessage(cleanPeer, { message: Number(messageId), text });
      return true;
    } catch (err) {
      console.warn('[TelegramBrowserClient] editMessage error:', err);
      return false;
    }
  }

  // 7. Delete Message
  public async deleteMessage(peerId: string, messageId: string): Promise<boolean> {
    if (isMockPeer(peerId)) return true;
    try {
      const client = await this.getClient();
      if (!client) return false;
      const cleanPeer = preparePeer(peerId);
      await client.deleteMessages(cleanPeer, [Number(messageId)], { revoke: true });
      return true;
    } catch (err) {
      console.warn('[TelegramBrowserClient] deleteMessage error:', err);
      return false;
    }
  }

  // 8. Get Contacts
  public async getContacts(): Promise<TelegramContact[]> {
    try {
      const client = await this.getClient();
      if (!client) return [];

      const result: any = await client.invoke(
        new Api.contacts.GetContacts({ hash: BigInt(0) as any })
      );

      return (result.users || []).map((u: any) => {
        const id = u.id?.toString() || '';
        const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || 'Telegram User';
        return {
          uid: id,
          id,
          username: u.username || '',
          fullName: name,
          photoURL: DEFAULT_AVATAR,
          isOnline: u.status?._ === 'userStatusOnline',
          lastSeen: u.status?.wasOnline ? new Date(u.status.wasOnline * 1000).toISOString() : null
        };
      });
    } catch (err) {
      console.warn('[TelegramBrowserClient] getContacts error:', err);
      return [];
    }
  }

  // 9. Search Global Users
  public async searchGlobal(query: string): Promise<any[]> {
    if (!query) return [];
    try {
      const client = await this.getClient();
      if (!client) return [];

      const result = await client.invoke(
        new Api.contacts.Search({ q: query, limit: 20 })
      );

      return (result.users || []).map((u: any) => {
        const id = u.id?.toString() || '';
        const name = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || 'Telegram User';
        return {
          id,
          email: `${u.username || id}@indogram.org`,
          username: u.username || '',
          full_name: name,
          bio: (u as any).about || 'Telegram User',
          photo_url: DEFAULT_AVATAR,
          status: u.status?._ === 'userStatusOnline' ? 'online' : 'offline',
          is_online: u.status?._ === 'userStatusOnline'
        };
      });
    } catch (err) {
      console.warn('[TelegramBrowserClient] searchGlobal error:', err);
      return [];
    }
  }

  // 10. Get Call Logs
  public async getCalls(limit: number = 40): Promise<any[]> {
    try {
      const client = await this.getClient();
      if (!client) return [];

      const result: any = await client.invoke(
        new Api.messages.Search({
          peer: new Api.InputPeerEmpty(),
          q: '',
          filter: new Api.InputMessagesFilterPhoneCalls({}),
          minDate: 0,
          maxDate: 0,
          offsetId: 0,
          addOffset: 0,
          limit,
          maxId: 0,
          minId: 0,
          hash: BigInt(0) as any,
        })
      );

      const callList: any[] = [];
      if (result && result.messages) {
        const usersMap = new Map<string, any>();
        if (Array.isArray(result.users)) {
          result.users.forEach((u: any) => usersMap.set(u.id?.toString(), u));
        }

        result.messages.forEach((m: any) => {
          const isCall = m.action?.className?.includes('PhoneCall') || m.action?.constructor?.name?.includes('PhoneCall');
          if (!isCall) return;

          const isOutgoing = m.out || false;
          const otherUserId = (m.peerId?.userId || m.fromId?.userId || m.senderId || '')?.toString();
          if (!otherUserId) return;

          const userObj = usersMap.get(otherUserId);
          const name = `${userObj?.firstName || ''} ${userObj?.lastName || ''}`.trim() || userObj?.username || 'Telegram User';
          const isVideo = m.action?.video || false;
          const isMissed = m.action?.reason?.className?.toLowerCase().includes('missed') || false;

          callList.push({
            id: m.id?.toString() || `call_${Date.now()}`,
            otherUserId,
            user: name,
            avatar: DEFAULT_AVATAR,
            type: isVideo ? 'video' : 'voice',
            isIncoming: !isOutgoing,
            isMissed,
            time: m.date ? new Date(m.date * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleString()
          });
        });
      }
      return callList;
    } catch (err) {
      console.warn('[TelegramBrowserClient] getCalls error:', err);
      return [];
    }
  }

  // 11. Download Profile Photo as Blob URL directly in browser
  public async getProfilePhoto(peerId: string): Promise<string | null> {
    if (!peerId || isMockPeer(peerId)) return null;
    if (this.avatarCache.has(peerId)) return this.avatarCache.get(peerId)!;

    try {
      const client = await this.getClient();
      if (!client) return null;

      const cleanPeer = preparePeer(peerId);
      const buffer = await client.downloadProfilePhoto(cleanPeer);
      if (buffer && buffer.length > 0) {
        const blob = new Blob([buffer], { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        this.avatarCache.set(peerId, url);
        return url;
      }
    } catch (_) {}
    return null;
  }
}

export const TelegramBrowserClient = new TelegramBrowserClientImpl();
