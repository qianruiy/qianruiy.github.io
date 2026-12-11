const section = document.getElementById('misc');
const trigger = section.querySelector('[data-egg="table-tennis"]');
const stage = document.getElementById('egg-stage');
let table, drops;

function closeTable() {
  const restoreFocus = stage.contains(document.activeElement);
  table?.dispose?.();
  table = null;
  stage.hidden = true;
  stage.replaceChildren();
  trigger.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger.focus({ preventScroll: true });
}

trigger.addEventListener('click', async () => {
  if (table) return closeTable();
  const request = {};
  table = request;
  trigger.setAttribute('aria-expanded', 'true');
  try {
    const { mountTable } = await import('./games/table.js');
    // A second click or Escape may have cancelled this request.
    if (table !== request) return;
    drops?.clear();
    stage.hidden = false;
    request.dispose = mountTable(stage, closeTable);
    stage.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (table !== request) return;
    closeTable();
    console.error('Unable to open table tennis', error);
  }
});

section.addEventListener('keydown', event => {
  if (event.key === 'Escape' && table) closeTable();
});

for (const name of ['workout', 'tennis']) {
  const button = section.querySelector(`[data-egg="${name}"]`);
  button.addEventListener('click', async () => {
    try {
      if (!drops) {
        const { createDropEgg } = await import('./games/drops.js?v=2');
        if (document.hidden) return;
        drops ??= createDropEgg(section);
      }
      drops.drop(name, button);
    } catch (error) {
      console.error(`Unable to open ${name}`, error);
    }
  });
}
window.addEventListener('resize', () => drops?.clear());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) drops?.clear();
});
