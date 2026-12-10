// ART-12 state helpers: every key is `art12:*` (ART-07's run.mjs keys and ART-11's `env:*` keys are never touched).
// Same read-modify-write verification as env_state.mjs: the state file is shared, so each write is checked and retried.
import { getEntry, markDone, markFailed, markRunning, nowIso, setEntry, updateState } from './state.mjs';

export const PREFIX = 'art12:';
export const key = (...parts) => `${PREFIX}${parts.join(':')}`;

function verified(k, field, value, write) {
  for (let i = 0; i < 8; i++) {
    write();
    const e = getEntry(k);
    if (e && e[field] === value) return;
  }
  throw new Error(`state write for ${k} did not stick`);
}

export function begin(k, hash) {
  verified(k, 'inputsHash', hash, () => markRunning(k, hash));
}
export function done(k, hash, extra) {
  verified(k, 'status', 'done', () => markDone(k, hash, extra));
}
export function fail(k, err) {
  verified(k, 'status', 'failed', () => markFailed(k, err));
}
export { getEntry, nowIso, setEntry, updateState };
