// ART-15 state helpers: every key is `art15:*`, so other pipelines' entries are never touched.
// updateState is a read-modify-write of the whole file; another pipeline may write between our read and
// rename, so each write is verified and retried (same pattern as env_state.mjs).
import { getEntry, markDone, markFailed, markRunning, nowIso, setEntry, updateState } from './state.mjs';

export const HAIR_PREFIX = 'art15:';
export const key = (...parts) => `${HAIR_PREFIX}${parts.join(':')}`;

function verified(k, field, value, write) {
  for (let i = 0; i < 6; i++) {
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
