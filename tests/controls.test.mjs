import test from 'node:test';
import assert from 'node:assert/strict';
import { mountCourt } from '../assets/games/controls.js';
import { createMatch } from '../assets/games/match.js';
import { FIXED_DT } from '../assets/games/physics.js';

function court() {
  const win = new EventTarget();
  const favicon = { href: 'assets/favicon.svg', getAttribute(key) { return this[key]; } };
  const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false });
  doc.querySelector = selector => selector === 'link[rel~="icon"]' ? favicon : null;
  const canvas = Object.assign(new EventTarget(), { ownerDocument: doc });
  let observe, disconnected = false, saves = 0, id = 0;
  const pending = new Map();
  win.requestAnimationFrame = fn => {
    pending.set(++id, fn);
    return id;
  };
  win.cancelAnimationFrame = token => pending.delete(token);
  win.IntersectionObserver = class {
    constructor(callback) { observe = callback; }
    observe(target) { assert.equal(target, canvas); }
    disconnect() { disconnected = true; }
  };
  function visible(on) {
    observe([{ isIntersecting: on, intersectionRatio: on ? 1 : 0 }]);
  }
  function frame(now) {
    assert.equal(pending.size, 1, 'exactly one active animation loop');
    const [[token, fn]] = pending;
    pending.delete(token);
    fn(now);
  }
  const game = createMatch({ seed: 7 });
  const dispose = mountCourt(canvas, game, () => {}, () => saves++);
  assert.equal(favicon.href, 'assets/favicon.svg');
  visible(true);
  frame(0);
  return {
    win, doc, canvas, favicon, game, dispose, frame, pending, visible,
    get disconnected() { return disconnected; },
    get saves() { return saves; },
  };
}

function key(target, key, options = {}) {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key, ...options });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

test('only the court consumes game keys, blur clears movement, closing detaches listeners', () => {
  const c = court();
  assert.equal(key(c.win, ' ', { code: 'Space' }), false);
  assert.equal(key(c.canvas, 's', { metaKey: true }), false);
  assert.equal(c.game.state, 'serve_ready');
  for (const target of [c.canvas, c.win]) {
    assert.ok(key(c.canvas, 'ArrowLeft'));
    assert.ok(c.game.keys.left);
    target.dispatchEvent(new Event('blur'));
    assert.equal(c.game.keys.left, false);
  }
  assert.ok(key(c.canvas, ' ', { code: 'Space' }));
  assert.equal(c.game.state, 'serve_drop');
  c.dispose();
  assert.equal(c.pending.size, 0);
  assert.ok(c.disconnected);
  assert.equal(key(c.canvas, 'ArrowRight'), false);
  c.visible(true);
  assert.equal(c.pending.size, 0);
});

test('the captain favicon follows the visible court and resets on close', () => {
  const c = court();
  const captain = new URL('../assets/games/captain.svg', import.meta.url).href;
  assert.equal(c.favicon.href, captain);
  c.visible(false);
  assert.equal(c.favicon.href, 'assets/favicon.svg');
  c.visible(true);
  assert.equal(c.favicon.href, captain);
  c.doc.hidden = true;
  c.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(c.favicon.href, 'assets/favicon.svg');
  c.doc.hidden = false;
  c.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(c.favicon.href, captain);
  c.dispose();
  c.visible(true);
  assert.equal(c.favicon.href, 'assets/favicon.svg');
});

test('offscreen, hidden and cached pages suspend the game without catch-up', () => {
  const c = court();
  c.game.serve();
  c.frame(40);
  const before = { ...c.game.ball };
  c.visible(false);
  assert.equal(c.pending.size, 0);
  c.doc.hidden = true;
  c.doc.dispatchEvent(new Event('visibilitychange'));
  c.visible(true);
  assert.equal(c.pending.size, 0);
  c.doc.hidden = false;
  c.doc.dispatchEvent(new Event('visibilitychange'));
  c.frame(15000);
  assert.deepEqual(c.game.ball, before);
  c.win.dispatchEvent(new Event('pagehide'));
  assert.equal(c.pending.size, 0);
  c.win.dispatchEvent(new Event('pageshow'));
  c.frame(20000);
  assert.deepEqual(c.game.ball, before);
  c.frame(20000 + FIXED_DT * 1000);
  assert.ok(c.game.ball.z < before.z);
  assert.ok(c.saves > 0);
  c.dispose();
});

test('the actual frame accumulator simulates the same tick count at both refresh rates', () => {
  const snapshot = hz => {
    const c = court();
    c.game.serve();
    for (let i = 1; i <= hz * 2; i++) c.frame(1000 * i / hz);
    c.dispose();
    return { ball: c.game.ball, ai: c.game.ai, phase: c.game.state };
  };
  assert.deepEqual(snapshot(60), snapshot(120));
});
