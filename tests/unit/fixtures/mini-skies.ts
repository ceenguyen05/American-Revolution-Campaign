/** A three-mood sky document for the environment tests (night moon, dawn sun, noon sun, hours 22 to 36). */
const grade = (g: number) => ({
  gain: [g, g, g],
  lift: [0, 0, 0],
  gamma: 1,
  saturation: 1,
  tint: [1, 1, 1],
  shadowTint: [0, 0, 0],
  blackLift: 0,
});

function mood(
  body: 'sun' | 'moon',
  intensity: number,
  horizon: string,
  stars: number,
  ev: number,
  g: number,
) {
  return {
    title: body,
    body,
    light: { color: '#ffffff', intensity, azimuthDeg: 100, elevationDeg: 10 },
    hemisphere: { sky: '#8090ff', ground: '#202020', intensity: 0.5 },
    envIntensity: 0.2,
    fog: { color: '#808080', near: 30, far: 300, density: 0.001, height: 10 },
    background: { zenith: '#000000', horizon, stars },
    exposureEV: ev,
    grade: grade(g),
  };
}

/** Night moon, dawn sun, noon sun on a clock from hour 22 to 36. */
export function mini() {
  return {
    moods: {
      night: mood('moon', 0.5, '#101020', 1, 1.5, 0.9),
      dawn: mood('sun', 1, '#c0a090', 0.1, 0.7, 1),
      noon: mood('sun', 3, '#c0d0e0', 0, -0.2, 1.1),
    },
    keyframes: [
      {
        id: 'a',
        hour: 22,
        mood: 'night',
        azimuthDeg: 110,
        elevationDeg: 4,
        moonPhase: 'waning_gibbous_88',
      },
      {
        id: 'b',
        hour: 26,
        mood: 'night',
        azimuthDeg: 150,
        elevationDeg: 24,
        moonPhase: 'waning_gibbous_88',
      },
      {
        id: 'c',
        hour: 29,
        mood: 'dawn',
        azimuthDeg: 72,
        elevationDeg: 0,
        moonPhase: 'waning_gibbous_86',
      },
      { id: 'd', hour: 36, mood: 'noon', azimuthDeg: 180, elevationDeg: 58 },
    ],
    textures: { moon: { recommendedDisplayScale: 2.4, angularDiameterDeg: 0.52 } },
    moonCells: [
      { phase: 'waning_gibbous_88', cell: 0, cols: 2 },
      { phase: 'waning_gibbous_86', cell: 1, cols: 2 },
    ],
  };
}
