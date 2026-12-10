import { describe, expect, it } from 'vitest';
import { Bone, Group, Mesh, Quaternion, Vector3 } from 'three/webgpu';
import contractJson from '../../assets-src/pipelines/specs/morph-contract.json';
import { captionDurationMs } from '../../src/missions/captions';
import { CaptionDirector } from '../../src/ui/mission/caption-model';
import { M10, M11, M12 } from '../../src/missions/data';
import type { CaptionLine, Tone } from '../../src/missions/schema';
import {
  FACE_LAYOUT,
  faceLayout,
  MORPH_CONTRACT,
  VISEME_CLASSES,
} from '../../src/gameplay/speech/face-contract';
import { EYE_LIMITS, FaceRig } from '../../src/gameplay/speech/face-rig';
import { captionLineFeed, setCaptionFeed } from '../../src/gameplay/speech/feed';
import { SPEECH_TUNING, SpeechCore, type LiveLine } from '../../src/gameplay/speech/speech-core';
import {
  compileTrack,
  envelope,
  linePhones,
  sampleVisemes,
  VISEME_TUNING,
} from '../../src/gameplay/speech/visemes';
import type { AnimatedCharacter } from '../../src/render/anim';
import { TIMING_TIMEOUT_MS, bestOf } from './helpers/timing';

const L = FACE_LAYOUT;
const visSum = (w: Float32Array): number => L.visemeSlots.reduce((s, i) => s + w[i]!, 0);
const slot = (name: string): number => L.names.indexOf(name);
const ALL_TONES: Tone[] = [
  'neutral',
  'warm',
  'happy',
  'sad',
  'angry',
  'afraid',
  'surprised',
  'determined',
  'contempt',
  'pain',
  'exhausted',
];
const sliceLines = (): CaptionLine[] =>
  [M10, M11, M12].flatMap((m) => Object.values(m.dialogue).flat());

/** A core with one live face and blinks off unless asked. */
function core(id = 'warren', opts: { blink?: boolean } = {}): SpeechCore {
  const c = new SpeechCore();
  c.blinkEnabled = opts.blink ?? false;
  const f = c.addFace(id);
  f.inputs.live = true;
  f.inputs.playerDistance = 20;
  return c;
}

describe('face contract (E-09)', () => {
  it('takes every morph name from the contract, in contract order', () => {
    expect(L.names).toEqual(contractJson.morphs.map((m) => m.name));
    expect(L.count).toBe(contractJson.morphs.length);
    expect(L.count).toBeLessThanOrEqual(MORPH_CONTRACT.maxMorphs);
  });

  it('finds a viseme morph for every class of the standard set, and blink morphs', () => {
    expect(L.classSlot).toHaveLength(VISEME_CLASSES.length);
    for (const s of L.classSlot) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(L.visemeSlots).toContain(s);
    }
    expect(L.visemeSlots).toHaveLength(VISEME_CLASSES.length);
    expect(L.blinkL).toBeGreaterThanOrEqual(0);
    expect(L.blinkR).toBeGreaterThanOrEqual(0);
    expect(L.jawOpen).toBeGreaterThanOrEqual(0);
    expect(L.lodsWithMorphs).toEqual(contractJson.conventions.lodsWithMorphs);
  });

  it('turns a dropped morph off instead of writing a wrong slot', () => {
    const c = structuredClone(MORPH_CONTRACT);
    c.morphs = c.morphs.filter((m) => !('viseme_TH' in m.sources));
    const l = faceLayout(c);
    expect(l.classSlot[VISEME_CLASSES.indexOf('TH')]).toBe(-1);
    expect(l.count).toBe(MORPH_CONTRACT.morphs.length - 1);
  });

  it('has a preset for every caption tone, with no viseme in any preset', () => {
    for (const t of ALL_TONES) {
      const p = L.presets.get(t);
      expect(p, t).toBeDefined();
      for (const s of L.visemeSlots) expect(p![s]).toBe(0);
    }
  });
});

