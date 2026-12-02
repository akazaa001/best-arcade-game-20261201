// Lanternfall tuning: every number that shapes a run lives here, so the
// simulation, renderer and screenshot staging all read the same values.

export const FIELD = { width: 960, height: 640 };
export const STEP = 1 / 60;
export const BEST_KEY = 'lanternfall-best';
export const START_LIVES = 3;
export const MAX_LIVES = 5;

export const PLAYER = {
  radius: 15,
  speed: 292,
  accel: 2400,
  fireEvery: 0.13,
  bulletSpeed: 640,
  dashTime: 0.16,
  dashSpeed: 880,
  dashCooldown: 0.85,
  invulnerableAfterHit: 1.6,
};

export const COMBO = {
  window: 2.6, // seconds to keep a chain alive
  maxMultiplier: 8,
  killsPerStep: 4, // kills needed to raise the multiplier by one
};

export const ENEMY_TYPES = {
  shard: { radius: 21, hp: 2, speed: 96, score: 100, color: '#ff4d6d' },
  darter: { radius: 17, hp: 1, speed: 78, score: 150, color: '#ffb703' },
  splitter: { radius: 29, hp: 4, speed: 62, score: 200, color: '#c77dff' },
  spitter: { radius: 22, hp: 3, speed: 70, score: 250, color: '#06d6a0' },
  mite: { radius: 12, hp: 1, speed: 168, score: 60, color: '#ff8fa3' },
  warden: { radius: 58, hp: 90, speed: 34, score: 5000, color: '#f72585' },
};

export const WAVE = {
  baseCount: 7,
  countPerWave: 3,
  spawnEvery: 0.85,
  bossEvery: 5,
  clearPause: 1.8,
};

export const COLORS = {
  ink: '#070b1d',
  deep: '#0d1440',
  reef: '#123a6d',
  gold: '#ffd166',
  cream: '#fff3d6',
  cyan: '#4cc9f0',
  danger: '#ff4d6d',
};
