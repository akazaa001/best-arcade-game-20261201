// The Lanternfall simulation: one lantern-moth, waves of gloom shards, and
// a combo meter that pays for staying close to danger. Pure state and
// fixed-step updates — no canvas, no DOM — so the screenshot staging can
// play the same rules forward with an autopilot.

import { COMBO, ENEMY_TYPES, FIELD, MAX_LIVES, PLAYER, START_LIVES, WAVE } from './config.js';

export const EVENT_KILL = 1;
export const EVENT_HURT = 2;
export const EVENT_OVER = 4;
export const EVENT_PICKUP = 8;
export const EVENT_WAVE_CLEAR = 16;
export const EVENT_BOSS = 32;
export const EVENT_DASH = 64;
export const EVENT_SHOOT = 128;

const TAU = Math.PI * 2;

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function clampToField(body, margin) {
  body.x = Math.min(FIELD.width - margin, Math.max(margin, body.x));
  body.y = Math.min(FIELD.height - margin, Math.max(margin, body.y));
}

/** Which shard kinds a wave may send, and in what proportion. */
function waveRoster(wave) {
  const roster = [['shard', 10]];
  if (wave >= 2) roster.push(['darter', 3 + wave]);
  if (wave >= 3) roster.push(['splitter', 2 + wave]);
  if (wave >= 4) roster.push(['spitter', 2 + wave]);
  if (wave >= 6) roster.push(['mite', wave]);
  return roster;
}

