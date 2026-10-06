import { describe, expect, it } from 'vitest';

import type { MockTypes } from './mockUtils/MockTypes';

import { buildAppConfig } from '../../../api/gramjs/apiBuilders/appConfig';
import demoJson from './__mocks__/demo.json';
import createMockedChannel from './mockUtils/createMockedChannel';
import createMockedChat from './mockUtils/createMockedChat';
import createMockedDialog from './mockUtils/createMockedDialog';
import createMockedDialogFilter from './mockUtils/createMockedDialogFilter';
import createMockedJSON from './mockUtils/createMockedJSON';
import createMockedMessage from './mockUtils/createMockedMessage';
import createMockedUser from './mockUtils/createMockedUser';

// The demo scenario is shipped to users, so it is validated as a whole: every id has to resolve
// through the mock builders, otherwise the mocked client throws and the app spins forever.
const mockData = demoJson as unknown as MockTypes;

describe('demo mock scenario', () => {
  it('has the expected shape', () => {
    expect(mockData.users.length).toBeGreaterThan(0);
    expect(mockData.dialogs.active.length).toBeGreaterThan(0);
    expect(mockData.appConfig).toBeTruthy();
    expect(mockData.documents.length).toBeGreaterThan(0);
  });

  it('builds every user, chat and channel', () => {
    for (const { id } of mockData.users) {
      const user = createMockedUser(id, mockData);
      expect(user.id).toBe(BigInt(id));
      expect(user.firstName).toBeTruthy();
    }

    for (const { id } of mockData.chats) {
      expect(createMockedChat(id, mockData).title).toBeTruthy();
    }

    for (const { id } of mockData.channels) {
      expect(createMockedChannel(id, mockData).title).toBeTruthy();
    }
  });

  it('has both active and archived dialogs, and no folder collides with the archive folder', () => {
    expect(mockData.dialogs.archived.length).toBeGreaterThan(0);

    for (const { id } of mockData.dialogFilters) {
      // Folder id 1 is reserved by Telegram for the Archive folder
      expect(id).toBeGreaterThan(1);
    }
  });

  it('builds every dialog and resolves its peer', () => {
    const peerIds = [
      ...mockData.users.map(({ id }) => id),
      ...mockData.chats.map(({ id }) => id),
      ...mockData.channels.map(({ id }) => id),
    ];

    for (const { id } of [...mockData.dialogs.active, ...mockData.dialogs.archived]) {
      expect(peerIds).toContain(id);
      const dialog = createMockedDialog(id, mockData);
      expect(dialog.peer).toBeTruthy();
      expect(dialog.topMessage).toBeGreaterThan(0);
    }
  });

  it('builds every message and keeps senders consistent', () => {
    const dialogIds = [...mockData.dialogs.active, ...mockData.dialogs.archived].map(({ id }) => id);
    const userIds = mockData.users.map(({ id }) => id);
    let messageCount = 0;

    for (const peerId of dialogIds) {
      const mockMessages = mockData.messages[peerId];
      expect(mockMessages, `messages for dialog ${peerId}`).toBeTruthy();

      for (const { id } of mockMessages) {
        const message = createMockedMessage(peerId, id, mockData);
        messageCount++;

        if (message.out) {
          expect(message.fromId, `outgoing message ${peerId}/${id} must not have a sender peer`).toBeUndefined();
        } else if (message.fromId?.className === 'PeerUser') {
          expect(userIds, `sender of ${peerId}/${id}`).toContain(String(message.fromId.userId));
        }
      }
    }

    expect(messageCount).toBeGreaterThan(20);
  });

  it('builds every dialog filter', () => {
    for (const { id } of mockData.dialogFilters || []) {
      expect(createMockedDialogFilter(id, mockData).title).toBeTruthy();
    }
  });

  it('provides an app config with the limits the app reads on boot', () => {
    const config = mockData.appConfig as Record<string, unknown>;

    expect(config.reactions_uniq_max).toBeTypeOf('number');
    expect(config.message_length_limit_default).toBeTypeOf('number');
    expect(config.dialog_filters_limit_default).toBeTypeOf('number');
    expect(config.upload_max_fileparts_default).toBeTypeOf('number');
    expect(config.autologin_domains).toBeInstanceOf(Array);
  });

  it('survives the real app config builder', () => {
    // `loadAppConfig` silently no-ops when the builder throws, so the mock has to pass it
    const built = buildAppConfig(createMockedJSON(mockData.appConfig), 0);

    expect(built.limits.uploadMaxFileparts).toBeTruthy();
    expect(built.limits.dialogFilters).toBeTruthy();
    expect(built.limits.maxReactions).toBeTruthy();
    expect(built.limits.messageLength).toBeTruthy();
    expect(built.maxUniqueReactions).toBeTypeOf('number');
    expect(Array.isArray(built.autologinDomains)).toBe(true);
  });

  it('only references reaction documents that exist', () => {
    for (const reaction of mockData.availableReactions) {
      for (const documentId of [reaction.staticIconId, reaction.animationId, reaction.effectId]) {
        expect(mockData.documents.some(({ id }) => id === documentId)).toBe(true);
      }
    }
  });
});
