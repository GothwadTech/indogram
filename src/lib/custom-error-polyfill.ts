/**
 * Browser-safe native polyfill for 'ts-custom-error'
 * Eliminates bundler circular prototype and __extends undefined errors.
 */

export class CustomError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const customErrorFactory = (fn: any, parent: any = Error) => parent;

export default CustomError;
