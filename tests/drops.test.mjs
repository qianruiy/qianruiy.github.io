import test from 'node:test';
import assert from 'node:assert/strict';
import { createDropEgg } from '../assets/games/drops.js';
import { toggleSound } from '../assets/games/sound.js';

test('workout and tennis show one caption only after landing, even on rapid clicks or during fade', t => {
  const frames = new Map();
  let frame = 0;
  const layers = new Set();
  const context = { clearRect() {}, fillRect() {} };
  const section = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 380 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 110 }) }),
    appendChild(el) {
      assert.equal(el.note.hidden, true, 'caption must be hidden before the first layout');
      layers.add(el);
    },
  };
  const button = { getBoundingClientRect: () => ({ left: 146, top: 80, width: 60, height: 20 }) };
  const element = () => ({
    style: {}, offsetWidth: 110,
    getContext: () => context,
    append(canvas, note) { this.note = note; },
    remove() { layers.delete(this); },
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { createElement: element };
  globalThis.requestAnimationFrame = fn => { frames.set(++frame, fn); return frame; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  toggleSound();
  t.after(() => {
    toggleSound();
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  function settle() {
    const start = performance.now();
    for (let i = 1; frames.size && i <= 240; i++) {
      for (const [id, fn] of [...frames]) {
        frames.delete(id);
        fn(start + i * 1000 / 60);
      }
    }
    assert.equal(frames.size, 0);
  }

  const drops = createDropEgg(section);
  drops.drop('workout', button);
  const [layer] = layers;
  assert.equal(layer.note.hidden, true);
  settle();
  assert.equal(layer.note.hidden, false);
  assert.match(layer.note.textContent, /25 kg/);
  drops.drop('tennis', button);
  assert.equal(layer.note.hidden, true);
  settle();
  assert.match(layer.note.textContent, /double fault/);
  t.mock.timers.tick(2600);
  assert.equal(layer.style.opacity, '0');
  drops.drop('workout', button);
  assert.equal(layer.note.hidden, true);
  t.mock.timers.tick(400);
  assert.deepEqual([...layers], [layer]);
  settle();
  assert.equal(layer.note.hidden, false);
  assert.match(layer.note.textContent, /heavy iron/);
  drops.drop('workout', button);
  drops.drop('tennis', button);
  assert.equal(frames.size, 1);
  assert.equal(layer.note.hidden, true);
  settle();
  assert.deepEqual([...layers], [layer]);
  assert.equal(layer.note.hidden, false);
  assert.match(layer.note.textContent, /racket survived/);
  drops.clear();
  assert.equal(layers.size, 0);
});
