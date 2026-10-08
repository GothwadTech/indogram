import {
  memo, useEffect, useMemo, useState,
} from '../../../lib/teact/teact';
import { getActions, getPromiseActions, withGlobal } from '../../../global';

import type { ApiMessage, ApiPeer } from '../../../api/types';
import type { GlobalState } from '../../../global/types';
import { StoryViewerOrigin } from '../../../types';

import { requestMeasure } from '../../../lib/fasterdom/fasterdom';
import { getMainUsername } from '../../../global/helpers';
import { isChatChannel } from '../../../global/helpers/chats';
import { getPeerTitle } from '../../../global/helpers/peers';
import buildClassName from '../../../util/buildClassName';
import { getSearchResultKey } from '../../../util/keys/searchResultKey';
import { formatDateTime, secondsToDate } from '../../../util/localization/dateFormat';
import { renderMessageSummary } from '../../common/helpers/renderMessageText';
import renderText from '../../common/helpers/renderText';

import useFlag from '../../../hooks/useFlag';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import Loading from '../../ui/Loading';
import SearchInput from '../../ui/SearchInput';

import styles from './Stories.module.scss';

export type OwnProps = {
  isActive: boolean;
  onReset: () => void;
};

type StateProps = {
  currentUserId?: string;
  stories: GlobalState['stories'];
  usersById: GlobalState['users']['byId'];
  chatsById: GlobalState['chats']['byId'];
  chatListIds: GlobalState['chats']['listIds'];
  messagesByChatId: GlobalState['messages']['byChatId'];
};

const STORY_TABS = ['stories', 'posts'] as const;
type StoriesTab = typeof STORY_TABS[number];

const AVATAR_SIZE = 48;
const POST_PREVIEW_LIMIT = 50;

