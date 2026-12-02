// Keyboard, mouse and touch in one shape the world can read each step:
// a move vector, an aim point in field coordinates, fire and dash held
// states, plus one-shot actions (confirm, pause, restart, mute).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const MOVE_KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(canvas, field) {
  const held = new Set();
  let actions = 0;
  const aim = { x: field.width * 0.75, y: field.height / 2, active: false };
  let mouseFire = false;
  let touchMove = null; // {id, startX, startY, dx, dy}
  let touchFire = null; // {id, x, y}

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * field.width,
      y: ((clientY - rect.top) / rect.height) * field.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouseFire = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event.clientX, event.clientY);
    if (event.pointerType === 'touch') {
      if (touchMove && event.pointerId === touchMove.id) {
        touchMove.dx = p.x - touchMove.startX;
        touchMove.dy = p.y - touchMove.startY;
      }
      if (touchFire && event.pointerId === touchFire.id) {
        touchFire.x = p.x;
        touchFire.y = p.y;
      }
    } else {
      aim.x = p.x;
      aim.y = p.y;
      aim.active = true;
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = toField(event.clientX, event.clientY);
    actions |= ACTION_CONFIRM;
    if (event.pointerType === 'touch') {
      if (p.x < field.width / 2 && !touchMove) {
        touchMove = { id: event.pointerId, startX: p.x, startY: p.y, dx: 0, dy: 0 };
      } else if (!touchFire) {
        touchFire = { id: event.pointerId, x: p.x, y: p.y };
      }
    } else {
      aim.x = p.x;
      aim.y = p.y;
      aim.active = true;
      if (event.button === 0) mouseFire = true;
      if (event.button === 2) held.add('MouseDash');
    }
  });
  function release(event) {
    if (touchMove && event.pointerId === touchMove.id) touchMove = null;
    if (touchFire && event.pointerId === touchFire.id) touchFire = null;
    if (event.pointerType !== 'touch') {
      if (event.button === 0) mouseFire = false;
      if (event.button === 2) held.delete('MouseDash');
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const v = MOVE_KEYS[code];
        if (v) {
          x += v[0];
          y += v[1];
        }
      }
      if (touchMove) {
        const len = Math.hypot(touchMove.dx, touchMove.dy);
        if (len > 12) {
          x = touchMove.dx / len;
          y = touchMove.dy / len;
        }
      }
      const len = Math.hypot(x, y);
      return len > 1 ? { x: x / len, y: y / len } : { x, y };
    },
    aimPoint(player) {
      if (touchFire) return { x: touchFire.x, y: touchFire.y, active: true };
      if (aim.active) return aim;
      return { x: player.x + 120, y: player.y, active: false };
    },
    firing() {
      return mouseFire || held.has('KeyJ') || held.has('KeyZ') || Boolean(touchFire);
    },
    dashing() {
      return held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyK') || held.has('MouseDash');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
