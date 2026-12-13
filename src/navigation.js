// Choose the nearest visible control along the requested axis.
export function navigate(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const direction = event.key.slice(5);
  const horizontal = ['Right', 'Left'].includes(direction);
  const sign = ['Left', 'Up'].includes(direction) ? -1 : 1;
  const root =
    [...document.querySelectorAll('dialog[open]')].at(-1) ||
    document.querySelector('.player.expanded') ||
    document;
  const controls = [...root.querySelectorAll('button:not(:disabled),input,select')].filter(
    (el) => el.offsetWidth,
  );
  const active = document.activeElement;
  const rect = active.getBoundingClientRect();
  const row = active.closest('.rail');
  if (horizontal && row && active.matches('.app-logo,.media-open,.title-card')) {
    const cards = [...row.querySelectorAll('.app-logo,.media-open,.title-card')];
    const next = cards[cards.indexOf(active) + sign];
    event.preventDefault();
    if (next) focusControl(next);
    return;
  }
  let best;
  let score = Infinity;
  for (const el of controls) {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2 - rect.left - rect.width / 2;
    const y = box.top + box.height / 2 - rect.top - rect.height / 2;
    const distance = sign * (horizontal ? x : y);
    const offset = Math.abs(horizontal ? y : x);
    if (distance < 5 || offset * 4 + distance >= score) continue;
    best = el;
    score = offset * 4 + distance;
  }
  event.preventDefault();
  const target = controls.includes(active) ? best : root.querySelector('.primary-cta') || controls[0];
  if (target) focusControl(target);
}

function focusControl(target) {
  target.focus({ preventScroll: true });
  target.scrollIntoView({
    block: 'nearest',
    inline: 'nearest',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}
