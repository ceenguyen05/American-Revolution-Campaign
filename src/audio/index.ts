/** Audio entry point (lazy chunk): the backend, the placeholder library, music and mission wiring. */
export { createMissionAudio, missionSoundIds } from './mission-audio';
export type { AudioProbe, MissionAudio, MissionAudioOptions } from './mission-audio';
export { createAudioHost, audioEnabled } from './host';
export type { AudioHost, AudioHostOptions } from './host';
export { AudioBackend, BUS_IDS } from './backend';
export type { BusId, ListenerPose, PlayRecord } from './backend';
export { SOUND_IDS, getRecipe } from './sounds';
export { CUE_IDS } from './music/types';
export type {
  CueId,
  MomentDetail,
  MomentKind,
  MusicPlayOptions,
  MusicPort,
  MusicProbe,
  MusicResult,
} from './music/types';
