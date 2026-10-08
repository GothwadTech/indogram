import React, { useCallback, useState, useEffect, useMemo } from 'react';
import { useSearch } from '../../contexts/SearchContext.tsx';
import { useNavigate, Link } from 'react-router-dom';
import { Users, Plus, Loader2, ArrowRight, Megaphone, ChevronRight } from 'lucide-react';
import { useLayout } from '../../contexts/LayoutContext.tsx';
import { motion } from 'motion/react';
import { useConversations } from '../chat/hooks/useConversations.ts';
import { ChatUserList } from '../chat/components/ChatUserList.tsx';
import { CommonSearchBar } from '../../components/common/CommonSearchBar';
import { useAuth } from '../../providers/AuthProvider.tsx';
import { supabase } from '../../lib/telegramClient';
import { LocalDataCache } from '../../services/LocalDataCache';
import Avatar from '../../components/common/Avatar';

export default function GroupsTab() {
  const navigate = useNavigate();
  const { user: authUser, userData } = useAuth();
  const { searchTerm, setSearchTerm } = useSearch();
  const { isChatSelectMode } = useLayout();
  const [subTab, setSubTab] = useState<'groups' | 'stories'>('groups');
  
  // Load conversation lists
  const { 
    conversations, 
    loading, 
    loadingMore, 
    hasMore, 
    loadMore 
  } = useConversations('Chats');

  // Filter conversations for Group Chats
  const filteredGroups = conversations.filter(c => {
    if (c.type !== 'group' || c.id === 'tg_news_channel') return false;

    if (!searchTerm) return true;
    return (c.user || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
           (c.username || "").toLowerCase().includes(searchTerm.toLowerCase());
  });

  const [stories, setStories] = useState<any[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(false);

  const fetchStories = useCallback(async () => {
    if (!authUser?.id) return;
    setStoriesLoading(true);
    try {
      const cachedStories = LocalDataCache.getHomeStories(authUser.id) || [];
      setStories(cachedStories);

      const { data, error } = await supabase
        .from('stories')
        .select(`
          *,
          users (
            id,
            username,
            full_name,
            photo_url
          )
        `);

      if (!error && data) {
        setStories(data);
        LocalDataCache.saveHomeStories(authUser.id, data);
      }
    } catch (err) {
      console.error('Error fetching stories:', err);
    } finally {
      setStoriesLoading(false);
    }
  }, [authUser?.id]);

  useEffect(() => {
    if (subTab === 'stories') {
      fetchStories();
    }
  }, [subTab, fetchStories]);

  const storiesGroupedByUser = useMemo(() => {
    const groups: { [key: string]: { userId: string; username: string; fullName: string; photoURL: string; stories: any[] } } = {};
    
    stories.forEach((story: any) => {
      const uid = story.user_id;
      const userObj = story.users;
      const username = userObj?.username || 'User';
      const fullName = userObj?.full_name || username;
      const photoURL = userObj?.photo_url || 'https://cdn-icons-png.flaticon.com/512/149/149071.png';
      
      if (!groups[uid]) {
        groups[uid] = {
          userId: uid,
          username,
          fullName,
          photoURL,
          stories: []
        };
      }
      groups[uid].stories.push(story);
    });

    return Object.values(groups);
  }, [stories]);

  const myStoriesGroup = storiesGroupedByUser.find(g => g.userId === authUser?.id);
  const otherStoriesGroups = useMemo(() => {
    const list = storiesGroupedByUser.filter(g => g.userId !== authUser?.id);
    if (!searchTerm) return list;
    const query = searchTerm.toLowerCase();
    return list.filter(g => 
      (g.fullName || '').toLowerCase().includes(query) || 
      (g.username || '').toLowerCase().includes(query)
    );
  }, [storiesGroupedByUser, authUser?.id, searchTerm]);

  const formatStoryTime = (createdAtString: string) => {
    if (!createdAtString) return '';
    const date = new Date(createdAtString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    
    const isToday = date.toDateString() === now.toDateString();
    const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: true };
    
    if (isToday) {
      return `Today, ${date.toLocaleTimeString([], options)}`;
    }
    
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();
    if (isYesterday) {
      return `Yesterday, ${date.toLocaleTimeString([], options)}`;
    }
    
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + date.toLocaleTimeString([], options);
  };

  const myStoryName = userData?.fullName || authUser?.email?.split('@')[0] || "My Story";

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isScrollable = target.scrollHeight > target.clientHeight;
    const closeToBottom = target.scrollHeight - target.scrollTop - target.clientHeight <= 100;
    if (isScrollable && target.scrollTop > 5 && closeToBottom) {
      if (hasMore && !loadingMore) {
        loadMore();
      }
    }
  }, [hasMore, loadingMore, loadMore]);

  return (
    <div className="h-full flex flex-col bg-[var(--bg-card)] overflow-hidden animate-fade-in touch-pan-y">
      <div onScroll={handleScroll} className="flex-1 overflow-y-auto no-scrollbar pb-32 bg-[var(--bg-card)]">
        
        {/* Scrollable Search Bar at the very top */}
        <CommonSearchBar 
          placeholder={subTab === 'groups' ? "Search active groups..." : "Search stories..."}
          value={searchTerm}
          onChange={setSearchTerm}
          onClear={() => setSearchTerm('')}
        />

        {/* Switch Button (Segmented Control) for Groups and Stories below Search Bar */}
        <div className="px-4 pt-1 pb-2 select-none shrink-0">
          <div className="flex bg-[var(--bg-main)]/80 backdrop-blur-md border border-[var(--border-color)]/10 p-1 gap-1 rounded-xl">
            <button 
              onClick={() => setSubTab('groups')}
              className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                subTab === 'groups'
                  ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
              }`}
            >
              <span>Groups</span>
            </button>
            <button 
              onClick={() => setSubTab('stories')}
              className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center relative ${
                subTab === 'stories'
                  ? 'bg-[#0494f4] text-white shadow-sm shadow-[#0494f4]/15'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/40'
              }`}
            >
              <span>Stories</span>
            </button>
          </div>
        </div>

        {/* Groups or Stories List */}
        {subTab === 'stories' ? (
          /* INSTAGRAM / TELEGRAM-STYLE STORIES GRID VIEW */
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 gap-4 p-4 pb-24 bg-[var(--bg-main)]/30 animate-fade-in">
            {/* MY STORY CARD */}
            <div 
              onClick={() => {
                if (myStoriesGroup) {
                  navigate(`/stories/view/${authUser?.id}`);
                } else {
                  navigate('/stories/create');
                }
              }}
              className="relative aspect-[3/4.2] rounded-2xl overflow-hidden cursor-pointer select-none group shadow-lg transition-all duration-200 hover:scale-[1.02] active:scale-95 bg-[var(--bg-card)] border border-[var(--border-color)]/10"
            >
              {/* Card Background / Preview */}
              {myStoriesGroup ? (
                myStoriesGroup.stories[0].type === 'image' && myStoriesGroup.stories[0].media_url ? (
                  <img 
                    src={myStoriesGroup.stories[0].media_url} 
                    alt="My latest story" 
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div 
                    className="absolute inset-0 w-full h-full flex items-center justify-center p-3 text-center text-xs font-semibold text-white group-hover:scale-105 transition-transform duration-300"
                    style={{ background: myStoriesGroup.stories[0].bg_color || 'linear-gradient(to right, #6366f1, #a855f7)' }}
                  >
                    <span className="line-clamp-3">{myStoriesGroup.stories[0].text_content}</span>
                  </div>
                )
              ) : (
                <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-3 bg-[var(--bg-card)] text-[var(--text-secondary)]">
                  <Avatar 
                    url={userData?.photoURL} 
                    type="direct" 
                    name={myStoryName} 
                    size="md"
                    className="border border-[var(--border-color)]/20 rounded-full"
                  />
                  <div className="w-8 h-8 rounded-full bg-[#0494f4] text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                    <Plus size={18} strokeWidth={3} />
                  </div>
                  <span className="text-[11px] font-bold text-[var(--text-primary)] uppercase tracking-wider">Add Story</span>
                </div>
              )}

              {/* Top-Left Avatar Overlay (if user has stories) */}
              {myStoriesGroup && (
                <div className="absolute top-2 left-2 z-10 p-[1.5px] rounded-full bg-gradient-to-tr from-[#00d2ff] to-[#0494f4] shadow-md shadow-[#0494f4]/20">
                  <div className="p-[1px] bg-[var(--bg-card)] rounded-full">
                    <Avatar 
                      url={userData?.photoURL} 
                      type="direct" 
                      name={myStoryName} 
                      size="sm"
                    />
                  </div>
                </div>
              )}

              {/* Bottom Details Overlay (if user has stories) */}
              {myStoriesGroup && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5 flex flex-col justify-end">
                  <span className="text-[11px] font-black text-white truncate drop-shadow-md">
                    {myStoryName}
                  </span>
                  <span className="text-[9px] text-zinc-300 font-medium mt-0.5 truncate drop-shadow-sm">
                    {formatStoryTime(myStoriesGroup.stories[0].created_at)}
                  </span>
                </div>
              )}
            </div>

            {/* OTHER USER STORIES CARDS */}
            {storiesLoading ? (
              <div className="col-span-full flex flex-col items-center justify-center py-20 gap-2">
                <Loader2 className="animate-spin text-[#0494f4]" size={24} />
                <span className="text-[11px] uppercase font-black tracking-widest text-[var(--text-secondary)]">Loading stories...</span>
              </div>
            ) : otherStoriesGroups.length === 0 ? (
              <div className="col-span-full py-16 text-center select-none bg-[var(--bg-card)] rounded-2xl p-6 border border-[var(--border-color)]/10">
                <p className="text-xs text-[var(--text-secondary)] font-medium italic">No shared status updates from other friends yet.</p>
              </div>
            ) : (
              otherStoriesGroups.map(group => {
                const latestStory = group.stories[0];
                return (
                  <div 
                    key={group.userId}
                    onClick={() => navigate(`/stories/view/${group.userId}`)}
                    className="relative aspect-[3/4.2] rounded-2xl overflow-hidden cursor-pointer select-none group shadow-lg transition-all duration-200 hover:scale-[1.02] active:scale-95 bg-[var(--bg-card)] border border-[var(--border-color)]/10"
                  >
                    {/* Card Background / Preview */}
                    {latestStory.type === 'image' && latestStory.media_url ? (
                      <img 
                        src={latestStory.media_url} 
                        alt={`${group.fullName}'s story`} 
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div 
                        className="absolute inset-0 w-full h-full flex items-center justify-center p-3 text-center text-xs font-semibold text-white group-hover:scale-105 transition-transform duration-300"
                        style={{ background: latestStory.bg_color || 'linear-gradient(to right, #a855f7, #ec4899)' }}
                      >
                        <span className="line-clamp-3">{latestStory.text_content}</span>
                      </div>
                    )}

                    {/* Top-Left Avatar Overlay */}
                    <div className="absolute top-2 left-2 z-10 p-[1.5px] rounded-full bg-gradient-to-tr from-[#a855f7] via-[#ec4899] to-[#ef4444] shadow-md shadow-[#ec4899]/20">
                      <div className="p-[1px] bg-[var(--bg-card)] rounded-full">
                        <Avatar 
                          url={group.photoURL} 
                          type="direct" 
                          name={group.username} 
                          size="sm"
                        />
                      </div>
                    </div>

                    {/* Bottom Details Overlay */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5 flex flex-col justify-end">
                      <span className="text-[11px] font-black text-white truncate drop-shadow-md">
                        {group.fullName}
                      </span>
                      <span className="text-[9px] text-zinc-300 font-medium mt-0.5 truncate drop-shadow-sm">
                        {formatStoryTime(latestStory.created_at)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* GROUPS LIST VIEW */
          <div className="flex flex-col mt-1">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 className="animate-spin text-[#0494f4]" size={24} />
                <p className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-widest">Loading Groups...</p>
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center gap-4 animate-fade-in">
                <div className="p-4 bg-[var(--bg-main)] rounded-2xl text-[var(--text-secondary)] shadow-sm border border-[var(--border-color)]/10">
                  <Users size={36} className="opacity-80" />
                </div>
                <div className="max-w-xs">
                  <h3 className="text-xs font-black text-[var(--text-primary)] mb-1 uppercase tracking-wider">
                    No Groups Joined
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Start or coordinate a new group chat with your contacts to see active rooms here.
                  </p>
                  <button 
                    onClick={() => navigate('/new-group?type=group')}
                    className="mt-4 px-4 py-2 bg-[#0494f4]/10 hover:bg-[#0494f4]/20 text-[#0494f4] font-extrabold text-[10px] uppercase tracking-wider rounded-xl inline-flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <span>Create Group</span>
                    <ArrowRight size={10} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <ChatUserList 
                  conversations={filteredGroups}
                  otherUsers={[]}
                  showGrixAI={false}
                  archivedCount={0}
                  showSecretHeader={false}
                  emptyMessage="No active groups"
                  emptySubMessage="Coordinate a group chat."
                  loading={loading}
                  usersWithStories={[]}
                  showHiddenChatsEntry={false}
                />
                {loadingMore && (
                  <div className="flex items-center justify-center py-4 gap-2 bg-[var(--bg-card)]">
                    <Loader2 size={16} className="text-[#0494f4] animate-spin" />
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider">Loading more...</span>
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
