import { supabase } from '../../../lib/telegramClient';
import { LocalDataCache } from '../../../services/LocalDataCache';
import { storage } from '../../../services/StorageService';
import { TelegramBrowserClient } from '../../../services/TelegramBrowserClient';

export interface CallRecord {
  id: string;
  otherUserId: string;
  user: string;
  avatar: string;
  type: 'voice' | 'video' | 'group' | string;
  isIncoming: boolean;
  isMissed: boolean;
  time: string;
  created_at?: string;
}

class CallSyncServiceImpl {
  /**
   * Instantly load calls history from Synchronous Memory Layer / IndexedDB backplane.
   */
  public getCachedCalls(userId: string): CallRecord[] {
    if (!userId) return [];
    const cached = LocalDataCache.get<any[]>(`gx_calls_history_${userId}`);
    if (cached && Array.isArray(cached) && cached.length > 0) {
      return cached as CallRecord[];
    }
    return [];
  }

  /**
   * Save calls into local persistent cache
   */
  public saveCachedCalls(userId: string, calls: CallRecord[]): void {
    if (!userId || !calls) return;
    LocalDataCache.set(`gx_calls_history_${userId}`, calls);
  }

  /**
   * Fetch calls history from Telegram browser MTProto directly without backend server.
   */
  public async fetchCallsHistory(
    userId: string,
    limit: number
  ): Promise<{ callList: CallRecord[]; hasMore: boolean }> {
    if (!userId) {
      return { callList: [], hasMore: false };
    }

    try {
      const liveCalls = await TelegramBrowserClient.getCalls(limit);
      if (liveCalls && liveCalls.length > 0) {
        this.saveCachedCalls(userId, liveCalls);
        return { callList: liveCalls, hasMore: false };
      }

      return { callList: this.getCachedCalls(userId), hasMore: false };
    } catch (err) {
      console.warn('[CallSyncService] Error fetching call logs from browser MTProto:', err);
      const cached = this.getCachedCalls(userId);
      return { callList: cached, hasMore: false };
    }
  }

  /**
   * Record a local call in the call log
   */
  public addCallRecord(userId: string, record: CallRecord): void {
    if (!userId || !record) return;
    const current = this.getCachedCalls(userId);
    const updated = [record, ...current];
    this.saveCachedCalls(userId, updated);
  }

  /**
   * Subscribe to live call updates
   */
  public subscribeToCalls(userId: string, callback: () => void): () => void {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === `gx_calls_history_${userId}`) {
        callback();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }
}

export const CallSyncService = new CallSyncServiceImpl();
