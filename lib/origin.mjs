import {ok} from './core.mjs';

export function signInOrigin(value) {
  const origin = value?.trim() || 'https://cartcircle-n5cs.vercel.app';
  ok(/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin), 'Check APP_ORIGIN', 503);
  return new URL(origin).origin;
}
