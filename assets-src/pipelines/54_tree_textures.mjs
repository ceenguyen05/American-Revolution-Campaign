// 54_tree_textures.mjs: the tree material library (specs/env/trees.json -> materials) as KTX2 tiers.
//
// - Three bark scans (Poly Haven, CC0; fetched here, sha256 pinned in specs/env/trees.sources.lock.json):
//   bark_brown_02 (Rob Tuytel) for oak and elm, bark_willow_02 (Charlotte Baglioni) for apple,
//   pine_bark (Dimitrios Savva) for white pine. Muted per spec (saturation, gain, moss green pulled toward grey-brown).
//   Outputs <mat>_base (ETC1S sRGB), <mat>_normal (UASTC+zstd), <mat>_orm (ETC1S linear).
// - tree_cards: the 4x2 twig and needle spray atlas, procedural (own work, seeded SVG strokes), RGBA with the colour
//   filled under the transparent pixels so mip levels do not pick up a dark halo. UASTC+zstd, sRGB with alpha.
// - tree_leaf (ART-17, set-03-frontier and set-08-saratoga): a second 4x2 atlas of full-leaf sprays (oak, chestnut, maple) and
//   wheat, drawn in near-white greys so the glb's baseColorFactor paints the season (summer greens, autumn golds and reds, straw).
//   Written to out/shared/env-leaf/ (not an asset key of any pack; the set builds copy the files they use into their own library).
// Output: out/shared/env/tex/{512,1k,2k}/<mat>_*.ktx2, out/shared/env/tree-materials.json (same entry layout as
// env-materials.json, plus mode "cards", alphaCutoff and factorPaints). State key art12:trees:textures.
// Usage: node assets-src/pipelines/54_tree_textures.mjs [--force]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS_SRC, RAW_DIR, SPECS_DIR, describeOutput, entryIsFresh, inputsHash, log, readJson, rel, sha256File } from './common/state.mjs';
import { findKtx, loadGltfSdk } from './common/tools.mjs';
import { begin, done, fail, getEntry, key } from './common/art12_state.mjs';

const TIERS = ['512', '1k', '2k'];
const OUT = path.join(ASSETS_SRC, 'out', 'shared', 'env');
const CACHE = path.join(ASSETS_SRC, 'work', 'env', 'ktxcache');
const LOCK = path.join(SPECS_DIR, 'env', 'trees.sources.lock.json');
const SLOTS = { diff: 'Diffuse', nor_gl: 'nor_gl', arm: 'arm' };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------ fetch (resumable, pinned)
async function getJson(url) { const r = await fetch(url, { headers: { 'User-Agent': 'campaign-asset-pipeline' } }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); }
async function fetchSources(ids) {
  const lock = existsSync(LOCK) ? readJson(LOCK) : { version: 1, files: {} };
  for (const id of ids) {
    const dir = path.join(RAW_DIR, 'polyhaven', id);
    mkdirSync(dir, { recursive: true });
    let info = null;
    for (const [slot, apiKey] of Object.entries(SLOTS)) {
      const file = path.join(dir, `${id}_${slot}_2k.jpg`);
      const pinned = lock.files[rel(file)];
      if (!existsSync(file) || (pinned && (await sha256File(file)) !== pinned.sha256)) {
        info ??= await getJson(`https://api.polyhaven.com/files/${id}`);
        const url = info[apiKey]?.['2k']?.jpg?.url;
        if (!url) throw new Error(`${id}: no 2k jpg for ${apiKey}`);
        log(`  ${id}: downloading ${slot}`);
        const r = await fetch(url, { headers: { 'User-Agent': 'campaign-asset-pipeline' } });
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      const sha = await sha256File(file);
      if (pinned && pinned.sha256 !== sha) throw new Error(`${rel(file)}: sha256 differs from the pinned value`);
      lock.files[rel(file)] = pinned ?? { sha256: sha, license: 'CC0-1.0', licenseUrl: 'https://polyhaven.com/license', page: `https://polyhaven.com/a/${id}` };
    }
  }
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
}

// ------------------------------------------------------------------ bark adjust
async function barkAlbedo(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, out = Buffer.alloc(n * 3);
  const sat = cfg.saturation ?? 1, gain = cfg.gain ?? 1, moss = cfg.mossFix ?? 0;
  let meanLin = 0;
  for (let i = 0; i < n; i++) {
    let r = data[i * 3] / 255, g = data[i * 3 + 1] / 255, b = data[i * 3 + 2] / 255;
    if (moss > 0) { const over = clamp((g - Math.max(r, b)) * 6); g = g + ((r * 0.55 + b * 0.45) - g) * moss * over; if (g > r) g = r * 0.97 + g * 0.03; }
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = clamp((l + (r - l) * sat) * gain); g = clamp((l + (g - l) * sat) * gain); b = clamp((l + (b - l) * sat) * gain);
    out[i * 3] = Math.round(r * 255); out[i * 3 + 1] = Math.round(g * 255); out[i * 3 + 2] = Math.round(b * 255);
    meanLin += srgbToLin(r) * 0.2126 + srgbToLin(g) * 0.7152 + srgbToLin(b) * 0.0722;
  }
  return { raw: out, w: info.width, meanLinear: meanLin / n };
}
async function ormFromArm(sharp, file, cfg) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, out = Buffer.alloc(n * 3);
  const lo = cfg.min ?? 0.8, hi = cfg.max ?? 1.0;
  for (let i = 0; i < n; i++) { out[i * 3] = data[i * 3]; out[i * 3 + 1] = Math.round((lo + (hi - lo) * (data[i * 3 + 1] / 255)) * 255); out[i * 3 + 2] = 0; }
  return { raw: out, w: info.width };
}

