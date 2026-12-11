import { mountCourt } from './controls.js?v=2';
import { createMatch } from './match.js';
import { W, H } from './physics.js';
import { createEffects, createRenderer } from './renderer.js';
import { soundOn, sounds, toggleSound } from './sound.js';

const statsKey = 'qy_tt_stats';

function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(statsKey));
    const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
    return { bestRally: count(saved?.bestRally), wins: count(saved?.wins), losses: count(saved?.losses) };
  } catch {
    return {};
  }
}

export function mountTable(stage, close) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const controls = touch
    ? 'Swipe up to smash, across to spin or down to chop.'
    : 'Push to smash, swipe for spin or pull back to chop.';
  stage.innerHTML = `
    <div class="egg-header">
      <div class="egg-title-wrap">
        <span class="egg-title">Table Tennis</span>
        <span class="egg-status" id="egg-status"><span id="egg-score"></span><span id="egg-rally"></span></span>
      </div>
      <div class="egg-actions">
        <button class="egg-action-btn" id="egg-mute" type="button" title="Toggle sound" aria-pressed="${soundOn}">${soundOn ? 'Sound' : 'Muted'}</button>
        <button class="egg-action-btn" id="egg-close" type="button">Close</button>
      </div>
    </div>
    <div class="egg-canvas-wrap">
      <canvas id="egg-canvas" width="${W}" height="${H}" style="aspect-ratio:${W}/${H};"
        tabindex="0" aria-label="Table tennis. Press Space to serve and use the arrow keys to move."></canvas>
    </div>
    <div class="egg-hint" id="egg-tip"></div>`;
  const canvas = stage.querySelector('canvas');
  const status = stage.querySelector('#egg-status');
  const score = stage.querySelector('#egg-score');
  const rally = stage.querySelector('#egg-rally');
  const tip = stage.querySelector('#egg-tip');
  const mute = stage.querySelector('#egg-mute');
  stage.querySelector('#egg-close').addEventListener('click', close);
  mute.addEventListener('click', () => {
    toggleSound();
    mute.textContent = soundOn ? 'Sound' : 'Muted';
    mute.setAttribute('aria-pressed', String(soundOn));
  });

  const stats = loadStats();
  const effects = { ...createEffects(), ...sounds };
  const game = createMatch({ stats, effects, touch });
  const draw = createRenderer(canvas.getContext('2d'), game, effects, touch);

  function save() {
    const { bestRally, wins, losses } = game;
    if (stats.bestRally === bestRally && stats.wins === wins && stats.losses === losses) return;
    Object.assign(stats, { bestRally, wins, losses });
    try {
      localStorage.setItem(statsKey, JSON.stringify(stats));
    } catch {
      // A private browsing policy can disallow storage; the game still works.
    }
  }

  function display(now) {
    draw(now);
    const record = `Best rally ${game.bestRally}   Record ${game.wins}–${game.losses}`;
    const points = `You ${game.pScore} – ${game.aiScore} Qianrui`;
    const hits = `Rally ${game.rally}`;
    const hint = game.state === 'match_over' ? `${game.note}   ${record}` : game.note || controls;
    if (score.textContent !== points) {
      score.textContent = points;
      save();
    }
    if (rally.textContent !== hits) rally.textContent = hits;
    if (status.title !== record) status.title = record;
    if (tip.textContent !== hint) tip.textContent = hint;
  }

  display(performance.now());
  canvas.focus({ preventScroll: true });
  return mountCourt(canvas, game, display, save);
}
