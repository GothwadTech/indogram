import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Users, 
  ChevronRight, 
  Loader2, 
  Search, 
  MessageSquare, 
  Radio, 
  FileText, 
  Phone, 
  Globe, 
  UserCheck, 
  X,
  Compass,
  Check
} from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.tsx';
import { supabase } from '../../lib/telegramClient';
import { isUserOnline } from '../profile/utils/presence';
import Avatar from '../../components/common/Avatar';
import { LocalDataCache } from '../../services/LocalDataCache';
import { useCall } from '../../providers/CallProvider';

type SearchFilter = 'all' | 'chats' | 'channels' | 'contacts' | 'files' | 'messages';

interface UserProfile {
  uid: string;
  username: string;
  fullName: string;
  photoURL: string;
  isOnline?: boolean;
}

interface ChannelResult {
  id: string;
  title: string;
  username?: string;
  membersCount?: number;
  photoURL?: string;
  type: 'channel' | 'group';
}

interface MessageResult {
  id: string;
  conversationId: string;
  text: string;
  senderName: string;
  timestamp: string;
}

export default function ContactsTab() {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const { initiateCall } = useCall();

  // Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchFilter>('all');
  const [isSearching, setIsSearching] = useState(false);

  // Search results
  const [userResults, setUserResults] = useState<UserProfile[]>([]);
  const [channelResults, setChannelResults] = useState<ChannelResult[]>([]);
  const [messageResults, setMessageResults] = useState<MessageResult[]>([]);

  // Default Contacts state
  const [contacts, setContacts] = useState<UserProfile[]>(() => {
    if (authUser?.id) {
      const cached = LocalDataCache.get<UserProfile[]>(`gx_calls_contacts_${authUser.id}`);
      if (cached && Array.isArray(cached)) return cached;
    }
    return [];
  });
  const [contactsLoading, setContactsLoading] = useState(() => {
    if (authUser?.id) {
      const cached = LocalDataCache.get<UserProfile[]>(`gx_calls_contacts_${authUser.id}`);
      if (cached && Array.isArray(cached) && cached.length > 0) return false;
    }
    return true;
  });

  // Fetch Contacts (mutual followers / contacts)
  const fetchContacts = useCallback(async () => {
    if (!authUser?.id || !supabase) return;
    try {
      const cached = LocalDataCache.get<UserProfile[]>(`gx_calls_contacts_${authUser.id}`);
      if (!cached || cached.length === 0) {
        setContactsLoading(true);
      }

      const { data: followRows, error: followError } = await supabase
        .from('follows')
        .select('follower_id, following_id')
        .or(`follower_id.eq.${authUser.id},following_id.eq.${authUser.id}`);

      if (followError) throw followError;

      const IFollow = new Set<string>();
      const FollowsMe = new Set<string>();

      followRows?.forEach((row: any) => {
        if (row.follower_id === authUser.id) IFollow.add(row.following_id);
        if (row.following_id === authUser.id) FollowsMe.add(row.follower_id);
      });

      const mutualIds = Array.from(IFollow).filter(id => FollowsMe.has(id));

      if (mutualIds.length > 0) {
        const { data: friendsData, error: friendsError } = await supabase
          .from('users')
          .select('id, username, full_name, photo_url, is_online, last_seen')
          .in('id', mutualIds)
          .limit(100);

        if (friendsError) throw friendsError;

        if (friendsData) {
          const formatted: UserProfile[] = friendsData.map(f => {
            const lastSeen = f.last_seen;
            const isOnline = !!(f.is_online && lastSeen && (new Date().getTime() - new Date(lastSeen).getTime()) < 65000);
            return {
              uid: f.id,
              username: f.username,
              fullName: f.full_name || f.username,
              photoURL: f.photo_url || '',
              isOnline
            };
          });
          setContacts(formatted);
          LocalDataCache.set(`gx_calls_contacts_${authUser.id}`, formatted);
        }
      } else {
        setContacts([]);
        LocalDataCache.set(`gx_calls_contacts_${authUser.id}`, []);
      }
    } catch (err) {
      console.error('Error fetching contacts:', err);
    } finally {
      setContactsLoading(false);
    }
  }, [authUser?.id]);

  useEffect(() => {
    fetchContacts();

    if (!supabase || !authUser?.id) return;
    const channel = supabase
      .channel('search-tab-realtime')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'follows',
        filter: `follower_id=eq.${authUser.id}`
      }, () => fetchContacts())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'follows',
        filter: `following_id=eq.${authUser.id}`
      }, () => fetchContacts())
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [authUser?.id, fetchContacts]);

  // Global Telegram-Style Multi-Entity Search Handler
  useEffect(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) {
      setUserResults([]);
      setChannelResults([]);
      setMessageResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        if (!supabase) return;

        // 1. Search Users / Contacts
        const { data: usersData } = await supabase
          .from('users')
          .select('id, username, full_name, photo_url, is_online, last_seen')
          .or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
          .limit(20);

        if (usersData) {
          setUserResults(usersData.map(u => ({
            uid: u.id,
            username: u.username,
            fullName: u.full_name || u.username,
            photoURL: u.photo_url || '',
            isOnline: isUserOnline(u.is_online, u.last_seen)
          })));
        }

        // 2. Search Channels & Groups
        const { data: convData } = await supabase
          .from('conversations')
          .select('id, title, type, photo_url, is_public')
          .ilike('title', `%${term}%`)
          .limit(20);

        if (convData) {
          setChannelResults(convData.map((c: any) => ({
            id: c.id,
            title: c.title || 'IndoGram Community',
            type: c.type === 'channel' ? 'channel' : 'group',
            photoURL: c.photo_url || ''
          })));
        }

        // 3. Search Messages
        const { data: msgData } = await supabase
          .from('messages')
          .select('id, conversation_id, text, created_at, sender_id')
          .ilike('text', `%${term}%`)
          .limit(20);

        if (msgData) {
          setMessageResults(msgData.map((m: any) => ({
            id: m.id,
            conversationId: m.conversation_id,
            text: m.text,
            senderName: m.sender_id === authUser?.id ? 'You' : 'Member',
            timestamp: new Date(m.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          })));
        }
      } catch (err) {
        console.error('Error executing global search:', err);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [searchTerm, authUser?.id]);

  const filterTabs: { id: SearchFilter; label: string; icon: any }[] = [
    { id: 'all', label: 'All', icon: Search },
    { id: 'chats', label: 'Chats', icon: MessageSquare },
    { id: 'channels', label: 'Channels', icon: Radio },
    { id: 'contacts', label: 'Contacts', icon: Users },
    { id: 'messages', label: 'Messages', icon: FileText },
  ];

  const filteredUsers = useMemo(() => {
    if (activeFilter === 'chats' || activeFilter === 'channels' || activeFilter === 'messages') return [];
    return userResults;
  }, [userResults, activeFilter]);

  const filteredChannels = useMemo(() => {
    if (activeFilter === 'contacts' || activeFilter === 'messages') return [];
    return channelResults;
  }, [channelResults, activeFilter]);

  const filteredMessages = useMemo(() => {
    if (activeFilter === 'contacts' || activeFilter === 'channels') return [];
    return messageResults;
  }, [messageResults, activeFilter]);

  const totalResultsCount = filteredUsers.length + filteredChannels.length + filteredMessages.length;

  return (
    <div className="h-full flex flex-col bg-[var(--bg-card)] overflow-hidden font-sans select-none">
      {/* Search Input Bar */}
      <div className="p-3 pb-2 bg-[var(--bg-card)] border-b border-[var(--border-color)]/20 shrink-0">
        <div className="flex items-center bg-[var(--bg-main)] border border-[var(--border-color)]/30 rounded-xl px-3 py-2 gap-2.5 focus-within:border-[#0494f4] transition-all">
          <Search size={18} className="text-[#0494f4] shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search chats, channels, files, contacts..."
            className="flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 outline-none"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="p-1 hover:bg-[var(--border-color)]/20 rounded-full text-[var(--text-secondary)]"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Telegram-style Filter Tabs Carousel */}
        <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto no-scrollbar py-0.5">
          {filterTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveFilter(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/25'
                    : 'bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--border-color)]/30'
                }`}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main View Area */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-32">
        {searchTerm ? (
          /* Active Global Search Results */
          <div>
            {isSearching ? (
              <div className="flex flex-col items-center justify-center py-20 gap-2.5">
                <Loader2 className="animate-spin text-[#0494f4]" size={24} />
                <p className="text-xs font-bold text-[var(--text-secondary)]">Searching Telegram network...</p>
              </div>
            ) : totalResultsCount === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center px-4 gap-2">
                <Search size={28} className="text-[var(--text-secondary)] opacity-30" />
                <h4 className="text-sm font-bold text-[var(--text-primary)]">No results for "{searchTerm}"</h4>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs">
                  Try checking the spelling or searching for a different username, channel, or message keyword.
                </p>
              </div>
            ) : (
              <div className="flex flex-col">
                {/* 1. Chats & Contacts Section */}
                {filteredUsers.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-[var(--bg-main)]/60 text-[10px] font-black uppercase tracking-wider text-[#0494f4] flex items-center justify-between border-b border-[var(--border-color)]/10">
                      <span>Chats & Contacts</span>
                      <span className="bg-[#0494f4]/15 px-2 py-0.5 rounded-full text-[9px]">{filteredUsers.length}</span>
                    </div>
                    {filteredUsers.map(profile => (
                      <div
                        key={profile.uid}
                        onClick={() => navigate(`/chat/${profile.uid}`)}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--border-color)]/10 border-b border-[var(--border-color)]/5 cursor-pointer transition-all"
                      >
                        <Avatar url={profile.photoURL} type="direct" name={profile.fullName} isOnline={profile.isOnline} />
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">{profile.fullName}</h4>
                          <p className="text-[12px] text-[var(--text-secondary)] opacity-70">@{profile.username}</p>
                        </div>
                        <ChevronRight size={16} className="text-[var(--text-secondary)] opacity-30" />
                      </div>
                    ))}
                  </div>
                )}

                {/* 2. Public Channels & Communities */}
                {filteredChannels.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-[var(--bg-main)]/60 text-[10px] font-black uppercase tracking-wider text-emerald-500 flex items-center justify-between border-b border-[var(--border-color)]/10 mt-2">
                      <span>Channels & Communities</span>
                      <span className="bg-emerald-500/15 px-2 py-0.5 rounded-full text-[9px]">{filteredChannels.length}</span>
                    </div>
                    {filteredChannels.map(channel => (
                      <div
                        key={channel.id}
                        onClick={() => navigate(`/chat/${channel.id}`)}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--border-color)]/10 border-b border-[var(--border-color)]/5 cursor-pointer transition-all"
                      >
                        <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0 font-bold">
                          {channel.type === 'channel' ? <Radio size={18} /> : <Users size={18} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">{channel.title}</h4>
                          <p className="text-[11px] text-[var(--text-secondary)] capitalize">{channel.type} • Community</p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/chat/${channel.id}`);
                          }}
                          className="px-3 py-1 bg-[#0494f4] hover:bg-[#0494f4]/90 text-white text-xs font-bold rounded-lg transition-all"
                        >
                          Open
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* 3. Messages Found */}
                {filteredMessages.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-[var(--bg-main)]/60 text-[10px] font-black uppercase tracking-wider text-amber-500 flex items-center justify-between border-b border-[var(--border-color)]/10 mt-2">
                      <span>Messages Found</span>
                      <span className="bg-amber-500/15 px-2 py-0.5 rounded-full text-[9px]">{filteredMessages.length}</span>
                    </div>
                    {filteredMessages.map(msg => (
                      <div
                        key={msg.id}
                        onClick={() => navigate(`/chat/${msg.conversationId}`)}
                        className="flex flex-col px-4 py-2.5 hover:bg-[var(--border-color)]/10 border-b border-[var(--border-color)]/5 cursor-pointer transition-all gap-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#0494f4]">{msg.senderName}</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">{msg.timestamp}</span>
                        </div>
                        <p className="text-[13px] text-[var(--text-primary)] line-clamp-2">{msg.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Default State: User's Contacts & Quick Discovery */
          <div>
            <div className="px-4 py-2.5 bg-[var(--bg-main)]/50 text-[10px] font-black uppercase tracking-wider text-[var(--text-secondary)] flex items-center justify-between border-b border-[var(--border-color)]/10">
              <span className="flex items-center gap-1.5">
                <Users size={12} className="text-[#0494f4]" />
                Your Contacts
              </span>
              <span className="bg-[var(--border-color)]/30 px-2 py-0.5 rounded-full text-[9px] font-bold">
                {contacts.length}
              </span>
            </div>

            {contactsLoading && contacts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-2">
                <Loader2 className="animate-spin text-[#0494f4]" size={22} />
                <p className="text-[10px] font-bold text-[var(--text-secondary)] uppercase">Syncing Contacts...</p>
              </div>
            ) : contacts.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#0494f4]/10 text-[#0494f4] flex items-center justify-center shadow-inner">
                  <UserCheck size={28} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">No contacts yet</h4>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs leading-relaxed">
                    Type a username or channel in the search bar above to connect with people globally on IndoGram!
                  </p>
                </div>
              </div>
            ) : (
              contacts.map(contact => (
                <div
                  key={contact.uid}
                  onClick={() => navigate(`/chat/${contact.uid}`)}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--border-color)]/5 border-b border-[var(--border-color)]/5 cursor-pointer transition-all"
                >
                  <Avatar url={contact.photoURL} type="direct" name={contact.fullName} isOnline={contact.isOnline} />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[14.5px] font-semibold text-[var(--text-primary)] truncate">{contact.fullName}</h4>
                    <p className="text-[12px] text-[var(--text-secondary)] opacity-70">@{contact.username}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (initiateCall) initiateCall(contact.uid, 'voice');
                      }}
                      className="p-2 rounded-full hover:bg-emerald-500/15 text-emerald-500 transition-all active:scale-90"
                      title="Voice Call"
                    >
                      <Phone size={16} />
                    </button>
                    <ChevronRight size={16} className="text-[var(--text-secondary)] opacity-30" />
                  </div>
                </div>
              ))
            )}

            {/* Quick Explore Suggestions Card */}
            <div className="mx-4 mt-6 p-4 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-color)]/25 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <Compass size={16} className="text-[#0494f4]" />
                <span>Global Discovery</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Use the search bar above to instantly find channels, media files, and messages across the entire IndoGram and Telegram network.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
