/* Demo windows: play only in view, click to take over, resume after 15s. */
document.querySelectorAll('[data-gc]').forEach(function (root) {
  var tabs = [].slice.call(root.querySelectorAll('[role=tab]'));
  var pause = root.querySelector('.gc-pause');
  var bar = root.querySelector('.gc-progress i');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var at = 0, seen = false, paused = false, held = false, step, resume;

  // Videos load and play only while their panel is showing and on screen.
  function media() {
    root.querySelectorAll('video').forEach(function (v) {
      var on = seen && !paused && !still && v.closest('[role=tabpanel]').classList.contains('on');
      if (!on) return v.pause();
      v.play().catch(function () {});
    });
  }
  function run() {
    media();
    clearTimeout(step);
    root.classList.remove('playing');
    if (still || paused || held || !seen) return;
    void bar.offsetWidth; // restart the progress animation
    root.classList.add('playing');
    step = setTimeout(function () { show((at + 1) % tabs.length); run(); }, 4200);
  }
  function show(i) {
    at = i;
    setTimeout(media);
    tabs.forEach(function (t, n) {
      t.setAttribute('aria-selected', n === i);
      t.tabIndex = n === i ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('on', n === i);
    });
  }
  function take(i) {
    show(i); held = true; run();
    clearTimeout(resume);
    resume = setTimeout(function () { held = false; run(); }, 15000);
  }
  tabs.forEach(function (t, n) {
    t.addEventListener('click', function () { take(n); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var i = (n + d + tabs.length) % tabs.length;
      take(i); tabs[i].focus();
    });
  });
  pause.addEventListener('click', function () {
    paused = !paused;
    pause.textContent = paused ? 'Play' : 'Pause';
    pause.setAttribute('aria-pressed', paused);
    run();
  });
  if (still) root.querySelectorAll('video').forEach(function (v) { v.controls = true; });
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; run(); }, { threshold: 0.2 })
    .observe(root.querySelector('.gc-win'));
});
