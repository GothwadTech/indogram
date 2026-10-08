import { getActions } from '../global';

import type { IconName } from '../types/icons';
import type { RegularLangKey } from '../types/language';
import { LeftColumnContent, SettingsScreens } from '../types';

import { selectTabState } from '../global/selectors';
import useSelector from './data/useSelector';
import { useFolderManagerForUnreadCounters } from './useFolderManager';
import useLastCallback from './useLastCallback';

// Folder `0` is the implicit "All chats" folder
const ALL_CHATS_FOLDER_ID = '0';

export function useMainTabBadges() {
  const unreadCounters = useFolderManagerForUnreadCounters();

  return { chats: unreadCounters[ALL_CHATS_FOLDER_ID]?.chatsCount };
}

export type MainTab = 'chats' | 'stories' | 'calls' | 'search' | 'profile';

type MainTabDescriptor = {
  tab: MainTab;
  icon: IconName;
  activeIcon: IconName;
  titleKey: RegularLangKey;
};

export const MAIN_TABS: MainTabDescriptor[] = [
  { tab: 'chats', icon: 'message', activeIcon: 'message', titleKey: 'Chats' },
  { tab: 'stories', icon: 'camera', activeIcon: 'camera', titleKey: 'Stories' },
  { tab: 'search', icon: 'search', activeIcon: 'search', titleKey: 'Search' },
  { tab: 'calls', icon: 'phone', activeIcon: 'phone', titleKey: 'Calls' },
  { tab: 'profile', icon: 'user', activeIcon: 'account-filled', titleKey: 'Profile' },
];

const CONTENT_KEY_TO_TAB: Partial<Record<LeftColumnContent, MainTab>> = {
  [LeftColumnContent.ChatList]: 'chats',
  [LeftColumnContent.Contacts]: 'calls',
  [LeftColumnContent.Archived]: 'chats',
  [LeftColumnContent.Stories]: 'stories',
  [LeftColumnContent.GlobalSearch]: 'search',
  [LeftColumnContent.Settings]: 'profile',
};

// Shared by the mobile bottom navigation and the desktop sidebar, so both stay in sync
export default function useMainTabs() {
  const {
    openLeftColumnContent,
    openSettingsScreen,
    setGlobalSearchQuery,
    setGlobalSearchDate,
    setGlobalSearchChatId,
    closeForumPanel,
    closeCommunityPanel,
  } = getActions();

  const activeTab = useSelector((global) => {
    return CONTENT_KEY_TO_TAB[selectTabState(global).leftColumn.contentKey];
  });

  const handleTabSelect = useLastCallback((tab: MainTab) => {
    if (tab !== 'search' && activeTab === 'search') {
      setGlobalSearchQuery({ query: '' });
      setGlobalSearchDate({ date: undefined });
      setGlobalSearchChatId({ id: undefined });
    }

    switch (tab) {
      case 'chats':
        openLeftColumnContent({ contentKey: LeftColumnContent.ChatList });
        break;
      case 'stories':
        closeForumPanel();
        closeCommunityPanel();
        openLeftColumnContent({ contentKey: LeftColumnContent.Stories });
        break;
      case 'calls':
        openLeftColumnContent({ contentKey: LeftColumnContent.Contacts });
        break;
      case 'search':
        openLeftColumnContent({ contentKey: LeftColumnContent.GlobalSearch });
        break;
      case 'profile':
        openLeftColumnContent({ contentKey: LeftColumnContent.Settings });
        openSettingsScreen({ screen: SettingsScreens.Main });
        break;
    }
  });

  return { activeTab, handleTabSelect };
}
