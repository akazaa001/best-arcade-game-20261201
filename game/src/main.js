// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens:
// title (attract reef), play, paused, game over. Restarts are instant.
//
// ?seed=N fixes the wave pattern. ?shot=play|title|boss|end (with &seed=N)
// stages that scene through the real rules, paints it, and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  createWorld, EVENT_BOSS, EVENT_DASH, EVENT_HURT, EVENT_KILL, EVENT_OVER,
  EVENT_PICKUP, EVENT_SHOOT, EVENT_WAVE_CLEAR,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25; // a longer stall (hidden tab) is dropped, not replayed

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, FIELD);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  world.reset();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.beginRun();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Wave 1. Three lives.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Wave ${world.state.wave}. Best ${best}.`);
  }

  function playEventSounds(events) {
    if (events & EVENT_SHOOT) audio.shoot();
    if (events & EVENT_KILL) audio.kill(world.state.chain);
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_WAVE_CLEAR) audio.waveClear();
    if (events & EVENT_BOSS) audio.boss();
    if (events & EVENT_HURT) {
      audio.hurt();
      announce(world.state.lives === 1 ? 'Hit. One life left.' : `Hit. ${world.state.lives} lives left.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    audio.unlock();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
    } else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function controlFromInput() {
    return {
      move: input.moveVector(),
      aim: input.aimPoint(world.state.player),
      firing: input.firing(),
      dash: input.dashing(),
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (screen === SCREEN_TITLE) {
          world.step(STEP, controlFromInput(), true);
        } else if (screen === SCREEN_PLAY) {
          const events = world.step(STEP, controlFromInput(), false);
          playEventSounds(events);
          if (events & EVENT_OVER) {
            endGame();
            break;
          }
        } else {
          // Game over: let particles and floaters settle behind the panel.
          world.step(STEP, { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, firing: false, dash: false }, false);
        }
      }
      if (screen === SCREEN_PLAY) audio.hum(STEP, Math.min(1, world.state.enemies.length / 14));
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.muted);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lanternfall. Press Space or click to start. WASD to fly, mouse to aim and fire, Shift to dash.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
