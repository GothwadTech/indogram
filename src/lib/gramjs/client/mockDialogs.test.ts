import { describe, expect, it } from 'vitest';
import { Api as GramJs } from '../../../lib/gramjs';

import type { MockTypes } from './mockUtils/MockTypes';

import demoJson from './__mocks__/demo.json';

import MockClient from './MockClient';

// The Archived tab and the chat folders both read `messages.GetDialogs` with a `folderId`,
// so the mocked client has to answer those requests from the demo scenario.
const buildRequest = (folderId?: number) => new GramJs.messages.GetDialogs({
  offsetId: 0,
  offsetDate: 0,
  offsetPeer: new GramJs.InputPeerEmpty(),
  limit: 100,
  hash: 0n,
  ...(folderId !== undefined ? { folderId } : undefined),
});

describe('mocked messages.GetDialogs', () => {
  it('answers with active, archived and folder-filtered dialogs', async () => {
    const client = new MockClient();
    // `start()` would also fetch the document binaries, which the dialog requests do not need
    client.mockData = demoJson as unknown as MockTypes;

    const active = await client.invoke(buildRequest());
    expect(active.dialogs.length).toBeGreaterThan(0);
    expect(active.messages.length).toBeGreaterThan(0);
    expect(active.users.length).toBeGreaterThan(0);

    // `ARCHIVED_FOLDER_ID` is 1
    const archived = await client.invoke(buildRequest(1));
    expect(archived.dialogs.length).toBeGreaterThan(0);

    // The demo scenario ships one user folder, `Work`, with id 2
    const work = await client.invoke(buildRequest(2));
    expect(work.dialogs.length).toBeGreaterThan(0);
    expect(work.dialogs.length).toBeLessThan(active.dialogs.length);

    // An unknown folder must not throw
    const unknown = await client.invoke(buildRequest(99));
    expect(unknown.dialogs).toHaveLength(0);
  });
});