// ------------------------------------------------------------------ the spray-card atlas (SVG strokes, seeded)
const f1 = (x) => x.toFixed(1);
function twig(rnd, x0, y0, ang, len, w0, depth, col, out, nodes) {
  // a gently curved axis built from short segments with tapering width; side twigs from the nodes
  const segs = Math.max(4, Math.round(len / 22));
  let x = x0, y = y0, a = ang;
  const pts = [[x, y]];
  for (let i = 0; i < segs; i++) {
    a += (rnd() - 0.5) * 0.22;
    x += Math.sin(a) * len / segs; y -= Math.cos(a) * len / segs;
    pts.push([x, y]);
  }
  for (let i = 0; i < segs; i++) {
    const wA = w0 * (1 - i / segs * 0.7);
    out.push(`<line x1="${f1(pts[i][0])}" y1="${f1(pts[i][1])}" x2="${f1(pts[i + 1][0])}" y2="${f1(pts[i + 1][1])}" stroke="${col}" stroke-width="${f1(Math.max(2.2, wA))}" stroke-linecap="round"/>`);
  }
  nodes.push({ x: pts[segs][0], y: pts[segs][1], a, tip: true, depth });
  if (depth > 0) {
    for (let i = 1; i < segs; i++) {
      if (rnd() < 0.62) {
        const side = rnd() < 0.5 ? -1 : 1;
        const sa = a + side * (0.5 + rnd() * 0.55);
        twig(rnd, pts[i][0], pts[i][1], sa, len * (0.34 + rnd() * 0.22), w0 * 0.55, depth - 1, col, out, nodes);
      } else nodes.push({ x: pts[i][0], y: pts[i][1], a, tip: false, depth });
    }
  }
}
function cellSvg(kind, ox, oy, S, seed) {
  const rnd = mulberry(seed);
  const out = [], nodes = [];
  const px = (x) => ox + x * S / 512, py = (y) => oy + y * S / 512; // cell coordinates 0..512
  const buf = [];
  const base = [256 + (rnd() - 0.5) * 30, 506];
  if (kind.startsWith('pine')) {
    const dense = kind === 'pine_b';
    const stalk = [];
    twig(rnd, base[0], base[1], (rnd() - 0.5) * 0.1, 400, 8, 0, '#4d3b2d', stalk, []);
    buf.push(...stalk);
    const cols = ['#4f7059', '#466652', '#5a7d62', '#3f5f4a', '#628468', '#6e9272'];
    // soft tufts: radial fans of long needles at the stalk, a larger one at the tip (white pine, five needles to a fascicle)
    const tufts = dense ? 6 : 5;
    for (let t = 0; t < tufts; t++) {
      const f = (t + 0.5) / tufts, cy = 470 - f * 360, cx = base[0] + Math.sin(f * 2.2 + seed) * 8;
      const R = (t === tufts - 1 ? 120 : 105 - f * 20) * (0.9 + 0.2 * rnd()), n = t === tufts - 1 ? 70 : 56;
      for (let i = 0; i < n; i++) {
        const a2 = (i / n) * Math.PI * 2 + rnd() * 0.2, L = R * (0.55 + 0.45 * rnd()), sy = 0.78;
        const ex = cx + Math.sin(a2) * L, ey = cy - Math.cos(a2) * L * sy + (Math.cos(a2) < 0 ? 14 : 0);
        buf.push(`<line x1="${f1(cx)}" y1="${f1(cy)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="${cols[Math.floor(rnd() * cols.length)]}" stroke-width="${f1(2.8 + rnd() * 1.2)}" stroke-linecap="round"/>`);
      }
      buf.push(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R * 0.28)}" fill="#486a52"/>`);
    }
    return `<svg x="${ox}" y="${oy}" width="${S}" height="${S}" viewBox="0 0 512 512" overflow="hidden">${buf.join('')}</svg>`;
  }
  const twigCol = { bare_a: '#4a3b30', bare_b: '#3f332b', bud_a: '#54402f', elm_flower: '#4d3b32', apple_bud: '#473a30', oak_catkin: '#52402f' }[kind];
  twig(rnd, base[0], base[1], (rnd() - 0.5) * 0.18, 330, 9, 3, twigCol, out, nodes);
  const deco = [];
  const blob = (x, y, rx, ry, rot, col, op = 1) => deco.push(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" transform="rotate(${f1(rot)} ${f1(x)} ${f1(y)})" fill="${col}" opacity="${op}"/>`);
  for (const n of nodes) {
    const deg = n.a * 180 / Math.PI;
    if (kind === 'bare_a' || kind === 'bare_b') {
      blob(n.x, n.y, 4.2, 7.5, deg, '#5e4332');
      if (n.tip) blob(n.x + Math.sin(n.a) * 8, n.y - Math.cos(n.a) * 8, 3.8, 8.5, deg, '#6b4c38');
    } else if (kind === 'bud_a') {
      blob(n.x, n.y, 5, 8.5, deg, '#7a5638');
      if (n.tip || rnd() < 0.5) { blob(n.x + Math.sin(n.a) * 9, n.y - Math.cos(n.a) * 9, 5.5, 11, deg, '#86603e'); for (let k = 0; k < 2; k++) blob(n.x + (rnd() - 0.5) * 22, n.y - 8 - rnd() * 12, 10, 5.5, deg + (rnd() - 0.5) * 90, rnd() < 0.6 ? '#93a45e' : '#a8b06a', 0.95); }
    } else if (kind === 'elm_flower') {
      const k = n.tip ? 5 : 2;
      for (let j = 0; j < k; j++) blob(n.x + (rnd() - 0.5) * 30, n.y + (rnd() - 0.5) * 26, 5.5 + rnd() * 4, 5.5 + rnd() * 4, 0, ['#82392f', '#974638', '#6f2f2c', '#a0553f'][Math.floor(rnd() * 4)]);
    } else if (kind === 'apple_bud') {
      const k = n.tip ? 3 : 1;
      for (let j = 0; j < k; j++) { const bx = n.x + (rnd() - 0.5) * 26, by = n.y + (rnd() - 0.5) * 22; blob(bx, by, 8.5, 11, 0, ['#dfa0ae', '#efcdd3', '#cc8497'][Math.floor(rnd() * 3)]); if (rnd() < 0.4) blob(bx + 5, by - 9, 11, 5.5, rnd() * 180, '#7b974b'); }
    } else if (kind === 'oak_catkin') {
      blob(n.x, n.y, 5, 8, deg, '#74513a');
      if (n.tip || rnd() < 0.35) { const k = n.tip ? 3 : 1; for (let j = 0; j < k; j++) { const cx = n.x + (rnd() - 0.5) * 20; blob(cx, n.y + 22 + rnd() * 6, 4.2, 26 + rnd() * 10, (rnd() - 0.5) * 24, rnd() < 0.5 ? '#b4b46a' : '#a3a65a'); } }
    }
  }
  return `<svg x="${ox}" y="${oy}" width="${S}" height="${S}" viewBox="0 0 512 512" overflow="hidden">${out.join('')}${deco.join('')}</svg>`;
}
// ------------------------------------------------------------------ full-leaf spray cells (grey, tinted by the glb's factor)
function leafPoly(kind, L, W) {
  const pts = [];
  const N = 28;
  if (kind === 'oak') {
    // lobed oblong leaf: a sine-modulated width profile, base at (0,0), tip at (0,-L)
    const w = (t) => (W / 2) * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 + 0.3 * Math.sin(6.5 * Math.PI * t));
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([-w(t), -L * t]); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push([w(t), -L * t]); }
  } else if (kind === 'chestnut') {
    const w = (t) => (W / 2) * Math.sin(Math.PI * Math.pow(t, 0.85)) * (1 + 0.1 * Math.sin(26 * Math.PI * t));
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([-w(t), -L * t]); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push([w(t), -L * t]); }
  } else if (kind === 'elm') {
    // ART-25 elm: an oval leaf, widest below the middle, finely toothed
    const w = (t) => (W / 2) * Math.sin(Math.PI * Math.pow(t, 0.72)) * (1 + 0.07 * Math.sin(34 * Math.PI * t));
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([-w(t) * 0.92, -L * t]); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push([w(t), -L * t]); }
  } else if (kind === 'apple') {
    // ART-25 apple: a short broad oval with a pointed tip, finely scalloped
    const w = (t) => (W / 2) * Math.sin(Math.PI * Math.pow(t, 0.9)) * (1 + 0.05 * Math.sin(26 * Math.PI * t));
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([-w(t), -L * t]); }
    for (let i = N; i >= 0; i--) { const t = i / N; pts.push([w(t), -L * t]); }
  } else {
    // maple: five lobes from the stalk, serrated
    for (let i = 0; i <= 60; i++) {
      const th = (-115 + (230 * i) / 60) * Math.PI / 180;
      const r = L * (0.42 + 0.58 * Math.pow(Math.abs(Math.cos(2.5 * th)), 1.4)) * (1 + 0.05 * Math.sin(34 * th)) * (Math.abs(th) > 1.5 ? 0.55 : 1);
      pts.push([Math.sin(th) * r * (W / L), -Math.cos(th) * r]);
    }
  }
  return pts;
}
function leafSvg(kind, rnd, x, y, ang, L, W, tones) {
  const pts = leafPoly(kind, L, W).map(([px, py]) => `${f1(px)},${f1(py)}`).join(' ');
  const tone = tones[Math.floor(rnd() * tones.length)];
  const vein = kind === 'maple' ? '' : `<line x1="0" y1="0" x2="0" y2="${f1(-L * 0.92)}" stroke="#f4f4f4" stroke-width="${f1(Math.max(1.4, L * 0.025))}" opacity="0.7"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(ang * 180 / Math.PI)})"><polygon points="${pts}" fill="${tone}" stroke="#a8a8a8" stroke-width="1.1"/>${vein}</g>`;
}
function leafCell(kind, ox, oy, S, seed) {
  const rnd = mulberry(seed);
  const [species, variant] = kind.split('_');
  const buf = [];
  const tones = ['#e9e9e9', '#dcdcdc', '#f1f1f1', '#cfcfcf', '#e2e2e2'];
  if (species === 'wheat') {
    const n = variant === 'a' ? 22 : 17;
    for (let i = 0; i < n; i++) {
      const x0 = 256 + (rnd() - 0.5) * 150, a = (rnd() - 0.5) * 0.5, len = 290 + rnd() * 150, bend = (rnd() - 0.5) * 70;
      const x1 = x0 + Math.sin(a) * len + bend, y1 = 510 - Math.cos(a) * len;
      const cx = x0 + bend * 0.2, cy = 510 - len * 0.55;
      buf.push(`<path d="M${f1(x0)} 512 Q${f1(cx)} ${f1(cy)} ${f1(x1)} ${f1(y1)}" stroke="#a6a6a6" stroke-width="${f1(2.4 + rnd() * 1.0)}" fill="none" stroke-linecap="round"/>`);
      const th = Math.atan2(x1 - cx, cy - y1) * 180 / Math.PI;
      buf.push(`<g transform="translate(${f1(x1)} ${f1(y1)}) rotate(${f1(th)})"><ellipse cx="0" cy="-26" rx="6.5" ry="24" fill="${tones[Math.floor(rnd() * tones.length)]}" stroke="#bdbdbd" stroke-width="1"/>${[-1, 1].map((sd) => `<line x1="${sd * 3}" y1="-14" x2="${sd * 9}" y2="-70" stroke="#cfcfcf" stroke-width="1.3"/>`).join('')}</g>`);
      if (rnd() < 0.5) buf.push(`<g transform="translate(${f1(x0 + Math.sin(a) * len * 0.3)} ${f1(510 - Math.cos(a) * len * 0.3)}) rotate(${f1(a * 180 / Math.PI + (rnd() < 0.5 ? -38 : 38))})"><polygon points="0,0 -4,-60 0,-120 4,-60" fill="#d4d4d4"/></g>`);
    }
    return `<svg x="${ox}" y="${oy}" width="${S}" height="${S}" viewBox="0 0 512 512" overflow="hidden">${buf.join('')}</svg>`;
  }
  // a woody spray: main twig, side twigs, leaves along them and a cluster at every tip
  const dims = { oak: [66, 36], chestnut: [88, 24], maple: [54, 54], elm: [58, 30], apple: [46, 30] }[species];
  const out = [], nodes = [];
  twig(rnd, 256 + (rnd() - 0.5) * 30, 506, (rnd() - 0.5) * 0.16, 330, 8, 2, '#8d8d8d', out, nodes);
  buf.push(...out);
  const leaves = [];
  const dense = variant === 'a' ? 1.0 : 0.82;
  for (const n of nodes) {
    const k = n.tip ? Math.round(4 * dense) : (rnd() < 0.55 ? 2 : 1);
    for (let j = 0; j < k; j++) {
      const a = (n.tip ? (j - (k - 1) / 2) * 0.7 : (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.7)) + n.a + (rnd() - 0.5) * 0.3;
      const sc = (n.tip ? 1.0 : 0.85) * (0.82 + rnd() * 0.36);
      leaves.push(leafSvg(species, rnd, n.x, n.y, a, dims[0] * sc, dims[1] * sc, tones));
    }
  }
  return `<svg x="${ox}" y="${oy}" width="${S}" height="${S}" viewBox="0 0 512 512" overflow="hidden">${buf.join('')}${leaves.join('')}</svg>`;
}
function atlasSvg(atlas, px) {
  const [W, H] = px, S = W / atlas.cols;
  const parts = [];
  for (const [name, idx] of Object.entries(atlas.cells)) {
    const c = idx % atlas.cols, r = Math.floor(idx / atlas.cols);
    const leaf = /^(oak|chestnut|maple|wheat|elm|apple)_[ab]$/.test(name);
    parts.push((leaf ? leafCell : cellSvg)(name, c * S, r * S, S, (leaf ? 1777 : 1775) + idx * 131));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`;
}
function fillUnderAlpha(raw, n) {
  let r = 0, g = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) if (raw[i * 4 + 3] > 200) { r += raw[i * 4]; g += raw[i * 4 + 1]; b += raw[i * 4 + 2]; c++; }
  const m = c ? [Math.round(r / c), Math.round(g / c), Math.round(b / c)] : [90, 100, 70];
  for (let i = 0; i < n; i++) if (raw[i * 4 + 3] < 8) { raw[i * 4] = m[0]; raw[i * 4 + 1] = m[1]; raw[i * 4 + 2] = m[2]; }
  return raw;
}

function ktxArgs(codec, linear, alpha) {
  const fmt = `R8G8B8${alpha ? 'A8' : ''}_${linear ? 'UNORM' : 'SRGB'}`;
  const args = ['create', '--format', fmt, '--assign-tf', linear ? 'linear' : 'srgb', '--generate-mipmap', '--mipmap-wrap', 'clamp'];
  if (codec === 'uastc') args.push('--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2.0', '--zstd', '18');
  else args.push('--encode', 'basis-lz', '--clevel', '2', '--qlevel', linear ? '224' : '200');
  return args;
}

async function main() {
  const spec = readJson(path.join(SPECS_DIR, 'env', 'trees.json'));
  const ktx = findKtx();
  if (!ktx) throw new Error('ktx (KTX-Software) not found; tree textures are KTX2 only');
  const sdk = await loadGltfSdk();
  const { sharp } = sdk;
  const ids = [...new Set(Object.values(spec.materials).map((m) => m.source).filter(Boolean))];
  await fetchSources(ids);
  const raws = ids.flatMap((id) => Object.keys(SLOTS).map((s) => path.join(RAW_DIR, 'polyhaven', id, `${id}_${s}_2k.jpg`)));
  const self = new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const hash = await inputsHash([...raws, path.join(SPECS_DIR, 'env', 'trees.json'), self], {});
  const k = key('trees', 'textures');
  if (!process.argv.includes('--force') && (await entryIsFresh(getEntry(k), hash))) { log('54_tree_textures: fresh'); return; }
  begin(k, hash);
  const tmp = path.join(os.tmpdir(), `artpipe-tree-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  const outputs = [];
  const outOf = (m) => (m.outDir ? path.join(ASSETS_SRC, 'out', ...m.outDir.split('/')) : OUT);
  const reports = {};
  const encode = async (png, name, tier, codec, linear, alpha, outDir = OUT) => {
    const file = path.join(outDir, 'tex', tier, `${name}.ktx2`);
    mkdirSync(path.dirname(file), { recursive: true });
    const ck = createHash('sha256').update(readFileSync(png)).update(JSON.stringify(ktxArgs(codec, linear, alpha))).update(ktx.version ?? '').digest('hex').slice(0, 24);
    const cached = path.join(CACHE, `${ck}.ktx2`);
    if (existsSync(cached)) copyFileSync(cached, file);
    else {
      const r = spawnSync(ktx.path, [...ktxArgs(codec, linear, alpha), png, file], { encoding: 'utf8', windowsHide: true });
      if (r.status !== 0) throw new Error(`ktx create failed for ${name} ${tier}: ${r.stderr || r.stdout}`);
      mkdirSync(CACHE, { recursive: true });
      copyFileSync(file, cached);
    }
    outputs.push(file);
    const bytes = readFileSync(file).length;
    (reports[outDir] ??= { bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) }).bytesPerTier[tier] += bytes;
    return bytes;
  };
  try {
    for (const [id, m] of Object.entries(spec.materials)) {
      const outDir = outOf(m);
      const entry = { title: m.title, source: m.source ?? null, procedural: !m.source, tileM: m.tileM ?? [1, 1], mode: m.mode ?? 'natural', normalScale: m.normalScale, maps: {} };
      if (m.mode === 'cards') {
        entry.alphaCutoff = m.alphaCutoff; entry.factorPaints = m.factorPaints ?? { warm: [1, 1, 1] }; entry.meanAlbedoLinear = 0.12;
        entry.maps.base = {};
        for (const tier of TIERS) {
          const px = m.tierPx[tier];
          const svg = atlasSvg(spec[m.atlas ?? 'atlas'], px);
          const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          fillUnderAlpha(data, info.width * info.height);
          const png = path.join(tmp, `${id}_${tier}.png`);
          writeFileSync(png, await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer());
          if (process.env.ART12_DEBUG_PNG && tier === '2k') copyFileSync(png, path.join(ASSETS_SRC, 'out', 'env2', `${id === 'tree_cards' ? 'tree_cards' : id}_atlas.png`));
          entry.maps.base[tier] = { px: `${info.width}x${info.height}`, bytes: await encode(png, `${id}_base`, tier, 'uastc', false, true, outDir), codec: 'uastc' };
        }
      } else {
        const src = (s) => path.join(RAW_DIR, 'polyhaven', m.source, `${m.source}_${s}_2k.jpg`);
        const alb = await barkAlbedo(sharp, src('diff'), m.adjust ?? {});
        const nor = await sharp(src('nor_gl')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const orm = await ormFromArm(sharp, src('arm'), m.roughness ?? {});
        entry.meanAlbedoLinear = +alb.meanLinear.toFixed(4);
        const maps = { base: { raw: alb.raw, w: alb.w, codec: 'etc1s', linear: false, tierPx: m.tierPx }, normal: { raw: nor.data, w: nor.info.width, codec: 'uastc', linear: true, tierPx: m.normalTierPx }, orm: { raw: orm.raw, w: orm.w, codec: 'etc1s', linear: true, tierPx: m.ormTierPx } };
        for (const [slot, mp] of Object.entries(maps)) {
          entry.maps[slot] = {};
          for (const tier of TIERS) {
            const px = mp.tierPx[tier];
            const png = path.join(tmp, `${id}_${slot}_${tier}.png`);
            writeFileSync(png, await sharp(mp.raw, { raw: { width: mp.w, height: mp.w, channels: 3 } }).resize({ width: px, height: px, fit: 'fill', kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
            entry.maps[slot][tier] = { px, bytes: await encode(png, `${id}_${slot}`, tier, mp.codec, mp.linear, false, outDir), codec: mp.codec };
          }
        }
      }
      (reports[outDir] ??= { bytesPerTier: Object.fromEntries(TIERS.map((t) => [t, 0])) }).materials ??= {};
      reports[outDir].materials[id] = entry;
      log(`  ${id}: ` + Object.entries(entry.maps).map(([s, t]) => `${s} ${TIERS.map((x) => `${(t[x].bytes / 1024).toFixed(0)}KB`).join('/')}`).join(', '));
    }
  } catch (err) { fail(k, err); throw err; } finally { rmSync(tmp, { recursive: true, force: true }); }
  const bytesInfo = {};
  for (const [dir, r] of Object.entries(reports)) {
    const report = { version: spec.version, materials: r.materials ?? {}, bytesPerTier: r.bytesPerTier };
    const reportFile = path.join(dir, dir === OUT ? 'tree-materials.json' : 'leaf-materials.json');
    mkdirSync(dir, { recursive: true });
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    outputs.push(reportFile);
    bytesInfo[rel(dir)] = report.bytesPerTier;
    log(`  ${rel(dir)} textures per tier: ${TIERS.map((t) => `${t} ${(report.bytesPerTier[t] / 1048576).toFixed(2)} MB`).join(', ')}`);
  }
  const desc = {};
  for (const f of outputs) desc[rel(f)] = await describeOutput(f);
  done(k, hash, { outputs: desc, info: { bytesPerTier: bytesInfo } });
  log('54_tree_textures: OK');
}
main().catch((e) => { console.error(`[pipeline] 54_tree_textures FAILED: ${e.stack || e}`); process.exit(1); });
