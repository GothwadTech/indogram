import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearch } from '../../../contexts/SearchContext.tsx';
import { Link, useNavigate } from 'react-router-dom';
import { MessageCircle, Phone, Video, ArrowUpRight, ArrowDownLeft, PhoneMissed, Info, Lock, Users, Search, X, Plus, Loader2, Trash, Archive, ChevronRight } from 'lucide-react';
import { useLayout } from '../../../contexts/LayoutContext.tsx';
import { motion, AnimatePresence } from 'motion/react';
import { useConversations } from '../hooks/useConversations.ts';
import { useCalls } from '../hooks/useCalls.ts';
import { useAuth } from '../../../providers/AuthProvider.tsx';
import { ChatUserList } from '../components/ChatUserList.tsx';
import { CallsHistoryList } from '../../call/components/CallsHistoryList.tsx';
import { supabase } from '../../../lib/telegramClient';
import { getAcceptedChats, initializeAcceptedConversations } from '../utils/acceptedChats';
import { storage } from '../../../services/StorageService';
import { ImageService } from '../../../services/ImageService';
import { transactionQueue } from '../../../services/db/transactionQueueService';
import Avatar from '../../../components/common/Avatar';
import CommonSearchBar from '../../../components/common/CommonSearchBar';
import GroupsTab from '../../groups/GroupsTab';
import ChannelsTab from '../../channels/ChannelsTab';
import { LocalDataCache } from '../../../services/LocalDataCache';
import StoriesHorizontalTray from '../../stories/components/StoriesHorizontalTray';

interface StoryGroup {
  userId: string;
  username: string;
  fullName: string;
  photoURL: string;
  hasUnseen: boolean;
}