describe('visemes from text (E-09)', () => {
  it('is deterministic: the same line gives the same track and samples', () => {
    const text = 'They go tonight, Paul. Grenadiers and light infantry.';
    const a = compileTrack(text, 4000);
    const b = compileTrack(text, 4000);
    expect(Array.from(a.starts)).toEqual(Array.from(b.starts));
    expect(Array.from(a.cls)).toEqual(Array.from(b.cls));
    expect(Array.from(a.amp)).toEqual(Array.from(b.amp));
    const wa = new Float32Array(L.count);
    const wb = new Float32Array(L.count);
    for (let t = 0; t < 4000; t += 7) {
      sampleVisemes(a, t, L, wa);
      sampleVisemes(b, t, L, wb);
      expect(Array.from(wa)).toEqual(Array.from(wb));
    }
    // Different words, different pattern.
    const c = compileTrack('Boat ahoy! Who goes there?', 4000);
    expect(Array.from(c.cls)).not.toEqual(Array.from(a.cls));
  });

  it('follows the spelling: lips close on p/b/m, round on oo, open on a', () => {
    const cls = (w: string): string[] =>
      linePhones(w)
        .filter((p) => p.cls >= 0)
        .map((p) => VISEME_CLASSES[p.cls]!);
    expect(cls('map')).toEqual(['PP', 'aa', 'PP']);
    expect(cls('food')).toEqual(['FF', 'U', 'DD']);
    expect(cls('thing')).toEqual(['TH', 'I', 'kk']);
    expect(cls('ship')).toEqual(['CH', 'I', 'PP']);
    // Silent final e.
    expect(cls('time')).toEqual(['DD', 'I', 'PP']);
  });

  it('closes the mouth at punctuation and rests before the first and after the last phone', () => {
    const text = 'Down, Paul. Get down.';
    const dur = captionDurationMs({ speaker: 'x', text });
    const tr = compileTrack(text, dur);
    const w = new Float32Array(L.count);
    // Find the comma pause: a silent segment after the first word.
    const pause = Array.from(tr.cls).indexOf(-1);
    expect(pause).toBeGreaterThan(0);
    const mid = (tr.starts[pause]! + tr.starts[pause + 1]!) / 2;
    sampleVisemes(tr, tr.starts[pause + 1]! - 0.5, L, w);
    expect(visSum(w)).toBeLessThan(0.05);
    expect(mid).toBeGreaterThan(0);
    expect(sampleVisemes(tr, VISEME_TUNING.leadInMs - 1, L, w)).toBe(0);
    expect(tr.speechEndMs).toBeLessThanOrEqual(dur - VISEME_TUNING.easeOutMs + 1e-3);
  });

  it('keeps Σ vis_* ≤ 1 at every sampled instant for every slice line and delivery', () => {
    const w = new Float32Array(L.count);
    const bad: string[] = [];
    let max = 0;
    let lines = 0;
    for (const line of sliceLines()) {
      if (line.speaker === 'narrator') continue;
      for (const d of ['normal', 'whisper', 'shout'] as const) {
        const dur = captionDurationMs(line);
        const tr = compileTrack(line.text, dur, d);
        for (let t = 0; t <= dur; t += 4) {
          const s = sampleVisemes(tr, t, L, w);
          if (s > 1 + 1e-6 || Math.abs(s - visSum(w)) > 1e-5) bad.push(`${line.text} @${t}`);
          for (const i of L.visemeSlots) if (w[i]! < 0) bad.push(`${line.text} neg @${t}`);
          max = Math.max(max, s);
        }
      }
      lines++;
    }
    expect(bad).toEqual([]);
    expect(lines).toBeGreaterThan(50);
    // Shouts reach full shapes; the bound is real, not a scaled-down mouth.
    expect(max).toBeGreaterThan(0.9);
  });

  it('whispers small, shouts large', () => {
    const peak = (d: 'whisper' | 'normal' | 'shout'): number => {
      const tr = compileTrack('Boats for the Common tonight, so they say.', 3000, d);
      const w = new Float32Array(L.count);
      let m = 0;
      for (let t = 0; t < 3000; t += 5) m = Math.max(m, sampleVisemes(tr, t, L, w));
      return m;
    };
    expect(peak('whisper')).toBeLessThan(peak('normal'));
    expect(peak('normal')).toBeLessThan(peak('shout'));
  });
});

