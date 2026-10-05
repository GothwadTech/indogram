import { Buffer } from 'buffer';
import utilPolyfill, { custom } from './lib/util-polyfill';

// Polyfill global environment immediately for Telegram MTProto and Cloudflare Pages
if (typeof window !== 'undefined') {
  (window as any).Buffer = Buffer;
  (window as any).global = window;
  (window as any).process = (window as any).process || { env: {}, browser: true, version: '' };
  (window as any).util = utilPolyfill;
}

if (typeof globalThis !== 'undefined') {
  (globalThis as any).Buffer = Buffer;
  (globalThis as any).global = globalThis;
  (globalThis as any).process = (globalThis as any).process || { env: {}, browser: true, version: '' };
  (globalThis as any).util = utilPolyfill;
}

export { Buffer, utilPolyfill, custom };
