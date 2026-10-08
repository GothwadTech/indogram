import { memo, useCallback, useEffect, useMemo } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiUser, ApiUserStatus } from '../../../api/types';
import { StoryViewerOrigin } from '../../../types';

import { sortUserIds } from '../../../global/helpers';
import { filterPeersByQuery } from '../../../global/helpers/peers';
import { ARE_CALLS_SUPPORTED } from '../../../util/browser/windowEnvironment';
import stopEvent from '../../../util/stopEvent';

import useAppLayout from '../../../hooks/useAppLayout';
import useInfiniteScroll from '../../../hooks/useInfiniteScroll';
import useLang from '../../../hooks/useLang';

import PrivateChatInfo from '../../common/PrivateChatInfo';
import Button from '../../ui/Button';
import FloatingActionButton from '../../ui/FloatingActionButton';
import InfiniteScroll from '../../ui/InfiniteScroll';
import ListItem from '../../ui/ListItem';
import Loading from '../../ui/Loading';

import styles from './Calls.module.scss';

export type OwnProps = {
  filter: string;
  isActive: boolean;
  withCallButtons?: boolean;
};

type StateProps = {
  usersById: Record<string, ApiUser>;
  userStatusesById: Record<string, ApiUserStatus>;
  contactIds?: string[];
  currentUserId?: string;
};

const ContactList = ({
  isActive,
  filter,
  usersById,
  userStatusesById,
  contactIds,
  currentUserId,
  withCallButtons,
}: OwnProps & StateProps) => {
  const {
    openChat,
    loadContactList,
    openNewContactDialog,
    requestMasterAndRequestCall,
  } = getActions();

  const lang = useLang();
  const { isMobile } = useAppLayout();

  useEffect(() => {
    if (isActive && currentUserId) loadContactList();
  }, [isActive, currentUserId]);

  const handleClick = useCallback((id: string) => {
    openChat({ id, shouldReplaceHistory: true });
  }, [openChat]);

  const listIds = useMemo(() => {
    if (!contactIds) {
      return undefined;
    }

    const filteredIds = filterPeersByQuery({ ids: contactIds, query: filter, type: 'user' });

    return sortUserIds(filteredIds, usersById, userStatusesById);
  }, [contactIds, filter, usersById, userStatusesById]);

  const [viewportIds, getMore] = useInfiniteScroll(undefined, listIds, Boolean(filter));

  return (
    <InfiniteScroll items={viewportIds} onLoadMore={getMore} className="chat-list custom-scroll">
      {viewportIds?.length ? (
        viewportIds.map((id) => (
          <ListItem
            key={id}
            className="chat-item-clickable contact-list-item"
            onClick={() => handleClick(id)}
            rightElement={withCallButtons && usersById[id]?.type === 'userTypeRegular' && !usersById[id]?.isSelf ? (
              <div className={styles.contactActions}>
                <Button
                  round
                  size="smaller"
                  color="translucent"
                  className={styles.callButton}
                  iconName="phone"
                  ariaLabel={lang('Call')}
                  disabled={!ARE_CALLS_SUPPORTED}
                  noFastClick
                  shouldStopPropagation
                  onMouseDown={stopEvent}
                  onClick={() => requestMasterAndRequestCall({ userId: id })}
                />
                <Button
                  round
                  size="smaller"
                  color="translucent"
                  className={styles.callButton}
                  iconName="video-outlined"
                  ariaLabel={lang('VideoCall')}
                  disabled={!ARE_CALLS_SUPPORTED}
                  noFastClick
                  shouldStopPropagation
                  onMouseDown={stopEvent}
                  onClick={() => requestMasterAndRequestCall({ userId: id, isVideo: true })}
                />
              </div>
            ) : undefined}
          >
            <PrivateChatInfo
              userId={id}
              forceShowSelf
              avatarSize="large"
              withStory
              storyViewerOrigin={StoryViewerOrigin.ChatList}
              ripple={!isMobile}
            />
          </ListItem>
        ))
      ) : viewportIds && !viewportIds.length ? (
        <p className="no-results" key="no-results" dir="auto">
          {lang('NoContactsFound')}
        </p>
      ) : (
        <Loading key="loading" />
      )}
      <FloatingActionButton
        key="create-new-contact"
        isShown
        onClick={openNewContactDialog}
        ariaLabel={lang('CreateNewContact')}
        iconName="add-user-filled"
      />
    </InfiniteScroll>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const { userIds: contactIds } = global.contactList || {};
    const { byId: usersById, statusesById: userStatusesById } = global.users;

    return {
      usersById,
      userStatusesById,
      contactIds,
      currentUserId: global.currentUserId,
    };
  },
)(ContactList));
