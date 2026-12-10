// ART-11 state helpers: every key is `env:*`, so ART-07's run.mjs entries are never touched.
// updateState is a read-modify-write of the whole file; another pipeline may write between our read and
// rename, so each write is verified and retried (the file is the only shared state).
import { getEntry, markDone, markFailed, markRunning, nowIso, setEntry, updateState } from './state.mjs';

export const ENV_PREFIX = 'env:';
export const key = (...parts) => `${ENV_PREFIX}${parts.join(':')}`;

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
