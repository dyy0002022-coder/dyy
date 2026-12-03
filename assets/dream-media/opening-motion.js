(() => {
  const opening = document.querySelector('.dream-opening');
  if (!opening) return;
  const nav = document.querySelector('.nav');
  const stage = opening.querySelector('.dream-opening__stage');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pending = false;

  function update() {
    pending = false;
    const navHeight = nav?.getBoundingClientRect().height || 0;
    opening.style.setProperty('--dream-nav-height', navHeight + 'px');
    if (reducedMotion.matches) {
      opening.style.setProperty('--dream-scale', 1);
      return;
    }
    const distance = Math.max(1, opening.offsetHeight - stage.offsetHeight);
    const progress = Math.max(0, Math.min(1, (navHeight - opening.getBoundingClientRect().top) / distance));
    const eased = progress * progress * (3 - 2 * progress);
    opening.style.setProperty('--dream-scale', (.94 + .06 * eased).toFixed(4));
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  reducedMotion.addEventListener('change', schedule);
  if (nav) new ResizeObserver(schedule).observe(nav);
  update();
})();