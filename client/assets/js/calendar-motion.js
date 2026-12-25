'use strict';
(() => {
  const calendar = document.querySelector('.story-calendar');
  const toggle = document.querySelector('.calendar-motion-toggle');
  if (!calendar || !toggle || !('IntersectionObserver' in window) || !window.matchMedia) return;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  let userPaused = false;
  const grid = calendar.querySelector('.story-calendar-grid');
  const cells = Array.from(grid.querySelectorAll('i'));
  const homeCell = grid.querySelector('.story-calendar-heart');
  const heart = homeCell.querySelector('.calendar-heart-symbol');
  let marker = null;
  let timer = null;
  let index = cells.indexOf(homeCell);
  function positionMarker() {
    if (!marker) return;
    const target = cells[index];
    marker.style.width = target.offsetWidth + 'px';
    marker.style.height = target.offsetHeight + 'px';
    marker.style.transform = 'translate(' + target.offsetLeft + 'px,' + target.offsetTop + 'px)';
  }
  function startMarker() {
    if (!marker) {
      marker = document.createElement('span');
      marker.className = 'calendar-moving-marker';
      marker.appendChild(heart);
      homeCell.classList.remove('story-calendar-heart');
      grid.appendChild(marker);
      positionMarker();
    }
    if (!timer) timer = setInterval(() => {
      index = (index + 1) % cells.length;
      positionMarker();
    }, 1400);
  }
  function stopMarker() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  function restoreStatic() {
    stopMarker();
    if (marker) { homeCell.appendChild(heart); homeCell.classList.add('story-calendar-heart'); marker.remove(); marker = null; index = cells.indexOf(homeCell); }
  }
  window.addEventListener('resize', positionMarker);
  if ('ResizeObserver' in window) new ResizeObserver(positionMarker).observe(grid);
  function sync() {
    const enabled = !preference.matches;
    calendar.classList.toggle('is-motion-ready', enabled);
    calendar.classList.toggle('is-motion-playing', enabled && inView && !document.hidden && !userPaused);
    const playing = enabled && inView && !document.hidden && !userPaused;
    if (!enabled) restoreStatic();
    else if (playing) startMarker();
    else stopMarker();
    toggle.hidden = !enabled;
    toggle.textContent = userPaused ? 'Play animation' : 'Pause animation';
    toggle.setAttribute('aria-pressed', String(userPaused));
  }
  calendar.querySelectorAll('.story-calendar-grid i').forEach((cell,index) => {
    cell.style.setProperty('--cell-delay', (index * 65) + 'ms');
  });
  const observer = new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    sync();
  }, {threshold: 0.15});
  observer.observe(calendar);
  toggle.addEventListener('click', () => { userPaused = !userPaused; sync(); });
  document.addEventListener('visibilitychange', sync);
  if (preference.addEventListener) preference.addEventListener('change', sync);
  else if (preference.addListener) preference.addListener(sync);
  sync();
})();
