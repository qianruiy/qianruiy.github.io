import { FIXED_DT, W, H, pointerTarget } from './physics.js';

const directions = new Map([
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
  ['arrowup', 'up'], ['w', 'up'], ['arrowdown', 'down'], ['s', 'down'],
]);

// Own the input and animation loop only for the lifetime of this canvas.
export function mountCourt(canvas, game, draw, save) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const favicon = doc.querySelector('link[rel~="icon"]');
  const originalIcon = favicon?.getAttribute('href');
  const controller = new AbortController();
  const { signal } = controller;
  let frame = null;
  let lastTime = null;
  let elapsed = 0;
  let inView = !win.IntersectionObserver;
  let pageActive = true;

  function move(event) {
    if (event.isPrimary === false) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const offset = event.pointerType === 'touch' ? 28 : 0;
    const mx = (event.clientX - rect.left) * W / rect.width;
    const my = (event.clientY - rect.top - offset) * H / rect.height;
    Object.assign(game.pointer, pointerTarget(mx, my));
  }

  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.isPrimary === false) return;
    canvas.focus({ preventScroll: true });
    if (event.pointerType === 'touch') canvas.setPointerCapture(event.pointerId);
    move(event);
    game.serve();
  }, { signal });
  canvas.addEventListener('pointercancel', game.clearInput, { signal });

  function keyboard(event) {
    const direction = directions.get(event.key.toLowerCase());
    const down = event.type === 'keydown';
    if (!down && direction) game.keys[direction] = false;
    if (!down || event.metaKey || event.ctrlKey || event.altKey || frame === null) return;
    if (direction) {
      event.preventDefault();
      game.keys[direction] = true;
    } else if (event.code === 'Space' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) game.serve();
    }
  }

  canvas.addEventListener('keydown', keyboard, { signal });
  canvas.addEventListener('keyup', keyboard, { signal });
  canvas.addEventListener('blur', game.clearInput, { signal });
  win.addEventListener('blur', game.clearInput, { signal });

  function tick(now) {
    const first = lastTime === null;
    elapsed += first ? 0 : Math.min(0.05, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    let changed = first;
    while (elapsed + 1e-9 >= FIXED_DT) {
      game.step();
      elapsed -= FIXED_DT;
      changed = true;
    }
    if (changed) draw(now);
    frame = win.requestAnimationFrame(tick);
  }

  function sync() {
    const visible = !signal.aborted && pageActive && inView && !doc.hidden;
    if (visible && frame === null) {
      // Start a fresh clock: don't fast-forward over the time spent hidden.
      lastTime = null;
      elapsed = 0;
      frame = win.requestAnimationFrame(tick);
      if (originalIcon) favicon.href = new URL('./captain.svg', import.meta.url).href;
    } else if (!visible) {
      if (frame !== null) {
        win.cancelAnimationFrame(frame);
        if (originalIcon) favicon.href = originalIcon;
      }
      frame = null;
      game.clearInput();
      save();
    }
  }

  const observer = win.IntersectionObserver && new win.IntersectionObserver(entries => {
    const last = entries[entries.length - 1];
    // A zero-area edge contact can already count as intersecting. Subscribe
    // to a positive threshold so the first visible row resumes the game.
    inView = last.isIntersecting && last.intersectionRatio >= 0.001;
    sync();
  }, { threshold: 0.001 });
  observer?.observe(canvas);
  doc.addEventListener('visibilitychange', sync, { signal });
  win.addEventListener('pagehide', () => { pageActive = false; sync(); }, { signal });
  win.addEventListener('pageshow', () => { pageActive = true; sync(); }, { signal });
  sync();

  return () => {
    controller.abort();
    observer?.disconnect();
    sync();
  };
}
