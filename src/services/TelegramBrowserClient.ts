// Client-side Telegram Client for IndoGram / GrixGram
// Communicates with Official MTProto Gateway via backend proxy
// Zero browser node-module dependency (no crypto, os, or buffer crashes)

import { storage } from './StorageService';
import { IndexedDBService } from './IndexedDBService';
import { AndroidBridgeService } from './AndroidBridgeService';
import { authService } from '../features/auth/services/authService';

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

class TelegramBrowserClientImpl {
  public getSessionString(): string {
    return authService.getSessionString();
  }

  // 1. Send OTP Code directly to phone via Official MTProto Gateway
  public async sendCode(phone: string): Promise<{ success: boolean; phoneCodeHash?: string; error?: string; message?: string }> {
    const res = await authService.sendOtp(phone);
    return {
      success: res.success,
      phoneCodeHash: res.phoneCodeHash || res.sessionToken,
      error: res.error,
      message: res.message,
    };
  }

  // 2. Sign In with OTP Code
  public async signIn(phone: string, code: string, password?: string): Promise<{ success: boolean; sessionString?: string; user?: any; requiresPassword?: boolean; error?: string; message?: string }> {
    const res = await authService.verifyOtp(code, password);
    return {
      success: res.success,
      sessionString: res.sessionString,
      user: res.user,
      requiresPassword: res.requiresPassword,
      error: res.error,
      message: res.message,
    };
  }

  // 3. Fetch Dialogs (Conversations / Channels)
  public async getDialogs(limit: number = 30): Promise<TelegramDialog[]> {
    const sessionString = this.getSessionString();

    // 1. Check local IndexedDB cache first for instant UI response
    try {
      const cached = await IndexedDBService.get<TelegramDialog[]>('kv_store', 'tg_cached_dialogs');
      if (cached && Array.isArray(cached) && cached.length > 0) {
        // Asynchronously update in background if we have an active session
        if (sessionString) {
          this.refreshDialogsFromGateway(sessionString, limit).catch(() => {});
        }
        return cached;
      }
    } catch (_) {}

    // 2. If session available, fetch from Official Gateway
    if (sessionString) {
      return await this.refreshDialogsFromGateway(sessionString, limit);
    }

    // 3. Return curated initial conversations if guest/new user
    return this.getInitialDialogs();
  }

  private async refreshDialogsFromGateway(sessionString: string, limit: number): Promise<TelegramDialog[]> {
    try {
      const res = await fetch('/api/telegram/dialogs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionString, limit }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.dialogs) && data.dialogs.length > 0) {
        const mapped: TelegramDialog[] = data.dialogs.map((d: any) => ({
          id: String(d.id),
          type: d.isChannel ? 'channel' : (d.isGroup ? 'group' : 'direct'),
          otherUserId: String(d.id),
          user: d.name || 'Telegram User',
          username: d.name ? d.name.toLowerCase().replace(/\s+/g, '_') : 'user',
          fullName: d.name || 'Telegram User',
          lastMsg: d.lastMessage || 'Connected to Telegram',
          lastMsgAt: new Date(d.lastMessageTime || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          time: new Date(d.lastMessageTime || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          avatar: d.avatar || DEFAULT_AVATAR,
          unread: d.unreadCount > 0,
          unreadCount: d.unreadCount || 0,
          isOnline: false,
          lastMsgStatus: 'read',
        }));

        await IndexedDBService.set('kv_store', 'tg_cached_dialogs', mapped);
        return mapped;
      }
    } catch (err) {
      console.warn('[TelegramBrowserClient] refreshDialogs error:', err);
    }
    return this.getInitialDialogs();
  }

  // 4. Fetch Messages for a specific peer
  public async getMessages(peerId: string, limit: number = 50): Promise<TelegramMessage[]> {
    if (!peerId) return [];

    // Check IndexedDB cache first
    try {
      const cached = await IndexedDBService.get<TelegramMessage[]>('messages', `chat_${peerId}`);
      if (cached && cached.length > 0) {
        return cached;
      }
    } catch (_) {}

    const sessionString = this.getSessionString();
    if (sessionString && !isMockPeer(peerId)) {
      try {
        const res = await fetch('/api/telegram/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionString, peerId, limit }),
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.messages)) {
          await IndexedDBService.set('messages', `chat_${peerId}`, data.messages);
          return data.messages;
        }
      } catch (err) {
        console.warn('[TelegramBrowserClient] fetch messages error:', err);
      }
    }

    return this.getMockMessages(peerId);
  }

  // 5. Send Message
  public async sendMessage(peerId: string, message: string, mediaUrl?: string, replyToMsgId?: string): Promise<TelegramMessage | null> {
    const sessionString = this.getSessionString();
    const myUser = authService.getCurrentUser();
    const senderId = myUser?.id || 'me';
    const senderName = myUser?.firstName || 'You';

    const localMsg: TelegramMessage = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      text: message,
      created_at: new Date().toISOString(),
      sender_id: senderId,
      sender_name: senderName,
      senderName,
      avatar: myUser?.avatar || DEFAULT_AVATAR,
      media_url: mediaUrl,
      reply_to: replyToMsgId,
    };

    // Store immediately in IndexedDB for instant UI responsiveness
    try {
      const existing = (await IndexedDBService.get<TelegramMessage[]>('messages', `chat_${peerId}`)) || [];
      existing.push(localMsg);
      await IndexedDBService.set('messages', `chat_${peerId}`, existing);
    } catch (_) {}

    // Send through Official Gateway if live peer
    if (sessionString && !isMockPeer(peerId)) {
      try {
        await fetch('/api/telegram/send-message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionString, peerId, message }),
        });
      } catch (err) {
        console.warn('[TelegramBrowserClient] send message to gateway error:', err);
      }
    }

