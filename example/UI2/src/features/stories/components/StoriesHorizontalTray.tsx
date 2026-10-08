import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Loader2 } from 'lucide-react';
import { useAuth } from '../../../providers/AuthProvider.tsx';
import { supabase } from '../../../lib/telegramClient';
import Avatar from '../../../components/common/Avatar';
import { LocalDataCache } from '../../../services/LocalDataCache';
import { motion } from 'motion/react';

export default function StoriesHorizontalTray() {
  const navigate = useNavigate();
  const { user: authUser, userData } = useAuth();
  
  const [stories, setStories] = useState<any[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(false);

  const fetchStories = useCallback(async () => {
    if (!authUser?.id) return;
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
      console.error('Error fetching stories for tray:', err);
    }
  }, [authUser?.id]);

  useEffect(() => {
    fetchStories();

    const handleStoryCreated = () => {
      fetchStories();
    };

    window.addEventListener('story-created', handleStoryCreated);
    return () => {
      window.removeEventListener('story-created', handleStoryCreated);
    };
  }, [fetchStories]);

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
    return storiesGroupedByUser.filter(g => g.userId !== authUser?.id);
  }, [storiesGroupedByUser, authUser?.id]);

  const myStoryName = "My Story";

  return (
    <div className="w-full bg-[var(--bg-card)] border-b border-[var(--border-color)]/5 py-3 select-none">
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar px-4 touch-pan-x">
        
        {/* MY STORY ITEM */}
        <div className="flex flex-col items-center shrink-0">
          <div 
            onClick={() => {
              if (myStoriesGroup) {
                navigate(`/stories/view/${authUser?.id}`);
              } else {
                navigate('/stories/create');
              }
            }}
            className="relative cursor-pointer transition-all duration-200 active:scale-95 group"
          >
            {myStoriesGroup ? (
              <div className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#00d2ff] to-[#0494f4] shadow-md shadow-[#0494f4]/10">
                <div className="p-[2px] bg-[var(--bg-card)] rounded-full">
                  <Avatar 
                    url={userData?.photoURL} 
                    type="direct" 
                    name={userData?.fullName || authUser?.email?.split('@')[0] || "Me"} 
                    size="lg"
                  />
                </div>
              </div>
            ) : (
              <div className="relative">
                <Avatar 
                  url={userData?.photoURL} 
                  type="direct" 
                  name={userData?.fullName || authUser?.email?.split('@')[0] || "Me"} 
                  size="lg"
                  className="border border-[var(--border-color)]/10 rounded-full"
                />
                <div className="absolute bottom-0 right-0 w-[18px] h-[18px] bg-[#0494f4] text-white rounded-full flex items-center justify-center border-2 border-[var(--bg-card)] shadow-md group-hover:scale-110 transition-transform">
                  <Plus size={11} strokeWidth={3.5} />
                </div>
              </div>
            )}
          </div>
          <span className="text-[10px] text-[var(--text-secondary)] font-semibold mt-1.5 max-w-[64px] truncate text-center">
            {myStoryName}
          </span>
        </div>

        {/* OTHER USER STORIES */}
        {otherStoriesGroups.map(group => (
          <div key={group.userId} className="flex flex-col items-center shrink-0">
            <div 
              onClick={() => navigate(`/stories/view/${group.userId}`)}
              className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#a855f7] via-[#ec4899] to-[#ef4444] shadow-md cursor-pointer transition-all duration-200 active:scale-95"
            >
              <div className="p-[2px] bg-[var(--bg-card)] rounded-full">
                <Avatar 
                  url={group.photoURL} 
                  type="direct" 
                  name={group.username} 
                  size="lg"
                />
              </div>
            </div>
            <span className="text-[10px] text-[var(--text-secondary)] font-semibold mt-1.5 max-w-[64px] truncate text-center">
              {group.fullName.split(' ')[0]}
            </span>
          </div>
        ))}
        
      </div>
    </div>
  );
}