const Stories = ({
  isActive, onReset, currentUserId, stories, usersById, chatsById, chatListIds, messagesByChatId,
}: OwnProps & StateProps) => {
  const { openStoryViewer, openChatWithInfo, focusMessage } = getActions();
  const lang = useLang();
  const [activeTab, setActiveTab] = useState<StoriesTab>('stories');
  const [query, setQuery] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, markIsLoading, unmarkIsLoading] = useFlag(true);
  const isStoriesTab = activeTab === 'stories';
  const currentUser = currentUserId ? usersById[currentUserId] : undefined;
  const normalizedQuery = query.trim().toLowerCase();

  useHistoryBack({ isActive, onBack: onReset });

  useEffect(() => {
    if (!isActive || !isStoriesTab || !currentUserId) return undefined;

    let isCanceled = false;
    markIsLoading();
    void getPromiseActions().loadAllStories().finally(() => {
      if (!isCanceled) unmarkIsLoading();
    });

    return () => {
      isCanceled = true;
    };
  }, [isActive, isStoriesTab, currentUserId, reloadKey]);

  const handleSwitchTab = useLastCallback((tab: StoriesTab) => {
    setActiveTab(tab);
    setQuery('');
  });

  const handleKeyDown = useLastCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();

    const tab = key === 'Home' ? 'stories' : key === 'End' ? 'posts' : isStoriesTab ? 'posts' : 'stories';
    handleSwitchTab(tab);
    requestMeasure(() => document.getElementById(`stories-tab-${tab}`)?.focus({ preventScroll: true }));
  });

  const handleResetSearch = useLastCallback(() => setQuery(''));
  const handleRetry = useLastCallback(() => setReloadKey((key) => key + 1));

  const handleMyStories = useLastCallback(() => {
    if (!currentUserId) return;
    if (stories.byPeerId[currentUserId]?.orderedIds.length) {
      openStoryViewer({ peerId: currentUserId, origin: StoryViewerOrigin.StoriesTab });
    } else {
      openChatWithInfo({ id: currentUserId, shouldReplaceHistory: true, profileTab: 'stories' });
    }
  });

  const storyPeers = useMemo(() => {
    return stories.orderedPeerIds.active
      .filter((id) => id !== currentUserId && stories.byPeerId[id]?.orderedIds.length)
      .map((id) => usersById[id] || chatsById[id])
      .filter(Boolean)
      .filter((peer) => !normalizedQuery || `${getPeerTitle(lang, peer)} ${getMainUsername(peer) || ''}`
        .toLowerCase().includes(normalizedQuery));
  }, [stories, usersById, chatsById, currentUserId, normalizedQuery, lang]);

  const posts = useMemo(() => {
    const channelIds = new Set([...(chatListIds.active || []), ...(chatListIds.archived || [])]);
    return Array.from(channelIds)
      .filter((id) => chatsById[id] && isChatChannel(chatsById[id]))
      .flatMap((id) => Object.values(messagesByChatId[id]?.byId || {}))
      .filter((message) => !message.content.action && !message.isDeleting && !message.isScheduled)
      .filter((message) => !normalizedQuery
        || `${chatsById[message.chatId].title} ${message.content.text?.text || ''}`
          .toLowerCase().includes(normalizedQuery))
      .sort((a, b) => b.date - a.date || b.id - a.id)
      .slice(0, POST_PREVIEW_LIMIT);
  }, [chatListIds, chatsById, messagesByChatId, normalizedQuery]);

  function renderStory(peer: ApiPeer) {
    const updatedAt = stories.byPeerId[peer.id]?.lastUpdatedAt;
    return (
      <button
        type="button"
        className={styles.storyRow}
        key={peer.id}
        onClick={() => openStoryViewer({ peerId: peer.id, origin: StoryViewerOrigin.StoriesTab })}
      >
        <Avatar
          peer={peer}
          size={AVATAR_SIZE}
          withStory
          storyViewerOrigin={StoryViewerOrigin.StoriesTab}
          storyViewerMode="disabled"
        />
        <span className={styles.peerInfo}>
          <span className={buildClassName(styles.peerName, peer.hasUnreadStories && styles.unread)} dir="auto">
            {renderText(getPeerTitle(lang, peer))}
          </span>
          {Boolean(updatedAt) && (
            <span className={styles.subtitle}>
              {formatDateTime(lang, secondsToDate(updatedAt), { date: 'short', time: 'short' })}
            </span>
          )}
        </span>
        <Icon name="next" className={styles.chevron} />
      </button>
    );
  }

  function renderPost(message: ApiMessage) {
    const chat = chatsById[message.chatId];
    return (
      <button
        key={getSearchResultKey(message)}
        type="button"
        className={styles.postCard}
        onClick={() => focusMessage({ chatId: chat.id, messageId: message.id, shouldReplaceHistory: true })}
      >
        <span className={styles.postHeader}>
          <Avatar peer={chat} size={AVATAR_SIZE} />
          <span className={styles.peerInfo}>
            <span className={styles.peerName} dir="auto">{renderText(chat.title)}</span>
            <span className={styles.subtitle}>
              {formatDateTime(lang, secondsToDate(message.date), { date: 'short', time: 'short' })}
            </span>
          </span>
          <Icon name="channel" className={styles.chevron} />
        </span>
        <span className={styles.postText} dir="auto">{renderMessageSummary(lang, message)}</span>
        <span className={styles.postLink}>
          {lang('ViewPost')}
          <Icon name="arrow-right" />
        </span>
      </button>
    );
  }

  const placeholder = lang(isStoriesTab ? 'SearchStories' : 'SearchPosts');
  const hasStoryError = !isLoading && stories.hasNext;

  return (
    <div className={styles.root} dir={lang.isRtl ? 'rtl' : undefined}>
      <div className={buildClassName('left-header', styles.header)}>
        <h3 className={styles.heading}>{lang('Stories')}</h3>
        <Icon name="camera" className={styles.headerIcon} />
      </div>
      <div className={styles.controls}>
        <label htmlFor="stories-search" className="visually-hidden">{placeholder}</label>
        <SearchInput
          inputId="stories-search"
          className={styles.searchInput}
          placeholder={placeholder}
          value={query}
          onChange={setQuery}
          onReset={handleResetSearch}
        />
        <div className={styles.tabs} role="tablist" aria-label={lang('Stories')}>
          {STORY_TABS.map((tab) => (
            <button
              id={`stories-tab-${tab}`}
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              aria-controls="stories-panel"
              tabIndex={activeTab === tab ? 0 : -1}
              className={buildClassName(styles.tab, activeTab === tab && styles.activeTab)}
              onClick={() => handleSwitchTab(tab)}
              onKeyDown={handleKeyDown}
            >
              {lang(tab === 'stories' ? 'Stories' : 'SearchTabPublicPosts')}
            </button>
          ))}
        </div>
      </div>
      <div
        id="stories-panel"
        key={activeTab}
        role="tabpanel"
        aria-labelledby={`stories-tab-${activeTab}`}
        className={buildClassName(styles.content, 'custom-scroll', isStoriesTab && 'chat-list')}
      >
        {isStoriesTab ? (
          <>
            {currentUser && !normalizedQuery && (
              <button type="button" className={styles.storyRow} onClick={handleMyStories}>
                <Avatar peer={currentUser} size={AVATAR_SIZE} />
                <span className={styles.peerInfo}>
                  <span className={styles.peerName}>{lang('StoryRibbonMyStory')}</span>
                  <span className={styles.subtitle}>{lang('StoriesMyProfile')}</span>
                </span>
                <Icon name="next" className={styles.chevron} />
              </button>
            )}
            <h4 className={styles.sectionTitle}>{lang('StoriesRecentUpdates')}</h4>
            {storyPeers.map(renderStory)}
            {isLoading && <Loading className={styles.loading} />}
            {hasStoryError && (
              <div className={styles.emptyState} role="status">
                <p className={styles.emptyDescription}>{lang('StoriesLoadError')}</p>
                <Button isText size="smaller" onClick={handleRetry}>{lang('Retry')}</Button>
              </div>
            )}
            {!isLoading && !hasStoryError && !storyPeers.length && (
              <div className={styles.emptyState} role="status">
                <Icon name={normalizedQuery ? 'search' : 'camera'} className={styles.emptyIcon} />
                <p className={styles.emptyTitle}>{lang(normalizedQuery ? 'StoriesNoResults' : 'StoriesEmpty')}</p>
                {!normalizedQuery && <p className={styles.emptyDescription}>{lang('StoriesEmptyInfo')}</p>}
              </div>
            )}
          </>
        ) : (
          <>
            <h4 className={styles.sectionTitle}>{lang('PostsRecentUpdates')}</h4>
            <p className={styles.postsDescription}>{lang('PostsChannelInfo')}</p>
            {posts.map(renderPost)}
            {!posts.length && (
              <div className={styles.emptyState} role="status">
                <Icon name={normalizedQuery ? 'search' : 'media'} className={styles.emptyIcon} />
                <p className={styles.emptyTitle}>{lang(normalizedQuery ? 'PostsNoResults' : 'PostsEmpty')}</p>
                {!normalizedQuery && <p className={styles.emptyDescription}>{lang('PostsEmptyInfo')}</p>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    currentUserId: global.currentUserId,
    stories: global.stories,
    usersById: global.users.byId,
    chatsById: global.chats.byId,
    chatListIds: global.chats.listIds,
    messagesByChatId: global.messages.byChatId,
  }),
)(Stories));
