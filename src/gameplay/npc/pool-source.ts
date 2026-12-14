/**
 * The character pool schema and the seeded pick (ART-06), re-exported from the pipeline's
 * runtime helper so the engine and the pipeline share one implementation (the pipeline
 * validates every manifest it writes with the same code). One import point: if the helper
 * ever moves into `src`, only this file changes.
 */
export {
  POOL_FORMAT,
  POOL_VERSION,
  groupSeed,
  hashString,
  pickActor,
  pickGroup,
  reservedHeads,
  rng32,
  validatePoolManifest,
  type GroupPick,
  type PoolColorway,
  type PoolEntry,
  type PoolHead,
  type PoolManifest,
} from '../../../assets-src/pipelines/runtime/pool-pick';
