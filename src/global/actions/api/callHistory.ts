import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { callApi } from '../../../api/gramjs';
import { addActionHandler, getGlobal, setGlobal } from '../../index';
import { updateCallHistory, updateCallHistoryResults } from '../../reducers/calls';
import { selectTabState } from '../../selectors';

const CALL_HISTORY_SLICE = 50;

addActionHandler('loadCallHistory', async (global, actions, payload): Promise<void> => {
  const { shouldReload, tabId = getCurrentTabId() } = payload;
  const history = selectTabState(global, tabId).callHistory;
  const currentUserId = global.currentUserId;
  if (!currentUserId || history?.isLoading || (!shouldReload && history?.isFullyLoaded)) return;

  global = updateCallHistory(global, { isLoading: true, hasError: false }, tabId);
  setGlobal(global);

  const result = await callApi('fetchCallHistory', {
    offsetId: shouldReload ? undefined : history?.nextOffsetId,
    limit: CALL_HISTORY_SLICE,
  }).catch(() => undefined);

  global = getGlobal();
  if (global.currentUserId !== currentUserId || !global.byTabId[tabId]) return;

  if (!result) {
    global = updateCallHistory(global, { isLoading: false, hasError: true }, tabId);
    setGlobal(global);
    return;
  }

  global = updateCallHistoryResults(
    global, result.messages, result.totalCount, result.nextOffsetId, shouldReload, tabId,
  );
  setGlobal(global);
});