describe('speech core timing (E-09)', () => {
  it('moves the mouth for exactly the caption duration and rests at 0 after', () => {
    const c = core();
    const text = 'Hancock and Adams are at Lexington.';
    const line = { speaker: 'warren', text, tone: 'determined' as Tone };
    const { durationMs } = c.play(line);
    expect(durationMs).toBe(captionDurationMs(line));
    const f = c.faces.get('warren')!;
    let moved = 0;
    let t = 0;
    const dt = 1000 / 60;
    while (t + dt < durationMs) {
      c.step(dt);
      t += dt;
      if (visSum(f.weights) > 0.05) moved++;
      expect(visSum(f.weights)).toBeLessThanOrEqual(1 + 1e-6);
    }
    expect(moved).toBeGreaterThan(30);
    c.step(dt * 2); // past the end
    expect(visSum(f.weights)).toBe(0);
    expect(c.directCount).toBe(0);
    expect(f.speaking).toBeNull();
    // The expression eases out after the line and reaches 0.
    for (let i = 0; i < 40; i++) c.step(dt);
    expect(Array.from(f.weights).every((w) => w === 0)).toBe(true);
  });

  it('scales the duration with the caption speed (the Settings multiplier)', () => {
    const c = core();
    c.captionSpeed = 2;
    const line = { speaker: 'warren', text: 'The boats are waiting for them there.' };
    expect(c.play(line).durationMs).toBe(captionDurationMs(line, 2));
  });

  it('freezes on pause: a zero step changes nothing, blinks included', () => {
    const c = core('warren', { blink: true });
    c.play({ speaker: 'warren', text: 'Then go. Quickly, and quietly.', tone: 'warm' });
    const f = c.faces.get('warren')!;
    for (let i = 0; i < 20 || visSum(f.weights) < 0.2; i++) c.step(16.7);
    const before = Array.from(f.weights);
    const blink = f.blink;
    for (let i = 0; i < 120; i++) c.step(0);
    expect(Array.from(f.weights)).toEqual(before);
    expect(f.blink).toBe(blink);
    expect(visSum(f.weights)).toBeGreaterThan(0);
  });

  it('follows a caption feed: paused progress holds the face, a skip resets it at once', () => {
    const c = core('sergeant');
    const line: CaptionLine = {
      speaker: 'sergeant',
      text: 'You there. Stand where you are. What is your business?',
      tone: 'angry',
    };
    const dur = captionDurationMs(line);
    let shown: LiveLine[] = [{ key: 'c1:0', line, elapsedMs: 0, durationMs: dur }];
    c.feed = () => shown;
    const f = c.faces.get('sergeant')!;
    for (let t = 0; t < 900; t += 20) {
      shown[0]!.elapsedMs = t;
      c.step(20);
    }
    expect(visSum(f.weights) + f.expression[slot('emo_browDown_L')]!).toBeGreaterThan(0);
    const held = Array.from(f.weights);
    // The UI is paused: progress holds, the face holds (the system skips steps on pause,
    // and even a stray step with the same progress keeps the visemes).
    c.step(0);
    expect(Array.from(f.weights)).toEqual(held);
    // Skip: the caption leaves with most of its time left.
    shown = [];
    c.step(16);
    expect(Array.from(f.weights).every((w) => w === 0)).toBe(true);
    expect(f.skips).toBe(1);
  });

  it('a skipped direct line drops the face to neutral on the next step', () => {
    const c = core();
    c.play({ speaker: 'warren', text: 'Dawes has gone by the Neck.', tone: 'sad' });
    for (let i = 0; i < 30; i++) c.step(16.7);
    const f = c.faces.get('warren')!;
    expect(f.expression[slot('emo_browInnerUp')]).toBeGreaterThan(0);
    expect(c.skip('warren')).toBe(1);
    c.step(16.7);
    expect(Array.from(f.weights).every((w) => w === 0)).toBe(true);
    expect(f.skips).toBe(1);
  });

  it('a natural end is not a skip', () => {
    const c = core();
    const { durationMs } = c.play({ speaker: 'warren', text: 'Go.' });
    for (let t = 0; t <= durationMs + 50; t += 16.7) c.step(16.7);
    expect(c.faces.get('warren')!.skips).toBe(0);
  });

  it('faces out of range do no work and rest at neutral', () => {
    const c = core();
    const f = c.faces.get('warren')!;
    c.play({ speaker: 'warren', text: 'Then we pass to the eastward of her.' });
    for (let i = 0; i < 20; i++) c.step(16.7);
    expect(f.active).toBe(true);
    f.inputs.live = false;
    c.step(16.7);
    expect(f.active).toBe(false);
    expect(Array.from(f.weights).every((w) => w === 0)).toBe(true);
  });

  it('the caption UI snapshot carries the duration the face uses', () => {
    const d = new CaptionDirector();
    d.speed = 0.5;
    const line: CaptionLine = { speaker: 'warren', text: 'The boats are waiting.' };
    d.start([line], () => {});
    d.tick(500);
    const [snap] = d.snapshot();
    expect(snap!.durationMs).toBe(captionDurationMs(line, 0.5));
    expect(snap!.progress * snap!.durationMs).toBeCloseTo(500, 6);
  });

  it('feeds captions from the UI snapshot through the engine-keyed reader', () => {
    const engine = {};
    const feed = captionLineFeed(engine);
    expect(feed()).toEqual([]);
    const line: CaptionLine = { speaker: 'parker', text: 'Stand your ground.' };
    setCaptionFeed(engine, () => [{ id: 3, index: 1, line, progress: 0.5, durationMs: 2000 }]);
    expect(feed()).toEqual([{ key: 'c3:1', line, elapsedMs: 1000, durationMs: 2000 }]);
    setCaptionFeed(engine, null);
    expect(feed()).toEqual([]);
  });
});

