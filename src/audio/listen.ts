/**
 * The "Listen" part of the Audio debug panel: buttons that play one sound each, in the way the
 * game plays it, so the mix can be judged by ear. Groups follow the parts of the mix (weapons,
 * feet and body, horse and boat, places and weather, interface). The last folder steps through
 * every sound in the library, at a chosen distance, so nothing is out of reach.
 */
import type { DebugControls } from '../core/debug/registry';
import type { AudioBackend } from './backend';
import { SOUND_IDS, getRecipe } from './sounds';

/** `[label, sound id, metres ahead (0 = at the ear)]`. */
export type ListenEntry = readonly [string, string, number];

export interface ListenGroup {
  readonly title: string;
  readonly entries: readonly ListenEntry[];
}

export const LISTEN_GROUPS: readonly ListenGroup[] = [
  {
    title: 'Weapons',
    entries: [
      ['musket, yours', 'wpn-musket-report', 0],
      ['musket, 20 m', 'wpn-musket-near', 20],
      ['musket, 200 m', 'wpn-musket-far', 200],
      ['lock click (miss)', 'wpn-lock-click', 0],
      ['pan flash', 'wpn-pan-flash', 0],
      ['misfire, fizz', 'wpn-misfire-fizz', 0],
      ['misfire, dull', 'wpn-misfire-dull', 0],
      ['half cock (hammer)', 'wpn-half-cock', 0],
      ['tear cartridge', 'wpn-tear', 0],
      ['prime pan', 'wpn-pour', 0],
      ['shut pan', 'wpn-snap', 0],
      ['charge', 'wpn-pour-long', 0],
      ['ramming', 'wpn-ram', 0],
      ['rammer drawn', 'wpn-scrape', 0],
      ['musket ready', 'wpn-ready', 0],
      ['hit, body', 'wpn-impact-body', 0],
      ['hit, ground', 'wpn-impact-ground', 0],
      ['butt swing', 'wpn-butt-swing', 0],
      ['butt blow', 'wpn-butt-blow', 0],
      ['bayonet fixed', 'wpn-bayonet-fix', 0],
      ['field gun, 40 m', 'snd-gun-fire', 40],
      ['field gun, 400 m', 'snd-gun-fire', 400],
      ['volley, 40 m', 'snd-volley-regulars', 40],
      ['volley, 400 m (distant)', 'snd-volley-regulars', 400],
      ['shot far off, 300 m', 'snd-shot-distant', 300],
      ['canister', 'snd-canister', 60],
      ['ear ringing', 'snd-ear-ring', 0],
    ],
  },
  {
    title: 'Feet and body',
    entries: [
      ['step, dirt', 'snd-step-dirt', 0],
      ['step, grass', 'snd-step-grass', 0],
      ['step, snow', 'snd-step-snow', 0],
      ['step, wood', 'snd-step-wood', 0],
      ['step, mud', 'snd-step-mud', 0],
      ['step, stone', 'snd-step-stone', 0],
      ['step, in water (wade)', 'snd-wade-step', 0],
      ['jump', 'snd-jump-rustle', 0],
      ['landing', 'snd-land-thud', 0],
      ['mantle', 'snd-mantle-scuff', 0],
      ['gear rattle', 'snd-gear-rattle', 0],
      ['man falls, 12 m', 'snd-body-fall', 12],
    ],
  },
  {
    title: 'Horse and boat',
    entries: [
      ['hoof, dirt', 'snd-hoof-dirt', 0],
      ['hoof, snow', 'snd-hoof-snow', 0],
      ['hoof, stone', 'snd-hoof-stone', 0],
      ['hoof, wood', 'snd-hoof-wood', 0],
      ['horse neigh, 15 m', 'snd-horse-neigh', 15],
      ['horse snort', 'snd-horse-snort', 0],
      ['saddle creak', 'snd-saddle-creak', 0],
      ['oar', 'snd-oar-stroke', 0],
      ['oar, muffled', 'snd-oar-muffled', 0],
      ['boat bump', 'snd-boat-bump', 0],
    ],
  },
  {
    title: 'Places and weather',
    entries: [
      ['bird', 'snd-bird-song', 10],
      ['crow, 60 m', 'snd-bird-crow', 60],
      ['owl', 'snd-owl-hoot', 30],
      ['crickets', 'snd-cricket-chirp', 10],
      ['dog, far (night)', 'snd-dog-far', 120],
      ['dog, street (town)', 'snd-dog-bark', 80],
      ['hammer, street (town)', 'snd-hammer-nails', 80],
      ['bell, far (town)', 'snd-bell-distant', 220],
      ['wind gust', 'snd-wind-gust', 0],
      ['thunder, near', 'snd-thunder-near', 0],
      ['thunder, far', 'snd-thunder-far', 0],
      ['bed: woods, day', 'snd-woods-day', 0],
      ['bed: night hill', 'snd-night-hill', 0],
      ['bed: camp fire', 'snd-camp-fire', 0],
      ['bed: brook', 'snd-brook', 0],
      ['bed: harbour wind', 'snd-wind-harbour', 0],
      ['bed: sleet wind (snow)', 'snd-sleet-wind', 0],
      ['bed: crowd murmur (town)', 'snd-crowd-murmur', 0],
    ],
  },
  {
    title: 'Interface',
    entries: [
      ['menu tick', 'snd-ui-click', 0],
      ['choice shown', 'snd-ui-choice', 0],
      ['choice made', 'snd-ui-confirm', 0],
      ['objective', 'snd-ui-objective', 0],
    ],
  },
];

