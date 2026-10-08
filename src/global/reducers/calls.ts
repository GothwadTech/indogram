import type { ApiGroupCall, ApiMessage } from '../../api/types';
import type { GroupCallParticipant } from '../../lib/vibecalls';
import type { GlobalState, TabArgs, TabState } from '../types';

import { getCurrentTabId } from '../../util/establishMultitabRole';
import { omit } from '../../util/iteratees';
import { getSearchResultKey } from '../../util/keys/searchResultKey';
import { selectChat, selectTabState } from '../selectors';
import { selectGroupCall } from '../selectors/calls';
import { updateChatFullInfo } from './chats';
import { updateTabState } from './tabs';

export function updateGroupCall<T extends GlobalState>(
  global: T,
  groupCallId: string,
  groupCallUpdate: Partial<ApiGroupCall>,
  addToParticipantCount?: number,
  resetParticipantCount?: number,
): T {
  const unfiltered = Object.values({
    ...global.groupCalls.byId[groupCallId]?.participants,
    ...groupCallUpdate.participants,
  });
  const filtered = unfiltered.filter(({ isLeft }) => !isLeft);
  const participants = filtered.reduce((acc: Record<string, GroupCallParticipant>, el) => {
    acc[el.id] = el;
    return acc;
  }, {});

  return {
    ...global,
    groupCalls: {
      ...global.groupCalls,
      byId: {
        ...global.groupCalls.byId,
        [groupCallId]: {
          ...global.groupCalls.byId[groupCallId],
          ...omit(groupCallUpdate, ['participantsCount']),
          ...(addToParticipantCount && {
            participantsCount: global.groupCalls.byId[groupCallId].participantsCount + addToParticipantCount,
          }),
          ...(resetParticipantCount !== undefined && {
            participantsCount: resetParticipantCount,
          }),
          participants,
        },
      },
    },
  };
}

export function removeGroupCall<T extends GlobalState>(
  global: T,
  groupCallId: string,
): T {
  const groupCall = selectGroupCall(global, groupCallId);
  if (groupCall && groupCall.chatId) {
    const chat = selectChat(global, groupCall.chatId);
    if (chat) {
      global = updateChatFullInfo(global, groupCall.chatId, {
        groupCallId: undefined,
      });
    }
  }

  return {
    ...global,
    groupCalls: {
      ...global.groupCalls,
      byId: {
        ...omit(global.groupCalls.byId, [groupCallId.toString()]),
      },
    },
  };
}

export function updateActiveGroupCall<T extends GlobalState>(
  global: T,
  groupCallUpdate: Partial<ApiGroupCall>,
  resetParticipantCount?: number,
): T {
  if (!global.groupCalls.activeGroupCallId) {
    return global;
  }

  return updateGroupCall(global,
    global.groupCalls.activeGroupCallId,
    groupCallUpdate,
    undefined,
    resetParticipantCount);
}

export function updateGroupCallParticipant<T extends GlobalState>(
  global: T,
  groupCallId: string,
  userId: string,
  participantUpdate: Partial<GroupCallParticipant>,
  noUpdateCount = false,
): T {
  const groupCall = selectGroupCall(global, groupCallId);
  if (!groupCall) {
    return global;
  }

  return updateGroupCall(global, groupCallId, {
    participants: {
      ...groupCall.participants,
      [userId]: {
        ...groupCall.participants[userId],
        ...participantUpdate,
      },
    },
  }, participantUpdate.isLeft
    ? (noUpdateCount ? 0 : -1)
    : (groupCall.participants[userId] || noUpdateCount ? 0 : 1));
}

export function updateCallHistory<T extends GlobalState>(
  global: T,
  update: Partial<NonNullable<TabState['callHistory']>>,
  ...[tabId = getCurrentTabId()]: TabArgs<T>
): T {
  return updateTabState(global, {
    callHistory: {
      ...selectTabState(global, tabId).callHistory,
      ...update,
    },
  }, tabId);
}

export function updateCallHistoryResults<T extends GlobalState>(
  global: T,
  newMessages: ApiMessage[],
  totalCount: number,
  nextOffsetId: number | undefined,
  shouldReload: boolean | undefined,
  ...[tabId = getCurrentTabId()]: TabArgs<T>
): T {
  const history = selectTabState(global, tabId).callHistory;
  const previousMessages = !shouldReload ? history?.messages || [] : [];
  const messagesByKey = new Map(previousMessages.map((message) => [getSearchResultKey(message), message]));
  newMessages.forEach((message) => messagesByKey.set(getSearchResultKey(message), message));
  const messages = Array.from(messagesByKey.values()).sort((a, b) => b.date - a.date || b.id - a.id);

  return updateCallHistory(global, {
    messages,
    nextOffsetId,
    isLoading: false,
    hasError: false,
    isFullyLoaded: !nextOffsetId || messages.length >= totalCount
      || (!shouldReload && nextOffsetId === history?.nextOffsetId),
  }, tabId);
}
