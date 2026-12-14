import type { MissionDef } from '../../../src/missions/schema';

/** Minimal valid mission used by schema tests. Not shipped, not historical content. */
export function sampleMission(): MissionDef {
  return {
    schemaVersion: 3,
    id: 'a4-sample-ride',
    act: 4,
    order: 1,
    title: 'Sample Ride',
    date: { start: '1775-04-18', label: 'April 18, 1775' },
    place: { name: 'Charlestown', region: 'Massachusetts Bay' },
    role: {
      title: 'Express rider',
      sex: 'choice',
      side: 'patriot',
      outfit: 'civilian-1775',
      loadout: ['militia-musket'],
      mount: 'horse-bay',
    },
    targetMinutes: [8, 12],
    map: {
      pack: 'sample',
      terrain: 'sample-terrain',
      sizeMeters: [1200, 1000],
      spawn: { position: { x: 0, y: 0, z: 0 } },
      zones: [
        { id: 'z-road', shape: 'circle', center: { x: 100, y: 0, z: -300 }, radius: 20 },
        {
          id: 'z-town',
          shape: 'box',
          center: { x: -200, y: 0, z: 200 },
          size: { x: 50, y: 10, z: 50 },
        },
      ],
      markers: [{ id: 'm-road', label: 'The road north', at: 'z-road' }],
      paths: [
        {
          id: 'p-road',
          points: [
            { x: 100, y: 0, z: -250 },
            { x: 100, y: 0, z: -400 },
          ],
        },
      ],
    },
    environment: { startHour: 22.5, weather: 'clear', season: 'spring' },
    intro: { cutscene: 'c-intro', seconds: 20 },
    actors: [
      {
        id: 'friend',
        name: 'A friend',
        character: 'civilian-m-01',
        side: 'patriot',
        spawn: { position: { x: 5, y: 0, z: 5 } },
        behavior: 'idle',
        essential: true,
      },
    ],
    groups: [
      {
        id: 'g-patrol',
        side: 'british',
        unit: 'Mounted officers',
        character: 'regular-officer-mounted',
        count: 4,
        formation: 'patrol',
        spawn: { position: { x: 100, y: 0, z: -250 } },
        behavior: 'ride:p-road',
        initial: false,
      },
    ],
    dialogue: {
      'd-intro': [
        {
          speaker: 'friend',
          text: 'The signal is lit. Ride now.',
          tone: 'determined',
          delivery: 'whisper',
        },
        { speaker: 'player', text: 'I am going.' },
      ],
    },
    cutscenes: [
      {
        id: 'c-intro',
        shots: [{ from: { x: 0, y: 5, z: 20 }, lookAt: 'm-road', seconds: 20 }],
        dialogue: 'd-intro',
      },
    ],
    objectives: [
      {
        id: 'o-reach-road',
        text: 'Reach the road north',
        kind: 'primary',
        initiallyActive: true,
        marker: 'm-road',
        completeWhen: { kind: 'inZone', zone: 'z-road' },
        onComplete: [
          { do: 'checkpoint', checkpoint: 'cp-road' },
          { do: 'spawnGroup', group: 'g-patrol' },
          { do: 'startChoice', node: 'ch-patrol' },
        ],
      },
      {
        id: 'o-warn-town',
        text: 'Warn the town',
        kind: 'optional',
        completeWhen: { kind: 'inZone', zone: 'z-town' },
      },
    ],
    choices: [
      {
        id: 'ch-patrol',
        prompt: 'A patrol blocks the road.',
        options: [
          {
            id: 'ride',
            label: 'Ride around them',
            tone: 'heroic',
            historical: true,
            gradeWeight: 1,
            summary: 'You got through.',
            do: [{ do: 'startChoice', node: 'ch-house' }],
          },
          {
            id: 'wait',
            label: 'Wait for them to pass',
            tone: 'neutral',
            gradeWeight: 0,
            summary: 'You lost time.',
            do: [
              { do: 'startTimer', timer: 't-late', seconds: 60 },
              { do: 'startChoice', node: 'ch-house' },
            ],
          },
          {
            id: 'inform',
            label: 'Inform on your friends',
            tone: 'dark',
            gradeWeight: -1,
            summary: 'You betrayed the cause.',
            do: [{ do: 'endMission', outcome: 'whatif-traitor' }],
          },
        ],
        hesitate: {
          summary: 'You froze and they saw you.',
          gradeWeight: -0.5,
          do: [
            { do: 'setAlertness', level: 2 },
            { do: 'startChoice', node: 'ch-house' },
          ],
        },
      },
      {
        id: 'ch-house',
        prompt: 'Which house first?',
        options: [
          {
            id: 'a',
            label: 'The minister’s house',
            tone: 'heroic',
            historical: true,
            gradeWeight: 1,
            summary: 'The leaders were warned.',
            do: [{ do: 'endMission', outcome: 'pass' }],
          },
          {
            id: 'b',
            label: 'The tavern',
            tone: 'neutral',
            gradeWeight: 0.2,
            summary: 'The tavern woke the town.',
            do: [{ do: 'endMission', outcome: 'pass' }],
          },
          {
            id: 'c',
            label: 'Go home',
            tone: 'dark',
            gradeWeight: -1,
            summary: 'Nobody was warned.',
            do: [{ do: 'endMission', outcome: 'fail-gave-up' }],
          },
        ],
        hesitate: {
          summary: 'You lingered too long.',
          gradeWeight: -0.5,
          do: [{ do: 'endMission', outcome: 'pass' }],
        },
      },
    ],
    triggers: [
      {
        id: 'tr-late',
        when: { kind: 'timerElapsed', timer: 't-late' },
        do: [{ do: 'setFlag', flag: 'late', value: true }],
      },
    ],
    failConditions: [
      {
        id: 'f-death',
        when: { kind: 'playerDead' },
        outcome: 'fail-death',
        message: 'You were killed.',
      },
      {
        id: 'f-friend',
        when: { kind: 'actorDead', actor: 'friend' },
        outcome: 'fail-death',
        message: 'Your friend was killed.',
      },
    ],
    checkpoints: [{ id: 'cp-road', label: 'On the road' }],
    outcomes: [
      {
        id: 'pass',
        kind: 'pass',
        title: 'The alarm spreads',
        summary: 'The countryside is roused.',
      },
      { id: 'fail-death', kind: 'fail', title: 'Killed', summary: 'The ride ended early.' },
      { id: 'fail-gave-up', kind: 'fail', title: 'Gave up', summary: 'You went home.' },
      {
        id: 'whatif-traitor',
        kind: 'whatif',
        title: 'Informer',
        summary: 'What if the rider had talked?',
      },
    ],
    grading: {
      metrics: [
        { metric: 'objectives', weight: 3 },
        { metric: 'optional', weight: 1 },
        { metric: 'choices', weight: 2 },
        { metric: 'time', weight: 1, parSeconds: 480, maxSeconds: 900 },
      ],
      thresholds: { S: 90, A: 75, B: 60, C: 40 },
    },
    historyNotes: {
      whatHappened: 'Test fixture only.',
      dramatized: ['Everything.'],
      sources: [{ title: 'Example', url: 'https://www.nps.gov/' }],
    },
  };
}
