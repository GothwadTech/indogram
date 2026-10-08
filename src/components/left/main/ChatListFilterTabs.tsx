import { memo, useMemo } from '../../../lib/teact/teact';

import type { RegularLangKey } from '../../../types/language';
import type { TabWithProperties } from '../../ui/TabList';

import buildClassName from '../../../util/buildClassName';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import TabList from '../../ui/TabList';

import styles from './ChatListFilterTabs.module.scss';

export type ChatListFilter = 'all' | 'chats' | 'channels' | 'groups' | 'archived';

export const CHAT_LIST_FILTERS: readonly ChatListFilter[] = ['all', 'chats', 'channels', 'groups', 'archived'];

const FILTER_LANG_KEYS: Record<ChatListFilter, RegularLangKey> = {
  all: 'FilterAllChatsShort',
  chats: 'FilterChats',
  channels: 'FilterChannels',
  groups: 'FilterGroups',
  archived: 'FilterArchived',
};

type OwnProps = {
  activeFilter: ChatListFilter;
  onFilterChange: (filter: ChatListFilter) => void;
  className?: string;
};

const ChatListFilterTabs = ({
  activeFilter,
  onFilterChange,
  className,
}: OwnProps) => {
  const lang = useLang();

  const tabs: TabWithProperties[] = useMemo(() => CHAT_LIST_FILTERS.map((filter, index) => ({
    id: index,
    title: lang(FILTER_LANG_KEYS[filter]),
  })), [lang]);

  const activeTab = useMemo(() => Math.max(CHAT_LIST_FILTERS.indexOf(activeFilter), 0), [activeFilter]);

  const handleSwitchTab = useLastCallback((index: number) => {
    const filter = CHAT_LIST_FILTERS[index];
    if (!filter) return;
    onFilterChange(filter);
  });

  return (
    <div className={buildClassName(styles.root, className)}>
      <TabList
        tabs={tabs}
        activeTab={activeTab}
        withFadeMask
        tabClassName={styles.tab}
        onSwitchTab={handleSwitchTab}
      />
    </div>
  );
};

export default memo(ChatListFilterTabs);
