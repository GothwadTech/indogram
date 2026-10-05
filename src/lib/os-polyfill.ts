/**
 * Browser-safe OS polyfill for GramJS and client-side MTProto
 */

export const type = () => (typeof navigator !== 'undefined' ? (navigator.userAgent.includes('Mobile') ? 'Mobile Web' : 'Desktop Web') : 'Browser');
export const release = () => '1.0.0';
export const platform = () => 'browser';
export const arch = () => 'javascript';
export const cpus = () => [];
export const totalmem = () => 4 * 1024 * 1024 * 1024;
export const freemem = () => 2 * 1024 * 1024 * 1024;
export const homedir = () => '/';
export const tmpdir = () => '/tmp';
export const hostname = () => 'localhost';
export const endianness = () => 'LE';
export const networkInterfaces = () => ({});
export const userInfo = () => ({ username: 'user', uid: 1000, gid: 1000, shell: null, homedir: '/' });

const os = {
  type,
  release,
  platform,
  arch,
  cpus,
  totalmem,
  freemem,
  homedir,
  tmpdir,
  hostname,
  endianness,
  networkInterfaces,
  userInfo,
  default: null as any,
};
os.default = os;

export default os;
