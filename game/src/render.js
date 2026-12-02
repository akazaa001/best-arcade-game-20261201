// Canvas rendering for Lanternfall: a deep-indigo reef, bold geometric
// shards, one glowing lantern-moth, and a HUD that reads at a glance —
// score top-centre, lives in the left corner, wave in the right.

import { COLORS, FIELD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function polygon(ctx, x, y, radius, sides, rotation) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * TAU;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function glowDot(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(FIELD.width * scale * dpr);
    canvas.height = Math.round(FIELD.height * scale * dpr);
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawBackground(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, '#101a52');
    gradient.addColorStop(0.55, '#132a6e');
    gradient.addColorStop(1, '#07354d');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Large soft nebula pools so the reef has depth even between shards.
    glowDot(ctx, 210, 190, 300, 'rgba(76,201,240,0.20)');
    glowDot(ctx, 780, 150, 280, 'rgba(199,125,255,0.18)');
    glowDot(ctx, 520, 520, 340, 'rgba(6,214,160,0.13)');
    glowDot(ctx, 880, 540, 240, 'rgba(255,77,109,0.12)');

    // Faint concentric reef rings around the arena centre.
    ctx.strokeStyle = 'rgba(140,190,255,0.10)';
    ctx.lineWidth = 2;
    for (const r of [120, 210, 300, 390]) {
      ctx.beginPath();
      ctx.ellipse(FIELD.width / 2, 356, r * 1.25, r * 0.78, 0, 0, TAU);
      ctx.stroke();
    }

    // Drifting motes and a faint reef floor, placed by index so the scene
    // is identical every frame and never flickers.
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173.3 + Math.sin(state.time * 0.3 + i) * 6) % FIELD.width;
      const y = (i * 97.7 + state.time * (4 + (i % 5))) % FIELD.height;
      ctx.globalAlpha = 0.16 + (i % 4) * 0.07;
      ctx.fillStyle = i % 6 === 0 ? COLORS.gold : COLORS.cyan;
      ctx.beginPath();
      ctx.arc(x, y, i % 7 === 0 ? 2.4 : 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(10, 60, 86, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.height);
    for (let x = 0; x <= FIELD.width; x += 40) {
      ctx.lineTo(x, FIELD.height - 26 - Math.sin(x * 0.021) * 16 - Math.sin(x * 0.007 + 2) * 10);
    }
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.closePath();
    ctx.fill();

    // Coral silhouettes along the floor.
    for (let i = 0; i < 14; i += 1) {
      const x = 36 + i * 68 + ((i * 37) % 23);
      const h = 34 + ((i * 53) % 44);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(247,37,133,0.5)' : 'rgba(76,201,240,0.42)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, FIELD.height - 8);
      ctx.quadraticCurveTo(x + 8, FIELD.height - h * 0.6, x + ((i % 5) - 2) * 9, FIELD.height - h);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,209,102,0.75)';
      ctx.beginPath();
      ctx.arc(x + ((i % 5) - 2) * 9, FIELD.height - h, 3.4, 0, TAU);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(76,201,240,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 66, FIELD.width - 20, FIELD.height - 76);
  }

  function drawPickup(pickup, time) {
    const bob = Math.sin(time * 5 + pickup.x) * 3;
    const blink = pickup.age > 8.5 && Math.floor(time * 8) % 2 === 0;
    if (blink) return;
    const colors = { ember: '#ffd166', heart: '#06d6a0', prism: '#4cc9f0' };
    glowDot(ctx, pickup.x, pickup.y + bob, 30, 'rgba(255,209,102,0.35)');
    ctx.fillStyle = colors[pickup.kind];
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 2;
    if (pickup.kind === 'heart') {
      ctx.beginPath();
      ctx.arc(pickup.x - 5, pickup.y + bob - 3, 6, 0, TAU);
      ctx.arc(pickup.x + 5, pickup.y + bob - 3, 6, 0, TAU);
      ctx.moveTo(pickup.x - 10, pickup.y + bob);
      ctx.lineTo(pickup.x, pickup.y + bob + 13);
      ctx.lineTo(pickup.x + 10, pickup.y + bob);
      ctx.fill();
    } else {
      polygon(ctx, pickup.x, pickup.y + bob, pickup.kind === 'prism' ? 13 : 10, pickup.kind === 'prism' ? 3 : 4, time * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawEnemy(enemy, state) {
    const entering = enemy.enter > 0;
    const scale = entering ? 1 - enemy.enter / 0.55 : 1;
    const radius = enemy.radius * (0.4 + 0.6 * scale);
    const facing = Math.atan2(enemy.vy, enemy.vx);
    ctx.save();
    ctx.globalAlpha = entering ? 0.45 + 0.55 * scale : 1;

    if ((enemy.kind === 'darter' || enemy.kind === 'warden') && enemy.mode === 'telegraph') {
      ctx.strokeStyle = 'rgba(255,77,109,0.55)';
      ctx.lineWidth = enemy.kind === 'warden' ? 7 : 3;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(enemy.x + Math.cos(enemy.dashAngle) * 340, enemy.y + Math.sin(enemy.dashAngle) * 340);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    glowDot(ctx, enemy.x, enemy.y, radius * 2.5, 'rgba(255,77,109,0.16)');
    ctx.fillStyle = enemy.flash > 0.4 ? '#ffffff' : enemy.color;
    ctx.strokeStyle = 'rgba(255,243,214,0.9)';
    ctx.lineWidth = 2.4;

    if (enemy.kind === 'shard') {
      polygon(ctx, enemy.x, enemy.y, radius, 4, state.time * 1.8 + enemy.phase);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b0a1e';
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.34, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.14, 0, TAU); ctx.fill();
    } else if (enemy.kind === 'mite') {
      polygon(ctx, enemy.x, enemy.y, radius, 3, facing);
      ctx.fill(); ctx.stroke();
    } else if (enemy.kind === 'darter') {
      const stretch = enemy.mode === 'dash' ? 1.7 : 1.25;
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(enemy.mode === 'telegraph' ? enemy.dashAngle : facing);
      ctx.beginPath();
      ctx.moveTo(radius * stretch, 0);
      ctx.lineTo(-radius, radius * 0.78);
      ctx.lineTo(-radius * 0.45, 0);
      ctx.lineTo(-radius, -radius * 0.78);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a2400';
      ctx.beginPath(); ctx.arc(radius * 0.25, 0, 3.6, 0, TAU); ctx.fill();
    } else if (enemy.kind === 'splitter') {
      polygon(ctx, enemy.x, enemy.y, radius, 6, state.time * 0.7 + enemy.phase);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(43,10,46,0.85)';
      for (let i = 0; i < 3; i += 1) {
        const a = enemy.phase + (i / 3) * TAU + state.time;
        ctx.beginPath();
        ctx.arc(enemy.x + Math.cos(a) * radius * 0.45, enemy.y + Math.sin(a) * radius * 0.45, 5.5, 0, TAU);
        ctx.fill();
      }
    } else if (enemy.kind === 'spitter') {
      ctx.lineWidth = 6;
      ctx.strokeStyle = enemy.flash > 0.4 ? '#ffffff' : enemy.color;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.82, state.time * 2 + enemy.phase, state.time * 2 + enemy.phase + TAU * 0.82); ctx.stroke();
      const charging = enemy.fireTimer < 0.45;
      ctx.fillStyle = charging ? '#ffffff' : '#063d2e';
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * (charging ? 0.52 : 0.4), 0, TAU); ctx.fill();
      ctx.fillStyle = enemy.color;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.2, 0, TAU); ctx.fill();
    } else if (enemy.kind === 'warden') {
      for (let ring = 0; ring < 2; ring += 1) {
        const rr = radius * (ring === 0 ? 1 : 0.68);
        const dir = ring === 0 ? 1 : -1;
        for (let i = 0; i < 8; i += 1) {
          const a = enemy.phase + dir * state.time * (0.55 + ring * 0.35) + (i / 8) * TAU;
          ctx.fillStyle = enemy.flash > 0.4 ? '#ffffff' : (i % 2 ? '#c77dff' : enemy.color);
          polygon(ctx, enemy.x + Math.cos(a) * rr, enemy.y + Math.sin(a) * rr, ring === 0 ? 17 : 13, 4, a);
          ctx.fill(); ctx.stroke();
        }
      }
      glowDot(ctx, enemy.x, enemy.y, radius * 1.5, 'rgba(247,37,133,0.4)');
      ctx.fillStyle = enemy.flash > 0.4 ? '#ffffff' : '#2b0a1e';
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.46, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, radius * 0.18 + Math.sin(state.time * 6) * 2, 0, TAU); ctx.fill();
    }
    ctx.restore();

    if (enemy.maxHp >= 4 && enemy.kind !== 'warden' && enemy.hp < enemy.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(enemy.x - 18, enemy.y - enemy.radius - 12, 36, 5);
      ctx.fillStyle = '#06d6a0';
      ctx.fillRect(enemy.x - 18, enemy.y - enemy.radius - 12, 36 * (enemy.hp / enemy.maxHp), 5);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    if (state.over) return;
    const blink = p.invulnerable > 0 && p.dashTime <= 0 && Math.floor(state.time * 14) % 2 === 0;
    glowDot(ctx, p.x, p.y, 86, 'rgba(255,209,102,0.42)');
    ctx.save();
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // Wings: two translucent ellipses beating either side of the body,
    // swept back from the aim direction.
    const flap = Math.sin(p.wingPhase) * 7;
    for (const side of [-1, 1]) {
      ctx.fillStyle = 'rgba(168, 218, 255, 0.6)';
      ctx.strokeStyle = 'rgba(255,243,214,0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(-7, side * (19 + flap * 0.4), 23, 10.5, side * (0.55 + flap * 0.02), 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,209,102,0.5)';
      ctx.beginPath();
      ctx.ellipse(-12, side * (24 + flap * 0.4), 12, 6, side * 0.55, 0, TAU);
      ctx.fill();
    }
    // Lantern body: a ribbed golden orb with a bright core.
    const body = ctx.createRadialGradient(-4, -5, 2, 0, 0, 17);
    body.addColorStop(0, '#fff8e1');
    body.addColorStop(0.55, COLORS.gold);
    body.addColorStop(1, '#e07b24');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(146,64,14,0.65)';
    ctx.lineWidth = 1.6;
    for (const off of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.ellipse(off, 0, 4.5, 14, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(4, 0, 4.6, 0, TAU); ctx.fill();
    // Antennae with ember tips, trailing behind the aim.
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-6, side * 7);
      ctx.quadraticCurveTo(-18, side * 14, -24, side * 9);
      ctx.stroke();
      ctx.fillStyle = '#ff9e00';
      ctx.beginPath(); ctx.arc(-24, side * 9, 3, 0, TAU); ctx.fill();
    }
    ctx.restore();

    if (p.invulnerable > 0 || p.dashTime > 0) {
      ctx.strokeStyle = p.dashTime > 0 ? 'rgba(255,209,102,0.9)' : 'rgba(76,201,240,0.7)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24 + Math.sin(state.time * 8) * 2, 0, TAU);
      ctx.stroke();
    }
  }

  function drawHud(state, best, muted) {
    ctx.fillStyle = 'rgba(5,8,28,0.78)';
    ctx.fillRect(0, 0, FIELD.width, 58);
    ctx.fillStyle = 'rgba(76,201,240,0.5)';
    ctx.fillRect(0, 58, FIELD.width, 2);
    ctx.textBaseline = 'middle';

    // Lives, counted in the left corner as little lanterns.
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.cream;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('LIVES', 18, 18);
    for (let i = 0; i < Math.max(3, state.lives); i += 1) {
      const x = 30 + i * 30;
      const lit = i < state.lives;
      if (lit) glowDot(ctx, x, 42, 17, 'rgba(255,209,102,0.5)');
      ctx.fillStyle = lit ? COLORS.gold : 'rgba(120,130,170,0.35)';
      ctx.strokeStyle = lit ? '#fff3d6' : 'rgba(160,170,205,0.4)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, 42, 9, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? '#fff8e1' : 'rgba(160,170,205,0.4)';
      ctx.beginPath(); ctx.arc(x, 42, 3.4, 0, TAU); ctx.fill();
    }

    // Score, top and centre, with the combo multiplier beneath it.
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.cream;
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 20);
    if (state.multiplier > 1 || state.chain > 0) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(`COMBO x${state.multiplier}`, FIELD.width / 2, 44);
      ctx.fillStyle = 'rgba(255,209,102,0.3)';
      ctx.fillRect(FIELD.width / 2 - 62, 54, 124, 3);
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(FIELD.width / 2 - 62, 54, 124 * Math.max(0, state.chainTimer / 2.6), 3);
    } else {
      ctx.fillStyle = 'rgba(200,214,255,0.75)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(best > 0 ? `BEST ${best}` : 'CHAIN KILLS TO RAISE THE MULTIPLIER', FIELD.width / 2, 45);
    }

    // Wave in the right corner, dash readiness beside it.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.cream;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`WAVE ${Math.max(1, state.wave)}`, FIELD.width - 18, 22);
    const p = state.player;
    const dashReady = p && p.dashCooldown <= 0;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = dashReady ? '#06d6a0' : 'rgba(200,214,255,0.55)';
    ctx.fillText(muted ? 'MUTED (M)' : dashReady ? 'DASH READY' : 'DASH…', FIELD.width - 18, 46);

    if (state.boss) {
      const w = 520;
      ctx.fillStyle = 'rgba(5,8,28,0.72)';
      ctx.fillRect(FIELD.width / 2 - w / 2 - 6, 66, w + 12, 30);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8fa3';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('THE WARDEN', FIELD.width / 2, 76);
      ctx.fillStyle = 'rgba(255,77,109,0.3)';
      ctx.fillRect(FIELD.width / 2 - w / 2, 86, w, 7);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(FIELD.width / 2 - w / 2, 86, w * Math.max(0, state.boss.hp / state.boss.maxHp), 7);
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const { text, sub, t, life } = state.banner;
    const alpha = Math.min(1, t * 5, (life - t) * 2.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.cream;
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255,158,0,0.85)';
    ctx.shadowBlur = 22;
    ctx.fillText(text, FIELD.width / 2, 168);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.gold;
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(sub, FIELD.width / 2, 202);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(6,10,36,0.82)';
    ctx.strokeStyle = 'rgba(255,209,102,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(state, best) {
    panel(190, 108, 580, 428);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255,158,0,0.9)';
    ctx.shadowBlur = 26;
    ctx.fillText('LANTERNFALL', FIELD.width / 2, 188);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cream;
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('One little lantern. A reef full of gloom.', FIELD.width / 2, 230);
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,232,255,0.92)';
    ctx.fillText('WASD / arrows — fly      Mouse — aim, hold to fire', FIELD.width / 2, 282);
    ctx.fillText('Shift / right-click — dash through shards to break them', FIELD.width / 2, 312);
    ctx.fillText('Graze gloom orbs and chain kills to raise COMBO x8', FIELD.width / 2, 342);
    ctx.fillText('Survive the waves. Shatter the Warden every 5th wave.', FIELD.width / 2, 372);
    const pulse = 0.72 + Math.sin(state.time * 4.4) * 0.28;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#06d6a0';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE OR CLICK TO LIGHT THE REEF', FIELD.width / 2, 434);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(200,214,255,0.8)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(best > 0 ? `BEST ${best}   ·   P pause · R restart · M mute` : 'P pause · R restart · M mute · touch: left thumb flies, right thumb fires', FIELD.width / 2, 478);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4,6,24,0.55)';
    ctx.fillRect(0, 58, FIELD.width, FIELD.height - 58);
    panel(250, 132, 460, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d6d';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255,77,109,0.8)';
    ctx.shadowBlur = 20;
    ctx.fillText('GAME OVER', FIELD.width / 2, 208);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(220,232,255,0.9)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('THE LANTERN GOES DARK… THIS TIME', FIELD.width / 2, 244);
    ctx.fillStyle = COLORS.cream;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 300);
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillText(String(state.score), FIELD.width / 2, 354);
    ctx.fillStyle = 'rgba(220,232,255,0.92)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`Wave ${state.wave} reached · ${state.kills} shards shattered · ${state.grazes} graze${state.grazes === 1 ? '' : 's'}`, FIELD.width / 2, 402);
    ctx.fillText(best > 0 ? `BEST ${Math.max(best, state.score)}` : '', FIELD.width / 2, 430);
    const pulse = 0.72 + Math.sin(state.time * 4.4) * 0.28;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#06d6a0';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE OR CLICK TO RELIGHT', FIELD.width / 2, 474);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,6,24,0.55)';
    ctx.fillRect(0, 58, FIELD.width, FIELD.height - 58);
    panel(320, 238, 320, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.cream;
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.fillText('PAUSED', FIELD.width / 2, 300);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,232,255,0.9)';
    ctx.fillText('P or Space to keep flying', FIELD.width / 2, 342);
  }

  return {
    draw(state, screen, best, muted = false) {
      const scaleX = canvas.width / FIELD.width;
      const scaleY = canvas.height / FIELD.height;
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      drawBackground(state);
      ctx.save();
      if (state.shake > 0) {
        const s = state.shake;
        ctx.translate(Math.sin(state.time * 91) * s * 0.5, Math.cos(state.time * 113) * s * 0.5);
      }
      for (const pickup of state.pickups) drawPickup(pickup, state.time);
      for (const enemy of state.enemies) drawEnemy(enemy, state);
      for (const bullet of state.enemyBullets) {
        glowDot(ctx, bullet.x, bullet.y, 26, 'rgba(255,45,120,0.45)');
        ctx.fillStyle = '#ff2d78';
        ctx.strokeStyle = '#ffe3ef';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(bullet.x, bullet.y, 2.6, 0, TAU); ctx.fill();
      }
      for (const particle of state.particles) {
        ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
        ctx.fillStyle = particle.color;
        ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const bullet of state.bullets) {
        glowDot(ctx, bullet.x, bullet.y, 20, 'rgba(255,209,102,0.5)');
        ctx.strokeStyle = '#fff3d6';
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bullet.x - bullet.vx * 0.018, bullet.y - bullet.vy * 0.018);
        ctx.lineTo(bullet.x, bullet.y);
        ctx.stroke();
      }
      drawPlayer(state);
      // Aim reticle: where the lantern is about to fire.
      if (screen === SCREEN_PLAY && state.player.aimX !== undefined && !state.over) {
        const ax = state.player.aimX;
        const ay = state.player.aimY;
        ctx.strokeStyle = 'rgba(255,209,102,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ax, ay, 10, 0, TAU); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax - 15, ay); ctx.lineTo(ax - 6, ay);
        ctx.moveTo(ax + 6, ay); ctx.lineTo(ax + 15, ay);
        ctx.moveTo(ax, ay - 15); ctx.lineTo(ax, ay - 6);
        ctx.moveTo(ax, ay + 6); ctx.lineTo(ax, ay + 15);
        ctx.stroke();
      }
      ctx.restore();

      for (const item of state.floaters) {
        ctx.globalAlpha = Math.min(1, item.life * 2);
        ctx.textAlign = 'center';
        ctx.fillStyle = item.color;
        ctx.font = item.big ? '800 22px system-ui, sans-serif' : '700 16px system-ui, sans-serif';
        ctx.fillText(item.text, item.x, item.y);
      }
      ctx.globalAlpha = 1;

      if (state.flash > 0) {
        ctx.fillStyle = `rgba(255,45,85,${state.flash * 0.32})`;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }

      drawHud(state, best, muted);
      if (screen === SCREEN_PLAY) drawBanner(state);
      else if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_OVER) drawOver(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