export function createWorld(random) {
  const state = {
    time: 0,
    score: 0,
    lives: START_LIVES,
    wave: 0,
    kills: 0,
    grazes: 0,
    chain: 0,
    chainTimer: 0,
    multiplier: 1,
    shake: 0,
    flash: 0,
    banner: null,
    player: null,
    enemies: [],
    bullets: [],
    enemyBullets: [],
    particles: [],
    pickups: [],
    floaters: [],
    spawnQueue: [],
    spawnTimer: 0,
    clearTimer: 0,
    boss: null,
    over: false,
  };

  function freshPlayer() {
    return {
      x: FIELD.width / 2, y: FIELD.height * 0.62, vx: 0, vy: 0,
      angle: -Math.PI / 2, radius: PLAYER.radius,
      invulnerable: 0, dashTime: 0, dashCooldown: 0, dashAngle: 0,
      fireCooldown: 0, tripleTimer: 0, wingPhase: 0,
    };
  }

  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const a = random.next() * TAU;
      const v = speed * (0.25 + random.next() * 0.85);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: life * (0.5 + random.next() * 0.8), maxLife: life,
        color, size: size * (0.5 + random.next()),
      });
    }
  }

  function floater(x, y, text, color, big = false) {
    state.floaters.push({ x, y, text, color, big, life: big ? 1.5 : 0.95 });
  }

  function banner(text, sub) {
    state.banner = { text, sub, t: 0, life: 2.1 };
  }

  function spawnEnemy(kind, x, y) {
    const spec = ENEMY_TYPES[kind];
    const waveScale = 1 + (state.wave - 1) * 0.06;
    const enemy = {
      kind, x, y, vx: 0, vy: 0,
      radius: spec.radius,
      hp: Math.round(spec.hp * (kind === 'warden' ? 1 + (state.wave / WAVE.bossEvery - 1) * 0.7 : waveScale)),
      maxHp: 0,
      speed: spec.speed * random.range(0.88, 1.12) * (1 + (state.wave - 1) * 0.025),
      score: spec.score,
      color: spec.color,
      phase: random.next() * TAU,
      age: 0,
      enter: 0.55,
      mode: 'chase',
      modeTimer: random.range(0.8, 1.6),
      fireTimer: random.range(1.4, 2.4),
      flash: 0,
      dashAngle: 0,
    };
    enemy.maxHp = enemy.hp;
    state.enemies.push(enemy);
    if (kind === 'warden') state.boss = enemy;
    return enemy;
  }

  function spawnAtEdge(kind) {
    const p = state.player;
    for (let tries = 0; tries < 12; tries += 1) {
      const side = random.int(0, 3);
      const x = side === 0 ? 30 : side === 1 ? FIELD.width - 30 : random.range(40, FIELD.width - 40);
      const y = side === 2 ? 84 : side === 3 ? FIELD.height - 30 : random.range(90, FIELD.height - 40);
      if (Math.hypot(x - p.x, y - p.y) > 240 || tries === 11) {
        spawnEnemy(kind, x, y);
        burst(x, y, ENEMY_TYPES[kind].color, 10, 90, 0.45, 3);
        return;
      }
    }
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = [];
    state.spawnTimer = 0.4;
    state.clearTimer = 0;
    if (wave % WAVE.bossEvery === 0) {
      banner('THE WARDEN', 'break the ring of gloom');
      spawnEnemy('warden', FIELD.width / 2, 215);
      for (let i = 0; i < 4 + wave / WAVE.bossEvery * 2; i += 1) state.spawnQueue.push('shard');
      return EVENT_BOSS;
    }
    const roster = waveRoster(wave);
    const totalWeight = roster.reduce((sum, [, w]) => sum + w, 0);
    const count = WAVE.baseCount + (wave - 1) * WAVE.countPerWave;
    for (let i = 0; i < count; i += 1) {
      let roll = random.next() * totalWeight;
      for (const [kind, weight] of roster) {
        roll -= weight;
        if (roll <= 0) {
          state.spawnQueue.push(kind);
          break;
        }
      }
    }
    banner(`WAVE ${wave}`, wave === 1 ? 'hold the reef, little lantern' : 'the gloom thickens');
    return 0;
  }

  function addScore(base, x, y, label) {
    const gained = base * state.multiplier;
    state.score += gained;
    if (label) floater(x, y, label, '#ffd166');
    else if (base >= 100) floater(x, y, `+${gained}`, '#fff3d6');
    return gained;
  }

  function registerKill(enemy) {
    state.kills += 1;
    state.chain += 1;
    state.chainTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.chain / COMBO.killsPerStep));
    addScore(enemy.score, enemy.x, enemy.y - enemy.radius);
    burst(enemy.x, enemy.y, enemy.color, enemy.kind === 'warden' ? 90 : 22, 260, 0.7, 4);
    burst(enemy.x, enemy.y, '#fff3d6', 8, 150, 0.4, 3);
    if (enemy.kind === 'splitter') {
      for (let i = 0; i < 3; i += 1) {
        const mite = spawnEnemy('mite', enemy.x + random.range(-18, 18), enemy.y + random.range(-18, 18));
        mite.enter = 0.15;
      }
    }
    if (enemy.kind === 'warden') {
      state.boss = null;
      state.shake = Math.max(state.shake, 14);
      banner('WARDEN SHATTERED', 'the reef breathes again');
      dropPickup(enemy.x, enemy.y, 'heart');
      dropPickup(enemy.x - 50, enemy.y + 30, 'prism');
    } else if (random.chance(0.1)) {
      dropPickup(enemy.x, enemy.y, 'ember');
    } else if (random.chance(0.022)) {
      dropPickup(enemy.x, enemy.y, state.lives < MAX_LIVES && random.chance(0.4) ? 'heart' : 'prism');
    }
  }

  function dropPickup(x, y, kind) {
    state.pickups.push({ kind, x, y, vx: random.range(-30, 30), vy: random.range(-30, 30), age: 0, radius: 13 });
  }

  function hurtPlayer() {
    const p = state.player;
    if (p.invulnerable > 0 || p.dashTime > 0 || state.over) return 0;
    state.lives -= 1;
    state.chain = 0;
    state.multiplier = 1;
    state.chainTimer = 0;
    state.shake = 16;
    state.flash = 0.5;
    burst(p.x, p.y, '#ffd166', 42, 320, 0.8, 4);
    state.enemyBullets.length = 0;
    if (state.lives <= 0) {
      state.over = true;
      burst(p.x, p.y, '#fff3d6', 80, 380, 1.2, 5);
      return EVENT_HURT | EVENT_OVER;
    }
    p.invulnerable = PLAYER.invulnerableAfterHit;
    floater(p.x, p.y - 34, 'LANTERN CRACKED', '#ff4d6d', true);
    return EVENT_HURT;
  }

  function updatePlayer(dt, control) {
    const p = state.player;
    let events = 0;
    p.wingPhase += dt * (control.move.x || control.move.y ? 26 : 15);
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.tripleTimer = Math.max(0, p.tripleTimer - dt);

    const aimAngle = Math.atan2(control.aim.y - p.y, control.aim.x - p.x);
    p.angle = aimAngle;
    p.aimX = control.aim.x;
    p.aimY = control.aim.y;

    if (control.dash && p.dashCooldown <= 0 && p.dashTime <= 0) {
      const moving = Math.hypot(control.move.x, control.move.y) > 0.1;
      p.dashAngle = moving ? Math.atan2(control.move.y, control.move.x) : aimAngle;
      p.dashTime = PLAYER.dashTime;
      p.dashCooldown = PLAYER.dashCooldown;
      events |= EVENT_DASH;
    }

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = Math.cos(p.dashAngle) * PLAYER.dashSpeed;
      p.vy = Math.sin(p.dashAngle) * PLAYER.dashSpeed;
      state.particles.push({
        x: p.x, y: p.y, vx: -p.vx * 0.12, vy: -p.vy * 0.12,
        life: 0.35, maxLife: 0.35, color: '#ffd166', size: 9,
      });
    } else {
      p.vx += control.move.x * PLAYER.accel * dt;
      p.vy += control.move.y * PLAYER.accel * dt;
      const damp = Math.exp(-9 * dt);
      if (!control.move.x) p.vx *= damp;
      if (!control.move.y) p.vy *= damp;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > PLAYER.speed) {
        p.vx = (p.vx / speed) * PLAYER.speed;
        p.vy = (p.vy / speed) * PLAYER.speed;
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampToField(p, 26);
    if (p.y < 76) p.y = 76;

    if (control.firing && p.fireCooldown <= 0 && !state.over) {
      p.fireCooldown = p.tripleTimer > 0 ? PLAYER.fireEvery * 1.15 : PLAYER.fireEvery;
      const angles = p.tripleTimer > 0 ? [aimAngle - 0.16, aimAngle, aimAngle + 0.16] : [aimAngle];
      for (const a of angles) {
        state.bullets.push({
          x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20,
          vx: Math.cos(a) * PLAYER.bulletSpeed + p.vx * 0.25,
          vy: Math.sin(a) * PLAYER.bulletSpeed + p.vy * 0.25,
          radius: 5, life: 0.9,
        });
      }
      events |= EVENT_SHOOT;
    }
    return events;
  }

  function steer(enemy, tx, ty, speed, dt, turn = 3.2) {
    const want = Math.atan2(ty - enemy.y, tx - enemy.x);
    const current = Math.atan2(enemy.vy, enemy.vx);
    let diff = want - current;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    const angle = current + Math.max(-turn * dt, Math.min(turn * dt, diff));
    const now = Math.hypot(enemy.vx, enemy.vy);
    const next = now + (speed - now) * Math.min(1, 4 * dt);
    enemy.vx = Math.cos(angle) * next;
    enemy.vy = Math.sin(angle) * next;
  }

  function updateEnemy(enemy, dt) {
    const p = state.player;
    enemy.age += dt;
    enemy.flash = Math.max(0, enemy.flash - dt * 6);
    if (enemy.enter > 0) {
      enemy.enter -= dt;
      return;
    }
    const toPlayer = Math.atan2(p.y - enemy.y, p.x - enemy.x);
    const gap = Math.hypot(p.x - enemy.x, p.y - enemy.y);

    if (enemy.kind === 'shard' || enemy.kind === 'splitter') {
      const wobble = Math.sin(state.time * 2.4 + enemy.phase) * 0.45;
      steer(enemy, p.x + Math.cos(toPlayer + Math.PI / 2) * wobble * 60,
        p.y + Math.sin(toPlayer + Math.PI / 2) * wobble * 60, enemy.speed, dt);
    } else if (enemy.kind === 'mite') {
      steer(enemy, p.x, p.y, enemy.speed, dt, 4.5);
    } else if (enemy.kind === 'darter') {
      enemy.modeTimer -= dt;
      if (enemy.mode === 'chase') {
        steer(enemy, p.x, p.y, enemy.speed, dt);
        if (gap < 250 && enemy.modeTimer <= 0) {
          enemy.mode = 'telegraph';
          enemy.modeTimer = 0.45;
          enemy.dashAngle = toPlayer;
        }
      } else if (enemy.mode === 'telegraph') {
        enemy.vx *= Math.exp(-6 * dt);
        enemy.vy *= Math.exp(-6 * dt);
        enemy.dashAngle = toPlayer;
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'dash';
          enemy.modeTimer = 0.42;
          enemy.vx = Math.cos(enemy.dashAngle) * 560;
          enemy.vy = Math.sin(enemy.dashAngle) * 560;
        }
      } else if (enemy.mode === 'dash') {
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'chase';
          enemy.modeTimer = random.range(0.9, 1.5);
        }
      }
    } else if (enemy.kind === 'spitter') {
      const orbit = enemy.phase > Math.PI ? 1 : -1;
      const wantGap = 300;
      const radial = gap > wantGap + 30 ? 1 : gap < wantGap - 30 ? -1 : 0;
      const tx = enemy.x + Math.cos(toPlayer) * radial * 90 + Math.cos(toPlayer + Math.PI / 2) * orbit * 80;
      const ty = enemy.y + Math.sin(toPlayer) * radial * 90 + Math.sin(toPlayer + Math.PI / 2) * orbit * 80;
      steer(enemy, tx, ty, enemy.speed, dt);
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0 && gap < 520) {
        enemy.fireTimer = random.range(2.0, 2.7) * Math.max(0.62, 1 - state.wave * 0.03);
        state.enemyBullets.push({
          x: enemy.x, y: enemy.y,
          vx: Math.cos(toPlayer) * 215, vy: Math.sin(toPlayer) * 215,
          radius: 7, life: 4.5, grazed: false,
        });
      }
    } else if (enemy.kind === 'warden') {
      updateWarden(enemy, dt, toPlayer, gap);
    }

    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    clampToField(enemy, enemy.radius + 4);
    const minY = enemy.kind === 'warden' ? 185 : 70 + enemy.radius;
    if (enemy.y < minY) enemy.y = minY;
  }

  function updateWarden(enemy, dt, toPlayer, gap) {
    enemy.modeTimer -= dt;
    enemy.fireTimer -= dt;
    const enraged = enemy.hp < enemy.maxHp * 0.35;
    if (enemy.mode === 'chase') {
      // Drift toward a point above the player, sweeping the arena.
      steer(enemy, FIELD.width / 2 + Math.sin(state.time * 0.5) * 260, 225, enemy.speed * (enraged ? 1.7 : 1), dt, 1.6);
      if (enemy.fireTimer <= 0) {
        enemy.fireTimer = enraged ? 2.1 : 2.9;
        const count = enraged ? 18 : 13;
        const offset = random.next() * TAU;
        for (let i = 0; i < count; i += 1) {
          const a = offset + (i / count) * TAU;
          state.enemyBullets.push({
            x: enemy.x + Math.cos(a) * enemy.radius, y: enemy.y + Math.sin(a) * enemy.radius,
            vx: Math.cos(a) * 165, vy: Math.sin(a) * 165,
            radius: 7, life: 5, grazed: false,
          });
        }
      }
      if (enemy.modeTimer <= 0) {
        enemy.mode = random.chance(0.55) ? 'telegraph' : 'summon';
        enemy.modeTimer = enemy.mode === 'telegraph' ? 0.7 : 0.9;
        enemy.dashAngle = toPlayer;
      }
    } else if (enemy.mode === 'telegraph') {
      enemy.vx *= Math.exp(-5 * dt);
      enemy.vy *= Math.exp(-5 * dt);
      enemy.dashAngle = toPlayer;
      if (enemy.modeTimer <= 0) {
        enemy.mode = 'dash';
        enemy.modeTimer = 0.75;
        enemy.vx = Math.cos(enemy.dashAngle) * 430;
        enemy.vy = Math.sin(enemy.dashAngle) * 430;
        state.shake = Math.max(state.shake, 6);
      }
    } else if (enemy.mode === 'dash') {
      if (enemy.modeTimer <= 0) {
        enemy.mode = 'chase';
        enemy.modeTimer = enraged ? 2.4 : 3.6;
      }
    } else if (enemy.mode === 'summon') {
      enemy.vx *= Math.exp(-4 * dt);
      enemy.vy *= Math.exp(-4 * dt);
      if (enemy.modeTimer <= 0) {
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * TAU + enemy.phase;
          const mite = spawnEnemy('mite', enemy.x + Math.cos(a) * 84, enemy.y + Math.sin(a) * 84);
          mite.enter = 0.3;
        }
        enemy.mode = 'chase';
        enemy.modeTimer = enraged ? 2.8 : 4.2;
      }
    }
    void gap;
  }

  function updateBullets(dt) {
    let events = 0;
    for (const bullet of state.bullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
    }
    for (const bullet of state.enemyBullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
    }
    state.bullets = state.bullets.filter((b) => b.life > 0 && b.x > -30 && b.x < FIELD.width + 30 && b.y > 40 && b.y < FIELD.height + 30);
    state.enemyBullets = state.enemyBullets.filter((b) => b.life > 0 && b.x > -30 && b.x < FIELD.width + 30 && b.y > 40 && b.y < FIELD.height + 30);

    // Player bolts against shards.
    for (const bullet of state.bullets) {
      for (const enemy of state.enemies) {
        if (enemy.enter > 0.25 || enemy.hp <= 0) continue;
        const reach = bullet.radius + enemy.radius;
        if (dist2(bullet, enemy) < reach * reach) {
          bullet.life = 0;
          enemy.hp -= 1;
          enemy.flash = 1;
          enemy.vx += bullet.vx * 0.045;
          enemy.vy += bullet.vy * 0.045;
          burst(bullet.x, bullet.y, enemy.color, 5, 160, 0.3, 3);
          if (enemy.hp <= 0) {
            registerKill(enemy);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    state.bullets = state.bullets.filter((b) => b.life > 0);
    state.enemies = state.enemies.filter((e) => e.hp > 0);
    if (state.boss && state.boss.hp <= 0) state.boss = null;

    // Gloom orbs and shard bodies against the lantern. Dashing through a
    // shard shatters it for score: risk is the fastest way to feed a chain.
    const p = state.player;
    if (!state.over) {
      for (const bullet of state.enemyBullets) {
        const reach = bullet.radius + p.radius - 3;
        const d2 = dist2(bullet, p);
        if (d2 < reach * reach) {
          bullet.life = 0;
          events |= hurtPlayer();
        } else if (!bullet.grazed && p.dashTime <= 0 && d2 < 42 * 42) {
          bullet.grazed = true;
          state.grazes += 1;
          state.chainTimer = Math.max(state.chainTimer, 1.1);
          addScore(15, p.x, p.y - 26, 'GRAZE');
        }
      }
      state.enemyBullets = state.enemyBullets.filter((b) => b.life > 0);
      for (const enemy of state.enemies) {
        if (enemy.enter > 0) continue;
        const reach = enemy.radius + p.radius - 4;
        if (dist2(enemy, p) < reach * reach) {
          if (p.dashTime > 0 && enemy.kind !== 'warden') {
            enemy.hp = 0;
            registerKill(enemy);
            addScore(50, enemy.x, enemy.y - 30, 'DASH BREAK');
            events |= EVENT_KILL;
          } else {
            events |= hurtPlayer();
            enemy.vx = -enemy.vx * 0.6;
            enemy.vy = -enemy.vy * 0.6;
          }
        }
      }
      state.enemies = state.enemies.filter((e) => e.hp > 0);
    }
    return events;
  }

  function updatePickups(dt) {
    let events = 0;
    const p = state.player;
    for (const pickup of state.pickups) {
      pickup.age += dt;
      const d = Math.hypot(p.x - pickup.x, p.y - pickup.y);
      if (d < 130 && !state.over) {
        pickup.vx += ((p.x - pickup.x) / (d || 1)) * 900 * dt;
        pickup.vy += ((p.y - pickup.y) / (d || 1)) * 900 * dt;
      }
      pickup.vx *= Math.exp(-2.2 * dt);
      pickup.vy *= Math.exp(-2.2 * dt);
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      clampToField(pickup, 24);
      if (d < pickup.radius + p.radius + 4 && !state.over) {
        pickup.age = 999;
        events |= EVENT_PICKUP;
        if (pickup.kind === 'ember') {
          state.chainTimer = COMBO.window;
          addScore(75, pickup.x, pickup.y - 18, 'EMBER');
        } else if (pickup.kind === 'heart') {
          state.lives = Math.min(MAX_LIVES, state.lives + 1);
          floater(pickup.x, pickup.y - 20, '+1 LIFE', '#06d6a0', true);
        } else {
          p.tripleTimer = 9;
          floater(pickup.x, pickup.y - 20, 'PRISM SHOT', '#4cc9f0', true);
        }
        burst(pickup.x, pickup.y, '#ffd166', 16, 190, 0.5, 3);
      }
    }
    state.pickups = state.pickups.filter((pickup) => pickup.age < 11);
    return events;
  }

  function updateFx(dt) {
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.exp(-2.6 * dt);
      particle.vy *= Math.exp(-2.6 * dt);
      particle.life -= dt;
    }
    state.particles = state.particles.filter((particle) => particle.life > 0);
    for (const floaterItem of state.floaters) {
      floaterItem.y -= 42 * dt;
      floaterItem.life -= dt;
    }
    state.floaters = state.floaters.filter((item) => item.life > 0);
    state.shake = Math.max(0, state.shake - dt * 42);
    state.flash = Math.max(0, state.flash - dt * 1.8);
    if (state.banner) {
      state.banner.t += dt;
      if (state.banner.t > state.banner.life) state.banner = null;
    }
  }

  function stepAttract(dt) {
    // Title-screen reef: shards drift in a slow ring, embers rise, and the
    // lantern hovers. Nothing can hurt anyone here.
    if (state.enemies.length < 11 && random.chance(0.06)) {
      const kind = random.pick(['shard', 'darter', 'splitter', 'spitter']);
      // Golden-angle spacing keeps the ring even instead of clustered.
      const a = state.enemies.length * 2.39996;
      const enemy = spawnEnemy(kind, FIELD.width / 2 + Math.cos(a) * 350, FIELD.height / 2 + 24 + Math.sin(a) * 215);
      enemy.enter = 0;
    }
    for (const enemy of state.enemies) {
      enemy.age += dt;
      const a = Math.atan2((enemy.y - FIELD.height / 2 - 24) / 215, (enemy.x - FIELD.width / 2) / 350) + dt * 0.14;
      const rx = 350 + Math.sin(enemy.phase) * 30;
      const ry = 215 + Math.cos(enemy.phase) * 22;
      enemy.x = FIELD.width / 2 + Math.cos(a) * rx;
      enemy.y = FIELD.height / 2 + 24 + Math.sin(a) * ry;
      enemy.vx = Math.cos(a + Math.PI / 2);
      enemy.vy = Math.sin(a + Math.PI / 2);
    }
    if (random.chance(0.3)) {
      state.particles.push({
        x: random.range(30, FIELD.width - 30), y: FIELD.height - 10,
        vx: random.range(-12, 12), vy: random.range(-58, -30),
        life: random.range(1.6, 3), maxLife: 3, color: '#ffd166', size: random.range(1.6, 3.4),
      });
    }
    state.player.wingPhase += dt * 15;
    updateFx(dt);
    return 0;
  }

  return {
    state,
    reset() {
      state.time = 0;
      state.score = 0;
      state.lives = START_LIVES;
      state.wave = 0;
      state.kills = 0;
      state.grazes = 0;
      state.chain = 0;
      state.chainTimer = 0;
      state.multiplier = 1;
      state.shake = 0;
      state.flash = 0;
      state.banner = null;
      state.player = freshPlayer();
      state.enemies = [];
      state.bullets = [];
      state.enemyBullets = [];
      state.particles = [];
      state.pickups = [];
      state.floaters = [];
      state.spawnQueue = [];
      state.boss = null;
      state.over = false;
    },
    beginRun() {
      this.reset();
      return startWave(1);
    },
    jumpToWave(wave) {
      // Used by screenshot staging to show a later wave honestly: the same
      // roster and scaling a real run would have reached by then.
      if (!state.player) this.reset();
      state.wave = wave - 1;
      return startWave(wave);
    },
    step(dt, control, attract = false) {
      state.time += dt;
      if (attract) return stepAttract(dt);
      let events = 0;
      if (!state.over) events |= updatePlayer(dt, control);

      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        const cap = 7 + state.wave;
        if (state.spawnTimer <= 0 && state.enemies.length < cap) {
          state.spawnTimer = Math.max(0.32, WAVE.spawnEvery - state.wave * 0.045);
          spawnAtEdge(state.spawnQueue.shift());
        }
      }
      for (const enemy of [...state.enemies]) updateEnemy(enemy, dt);
      events |= updateBullets(dt);
      events |= updatePickups(dt);

      if (state.chainTimer > 0) {
        state.chainTimer -= dt;
        if (state.chainTimer <= 0) {
          state.chain = 0;
          state.multiplier = 1;
        }
      }

      const waveDone = !state.over && state.spawnQueue.length === 0 && state.enemies.length === 0 && state.wave > 0;
      if (waveDone) {
        state.clearTimer += dt;
        if (state.clearTimer > WAVE.clearPause) {
          const cleared = state.wave;
          addScore(250 + cleared * 50, FIELD.width / 2, 210, `WAVE ${cleared} CLEAR`);
          events |= EVENT_WAVE_CLEAR;
          events |= startWave(cleared + 1);
        }
      } else {
        state.clearTimer = 0;
      }

      updateFx(dt);
      return events;
    },
  };
}
