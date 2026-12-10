import { MAIN_ROLE, type MissionDef } from '../../../src/missions/schema';
import { sampleMission } from './sample-mission';

/**
 * The sample mission plus a second stage, a role segment and the ADR 0012 additions, for
 * the runtime tests. Not shipped, not historical content.
 */
export function stagedMission(): MissionDef {
  const m = sampleMission();
  m.stages = [
    {
      id: 'lexington',
      map: {
        pack: 'sample-2',
        terrain: 'sample-terrain-2',
        sizeMeters: [1000, 900],
        spawn: { position: { x: 0, y: 0, z: 0 } },
        zones: [{ id: 'z-green', shape: 'circle', center: { x: 10, y: 0, z: 10 }, radius: 30 }],
        markers: [{ id: 'm-green', label: 'The Green', at: 'z-green' }],
        paths: [],
      },
      card: {
        date: { start: '1775-04-19', label: 'April 19, 1775' },
        place: { name: 'Lexington', region: 'Massachusetts Bay' },
      },
      environment: { startHour: 0.5 },
    },
  ];
  m.segments = [
    {
      id: 'seg-scout',
      role: {
        title: 'A scout',
        sex: 'male',
        side: 'patriot',
        outfit: 'civilian-1775',
        loadout: ['musket'],
      },
      card: {
        date: { start: '1775-04-19', label: 'April 19, 1775' },
        place: { name: 'Lexington', region: 'Massachusetts Bay' },
      },
      spawn: { position: { x: 20, y: 0, z: 20 }, headingDeg: 90 },
    },
  ];
  m.actors.push({
    id: 'neighbour',
    name: 'A neighbour',
    character: 'civilian-m-01',
    side: 'patriot',
    spawn: { position: { x: 4, y: 0, z: 4 } },
    behavior: 'idle',
    countsAsLoss: true,
    stage: 'lexington',
  });
  m.groups.push({
    id: 'g-militia',
    side: 'patriot',
    unit: 'Militia company',
    character: 'militia-man',
    count: 10,
    formation: 'line',
    countsAsLoss: true,
    spawn: { position: { x: 0, y: 0, z: 30 } },
    behavior: 'line-hold',
    stage: 'lexington',
  });
  m.checkpoints.push({ id: 'cp-lex', label: 'Lexington' });
  m.triggers.push(
    {
      id: 'tr-clock',
      when: { kind: 'objective', objective: 'o-reach-road', state: 'active' },
      do: [
        { do: 'startTimer', timer: 't-long', seconds: 600 },
        { do: 'setFlag', flag: 'started', value: true },
      ],
    },
    {
      id: 'tr-stage',
      when: { kind: 'interact', target: 'friend' },
      do: [
        { do: 'enterStage', stage: 'lexington' },
        { do: 'checkpoint', checkpoint: 'cp-lex' },
        { do: 'setFlag', flag: 'in-lex', value: true },
        { do: 'showMarker', marker: 'm-green' },
      ],
    },
    {
      id: 'tr-scout',
      when: { kind: 'inZone', zone: 'z-green' },
      do: [
        { do: 'switchRole', segment: 'seg-scout' },
        { do: 'setFlag', flag: 'scouting', value: true },
        { do: 'startTimer', timer: 't-scout', seconds: 30 },
      ],
    },
    {
      id: 'tr-scout-back',
      when: { kind: 'timerElapsed', timer: 't-scout' },
      do: [
        { do: 'switchRole', segment: MAIN_ROLE },
        { do: 'setFlag', flag: 'scouted', value: true },
      ],
    },
    {
      id: 'tr-shot',
      when: { kind: 'playerFired' },
      do: [
        { do: 'playSound', sound: 'shot-report' },
        { do: 'playSound', sound: 'drum', at: 'm-road' },
        { do: 'casualty', target: 'g-militia', state: 'dead', count: 2 },
        { do: 'casualty', target: 'neighbour', state: 'dead' },
        { do: 'casualty', target: 'friend', state: 'wounded' },
      ],
    },
    {
      id: 'tr-bell',
      repeat: true,
      when: { kind: 'inZone', zone: 'z-town' },
      do: [{ do: 'playSound', sound: 'bell' }],
    },
  );
  return m;
}