describe('expression map (E-09)', () => {
  it('wears a share of the contract preset for each tone, and nothing for neutral', () => {
    for (const tone of ALL_TONES) {
      const c = core();
      c.play({ speaker: 'warren', text: 'Every minute we lose, they gain on us.', tone });
      for (let i = 0; i < 60; i++) c.step(16.7);
      const f = c.faces.get('warren')!;
      const p = L.presets.get(tone)!;
      for (let i = 0; i < L.count; i++) {
        if (L.visemeSlots.includes(i) || i === L.blinkL || i === L.blinkR) continue;
        let want = p[i]! * SPEECH_TUNING.expressionGain;
        if (i === L.jawOpen && f.visemeSum > 0) want *= SPEECH_TUNING.jawWhileSpeaking;
        expect(f.expression[i], `${tone} ${L.names[i]}`).toBeCloseTo(want, 2);
      }
      // Subtle: nothing past the contract's typical range.
      for (let i = 0; i < L.count; i++) {
        if (L.visemeSlots.includes(i)) continue;
        expect(f.weights[i]!).toBeLessThanOrEqual(MORPH_CONTRACT.morphs[i]!.typical[1] + 1e-6);
      }
      if (tone === 'neutral') expect(f.expression.every((w) => w === 0)).toBe(true);
    }
  });

  it('angry lowers the brows; contempt lifts one mouth corner', () => {
    const at = (tone: Tone): Float32Array => {
      const c = core();
      c.play({ speaker: 'warren', text: 'That is twice. You will come with me.', tone });
      for (let i = 0; i < 60; i++) c.step(16.7);
      return c.faces.get('warren')!.expression;
    };
    const angry = at('angry');
    expect(angry[slot('emo_browDown_L')]).toBeGreaterThan(0.3);
    const contempt = at('contempt');
    expect(contempt[slot('emo_smile_L')]).toBeGreaterThan(contempt[slot('emo_smile_R')]!);
  });
});

