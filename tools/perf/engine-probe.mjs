/**
 * Engine probe (laptop engine worker): starts one mission in a built copy of the app and reports
 * fps, frame ms, GPU ms, draws and triangles at the spawn, plus any named command's state.
 *
 *   node tools/perf/engine-probe.mjs <dist-dir> <mission-id | scene:test> [--preset low] [--renderer webgl2]
 *        [--assert] [--seconds 8] [--settle 6000] [--cmd "gun"] [--shot out.png] [--teleport x,z] [--eval "js using g"] [--wait ms] [--query extra=1]
 *
 * Headless by default (software GL: draws and triangles are exact, fps is not). `PW_GPU=1` opens a real
 * window parked off-screen for hardware numbers. The window is always closed. Build the dist with
 * `ARC_DEV_PACK=0 vite build --outDir <dist> --bypass-lock`.
 */
import { chromium } from '@playwright/test';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { checkBudget } from './budget.mjs';

const argv = process.argv.slice(2);
const dist = resolve(argv[0] ?? '');
const mission = argv[1];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const preset = opt('preset', 'low');
const renderer = opt('renderer', 'webgl2');
const seconds = Number(opt('seconds', '8'));
const cmd = opt('cmd', null);
const shot = opt('shot', null);
const tele = opt('teleport', null);
const extra = opt('query', '');
const evalJs = opt('eval', null);
const prof = argv.includes('--prof');
const after = Number(opt('wait', '2500'));
const settle = Number(opt('settle', '6000'));
if (!existsSync(dist) || !mission) {
  console.error('usage: engine-probe.mjs <dist-dir> <mission-id> [options]');
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
};
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const file = normalize(join(dist, path === '/' ? 'index.html' : path));
  if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}`;

const gpu = process.env.PW_GPU === '1';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: !gpu,
  // --expose-gc and precise memory give `gc()` and exact heap numbers to an --eval (memory audits).
  args: [
    '--js-flags=--expose-gc',
    '--enable-precise-memory-info',
    ...(gpu ? ['--window-position=-32000,-32000', '--disable-renderer-backgrounding'] : []),
  ],
});
const out = { mission, preset, renderer, gpu, errors: [], warnings: [], bad: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => {
    if (m.type() === 'error') out.errors.push(m.text().slice(0, 300));
    else if (m.type() === 'warning' && out.warnings.length < 60)
      out.warnings.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => out.errors.push(String(e.message).slice(0, 300)));
  page.on('response', (r) => {
    if (r.status() >= 400) out.bad.push(`${r.status()} ${r.url().slice(url.length)}`);
  });
  const sceneQ = mission.startsWith('scene:') ? `scene=${mission.slice(6)}` : `mission=${mission}`;
  const q = `${sceneQ}&test=1&seed=7&skipIntro=1&autostep=1&preset=${preset}&renderer=${renderer}&gputime=1${extra ? `&${extra}` : ''}`;
  const t0 = Date.now();
  await page.goto(`${url}/?${q}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.ready());
  // The loading screen holds the mission clock: wait for frames, then for the crowd to settle.
  await page.waitForFunction(
    () => (window.__game.state().sections.render?.framesRendered ?? 0) > 30,
    null,
    { timeout: 120000 },
  );
  await page.waitForTimeout(settle);
  out.loadSeconds = Math.round((Date.now() - t0) / 100) / 10;
  if (tele) {
    const [x, z] = tele.split(',').map(Number);
    await page.evaluate(([x, z]) => window.__game.teleport(x, z), [x, z]);
  }
  // `await shotNow('/path.png')` inside --eval takes a screenshot at that moment.
  await page.exposeFunction('shotNow', (file, clip) =>
    page.screenshot({ path: file, ...(clip ? { clip } : {}) }).then(() => file),
  );
  // `await typedArrays()` inside --eval: live count and total size of the big typed arrays (heap audits).
  await page.exposeFunction('typedArrays', async () => {
    const cdp = await page.context().newCDPSession(page);
    const out = {};
    try {
      for (const name of [
        'Float32Array',
        'Uint8Array',
        'Uint16Array',
        'Uint32Array',
        'Float64Array',
        'Int16Array',
      ]) {
        const proto = await cdp.send('Runtime.evaluate', { expression: `${name}.prototype` });
        const list = await cdp.send('Runtime.queryObjects', {
          prototypeObjectId: proto.result.objectId,
        });
        const sum = await cdp.send('Runtime.callFunctionOn', {
          objectId: list.objects.objectId,
          functionDeclaration:
            'function () { let n = 0, big = 0; for (const a of this) { n += a.byteLength; if (a.byteLength > 1e6) big++; } return { n, big, count: this.length }; }',
          returnByValue: true,
        });
        out[name] = {
          count: sum.result.value.count,
          mb: Math.round(sum.result.value.n / 1048576),
          over1MB: sum.result.value.big,
        };
      }
    } finally {
      await cdp.detach();
    }
    return out;
  });
  // `await heapStart()` / `await heapReport()` inside --eval: what allocated the memory still alive now
  // (V8 sampling heap profiler, top allocation sites by live bytes).
  const heapCdp = await page.context().newCDPSession(page);
  await page.exposeFunction('heapStart', async () => {
    await heapCdp.send('HeapProfiler.enable');
    await heapCdp.send('HeapProfiler.startSampling', { samplingInterval: 4096 });
    return true;
  });
  await page.exposeFunction('heapReport', async () => {
    const { profile } = await heapCdp.send('HeapProfiler.stopSampling');
    const sites = [];
    const walk = (n, trail) => {
      const f = n.callFrame;
      const here = [
        ...trail,
        `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`,
      ].slice(-4);
      if (n.selfSize > 0) sites.push([n.selfSize, here.join(' < ')]);
      for (const c of n.children) walk(c, here);
    };
    walk(profile.head, []);
    const by = new Map();
    for (const [size, key] of sites) by.set(key, (by.get(key) ?? 0) + size);
    return [...by.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 25)
      .map(([k, s]) => `${Math.round(s / 1024)} KB ${k}`);
  });
  if (evalJs)
    out.eval = await page.evaluate(`(async () => { const g = window.__game; ${evalJs} })()`);
  await page.waitForTimeout(after);
  // --prof: a CPU profile of the window (main thread), top self-time functions in `out.prof`.
  const cdp = prof ? await page.context().newCDPSession(page) : null;
  if (cdp) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
  }
  out.view = await page.evaluate(async (ms) => {
    const g = window.__game;
    const times = [];
    const gpus = [];
    const draws = [];
    const tris = [];
    const hitches = [];
    const marks = [];
    const heap0 = performance.memory?.usedJSHeapSize ?? 0;
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          marks.push({
            name: e.name,
            at: Math.round(e.startTime),
            ms: Math.round(e.duration),
            detail: e.detail ?? null,
          });
      });
      po.observe({ entryTypes: ['longtask', 'mark'] });
    } catch {
      // no long task support: hitches are still counted from frame times
    }
    let last = performance.now();
    const t0 = last;
    await new Promise((done) => {
      const tick = (now) => {
        const dt = now - last;
        times.push(dt);
        if (dt > 50 && times.length > 1 && hitches.length < 12)
          hitches.push({ at: Math.round(now), ms: Math.round(dt) });
        last = now;
        const r = g.state().sections.render;
        if (r.gpuMs !== null && r.gpuMs !== undefined) gpus.push(r.gpuMs);
        draws.push(r.drawCalls);
        tris.push(r.triangles);
        if (now - t0 < ms) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    times.shift();
    const qn = (arr, k) => {
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.min(s.length - 1, Math.floor(k * s.length))] ?? 0;
    };
    const total = times.reduce((a, b) => a + b, 0);
    const r = g.state().sections.render;
    return {
      fps: Math.round((times.length / (total / 1000)) * 10) / 10,
      medMs: Math.round(qn(times, 0.5) * 10) / 10,
      p95Ms: Math.round(qn(times, 0.95) * 10) / 10,
      gpuMs: gpus.length ? Math.round(qn(gpus, 0.5) * 100) / 100 : null,
      drawsMed: qn(draws, 0.5),
      drawsMax: Math.max(...draws),
      trisMed: qn(tris, 0.5),
      // The Low shadow map is redrawn every ~100 ms: those frames carry the shadow pass's triangles too.
      trisP95: qn(tris, 0.95),
      trisMax: Math.max(...tris),
      internal: r.internal,
      memory: r.memory,
      maxMs: Math.round(Math.max(...times)),
      over50: times.filter((x) => x > 50).length,
      hitches,
      marks: marks.filter((m) => m.name === 'self' || m.name === 'arc:slow-build').slice(0, 12),
      heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
      heapDeltaMB: Math.round(((performance.memory?.usedJSHeapSize ?? 0) - heap0) / 1048576),
    };
  }, seconds * 1000);
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => {
      const f = byId.get(id).callFrame;
      const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`;
      self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    });
    out.prof = [...self.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([k, ms]) => `${Math.round(ms)} ms ${k}`);
  }
  const sections = await page.evaluate(() => {
    const s = window.__game.state().sections;
    return { crowd: s.crowd ?? null, npc: s.npc ?? null, 'gun-drill': s['gun-drill'] ?? null };
  });
  out.crowd = sections.crowd && {
    dressed: sections.crowd.dressed,
    tiers: sections.crowd.tiers,
    capped: sections.crowd.capped,
    cap: sections.crowd.cap,
    draws: sections.crowd.draws,
    lods: sections.crowd.lods,
    drawsPerMan: sections.crowd.dressed
      ? Math.round((sections.crowd.draws / sections.crowd.dressed) * 10) / 10
      : null,
  };
  out.gun = sections['gun-drill'];
  if (cmd) {
    out.cmd = await page.evaluate((c) => {
      try {
        return window.__game.command(...JSON.parse(c));
      } catch (e) {
        return String(e);
      }
    }, cmd);
  }
  if (shot) await page.screenshot({ path: shot });
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify(out, null, 1));
// --assert: exit 1 when the window breaks the Low budget (tools/perf/budget.mjs).
if (argv.includes('--assert') && out.view) {
  const problems = checkBudget(out.view);
  for (const p of problems) console.error(`BUDGET: ${mission}: ${p}`);
  if (problems.length) process.exitCode = 1;
}
