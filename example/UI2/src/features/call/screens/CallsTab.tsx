import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../../providers/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { CallsHistoryList } from '../components/CallsHistoryList';
import { CommonSearchBar } from '../../../components/common/CommonSearchBar';
import { CallSyncService, CallRecord } from '../services/CallSyncService';
import { storage } from '../../../services/StorageService';
import { Phone, Video, Users, UserCheck } from 'lucide-react';
import Avatar from '../../../components/common/Avatar';
import { supabase } from '../../../lib/telegramClient';
import { LocalDataCache } from '../../../services/LocalDataCache';

export default function CallsTab() {
  const { user: authUser } = useAuth();
  const navigate = useNavigate();
  
  const resolvedUserId = authUser?.id || 
                         storage.getItem('grix_tg_user_id') || 
                         storage.getItem('grix_active_account_id') || 
                         'me';

  // Instant load calls history from Cache
  const [calls, setCalls] = useState<CallRecord[]>(() => {
    return CallSyncService.getCachedCalls(resolvedUserId);
  });
  
  const [callsLoading, setCallsLoading] = useState(() => {
    const cached = CallSyncService.getCachedCalls(resolvedUserId);
    if (cached && cached.length > 0) return false;
    return true;
  });

  const [limit, setLimit] = useState(15);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isPaginating, setIsPaginating] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [subTab, setSubTab] = useState<'recent' | 'contacts' | 'missed'>('recent');
  const [contacts, setContacts] = useState<any[]>(() => {
    if (resolvedUserId) {
      const cached = LocalDataCache.get<any[]>(`gx_calls_contacts_${resolvedUserId}`);
      if (cached && Array.isArray(cached)) return cached;
    }
    return [];
  });
  const [contactsLoading, setContactsLoading] = useState(false);

  const fetchContacts = useCallback(async () => {
    if (!resolvedUserId || !supabase) return;
    try {
      setContactsLoading(true);
      const { data: followRows } = await supabase
        .from('follows')
        .select('follower_id, following_id')
        .or(`follower_id.eq.${resolvedUserId},following_id.eq.${resolvedUserId}`);
      
      const IFollow = new Set<string>();
      const FollowsMe = new Set<string>();
      followRows?.forEach((row: any) => {
        if (row.follower_id === resolvedUserId) IFollow.add(row.following_id);
        if (row.following_id === resolvedUserId) FollowsMe.add(row.follower_id);
      });

      const mutualIds = Array.from(IFollow).filter(id => FollowsMe.has(id));
      if (mutualIds.length > 0) {
        const { data: friendsData } = await supabase
          .from('users')
          .select('id, username, full_name, photo_url, is_online, last_seen')
          .in('id', mutualIds)
          .limit(100);

        if (friendsData) {
          const formatted = friendsData.map(f => ({
            uid: f.id,
            username: f.username,
            fullName: f.full_name || f.username,
            photoURL: f.photo_url || '',
            isOnline: !!f.is_online
          }));
          setContacts(formatted);
          LocalDataCache.set(`gx_calls_contacts_${resolvedUserId}`, formatted);
        }
      }
    } catch (e) {
      console.error('Error fetching contacts in CallsTab:', e);
    } finally {
      setContactsLoading(false);
    }
  }, [resolvedUserId]);

  useEffect(() => {
    if (subTab === 'contacts') {
      fetchContacts();
    }
  }, [subTab, fetchContacts]);

  // Keep references to current calls to prevent state-reset loop
  const callsRef = useRef(calls);

  useEffect(() => {
    callsRef.current = calls;
  }, [calls]);

  // Sync state with Cache when resolvedUserId becomes resolved
  useEffect(() => {
    const cachedCalls = CallSyncService.getCachedCalls(resolvedUserId);
    if (cachedCalls && cachedCalls.length > 0) {
      setCalls(cachedCalls);
      setCallsLoading(false);
    }
  }, [resolvedUserId]);

  const fetchCalls = React.useCallback(async () => {
    if (!resolvedUserId) return;
    try {
      const cached = CallSyncService.getCachedCalls(resolvedUserId);
      const currentCalls = callsRef.current;
      const hasData = (currentCalls && currentCalls.length > 0) || (cached && cached.length > 0);
      
      if (isPaginating) {
        setLoadingMore(true);
      } else if (limit === 15) {
        if (!hasData) {
          setCallsLoading(true);
        }
      }

      const result = await CallSyncService.fetchCallsHistory(resolvedUserId, limit);
      
      setCalls(result.callList);
      setHasMore(result.hasMore);
    } catch (e) {
      console.error("Error fetching calls:", e);
    } finally {
      setCallsLoading(false);
      setLoadingMore(false);
      setIsPaginating(false);
    }
  }, [resolvedUserId, limit, isPaginating]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isScrollable = target.scrollHeight > target.clientHeight;
    const closeToBottom = target.scrollHeight - target.scrollTop - target.clientHeight <= 100;
    if (isScrollable && target.scrollTop > 5 && closeToBottom) {
      if (hasMore && !loadingMore && !callsLoading) {
        setIsPaginating(true);
        setLimit(prev => prev + 15);
      }
    }
  };

  useEffect(() => {
    fetchCalls();

    if (!resolvedUserId) return;

    // Realtime update hook via CallSyncService subscription helper
    const unsubscribe = CallSyncService.subscribeToCalls(resolvedUserId, () => {
      fetchCalls();
    });

    return () => {
      unsubscribe();
    };
  }, [resolvedUserId, fetchCalls]);

  const startCallDirectly = (userId: string, callType: 'voice' | 'video') => {
    navigate(`/call/${userId}?type=${callType}`);
  };

  const getFilteredCalls = () => {
    let filtered = calls;
    if (subTab === 'missed') {
      filtered = filtered.filter(c => c.isMissed);
    }
    if (searchTerm) {
      filtered = filtered.filter(c => 
        (c.user || '').toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    return filtered;
  };

  return (
    <div 
      className="flex flex-col h-full bg-bg-card font-sans relative overflow-hidden"
      style={{ backgroundColor: 'var(--bg-card)' }}
    >
      <div 
        className="flex-1 flex flex-col min-h-0 bg-bg-card"
        style={{ backgroundColor: 'var(--bg-card)' }}
      >
        <div 
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto no-scrollbar pb-32 bg-bg-card"
          style={{ backgroundColor: 'var(--bg-card)' }}
        >
          {/* Search bar inside scroll viewport */}
          <CommonSearchBar 
            placeholder="Search calls..."
            value={searchTerm}
            onChange={setSearchTerm}
            onClear={() => setSearchTerm('')}
          />

          {/* Switch Button (Segmented Control) for Recent, Contacts, and Missed calls */}
          <div className="px-4 pt-1 pb-2 select-none shrink-0">
            <div className="flex bg-[var(--bg-main)]/80 backdrop-blur-md border border-[var(--border-color)]/10 p-1 gap-1 rounded-xl">
              <button 
                onClick={() => setSubTab('recent')}
                className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                  subTab === 'recent'
                    ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
                }`}
              >
                <span>Recent</span>
              </button>
              <button 
                onClick={() => setSubTab('contacts')}
                className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                  subTab === 'contacts'
                    ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
                }`}
              >
                <span>Contacts</span>
              </button>
              <button 
                onClick={() => setSubTab('missed')}
                className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                  subTab === 'missed'
                    ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
                }`}
              >
                <span>Missed</span>
              </button>
            </div>
          </div>

          {/* List display area */}
          <div className="mt-1">
            {subTab === 'contacts' ? (
              <div className="flex flex-col bg-[var(--bg-card)]">
                {contactsLoading && contacts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 gap-2">
                    <div className="w-5 h-5 border-2 border-[#0494f4]/20 border-t-[#0494f4] rounded-full animate-spin" />
                    <p className="text-[10px] font-bold text-[var(--text-secondary)] uppercase">Loading contacts...</p>
                  </div>
                ) : contacts.filter(c => {
                  if (!searchTerm) return true;
                  const term = searchTerm.toLowerCase();
                  return (c.fullName || '').toLowerCase().includes(term) || (c.username || '').toLowerCase().includes(term);
                }).length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center px-4 gap-2">
                    <Users size={24} className="text-[var(--text-secondary)] opacity-40 shrink-0" />
                    <div>
                      <h4 className="text-[13px] font-bold text-[var(--text-primary)]">No contacts found</h4>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">Contacts who follow you will appear here to call.</p>
                    </div>
                  </div>
                ) : (
                  contacts.filter(c => {
                    if (!searchTerm) return true;
                    const term = searchTerm.toLowerCase();
                    return (c.fullName || '').toLowerCase().includes(term) || (c.username || '').toLowerCase().includes(term);
                  }).map(contact => (
                    <div
                      key={contact.uid}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--border-color)]/5 border-b border-[var(--border-color)]/5 transition-all select-none"
                    >
                      <Avatar url={contact.photoURL} type="direct" name={contact.fullName} isOnline={contact.isOnline} />
                      <div className="flex-1 min-w-0">
                        <h4 className="text-[14.5px] font-semibold text-[var(--text-primary)] truncate">{contact.fullName}</h4>
                        <p className="text-[12px] text-[var(--text-secondary)] opacity-70">@{contact.username}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => startCallDirectly(contact.uid, 'voice')}
                          className="p-2.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 transition-all active:scale-90 cursor-pointer"
                          title="Voice Call"
                        >
                          <Phone size={17} />
                        </button>
                        <button
                          onClick={() => startCallDirectly(contact.uid, 'video')}
                          className="p-2.5 rounded-full bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 transition-all active:scale-90 cursor-pointer"
                          title="Video Call"
                        >
                          <Video size={17} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <React.Fragment>
                <CallsHistoryList 
                  calls={getFilteredCalls()} 
                  loading={callsLoading} 
                  onCall={startCallDirectly} 
                  onReset={fetchCalls}
                />
                {loadingMore && (
                  <div className="flex items-center justify-center py-4 gap-2 bg-[var(--bg-card)]">
                    <div className="w-4 h-4 border-2 border-[#0494f4]/20 border-t-[#0494f4] rounded-full animate-spin" />
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider">Loading more calls...</span>
                  </div>
                )}
              </React.Fragment>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
