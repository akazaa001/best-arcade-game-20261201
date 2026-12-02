// Screenshot scenes behind ?shot=play|title|boss|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot
// (keep a fighting distance, strafe, aim at the nearest shard, dash out of
// trouble), so every frame is what an actual run looks like and the same
// seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const enemy of state.enemies) {
    if (enemy.enter > 0.2) continue;
    const d = Math.hypot(enemy.x - p.x, enemy.y - p.y) - enemy.radius;
    if (d < bestD) {
      bestD = d;
      best = enemy;
    }
  }
  return { enemy: best, gap: bestD };
}

/** One step of autopilot control: the same shape a human's input produces. */
export function autopilotControl(state, skill = 1) {
  const p = state.player;
  const { enemy, gap } = nearestEnemy(state);
  let mx = 0;
  let my = 0;

  if (enemy) {
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = 235;
    const radial = gap < want - 30 ? 1 : gap > want + 60 ? -0.8 : 0;
    const strafe = Math.sin(state.time * 0.9) > 0 ? 1 : -1;
    mx += (dx / d) * radial + (-dy / d) * strafe * 0.75;
    my += (dy / d) * radial + (dx / d) * strafe * 0.75;
  }
  // Repulsion from every close shard and gloom orb.
  for (const other of state.enemies) {
    const dx = p.x - other.x;
    const dy = p.y - other.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 150) {
      mx += (dx / d) * (150 - d) / 60;
      my += (dy / d) * (150 - d) / 60;
    }
  }
  for (const bullet of state.enemyBullets) {
    const dx = p.x - bullet.x;
    const dy = p.y - bullet.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 120) {
      mx += (dx / d) * (120 - d) / 45;
      my += (dy / d) * (120 - d) / 45;
    }
  }
  // Drift to pickups when nothing is about to bite.
  if (gap > 170 && state.pickups.length > 0) {
    const pickup = state.pickups[0];
    mx += (pickup.x - p.x) / 220;
    my += (pickup.y - p.y) / 220;
  }
  // Stay off the walls and out of the HUD.
  if (p.x < 130) mx += (130 - p.x) / 70;
  if (p.x > FIELD.width - 130) mx -= (p.x - (FIELD.width - 130)) / 70;
  if (p.y < 180) my += (180 - p.y) / 70;
  if (p.y > FIELD.height - 110) my -= (p.y - (FIELD.height - 110)) / 70;

  const len = Math.hypot(mx, my);
  const move = len > 0.05 ? { x: (mx / Math.max(1, len)) * skill, y: (my / Math.max(1, len)) * skill } : { x: 0, y: 0 };

  // Lead the target a little, as a player tracking a moving shard does.
  const aim = enemy
    ? { x: enemy.x + enemy.vx * (gap / 640) * 0.8, y: enemy.y + enemy.vy * (gap / 640) * 0.8 }
    : { x: p.x + 160, y: p.y };

  return {
    move,
    aim,
    firing: Boolean(enemy) && gap < 560,
    dash: skill > 0.5 && gap < 78,
  };
}

function playFor(world, seconds, skill = 1) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilotControl(world.state, skill), false);
    if (world.state.over) break;
  }
}

/**
 * Stage the named scene in `world` and return the screen to draw over it
 * and the best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // A mid-run wave with every shard kind on the field.
    world.jumpToWave(7);
    playFor(world, 11);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'boss') {
    world.jumpToWave(5);
    playFor(world, 7);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    world.beginRun();
    playFor(world, 42);
    // Then a tired player stops dodging: the run ends the honest way.
    for (let i = 0; i < 90 / STEP && !world.state.over; i += 1) {
      const p = world.state.player;
      world.step(STEP, { move: { x: 0, y: 0 }, aim: { x: p.x + 160, y: p.y }, firing: false, dash: false }, false);
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  const idle = { move: { x: 0, y: 0 }, aim: { x: FIELD.width * 0.75, y: FIELD.height / 2 }, firing: false, dash: false };
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, idle, true);
  return { screen: SCREEN_TITLE, best: 0 };
}
