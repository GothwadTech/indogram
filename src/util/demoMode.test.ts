import { describe, expect, it } from 'vitest';

import { DEMO_MOCKS_SCENARIO, isDemoMode, setDemoMode } from './demoMode';

describe('demo mode flag', () => {
  it('is off by default', () => {
    localStorage.clear();
    expect(isDemoMode()).toBe(false);
  });

  it('turns on and off through localStorage', () => {
    setDemoMode(true);
    expect(localStorage.getItem('tt-demo-mode')).toBe('1');
    expect(isDemoMode()).toBe(true);

    setDemoMode(false);
    expect(localStorage.getItem('tt-demo-mode')).toBeNull();
    expect(isDemoMode()).toBe(false);
  });

  it('points at the shipped demo scenario', () => {
    expect(DEMO_MOCKS_SCENARIO).toBe('demo');
  });
});