export default function ChatsTab() {
  const navigate = useNavigate();
  const { user: authUser, userData, refreshUserData } = useAuth();
  const { searchTerm, setSearchTerm } = useSearch();
  const { 
    activeFilters, 
    chatListFilter, 
    isChatSelectMode, 
    setChatSelectMode, 
    selectedChatIds, 
    setSelectedChatIds 
  } = useLayout();
  const activeFilter = activeFilters['chats'] || 'Chats';
  
  const { 
    conversations, 
    otherUsers, 
    loading: conversationsLoading,
    loadingMore: conversationsLoadingMore,
    hasMore: conversationsHasMore,
    loadMore: conversationsLoadMore
  } = useConversations(activeFilter);
  
  const { 
    calls, 
    loading: callsLoading,
    loadingMore: callsLoadingMore,
    hasMore: callsHasMore,
    loadMore: callsLoadMore
  } = useCalls(activeFilter);
  
  const loading = activeFilter === 'Calls' ? callsLoading : conversationsLoading;

  const [subTab, setSubTab] = useState<'chats' | 'channels'>('chats');

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isScrollable = target.scrollHeight > target.clientHeight;
    const closeToBottom = target.scrollHeight - target.scrollTop - target.clientHeight <= 100;
    if (isScrollable && target.scrollTop > 5 && closeToBottom) {
      if (activeFilter === 'Calls') {
        if (callsHasMore && !callsLoadingMore) {
          callsLoadMore();
        }
      } else {
        if (conversationsHasMore && !conversationsLoadingMore) {
          conversationsLoadMore();
        }
      }
    }
  }, [activeFilter, callsHasMore, callsLoadingMore, callsLoadMore, conversationsHasMore, conversationsLoadingMore, conversationsLoadMore]);

  const isSecretCodeEntered = false;

  const filteredConversations = conversations.filter(c => {
    const isArchived = Array.isArray(userData?.archivedChats) && userData.archivedChats.includes(c.id);
    
    if (isArchived) return false;

    // Support dynamic WhatsApp/Telegram filters
    if (chatListFilter === 'direct' && c.type !== 'direct') return false;
    if (chatListFilter === 'groups' && c.type !== 'group') return false;
    if (chatListFilter === 'channels' && c.type !== 'channel') return false;

    // Filter out Message Requests (not yet accepted)
    if (conversations.length > 0 && !storage.getItem('grix_accepted_chats_initialized')) {
      initializeAcceptedConversations(conversations.map(x => x.id));
    }

    const matchesSearch = (c.user || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (c.username || "").toLowerCase().includes(searchTerm.toLowerCase());
    
    return matchesSearch;
  });

  const filteredOtherUsers = otherUsers.filter(u => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (u.fullName || "")?.toLowerCase().includes(term) || 
           (u.username || "")?.toLowerCase().includes(term);
  });

  return (
    <div className="h-full flex flex-col bg-[var(--bg-card)] overflow-hidden animate-fade-in touch-pan-y">
      
      <div onScroll={handleScroll} className="flex-1 overflow-y-auto no-scrollbar pb-32 bg-[var(--bg-card)]">

        {/* Stories Tray above search bar (only for logged-in users) */}
        {authUser && <StoriesHorizontalTray />}

        {/* Scrollable Reusable Search Bar at the very top */}
        <CommonSearchBar 
          placeholder={subTab === 'chats' ? "Search chats or messages..." : "Search channels..."}
          value={searchTerm}
          onChange={setSearchTerm}
          onClear={() => setSearchTerm('')}
        />

        {/* Switch Button (Segmented Control) for Chats and Channels below Search Bar */}
        <div className="px-4 pt-1 pb-2 select-none shrink-0">
          <div className="flex bg-[var(--bg-main)]/80 backdrop-blur-md border border-[var(--border-color)]/10 p-1 gap-1 rounded-xl">
            <button 
              onClick={() => setSubTab('chats')}
              className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                subTab === 'chats'
                  ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
              }`}
            >
              <span>Chats</span>
            </button>
            <button 
              onClick={() => setSubTab('channels')}
              className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                subTab === 'channels'
                  ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
              }`}
            >
              <span>Channels</span>
            </button>
          </div>
        </div>

        {/* Dynamic Sub-tab rendering */}
        {subTab === 'channels' ? (
          <ChannelsTab hideSearchBar />
        ) : (
          /* CHATS LIST VIEW */
          <div className="flex flex-col mt-1">
            {searchTerm && (
              <div className="px-4 py-2 bg-[var(--bg-main)]/30 border-b border-[var(--border-color)]/5 select-none text-[10px] font-black text-[#0494f4] uppercase tracking-wider flex items-center justify-between select-none font-mono">
                <span>Matching results for "{searchTerm}"</span>
                <span className="bg-[#0494f4]/20 text-[#0494f4] px-1.5 py-0.5 rounded text-[9px] font-bold">Client-Side Search</span>
              </div>
            )}

            {!authUser ? (
              <div className="flex flex-col animate-fade-in">
                {/* Premium Dark Cosmic Connect Hero Card */}
                <div className="mx-4 my-2.5 bg-gradient-to-br from-[#0494f4]/15 to-purple-600/5 border border-[#0494f4]/25 rounded-2xl p-5 text-left relative overflow-hidden group shadow-md shadow-[#0494f4]/5">
                  <div className="absolute top-0 right-0 p-5 opacity-10 group-hover:opacity-15 transition-opacity pointer-events-none select-none">
                    <MessageCircle size={100} className="stroke-[1.5] text-[#0494f4]" />
                  </div>
                  <h3 className="text-sm font-black text-[var(--text-primary)] mb-1 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#0494f4] animate-pulse" />
                    Connect your Telegram account
                  </h3>
                  <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed mb-4 max-w-[280px]">
                    IndiGram connects securely and directly to Telegram using standard encryption. Authenticate with your phone number to fetch all active chats, groups, and channels instantly.
                  </p>
                  <button 
                    onClick={() => navigate('/login')}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#0494f4] hover:bg-[#0382d6] text-white font-extrabold text-[10.5px] uppercase tracking-wider rounded-xl shadow-lg shadow-[#0494f4]/20 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>Connect Now</span>
                    <ChevronRight size={14} strokeWidth={2.5} />
                  </button>
                </div>

                {/* Simulated/Preview Welcome Chats to explore */}
                <div className="px-4 pt-4 pb-2 border-t border-[var(--border-color)]/5 select-none">
                  <span className="text-[10px] font-black text-[#0494f4] uppercase tracking-widest font-mono">Exploring IndiGram (Guest Preview)</span>
                </div>

                <div className="flex flex-col">
                  {/* Mock Chat 1 */}
                  <div 
                    onClick={() => navigate('/login')}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[var(--border-color)]/5 active:bg-[var(--border-color)]/10 transition-all duration-150 cursor-pointer border-b border-[var(--border-color)]/5"
                  >
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-tr from-[#00d2ff] to-[#0494f4] text-white font-black text-sm border border-[#0494f4]/15">
                        IG
                      </div>
                      <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-[var(--bg-card)]" />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[13.5px] font-bold text-[var(--text-primary)] truncate flex items-center gap-1">
                          IndiGram Assistant
                          <span className="text-[9px] bg-[#0494f4]/20 text-[#0494f4] px-1 rounded-sm font-black font-mono">BOT</span>
                        </h4>
                        <span className="text-[10px] text-[var(--text-secondary)] opacity-60 font-mono">12:00 PM</span>
                      </div>
                      <p className="text-[12px] text-[var(--text-secondary)] truncate font-semibold pr-4 mt-0.5">
                        Hi! Welcome to IndiGram. Link your Telegram account in the Profile tab or above to get started...
                      </p>
                    </div>
                  </div>

                  {/* Mock Chat 2 */}
                  <div 
                    onClick={() => navigate('/login')}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[var(--border-color)]/5 active:bg-[var(--border-color)]/10 transition-all duration-150 cursor-pointer border-b border-[var(--border-color)]/5"
                  >
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-tr from-purple-500 to-indigo-600 text-white font-black text-sm border border-purple-500/15">
                        IS
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                          IndiGram Support
                        </h4>
                        <span className="text-[10px] text-[var(--text-secondary)] opacity-60 font-mono">Yesterday</span>
                      </div>
                      <p className="text-[12px] text-[var(--text-secondary)] opacity-80 truncate mt-0.5">
                        Got questions? Our support team has got you covered. Click to connect.
                      </p>
                    </div>
                  </div>

                  {/* Mock Chat 3 */}
                  <div 
                    onClick={() => navigate('/login')}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[var(--border-color)]/5 active:bg-[var(--border-color)]/10 transition-all duration-150 cursor-pointer border-b border-[var(--border-color)]/5"
                  >
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full overflow-hidden flex items-center justify-center bg-[#0088cc] text-white font-black text-sm border border-[#0088cc]/15">
                        TG
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                          Official Telegram News
                        </h4>
                        <span className="text-[10px] text-[var(--text-secondary)] opacity-60 font-mono">Jul 5</span>
                      </div>
                      <p className="text-[12px] text-[var(--text-secondary)] opacity-80 truncate mt-0.5">
                        Stay updated on the latest Telegram features and direct MTProto gateway improvements...
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <div className="w-8 h-8 border-4 border-[var(--primary)]/20 border-t-[var(--primary)] rounded-full animate-spin" />
                <p className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-widest">Loading {activeFilter === 'Calls' ? 'Calls' : 'Chats'}...</p>
              </div>
            ) : activeFilter === 'Calls' ? (
              (() => {
                if (calls.length === 0) {
                  return (
                    <div className="flex flex-col items-center justify-center py-20 px-10 text-center gap-4">
                      <div className="p-4 bg-[var(--bg-main)] rounded-full text-[var(--text-secondary)]">
                        <Phone size={40} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[var(--text-primary)] mb-1">No calls yet</h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          Your recent calls will appear here.
                        </p>
                      </div>
                    </div>
                  );
                }
                return (
                  <div className="flex flex-col">
                    <CallsHistoryList 
                      calls={calls} 
                      loading={callsLoading} 
                      onCall={(userId, type) => navigate(`/call/${userId}?type=${type}`)}
                      onReset={() => {}}
                    />
                    {callsLoadingMore && (
                      <div className="flex items-center justify-center py-4 gap-2 bg-[var(--bg-card)]">
                        <Loader2 size={16} className="text-[#0494f4] animate-spin" />
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider">Loading more calls...</span>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : activeFilter === 'Groups' ? (
              <GroupsTab />
            ) : activeFilter === 'Channels' ? (
              <ChannelsTab />
            ) : (
              <>
                <ChatUserList 
                  conversations={filteredConversations}
                  otherUsers={searchTerm ? [] : filteredOtherUsers} // Only show "Others" if not searching or if search returns nothing? 
                                                                   // Actually the user said "others user" should be below.
                  showGrixAI={!searchTerm} 
                  archivedCount={userData?.archivedChats?.length || 0}
                  showSecretHeader={false}
                  onSecretHeaderClick={() => {}}
                  secretCount={0}
                  showHiddenChatsEntry={false}
                  loading={loading}
                  usersWithStories={[]}
                />
                {conversationsLoadingMore && (
                  <div className="flex items-center justify-center py-4 gap-2 bg-[var(--bg-card)]">
                    <Loader2 size={16} className="text-[#0494f4] animate-spin" />
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider">Loading more chats...</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
