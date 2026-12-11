const menu = document.querySelector('.nav-toggle');
if (menu) {
  menu.hidden = false;
  const expanded = () => menu.getAttribute('aria-expanded') === 'true';
  document.addEventListener('click', event => {
    const open = menu.contains(event.target) && !expanded();
    menu.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded()) {
      menu.setAttribute('aria-expanded', 'false');
      menu.focus();
    }
  });
}

for (const container of document.querySelectorAll('.email')) {
  const link = container.querySelector('a[href^="mailto:"]');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-email';
  button.title = 'Copy email address';
  button.setAttribute('aria-label', button.title);
  button.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
    <rect x="6" y="6" width="8.5" height="8.5" rx="1.5"/>
    <path d="M10 4V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v5.5A1.5 1.5 0 0 0 3 10h1"/>
  </svg>`;
  const status = document.createElement('span');
  status.className = 'copy-result';
  status.setAttribute('role', 'status');
  container.append(button, status);

  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.textContent.trim());
      status.textContent = 'Copied';
    } catch {
      // On sites without clipboard permission, leave the address selected.
      window.getSelection()?.selectAllChildren(link);
      status.textContent = 'Select Copy to finish';
    }
    clearTimeout(timer);
    timer = setTimeout(() => { status.textContent = ''; }, 2000);
  });
}
