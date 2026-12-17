// J-7 static check: does the marker of an objective sit inside the zone the objective needs?
// Run from the repo root after `source /mnt/nvme/tools/arc-env.sh`:  node tests/e2e/jetson/tools/marker-check.mjs
// A marker outside its own objective's zone sends a player to a spot that does not complete it.
const root = process.cwd();
const { createServer } = await import(`${root}/node_modules/vite/dist/node/index.js`);
const server = await createServer({ root, configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
const defs = [];
for (const m of ['/src/missions/data/index.ts', '/src/missions/data/unreleased.ts'])
  for (const v of Object.values(await server.ssrLoadModule(m))) for (const d of Array.isArray(v) ? v : [v]) if (d && d.outcomes && d.id && !defs.some((x) => x.id === d.id)) defs.push(d);

const centre = (z) => {
  if (z.shape === 'polygon') return { x: z.points.reduce((s, p) => s + p.x, 0) / z.points.length, z: z.points.reduce((s, p) => s + p.z, 0) / z.points.length };
  return { x: z.center.x, z: z.center.z };
};
/** Signed distance outside the zone (negative = inside by that much), m. */
const outside = (z, x, zz) => {
  if (z.shape === 'circle') return Math.hypot(x - z.center.x, zz - z.center.z) - z.radius;
  if (z.shape === 'box') {
    const r = ((z.headingDeg ?? 0) * Math.PI) / 180;
    const dx = x - z.center.x, dz = zz - z.center.z;
    const lx = dx * Math.cos(r) - dz * Math.sin(r), lz = dx * Math.sin(r) + dz * Math.cos(r);
    return Math.max(Math.abs(lx) - z.size.x / 2, Math.abs(lz) - z.size.z / 2);
  }
  const pts = z.points;
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.z > zz !== b.z > zz && x < ((b.x - a.x) * (zz - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    const vx = b.x - a.x, vz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (zz - a.z) * vz) / (vx * vx + vz * vz || 1)));
    best = Math.min(best, Math.hypot(x - (a.x + t * vx), zz - (a.z + t * vz)));
  }
  return inside ? -best : best;
};
const zonesOf = (c, out) => {
  if (!c) return;
  if (c.kind === 'inZone' && (!c.who || c.who === 'player')) out.push(c.zone);
  if (c.of) for (const k of Array.isArray(c.of) ? c.of : [c.of]) if (k.kind !== 'not') zonesOf(k, out);
};
const rows = [];
for (const d of defs.sort((a, b) => a.order - b.order)) {
  const maps = [d.map, ...(d.stages ?? []).map((s) => s.map)];
  const zone = (id) => maps.flatMap((m) => m.zones).find((z) => z.id === id);
  const marker = (id) => maps.flatMap((m) => m.markers).find((k) => k.id === id);
  for (const o of d.objectives) {
    if (!o.marker) continue;
    const k = marker(o.marker);
    if (!k) { rows.push(`M${d.order} ${o.id}: marker ${o.marker} is not defined`); continue; }
    const at = typeof k.at === 'string' ? centre(zone(k.at)) : k.at;
    const zs = [];
    zonesOf(o.completeWhen, zs);
    if (zs.length === 0) continue;
    const dist = zs.map((id) => ({ id, d: outside(zone(id), at.x, at.z) }));
    const best = dist.reduce((a, b) => (a.d < b.d ? a : b));
    if (best.d > -2) rows.push(`M${d.order} ${d.id} ${o.id} (${o.kind}): marker ${o.marker} at (${at.x},${at.z}) is ${best.d > 0 ? best.d.toFixed(1) + ' m outside' : 'only ' + (-best.d).toFixed(1) + ' m inside'} ${best.id}`);
  }
}
console.log(rows.join('\n') || 'none');
await server.close();
