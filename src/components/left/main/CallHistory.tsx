import { memo, useEffect, useMemo } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiMessage, ApiUser } from '../../../api/types';
import type { TabState } from '../../../global/types';
import { LoadMoreDirection } from '../../../types';

import { getMainUsername, getUserFullName } from '../../../global/helpers';
import { selectTabState } from '../../../global/selectors';
import { ARE_CALLS_SUPPORTED } from '../../../util/browser/windowEnvironment';
import buildClassName from '../../../util/buildClassName';
import { getSearchResultKey } from '../../../util/keys/searchResultKey';
import { formatClockDuration, formatDateTime, secondsToDate } from '../../../util/localization/dateFormat';
import stopEvent from '../../../util/stopEvent';
import renderText from '../../common/helpers/renderText';
import { getCallMessageKey } from '../../middle/message/helpers/messageActions';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import InfiniteScroll from '../../ui/InfiniteScroll';
import ListItem from '../../ui/ListItem';
import Loading from '../../ui/Loading';

import styles from './Calls.module.scss';

type OwnProps = {
  filter: string;
  isActive: boolean;
};

type StateProps = {
  history?: TabState['callHistory'];
  usersById: Record<string, ApiUser>;
  currentUserId?: string;
  isCallActive: boolean;
};

const AVATAR_SIZE = 48;

const CallHistory = ({ filter, isActive, history, usersById, currentUserId, isCallActive }:
OwnProps & StateProps) => {
  const { loadCallHistory, openChat, requestMasterAndRequestCall } = getActions();
  const lang = useLang();

  useEffect(() => {
    if (isActive && currentUserId) loadCallHistory({ shouldReload: true });
  }, [isActive, currentUserId, isCallActive]);

  const handleLoadMore = useLastCallback(({ direction }: { direction: LoadMoreDirection }) => {
    if (!isActive || history?.hasError || direction !== LoadMoreDirection.Backwards) return;
    loadCallHistory({});
  });

  const handleRetry = useLastCallback(() => {
    loadCallHistory({ shouldReload: true });
  });

  const messages = history?.messages;
  const filteredMessages = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return messages;

    return messages?.filter((message) => {
      const user = usersById[message.chatId];
      return user && `${getUserFullName(user)} ${getMainUsername(user) || ''}`.toLowerCase().includes(query);
    });
  }, [messages, filter, usersById]);

  function renderCall(message: ApiMessage) {
    const call = message.content.action;
    const user = usersById[message.chatId];
    if (call?.type !== 'phoneCall' || !user) return undefined;

    const isMissed = !message.isOutgoing && (call.reason === 'missed' || call.reason === 'busy');
    const date = formatDateTime(lang, secondsToDate(message.date), {
      date: 'short', time: 'short', includeYear: true,
    });
    const duration = call.duration ? formatClockDuration(call.duration) : undefined;

    return (
      <ListItem
        key={getSearchResultKey(message)}
        className={buildClassName(styles.historyRow, isMissed && styles.missedCall)}
        buttonClassName={styles.historyButton}
        onClick={() => openChat({ id: message.chatId, shouldReplaceHistory: true })}
        rightElement={(
          <Button
            round
            size="smaller"
            color="translucent"
            className={styles.callButton}
            iconName={call.isVideo ? 'video-outlined' : 'phone'}
            ariaLabel={lang(call.isVideo ? 'VideoCall' : 'CallBack')}
            disabled={!ARE_CALLS_SUPPORTED || user.type !== 'userTypeRegular' || user.isSelf}
            noFastClick
            shouldStopPropagation
            onMouseDown={stopEvent}
            onClick={() => requestMasterAndRequestCall({ userId: user.id, isVideo: call.isVideo })}
          />
        )}
      >
        <Avatar peer={user} size={AVATAR_SIZE} />
        <div className={styles.callDetails}>
          <span className={styles.callName} dir="auto">{renderText(getUserFullName(user) || '')}</span>
          <span className={styles.callMeta}>
            <Icon
              name="arrow-right"
              className={buildClassName(styles.direction, !message.isOutgoing && styles.incoming)}
            />
            <span className={styles.callType}>{lang(getCallMessageKey(call, message.isOutgoing))}</span>
          </span>
          <span className={styles.callDate}>
            {duration ? lang('CallMessageWithDuration', { time: date, duration }) : date}
          </span>
        </div>
      </ListItem>
    );
  }

  return (
    <InfiniteScroll
      className={buildClassName(styles.historyList, 'custom-scroll')}
      items={filteredMessages}
      onLoadMore={handleLoadMore}
      noScrollRestoreOnTop
    >
      {filteredMessages?.map(renderCall)}
      {history?.hasError && (
        <div className={styles.emptyState} role="status" key="error">
          <Icon name="phone" className={styles.emptyIcon} />
          <p className={styles.emptyDescription}>{lang('CallHistoryLoadError')}</p>
          <Button isText size="smaller" onClick={handleRetry}>{lang('Retry')}</Button>
        </div>
      )}
      {!history?.hasError && messages && !filteredMessages?.length && !history?.isLoading && (
        <div className={styles.emptyState} role="status" key="empty">
          <Icon name={filter.trim() ? 'search' : 'phone'} className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>{lang(filter.trim() ? 'CallHistoryNoResults' : 'CallHistoryEmpty')}</p>
          {!filter.trim() && <p className={styles.emptyDescription}>{lang('CallHistoryEmptyInfo')}</p>}
        </div>
      )}
      {(!history || history.isLoading) && <Loading key="loading" />}
    </InfiniteScroll>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => ({
    history: selectTabState(global).callHistory,
    usersById: global.users.byId,
    currentUserId: global.currentUserId,
    isCallActive: Boolean(global.phoneCall),
  }),
)(CallHistory));