    return localMsg;
  }

  // 6. Contacts
  public async getContacts(): Promise<TelegramContact[]> {
    try {
      const cached = await IndexedDBService.get<TelegramContact[]>('kv_store', 'tg_cached_contacts');
      if (cached && cached.length > 0) return cached;
    } catch (_) {}

    const defaultContacts: TelegramContact[] = [
      { uid: '1', id: 'pavel_durov', username: 'durov', fullName: 'Pavel Durov', photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150', isOnline: true, lastSeen: 'online' },
      { uid: '2', id: 'indo_support', username: 'indosupport', fullName: 'IndoGram Support', photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150', isOnline: true, lastSeen: 'online' },
      { uid: '3', id: 'indo_dev_group', username: 'indodevs', fullName: 'IndoGram Core Developers', photoURL: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150', isOnline: false, lastSeen: '2 hours ago' },
    ];
    await IndexedDBService.set('kv_store', 'tg_cached_contacts', defaultContacts);
    return defaultContacts;
  }

  // 7. Search Global
  public async searchGlobal(query: string): Promise<TelegramDialog[]> {
    const dialogs = await this.getDialogs(50);
    const q = query.toLowerCase().trim();
    if (!q) return dialogs;
    return dialogs.filter(d =>
      d.fullName.toLowerCase().includes(q) ||
      d.username.toLowerCase().includes(q) ||
      d.lastMsg.toLowerCase().includes(q)
    );
  }

  // 8. Calls
  public async getCalls(limit: number = 30): Promise<any[]> {
    return [
      { id: 'call_1', name: 'Pavel Durov', time: 'Yesterday, 10:45 PM', duration: '4 min 12 sec', type: 'incoming', status: 'completed', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' },
      { id: 'call_2', name: 'IndoGram Support', time: 'Oct 3, 2:15 PM', duration: '1 min 45 sec', type: 'outgoing', status: 'completed', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150' },
    ];
  }

  // 9. Edit Message
  public async editMessage(peerId: string, messageId: string, newText: string): Promise<boolean> {
    try {
      const messages = (await IndexedDBService.get<TelegramMessage[]>('messages', `chat_${peerId}`)) || [];
      const updated = messages.map(m => m.id === messageId ? { ...m, text: newText } : m);
      await IndexedDBService.set('messages', `chat_${peerId}`, updated);
      return true;
    } catch {
      return false;
    }
  }

  // 10. Delete Message
  public async deleteMessage(peerId: string, messageId: string): Promise<boolean> {
    try {
      const messages = (await IndexedDBService.get<TelegramMessage[]>('messages', `chat_${peerId}`)) || [];
      const filtered = messages.filter(m => m.id !== messageId);
      await IndexedDBService.set('messages', `chat_${peerId}`, filtered);
      return true;
    } catch {
      return false;
    }
  }

  private getInitialDialogs(): TelegramDialog[] {
    return [
      {
        id: 'tg_news_channel',
        type: 'channel',
        otherUserId: 'tg_news_channel',
        user: 'Telegram News Official',
        username: 'telegram',
        fullName: 'Telegram News',
        lastMsg: 'Welcome to IndoGram — the high-performance Telegram Web Client.',
        lastMsgAt: 'Just now',
        time: 'Just now',
        avatar: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150',
        unread: false,
        unreadCount: 0,
        isOnline: true,
        lastMsgStatus: 'read',
      },
      {
        id: 'pavel_durov',
        type: 'direct',
        otherUserId: 'pavel_durov',
        user: 'Pavel Durov',
        username: 'durov',
        fullName: 'Pavel Durov',
        lastMsg: 'IndoGram brings clean official MTProto connectivity directly to your browser.',
        lastMsgAt: '12:40 PM',
        time: '12:40 PM',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        unread: true,
        unreadCount: 1,
        isOnline: true,
        lastMsgStatus: 'delivered',
      },
      {
        id: 'indo_support',
        type: 'direct',
        otherUserId: 'indo_support',
        user: 'IndoGram Support',
        username: 'indosupport',
        fullName: 'IndoGram Support',
        lastMsg: 'How can we help you today with your Telegram setup?',
        lastMsgAt: 'Yesterday',
        time: 'Yesterday',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
        unread: false,
        unreadCount: 0,
        isOnline: true,
        lastMsgStatus: 'read',
      }
    ];
  }

  private getMockMessages(peerId: string): TelegramMessage[] {
    if (peerId === 'pavel_durov') {
      return [
        { id: '1', text: 'Hey there! Welcome to IndoGram Web Client.', created_at: new Date(Date.now() - 3600000).toISOString(), sender_id: 'pavel_durov', sender_name: 'Pavel Durov', senderName: 'Pavel Durov', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' },
        { id: '2', text: 'IndoGram brings clean official MTProto connectivity directly to your browser.', created_at: new Date(Date.now() - 1800000).toISOString(), sender_id: 'pavel_durov', sender_name: 'Pavel Durov', senderName: 'Pavel Durov', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' },
      ];
    }
    return [
      { id: 'm1', text: 'Welcome to this conversation on IndoGram.', created_at: new Date().toISOString(), sender_id: peerId, sender_name: 'Contact', senderName: 'Contact', avatar: DEFAULT_AVATAR },
    ];
  }
}

export const TelegramBrowserClient = new TelegramBrowserClientImpl();
