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

export type MainTab = 'chats' | 'archived' | 'contacts' | 'search' | 'settings';

type MainTabDescriptor = {
  tab: MainTab;
  icon: IconName;
  activeIcon: IconName;
  titleKey: RegularLangKey;
};

export const MAIN_TABS: MainTabDescriptor[] = [
  { tab: 'chats', icon: 'message', activeIcon: 'chats-badge', titleKey: 'Chats' },
  { tab: 'archived', icon: 'archive', activeIcon: 'archive-filled', titleKey: 'ArchivedChats' },
  { tab: 'search', icon: 'search', activeIcon: 'search', titleKey: 'Search' },
  { tab: 'contacts', icon: 'user', activeIcon: 'user-filled', titleKey: 'Contacts' },
  { tab: 'settings', icon: 'settings', activeIcon: 'settings-filled', titleKey: 'Settings' },
];

const CONTENT_KEY_TO_TAB: Partial<Record<LeftColumnContent, MainTab>> = {
  [LeftColumnContent.ChatList]: 'chats',
  [LeftColumnContent.Contacts]: 'contacts',
  [LeftColumnContent.Archived]: 'archived',
  [LeftColumnContent.GlobalSearch]: 'search',
  [LeftColumnContent.Settings]: 'settings',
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
      case 'archived':
        closeForumPanel();
        closeCommunityPanel();
        openLeftColumnContent({ contentKey: LeftColumnContent.Archived });
        break;
      case 'contacts':
        openLeftColumnContent({ contentKey: LeftColumnContent.Contacts });
        break;
      case 'search':
        openLeftColumnContent({ contentKey: LeftColumnContent.GlobalSearch });
        break;
      case 'settings':
        openLeftColumnContent({ contentKey: LeftColumnContent.Settings });
        openSettingsScreen({ screen: SettingsScreens.Main });
        break;
    }
  });

  return { activeTab, handleTabSelect };
}