/** Every id the groups name (for the tests). */
export function listenIds(): string[] {
  return [...new Set(LISTEN_GROUPS.flatMap((g) => g.entries.map((e) => e[1])))];
}

/** The library sorted for stepping through: by bus, then by name. */
export function browseOrder(): string[] {
  const bus = (id: string): string => getRecipe(id)?.bus ?? '';
  return [...SOUND_IDS].sort((a, b) => bus(a).localeCompare(bus(b)) || a.localeCompare(b));
}

const play = (backend: AudioBackend, id: string, ahead: number): void => {
  backend.unlock();
  const at = ahead > 0 ? backend.ahead(ahead) : null;
  backend.play(id, { source: 'debug', ...(at ? { position: at } : {}) });
};

export function registerListen(folder: DebugControls, backend: AudioBackend): void {
  folder.text('world sounds so far', () =>
    Object.entries(backend.tallies())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, n]) => `${id.replace(/^(snd|wpn)-/, '')} ${n}`)
      .join(', '),
  );
  for (const group of LISTEN_GROUPS) {
    const sub = folder.folder(group.title);
    for (const [label, id, ahead] of group.entries) {
      sub.button(label, () => play(backend, id, ahead));
    }
  }

  // Step through the whole library: pick a number, set a distance, press play.
  const order = browseOrder();
  const sub = folder.folder('Browse all sounds');
  let index = 0;
  let metres = 0;
  const current = (): string => order[Math.min(order.length - 1, Math.max(0, index))]!;
  sub.number(
    'sound number',
    () => index,
    (v) => {
      index = Math.round(v);
    },
    { min: 0, max: order.length - 1, step: 1 },
  );
  sub.text('selected', () => {
    const r = getRecipe(current());
    return r
      ? `${current()} [${r.bus}, gain ${r.gain.toFixed(2)}, ${r.seconds}s, ref ${r.refDistance} m]`
      : current();
  });
  sub.number(
    'metres ahead (0 = at the ear)',
    () => metres,
    (v) => {
      metres = Math.max(0, v);
    },
    { min: 0, max: 600, step: 5 },
  );
  sub.button('play selected', () => play(backend, current(), metres));
  sub.button('next, then play', () => {
    index = (index + 1) % order.length;
    play(backend, current(), metres);
  });
  sub.button('previous, then play', () => {
    index = (index - 1 + order.length) % order.length;
    play(backend, current(), metres);
  });
}
