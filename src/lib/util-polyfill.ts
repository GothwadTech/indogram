/**
 * Browser polyfill for Node's 'util' and 'process' modules to prevent Vite browser compatibility warnings
 * and support packages like GramJS/telegram and websocket in client-side SPA.
 */

const customSymbol = Symbol.for('nodejs.util.inspect.custom');

export const custom = customSymbol;

export const inspect = Object.assign(
  function inspect(obj: any, options?: any) {
    if (obj === null) return 'null';
    if (obj === undefined) return 'undefined';
    if (typeof obj === 'string') return `"${obj}"`;
    if (typeof obj === 'number' || typeof obj === 'boolean' || typeof obj === 'bigint') return String(obj);
    if (typeof obj === 'symbol') return obj.toString();
    if (typeof obj === 'function') return `[Function: ${obj.name || 'anonymous'}]`;
    try {
      return JSON.stringify(obj, null, 2);
    } catch {
      return String(obj);
    }
  },
  {
    custom: customSymbol,
    defaultOptions: {},
  }
);

export const promisify = (fn: Function) => (...args: any[]) =>
  new Promise((resolve, reject) => {
    fn(...args, (err: any, res: any) => (err ? reject(err) : resolve(res)));
  });

export const types = {
  isAsyncFunction: (fn: any) => typeof fn === 'function' && fn.constructor?.name === 'AsyncFunction',
  isPromise: (p: any) => p && typeof p.then === 'function',
};

export const format = (...args: any[]) => args.join(' ');

export const inherits = (ctor: any, superCtor: any) => {
  if (superCtor) {
    ctor.super_ = superCtor;
    Object.setPrototypeOf(ctor.prototype, superCtor.prototype);
  }
};

export const isObject = (arg: any) => typeof arg === 'object' && arg !== null;
export const isString = (arg: any) => typeof arg === 'string';
export const isNumber = (arg: any) => typeof arg === 'number';
export const isBoolean = (arg: any) => typeof arg === 'boolean';
export const isUndefined = (arg: any) => arg === undefined;
export const isNull = (arg: any) => arg === null;
export const isFunction = (arg: any) => typeof arg === 'function';

const utilPolyfill = {
  inspect,
  custom: customSymbol,
  promisify,
  types,
  format,
  inherits,
  isObject,
  isString,
  isNumber,
  isBoolean,
  isUndefined,
  isNull,
  isFunction,
};

// Polyfill global environment for browser
if (typeof globalThis !== 'undefined') {
  const g = globalThis as any;
  if (!g.util) g.util = utilPolyfill;
  if (!g.process) g.process = { env: {}, browser: true, version: '' };
  if (!g.global) g.global = globalThis;
}

export default utilPolyfill;