describe('gaze and blinks (E-09)', () => {
  it('the speaker looks at the last other speaker, who looks back', () => {
    const c = core('rower-1');
    const b = c.addFace('rower-2');
    b.inputs.live = true;
    b.inputs.playerDistance = 20;
    const { durationMs } = c.play({
      speaker: 'rower-1',
      text: 'Easy pulls. Keep the splash down.',
    });
    for (let t = 0; t <= durationMs + 20; t += 16.7) c.step(16.7);
    c.play({ speaker: 'rower-2', text: 'Her boat. A lantern, off the bow.' });
    c.step(16.7);
    expect(b.gaze).toEqual({ kind: 'listener', id: 'rower-1' });
    expect(c.faces.get('rower-1')!.gaze).toEqual({ kind: 'speaker', id: 'rower-2' });
  });

  it('an explicit listener wins; with nobody, near faces look at the player, far ones ahead', () => {
    const c = core('friend');
    const f = c.faces.get('friend')!;
    c.play({ speaker: 'friend', text: 'Two lanterns, for the water.', to: 'player' });
    c.step(16.7);
    expect(f.gaze).toEqual({ kind: 'listener', id: 'player' });
    c.skip();
    c.step(16.7);
    expect(f.gaze.kind).toBe('ahead');
    f.inputs.playerDistance = 2;
    c.step(16.7);
    expect(f.gaze).toEqual({ kind: 'player', id: 'player' });
    c.gazeEnabled = false;
    c.step(16.7);
    expect(f.gaze.kind).toBe('ahead');
    expect(f.saccadeYaw).toBe(0);
  });

  it('blinks every few seconds on the blink morphs, deterministically', () => {
    const run = (): number[] => {
      const c = core('sailor-1', { blink: true });
      const f = c.faces.get('sailor-1')!;
      const trace: number[] = [];
      for (let i = 0; i < 60 * 20; i++) {
        c.step(1000 / 60);
        trace.push(f.weights[L.blinkL]!);
      }
      return trace;
    };
    const a = run();
    expect(a).toEqual(run());
    let blinks = 0;
    for (let i = 1; i < a.length; i++) if (a[i]! >= 0.999 && a[i - 1]! < 0.999) blinks++;
    expect(blinks).toBeGreaterThanOrEqual(3);
    expect(blinks).toBeLessThanOrEqual(12);
  });
});

