// Scene definitions for tools/check_env2.mjs (ART-12): the slice set pieces assembled from the kits, one cell per mood
// and view. Positions are metres, x east, z south (so a building front, which faces +z, looks south); ry turns an
// object about Y (ry = PI turns the front to the north). Layouts are test dressing, not level layout (G, the level
// team places the real ones from the mission scripts).
export function scenes(kit) {
  const has = (id) => !!kit[id];
  const P = (id, x, z, ry = 0, extra = {}) => ({ id, x, z, ry, ...extra });
  const row = (id, n, x0, z, dx, ry = 0, extra = {}) => Array.from({ length: n }, (_, i) => P(id, x0 + i * dx, z, ry, extra));
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const trees = (ids, n, cx, cz, rx, rz, minD = 5, avoid = []) => {
    const out = [];
    for (let i = 0; i < n * 8 && out.length < n; i++) {
      const x = cx + (rnd() - 0.5) * 2 * rx, z = cz + (rnd() - 0.5) * 2 * rz;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < minD)) continue;
      if (avoid.some((a) => Math.hypot(a[0] - x, a[1] - z) < a[2])) continue;
      out.push(P(ids[Math.floor(rnd() * ids.length)], x, z, rnd() * 6.28, { s: 0.85 + rnd() * 0.3 }));
    }
    return out;
  };
  const treeIds = ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b', 'tree_pine_a', 'tree_pine_b', 'tree_apple_a', 'tree_apple_b'].filter(has);
  const bare = ['tree_oak_a', 'tree_oak_b', 'tree_elm_a', 'tree_elm_b'].filter(has);
  const pines = ['tree_pine_a', 'tree_pine_b'].filter(has);
  const apples = ['tree_apple_a', 'tree_apple_b'].filter(has);
  const out = [];

  // ---------------------------------------------------------------- Boston at night (M10 stage 1)
  const northEnd = () => [
    P('lm_old_north_church', 0, -26, Math.PI, { lit: true }),
    ...row('bos_townhouse_brick', 3, -28, 4, 12, 0, { lit: true }).map((p, i) => ({ ...p, id: i === 1 ? 'bos_townhouse_brick_narrow' : p.id, lit: i !== 2 })),
    P('lm_revere_house', 22, -2, Math.PI * 0.5, { lit: true }),
    P('bos_wood_gambrel', -24, -14, Math.PI * 0.5, { lit: true }),
    P('bos_charlestown_house', 24, -16, -Math.PI * 0.5),
    P('lm_lantern_hand', -3.5, 5.5, 0, { glow: 3 }),
    P('lm_lantern_hand', 6, 7.2, 0, { glow: 3 }),
  ].filter((p) => has(p.id));
  if (has('lm_old_north_church')) {
    out.push({
      file: 'boston_night.png',
      job: { cols: 1, cw: 1500, ch: 760, shadows: false, cells: [
        { mood: 'night_moonrise', ground: 'grass', road: { x: 0, z: 9, rot: 0 }, place: northEnd(), lamps: [{ p: [-3.5, 0.4, 5.5], i: 5, d: 9 }, { p: [6, 0.4, 7.2], i: 5, d: 9 }], pos: [-6, 1.7, 22], lookAz: 8, lookEl: 12, fov: 66, label: 'North End street at moonrise (22:00), Old North behind, lit windows, hand lanterns' },
        { mood: 'night_moonrise', ground: 'grass', place: northEnd(), pos: [4, 2.0, -3], lookAz: 360, lookEl: 40, fov: 56, label: 'The steeple from the churchyard (the belfry louvres; steeple lantern anchors on the belfry faces)' },
        { mood: 'night_moonrise', ground: 'water', place: [P('lm_wharf_pier_a', -8, 0, -Math.PI * 0.5), P('lm_wharf_pier_b', 8, 14, 0.2), ...(has('lm_headstones_copps_a') ? [P('lm_headstones_copps_a', -22, -18), P('lm_headstones_copps_b', -16, -22, 0.3), P('lm_burying_gate', -19, -10)] : []), P('bos_warehouse', -22, 8, Math.PI * 0.5), P('lm_old_north_church', 40, 90, Math.PI)].filter((p) => has(p.id)), pos: [-8, 2.0, 11], lookAz: 118, lookEl: 4, fov: 62, label: 'The north shore wharf, moon 1 to 7 degrees up (22:00), the water and the church spire inland' },
      ] },
    });
  }

  // ---------------------------------------------------------------- Lexington green (M11), three light moods
  const green = () => [
    P('lm_lexington_meetinghouse', 8, -4, 0.5, { lit: false }),
    P('lm_belfry_green', -14, 6, 0.2),
    P('lm_buckman_tavern', 52, -34, Math.PI * 0.5 + 0.05, { lit: true }),
    P('lm_hancock_clarke_house', 90, -150, 0.2, { lit: true }),
    P('bldg_farmhouse_saltbox', -50, -42, 0.1),
    P('bldg_barn', -80, -30, 0.5),
    ...row('wall_stone_a', 24, -70, 32, 4, 0).map((p, i) => ({ ...p, id: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'][i % 3] })),
    ...row('fence_split_rail_a', 16, -50, -20, 3, 0).map((p, i) => ({ ...p, id: i % 2 ? 'fence_split_rail_b' : 'fence_split_rail_a' })),
    P('lm_headstones_lex_a', -34, -52), P('lm_headstones_lex_b', -28, -58, 0.3),
    ...trees([...bare, ...pines, ...apples], 22, 10, -30, 110, 90, 7, [[8, -4, 14], [-14, 6, 6], [52, -34, 14], [60, 5, 10]]),
    ...trees(bare, 5, 40, 22, 60, 8, 12, [[8, -4, 14], [52, -34, 14]]),
  ].filter((p) => has(p.id));
  const greenCam = { pos: [22, 1.7, 40], lookAz: 296, lookEl: 6, fov: 62 };
  if (has('lm_buckman_tavern')) {
    out.push({
      file: 'lexington_dawn.png',
      job: { cols: 1, cw: 1500, ch: 620, shadows: true, cells: [
        { mood: 'predawn_blue', road: { x: 20, z: 12, rot: 0 }, place: green(), lamps: [{ p: [50, 1.2, -26], i: 7, d: 14 }], ...greenCam, label: 'Lexington Green 04:30, nautical twilight (predawn_blue): the tavern lit, moon high in the south-south-west' },
        { mood: 'dawn_civil', road: { x: 20, z: 12, rot: 0 }, place: green(), lamps: [], ...greenCam, label: 'The Green at contact 04:55 (dawn_civil): shapes readable, colours grey, mist' },
        { mood: 'sunrise', road: { x: 20, z: 12, rot: 0 }, place: green(), lamps: [], ...greenCam, label: 'The Green after the volleys 05:10 (sunrise): sun low in the east-north-east, long shadows' },
      ] },
    });
  }

  // ---------------------------------------------------------------- Concord, North Bridge (M12 stage 1) and the road back
  const bridge = () => [
    P('bridge_north_bridge', 0, 0, 0),
    ...row('wall_stone_causeway', 12, -50, -2.6, 4, 0),
    P('lm_old_manse', 60, -42, Math.PI * 0.5 + 0.3),
    P('lm_farmhouse_ell', -52, -34, 0.3), P('lm_farmhouse_ell', -78, -22, -0.2),
    P('bldg_barn', -34, -46, 0.4),
    ...row('fence_split_rail_a', 10, -30, 14, 3, 0).map((p, i) => ({ ...p, id: i % 2 ? 'fence_split_rail_b' : 'fence_split_rail_a' })),
    ...trees([...bare, ...pines, ...apples], 20, 10, -10, 120, 60, 7, [[0, 0, 14], [60, -42, 14], [-52, -34, 10]]),
    ...trees(bare, 4, 62, -46, 30, 24, 10, [[60, -42, 14]]),
  ].filter((p) => has(p.id));
  if (has('lm_old_manse')) {
    out.push({
      file: 'north_bridge_morning.png',
      job: { cols: 1, cw: 1500, ch: 640, shadows: true, cells: [
        { mood: 'morning', place: bridge(), road: { x: 0, z: 0, rot: 0 }, pos: [-30, 1.8, 5], lookAz: 88, lookEl: 3, fov: 62, label: 'North Bridge 09:00 (morning) from the causeway: the Old Manse and elms on the east bank, buds on the oaks' },
        { mood: 'morning', place: bridge(), road: { x: 0, z: 0, rot: 0 }, pos: [-14, 14, 34], lookAz: 52, lookEl: -14, fov: 52, label: 'North Bridge, overview from the ridge side' },
      ] },
    });
    const road = () => [
      ...row('fence_split_rail_a', 14, -40, 7, 3, 0).map((p, i) => ({ ...p, id: i % 2 ? 'fence_split_rail_b' : 'fence_split_rail_a' })),
      ...row('wall_stone_a', 20, -40, -7, 4, 0).map((p, i) => ({ ...p, id: ['wall_stone_a', 'wall_stone_b', 'wall_stone_c'][i % 3] })),
      P('lm_bridge_elm_brook', -6, 0, 0, {}), P('lm_farmhouse_ell', -30, -22, 0.2), P('bldg_barn', 16, -26, 0.4), P('bldg_farmhouse_cape', 40, -20, -0.2), P('lm_milestone', 6, 6.2, 0),
      ...trees([...apples, ...bare, ...pines], 22, 0, -12, 90, 36, 6, [[-6, 0, 10], [-30, -22, 10], [16, -26, 12], [40, -20, 10]]),
    ].filter((p) => has(p.id));
    out.push({
      file: 'road_back_light.png',
      job: { cols: 1, cw: 1500, ch: 520, shadows: true, cells: ['noon', 'afternoon', 'golden'].map((m, i) => ({ mood: m, place: road(), road: { x: 0, z: 0, rot: 0 }, pos: [-44, 1.8, 3], lookAz: 90, lookEl: 4, fov: 62, label: `The road back, ${['noon (12.5 h)', 'afternoon (15 to 17 h)', 'golden (18.4 to 18.9 h)'][i]}: mood ${m}` })) },
    });
  }

  // ---------------------------------------------------------------- the ride: a lone oak on the Neck, moon high
  if (has('tree_oak_a')) {
    out.push({
      file: 'night_ride.png',
      job: { cols: 1, cw: 1500, ch: 620, shadows: false, cells: [
        { mood: 'night_moon_high', ground: 'grass', road: { x: 0, z: 0, rot: 0 }, place: [P('tree_oak_a', 3, -9, 0.4, { s: 1.15 }), ...trees(bare, 6, -30, -30, 50, 20, 14), P('lm_farmhouse_ell', -40, -20, 0.1, { lit: true }), P('lm_milestone', 10, 4.2, 0.3), ...row('wall_stone_a', 8, 8, -4, 4, 0)].filter((p) => has(p.id)), pos: [-34, 2.2, 3], lookAz: 82, lookEl: 8, fov: 64, label: 'The Neck, lone oak and the road, moon 10 degrees up (23:00, night_moon_high)' },
        { mood: 'night_moon_high', ground: 'grass', road: { x: 0, z: 0, rot: 0 }, place: [P('lm_buckman_tavern', 10, -20, 0.1, { lit: true }), P('lm_hancock_clarke_house', -34, -38, 0.3, { lit: true }), P('lm_lantern_hand_lex', -10, 3, 0, { glow: 3 }), ...trees(bare, 5, 30, -10, 30, 10, 9)].filter((p) => has(p.id)), lamps: [{ p: [-10, 0.4, 3], i: 5, d: 9 }], pos: [-26, 1.7, 14], lookAz: 55, lookEl: 6, fov: 64, label: 'Lexington arrival, around midnight (night_moon_high): lit windows, one hand lantern' },
      ] },
    });
  }

  // ---------------------------------------------------------------- an orchard in bud
  if (apples.length) {
    const orchard = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) orchard.push(P(apples[(r + c) % apples.length], -24 + c * 7 + (r % 2) * 3.5 + (rnd() - 0.5) * 1.2, -6 - r * 7 + (rnd() - 0.5) * 1.2, rnd() * 6.28, { s: 0.9 + rnd() * 0.25 }));
    out.push({
      file: 'orchard_spring.png',
      job: { cols: 1, cw: 1500, ch: 600, shadows: true, cells: [
        { mood: 'morning', place: [...orchard, ...trees(bare, 4, 0, -50, 40, 10, 12), P('lm_farmhouse_ell', 30, -48, -0.3), ...row('wall_stone_a', 14, -34, 4, 4, 0)].filter((p) => has(p.id)), pos: [-18, 1.7, 6], lookAz: 60, lookEl: 8, fov: 60, label: 'Orchard in bud, morning: apple rows, bare oak and elm behind, a farmhouse, a stone wall' },
        { mood: 'dawn_civil', place: [...orchard, ...trees(bare, 4, 0, -50, 40, 10, 12), ...row('wall_stone_a', 14, -34, 4, 4, 0)].filter((p) => has(p.id)), pos: [-16, 1.6, 4], lookAz: 70, lookEl: 6, fov: 60, label: 'The same orchard at dawn (dawn_civil)' },
      ] },
    });
  }
  return out;
}

const aimAt = (c) => { const a = (c.lookAz * Math.PI) / 180, e = ((c.lookEl ?? 0) * Math.PI) / 180; return [c.pos[0] + Math.sin(a) * Math.cos(e) * 60, c.pos[1] + Math.sin(e) * 60, c.pos[2] - Math.cos(a) * Math.cos(e) * 60]; };
export function perfScenes(kit) {
  const list = scenes(kit);
  const out = [];
  const lex = list.find((s) => s.file === 'lexington_dawn.png');
  if (lex) {
    const c = lex.job.cells[2];
    out.push({ name: 'lexington_green', scene: { ...c, pos: [22, 1.7, 40], lookAz: 296, lookEl: 6, fov: 62, target: aimAt(c), label: 'perf' } });
  }
  const bos = list.find((s) => s.file === 'boston_night.png');
  if (bos) {
    const c = bos.job.cells[0];
    out.push({ name: 'boston_north_end', scene: { ...c, target: aimAt(c), label: 'perf' } });
  }
  return out;
}
