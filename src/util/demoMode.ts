import { IS_TAURI } from './browser/globalEnvironment';

// Demo mode renders the app against a fully mocked client, so the interface can be
// explored without a Telegram account. The flag lives in `localStorage` because it has
// to survive the reload that bootstraps the mocked client.
const DEMO_MODE_STORAGE_KEY = 'tt-demo-mode';

export const DEMO_MOCKS_SCENARIO = 'demo';

export function isDemoMode() {
  // The desktop app has its own navigation and no way to reload the client, so demo mode stays web-only
  if (IS_TAURI) return false;

  try {
    return localStorage.getItem(DEMO_MODE_STORAGE_KEY) === '1';
  } catch {
    // Storage can be unavailable (e.g. private mode), then demo mode stays off
    return false;
  }
}

export function setDemoMode(isEnabled: boolean) {
  if (IS_TAURI) return;

  try {
    if (isEnabled) {
      localStorage.setItem(DEMO_MODE_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    }
  } catch {
    // Nothing to do: the app just keeps working without the demo flag
  }
}