describe('face rig (E-09)', () => {
  /** A head with two eye bones whose local axes are rotated oddly, as in the hero rig. */
  function fakeCharacter(): AnimatedCharacter {
    const build = (): { model: Group; head: Bone } => {
      const model = new Group();
      const head = new Bone();
      head.name = 'Head';
      head.position.set(0, 1.6, 0);
      head.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -0.3);
      model.add(head);
      for (const [name, x] of [
        ['LeftEye', 0.03],
        ['RightEye', -0.03],
      ] as const) {
        const eye = new Bone();
        eye.name = name;
        eye.position.set(x, 0.04, 0.08);
        eye.quaternion.set(0.208, 0.641 * Math.sign(x), 0.721 * Math.sign(x), 0.16).normalize();
        head.add(eye);
      }
      return { model, head };
    };
    const tpl = build();
    const live = build();
    const mesh = new Mesh();
    mesh.name = 'hero_m_LOD1_head';
    mesh.morphTargetDictionary = Object.fromEntries(L.names.map((n, i) => [n, i]));
    mesh.morphTargetInfluences = new Array<number>(L.count).fill(0);
    const root = new Group();
    root.add(live.model);
    root.updateMatrixWorld(true);
    return {
      root,
      model: live.model,
      asset: { template: tpl.model },
      parts: [{ mesh, lod: 1, part: 'head' }],
      lod: 1,
    } as unknown as AnimatedCharacter;
  }

  it('writes weights to the meshes by morph name and zeroes them at rest', () => {
    const ch = fakeCharacter();
    const rig = new FaceRig(ch, L);
    expect(rig.hasFace).toBe(true);
    const w = new Float32Array(L.count);
    w[slot('vis_aa')] = 0.7;
    rig.apply(w);
    expect(rig.readBack()['vis_aa']).toBeCloseTo(0.7, 3);
    rig.rest();
    expect(rig.readBack()['vis_aa']).toBe(0);
  });

  it('skips LODs without morphs and rigs without a face', () => {
    const ch = fakeCharacter();
    (ch.parts[0] as { lod: number }).lod = 2;
    expect(new FaceRig(ch, L).hasFace).toBe(false);
  });

  it('looks at a point in front, and clamps a point far to the side', () => {
    const ch = fakeCharacter();
    const rig = new FaceRig(ch, L);
    expect(rig.eyes).toHaveLength(2);
    // Ahead of the face (+Z) and a little to the character's left, 2 m out.
    rig.measure();
    const target = rig.eyePos.clone().add(new Vector3(0.4, -0.1, 2));
    for (let i = 0; i < 60; i++) rig.aim(target, 0, 0, 1 / 60);
    expect(rig.aimErrorDeg).toBeLessThan(0.5);
    expect(Math.abs(rig.yawDeg)).toBeGreaterThan(5);
    // The left eye's world forward now points at the target.
    const eye = ch.model.getObjectByName('LeftEye')!;
    const fwdLocal = rig.eyes[0]!.fwd.clone();
    ch.root.updateMatrixWorld(true);
    const dir = fwdLocal.applyQuaternion(eye.getWorldQuaternion(new Quaternion()));
    const want = target.clone().sub(eye.getWorldPosition(new Vector3())).normalize();
    expect(dir.angleTo(want) * (180 / Math.PI)).toBeLessThan(2);
    // 50 degrees aside: clamped at the yaw limit.
    const side = rig.eyePos.clone().add(new Vector3(Math.sin(0.87) * 2, 0, Math.cos(0.87) * 2));
    for (let i = 0; i < 60; i++) rig.aim(side, 0, 0, 1 / 60);
    expect(Math.abs(rig.yawDeg)).toBeCloseTo(EYE_LIMITS.yawDeg, 1);
    // Behind the head: eyes return ahead instead of straining.
    const behind = rig.eyePos.clone().add(new Vector3(0, 0, -2));
    for (let i = 0; i < 60; i++) rig.aim(behind, 0, 0, 1 / 60);
    expect(Math.abs(rig.yawDeg)).toBeLessThan(0.5);
    rig.rest();
    expect(eye.quaternion.angleTo(rig.eyes[0]!.rest)).toBeLessThan(1e-6);
  });

  it(
    'bench: core step and rig work cost a few microseconds per live face',
    () => {
      const c = new SpeechCore();
      const rigs: FaceRig[] = [];
      for (let i = 0; i < 45; i++) {
        const f = c.addFace(`f${i}`);
        f.inputs.live = i < 5;
        f.inputs.playerDistance = i < 5 ? 2 : 20;
        if (i < 5) rigs.push(new FaceRig(fakeCharacter(), L));
      }
      c.play({ speaker: 'f0', text: 'You there. Stand where you are. What is your business?' });
      const target = new Vector3(0, 1.7, 2);
      const run = (n: number): number => {
        const t0 = performance.now();
        for (let k = 0; k < n; k++) {
          c.step(1000 / 60);
          rigs.forEach((r, i) => {
            r.apply(c.faces.get(`f${i}`)!.weights);
            r.measure();
            r.aim(target, 0, 0, 1 / 60);
          });
        }
        return ((performance.now() - t0) * 1000) / n;
      };
      run(200); // warm up
      const perFrameUs = bestOf(3, () => run(600));
      console.log(`speech bench: ${perFrameUs.toFixed(1)} us a frame (5 live of 45 faces)`);
      expect(perFrameUs / 5).toBeLessThan(200);
    },
    TIMING_TIMEOUT_MS,
  );

  it('envelope is 0 at both ends of the caption', () => {
    const tr = compileTrack('Slow and even.', 2000);
    expect(envelope(tr, 0)).toBe(0);
    expect(envelope(tr, 2000)).toBe(0);
    expect(envelope(tr, 1000)).toBe(1);
  });
});
