// December to Remember Sale: scrolling sale bar + sign-off popup. No dependencies.
(function () {
  var d = document, w = window, root = d.documentElement;
  var calm = w.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- scrolling sale bar ---------- */
  (function () {
    var bar = d.querySelector('.mq'); if (!bar) return;
    var track = bar.querySelector('.mq-track'), first = track.querySelector('.mq-g'), btn = bar.querySelector('.mq-btn');
    // The markup holds two copies; very wide screens need more to stay filled.
    function fill() {
      if (calm.matches || !first.offsetWidth) return;
      var need = Math.ceil(bar.clientWidth / first.offsetWidth) + 1;
      while (track.children.length < need) {
        var c = first.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c);
      }
      track.style.setProperty('--n', track.children.length);
    }
    fill(); w.addEventListener('resize', fill); w.addEventListener('load', fill);
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var p = bar.classList.toggle('paused');
      btn.setAttribute('aria-label', p ? 'Play the scrolling sale bar' : 'Pause the scrolling sale bar');
    });
  })();

  /* ---------- sign-off popup ---------- */
  var dlg = d.getElementById('bye'), offer = d.getElementById('offer');
  if (!dlg || !dlg.showModal || !offer) return;
  var KEY = 'december-signoff-seen:' + location.pathname, MIN_MS = 8000, TOUCH_MS = 45000, DEPTH = 0.4;
  var start = Date.now(), done = false, prev = null;
  var force = new URLSearchParams(location.search).get('popup') === '1';

  // The studio list is read from the offer table, so the popup always matches it.
  function build() {
    var tints = ['#FFF1B8', '#FFE3EC', '#DCEBFF', '#D9F6E2', '#EDE7FF', '#FFE6CF'];
    var box = dlg.querySelector('.bye-cols'), ul = null, total = 0, groups = 0;
    box.textContent = '';
    offer.querySelectorAll('tbody tr').forEach(function (tr) {
      var td = tr.cells;
      if (td.length === 1) {
        var g = d.createElement('div'), h = d.createElement('h3');
        g.className = 'bye-g'; g.style.setProperty('--gc', tints[groups++ % tints.length]);
        h.textContent = td[0].textContent; h.appendChild(d.createElement('span'));
        ul = d.createElement('ul'); g.appendChild(h); g.appendChild(ul); box.appendChild(g);
      } else if (ul) {
        var li = d.createElement('li'), b = d.createElement('b');
        b.textContent = td[0].textContent; li.appendChild(b);
        li.appendChild(d.createTextNode(td[1].textContent)); ul.appendChild(li); total++;
        var n = ul.children.length;
        ul.previousSibling.lastChild.textContent = n + (n === 1 ? ' item' : ' items');
      }
    });
    dlg.querySelectorAll('[data-total]').forEach(function (x) { x.textContent = total; });
    return total;
  }

  function seen() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }

  // Any visible dialog or popover, including ones that are not a <dialog> (the Personalize panel, the prompt viewer).
  function overlayOpen() {
    return Array.prototype.some.call(d.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"],[popover]'), function (x) {
      return x !== dlg && x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden';
    });
  }

  // Another modal or menu is open, the visitor is typing, or something they started is playing.
  // The silent looping gallery clips and the logo do not count.
  function busy() {
    if (d.querySelector('#lb.on,dialog[open],.nav-links.open,.dd.open,.mfplay[aria-pressed="true"]')) return true;
    if (overlayOpen()) return true;
    if (d.fullscreenElement || d.pictureInPictureElement) return true;
    var a = d.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    return Array.prototype.some.call(d.querySelectorAll('.vid video'), function (v) {
      if (v.ended) return false;
      if (!v.paused) return true;
      var r = v.getBoundingClientRect();           // opened and paused: only while still in view
      return r.bottom > 0 && r.top < w.innerHeight;
    });
  }

  function scroller() {
    var sc = dlg.querySelector('.bye-sc'), list = dlg.querySelector('.bye-list');
    var wide = getComputedStyle(sc).display === 'contents';
    (wide ? sc : list).removeAttribute('tabindex'); (wide ? list : sc).setAttribute('tabindex', '0');
    return wide ? list : sc;
  }

  function open() {
    if (done || !build()) return;
    done = true;
    if (!force) try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    prev = d.activeElement;
    var gap = w.innerWidth - root.clientWidth;
    root.classList.add('bye-lock'); if (gap > 0) root.style.paddingRight = gap + 'px';
    dlg.showModal();
    scroller().scrollTop = 0;
    d.getElementById('bye-t').focus({ preventScroll: true });
    w.addEventListener('resize', scroller);
  }
  function unlock() {
    root.classList.remove('bye-lock'); root.style.paddingRight = '';
    w.removeEventListener('resize', scroller);
  }
  function close(toOffer) {
    if (!dlg.open) return;
    dlg.close(); unlock();
    if (toOffer) {
      offer.setAttribute('tabindex', '-1'); offer.style.outline = 'none'; offer.focus({ preventScroll: true });
      offer.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth', block: 'start' });
    } else if (prev && prev !== d.body && prev.focus) prev.focus({ preventScroll: true });
  }

  var downOut = false;
  dlg.addEventListener('mousedown', function (e) { downOut = e.target === dlg; });
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) { if (downOut) close(); return; }
    if (e.target.closest('.bye-go')) return;
    else if (e.target.closest('.bye-x,.bye-no')) close();
  });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  dlg.addEventListener('close', unlock);
  dlg.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = dlg.querySelectorAll('a[href],button,[tabindex="0"]'), a = d.activeElement;
    if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  if (force) { open(); return; }
  if (seen()) return;

  function attempt() {
    if (done || d.hidden || Date.now() - start < MIN_MS || busy()) return;
    open();
  }

  // Desktop: the pointer leaves through the top edge.
  if (w.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches) {
    d.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0) attempt(); });
  }

  // Touch: a fast scroll back up after 40% of the page, or 45 seconds (waits while busy).
  if (w.matchMedia('(pointer: coarse)').matches) {
    var deep = false, lastClick = 0, pts = [];
    d.addEventListener('click', function () { lastClick = Date.now(); }, true);
    w.addEventListener('scroll', function () {
      var now = Date.now(), y = w.scrollY, max = root.scrollHeight - w.innerHeight;
      if (max > 0 && y / max >= DEPTH) deep = true;
      if (now - lastClick < 2000) { pts = []; return; }   // a jump link is scrolling, not the visitor
      pts.push([now, y]);
      while (pts.length && now - pts[0][0] > 250) pts.shift();
      var up = pts.length > 1 ? pts[0][1] - y : 0;
      if (deep && up > 320) attempt();                    // more than 320px up within a quarter second
    }, { passive: true });
    var timer = setInterval(function () {
      if (done) { clearInterval(timer); return; }
      if (Date.now() - start >= TOUCH_MS) attempt();
    }, 1000);
  }
})();
