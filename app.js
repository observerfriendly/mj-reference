'use strict';

/* Diagnostic: surface any boot failure on the page itself. The app runs in a
   cross-origin iframe whose console cannot be read from outside. */
window.addEventListener('error', function (ev) {
  var b = document.getElementById('count') || document.body;
  if (b) b.textContent = 'ERR: ' + (ev.message || '?') + ' @ ' +
    (ev.filename || '?').split('/').pop() + ':' + (ev.lineno || '?');
});
window.addEventListener('unhandledrejection', function (ev) {
  var b = document.getElementById('count') || document.body;
  if (b) b.textContent = 'REJECT: ' + ((ev.reason && (ev.reason.message || ev.reason)) || '?');
});

var PAGE = 48;
var THUMB_W = 320;

var DB = null;      // {prefix, cats, vers, rows}
var PARAMS = null;
var filtered = [];
var shown = 0;
var activeCat = null;
var query = '';

var el = {
  q: document.getElementById('q'),
  clear: document.getElementById('clear'),
  chips: document.getElementById('chips'),
  grid: document.getElementById('grid'),
  count: document.getElementById('count'),
  empty: document.getElementById('empty'),
  sentinel: document.getElementById('sentinel'),
  codelist: document.getElementById('codelist'),
  home: document.getElementById('home'),
  back: document.getElementById('back'),
  toast: document.getElementById('toast'),
  searchwrap: document.getElementById('searchwrap')
};

/* ---------- thumbnails ----------
   Three sources, tried in order. Different hosting surfaces permit
   different origins: a published artifact sandbox allows jsDelivr but not
   wsrv or raw GitHub, while ordinary static hosting allows all three.
   Rather than detect the surface, walk the list on error until one loads. */
var SRC_REPO = 'willwulfken/MidJourney-Styles-and-Keywords-Reference';

function pad2(n) { return (n < 10 ? '0' : '') + n; }

var MODE = window.MJREF_IMAGE_MODE || 'sprites';
var RW = window.MJREF_REMOTE_WIDTH || 512;

/* Sprite mode: one tile out of a bundled sheet, addressed by position. */
function spriteTile(gi) {
  var d = document.createElement('div');
  d.className = 'thumb';
  d.style.backgroundImage = 'url(sprites/s' + pad2(Math.floor(gi / 256)) + '.webp)';
  d.style.backgroundPosition =
    (gi % 16) / 15 * 100 + '% ' + Math.floor((gi % 256) / 16) / 15 * 100 + '%';
  return d;
}

/* Remote mode: the render itself, resized on the fly. Walks a source list
   on error so a dead proxy degrades to the original rather than a blank. */
function remoteTile(path, alt) {
  var raw = DB.prefix + path;
  var srcs = [
    'https://wsrv.nl/?url=' + encodeURIComponent(raw.replace(/^https?:\/\//, '')) +
      '&w=' + RW + '&output=webp&q=80',
    'https://cdn.jsdelivr.net/gh/' + SRC_REPO + '@main/' + path,
    raw
  ];
  var im = document.createElement('img');
  im.className = 'thumb';
  im.loading = 'lazy';
  im.decoding = 'async';
  im.alt = alt;
  var at = 0;
  im.src = srcs[0];
  im.addEventListener('error', function () {
    at += 1;
    if (at < srcs.length) im.src = srcs[at];
  });
  return im;
}

function tileFor(r, kw) {
  var el2 = MODE === 'remote' ? remoteTile(r[2], kw) : spriteTile(r[4]);
  if (MODE !== 'remote') {
    el2.setAttribute('role', 'img');
    el2.setAttribute('aria-label', kw);
  }
  return el2;
}

function sourcesFor(path) {
  var raw = DB.prefix + path;
  return [
    'https://cdn.jsdelivr.net/gh/' + SRC_REPO + '@main/' + path,
    'https://wsrv.nl/?url=' + encodeURIComponent(raw.replace(/^https?:\/\//, '')) +
      '&w=' + THUMB_W + '&output=webp&q=72',
    raw
  ];
}

/* ---------- clipboard ---------- */
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.toast.classList.remove('on'); }, 1400);
}

function copy(text, label) {
  var done = function () { toast(label || ('Copied  ' + text)); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, done) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy'); }
  document.body.removeChild(ta);
}

/* ---------- search ---------- */
function applyFilter() {
  var q = query.trim().toLowerCase();
  var rows = DB.rows;
  var out = [];
  var i, r;
  for (i = 0; i < rows.length; i++) {
    r = rows[i];
    if (activeCat !== null && r[1] !== activeCat) continue;
    if (q && r[0].toLowerCase().indexOf(q) === -1) continue;
    out.push(r);
  }
  filtered = out;
  shown = 0;
  el.grid.textContent = '';
  el.empty.hidden = out.length > 0;
  el.count.textContent = out.length.toLocaleString() +
    (out.length === 1 ? ' keyword' : ' keywords') +
    (activeCat !== null ? '  ·  ' + DB.cats[activeCat] : '');
  renderMore();
}

function renderMore() {
  if (shown >= filtered.length) return;
  var frag = document.createDocumentFragment();
  var end = Math.min(shown + PAGE, filtered.length);
  for (var i = shown; i < end; i++) frag.appendChild(cardFor(filtered[i]));
  el.grid.appendChild(frag);
  shown = end;
}

function cardFor(r) {
  var kw = r[0], path = r[2];

  var card = document.createElement('div');
  card.className = 'card';
  card.setAttribute('role', 'button');
  card.tabIndex = 0;

  var img = tileFor(r, kw);

  var cap = document.createElement('div');
  cap.className = 'cap';
  var kwEl = document.createElement('div');
  kwEl.className = 'kw';
  kwEl.textContent = kw;
  var catEl = document.createElement('div');
  catEl.className = 'cat';
  catEl.textContent = DB.cats[r[1]];
  cap.appendChild(kwEl);
  cap.appendChild(catEl);

  card.appendChild(img);
  card.appendChild(cap);

  var hit = function (e) { e.preventDefault(); copy(kw); };
  card.addEventListener('click', hit);
  card.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') hit(e);
  });
  return card;
}

/* ---------- table of contents ----------
   Landing on 4,951 cards gives you nowhere to start, so the homepage is the
   25 categories, each showing one render from inside it. Search still
   reaches everything from anywhere. */
function buildHome() {
  var counts = {};
  var sample = {};
  for (var i = 0; i < DB.rows.length; i++) {
    var ci = DB.rows[i][1];
    counts[ci] = (counts[ci] || 0) + 1;
    if (sample[ci] === undefined) sample[ci] = DB.rows[i];
  }

  var order = DB.cats.map(function (name, ix) { return { name: name, ix: ix }; });
  order.sort(function (a, b) { return (counts[b.ix] || 0) - (counts[a.ix] || 0); });

  var grid = document.createElement('div');
  grid.className = 'grid';

  order.forEach(function (c) {
    if (!counts[c.ix]) return;
    var card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    card.appendChild(tileFor(sample[c.ix], c.name));

    var cap = document.createElement('div');
    cap.className = 'cap';
    var t = document.createElement('div');
    t.className = 'kw';
    t.textContent = c.name;
    var n = document.createElement('div');
    n.className = 'cat';
    n.textContent = counts[c.ix].toLocaleString() + ' keywords';
    cap.appendChild(t);
    cap.appendChild(n);
    card.appendChild(cap);

    var go = function () { openCat(c.ix); };
    card.addEventListener('click', go);
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
    grid.appendChild(card);
  });

  el.home.textContent = '';
  el.home.appendChild(grid);
}

function openCat(ix) {
  activeCat = ix;
  Array.prototype.forEach.call(el.chips.children, function (c, n) {
    c.classList.toggle('on', n === ix + 1);
  });
  showBrowse();
  applyFilter();
}

function showHome() {
  el.home.hidden = false;
  document.getElementById('browse').hidden = true;
  el.chips.hidden = true;
  el.back.hidden = true;
  window.scrollTo(0, 0);
}

function showBrowse() {
  el.home.hidden = true;
  document.getElementById('browse').hidden = false;
  el.chips.hidden = false;
  el.back.hidden = false;
  window.scrollTo(0, 0);
}

/* ---------- chips ---------- */
function buildChips() {
  var all = document.createElement('button');
  all.className = 'chip on';
  all.textContent = 'All';
  all.addEventListener('click', function () { pickCat(null, all); });
  el.chips.appendChild(all);

  DB.cats.forEach(function (c, ix) {
    var b = document.createElement('button');
    b.className = 'chip';
    b.textContent = c;
    b.addEventListener('click', function () { pickCat(ix, b); });
    el.chips.appendChild(b);
  });
}

function pickCat(ix, btn) {
  activeCat = ix;
  Array.prototype.forEach.call(el.chips.children, function (c) { c.classList.remove('on'); });
  btn.classList.add('on');
  window.scrollTo(0, 0);
  applyFilter();
}

/* ---------- codes ---------- */
function buildCodes() {
  var groups = {};
  var order = [];
  PARAMS.parameters.forEach(function (p) {
    if (!groups[p.group]) { groups[p.group] = []; order.push(p.group); }
    groups[p.group].push(p);
  });

  order.forEach(function (g) {
    var wrap = document.createElement('div');
    wrap.className = 'cgroup';
    var h = document.createElement('h2');
    h.textContent = g;
    wrap.appendChild(h);

    groups[g].forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'prow';

      var top = document.createElement('div');
      top.className = 'ptop';

      var flag = document.createElement('button');
      flag.className = 'flag';
      flag.textContent = p.flag;
      flag.addEventListener('click', function () { copy(p.flag); });
      top.appendChild(flag);

      if (p.alias) {
        var al = document.createElement('span');
        al.className = 'alias';
        al.textContent = p.alias;
        top.appendChild(al);
      }
      var nm = document.createElement('span');
      nm.className = 'pname';
      nm.textContent = p.name;
      top.appendChild(nm);
      row.appendChild(top);

      var d = document.createElement('p');
      d.className = 'pdesc';
      d.textContent = p.desc;
      row.appendChild(d);

      var meta = document.createElement('div');
      meta.className = 'meta';
      if (p.values) meta.appendChild(metaBit('Values', p.values));
      if (p.default) meta.appendChild(metaBit('Default', p.default));
      if (meta.children.length) row.appendChild(meta);

      if (p.example) {
        var ex = document.createElement('div');
        ex.className = 'ex';
        ex.textContent = p.example;
        ex.title = 'Tap to copy';
        ex.addEventListener('click', function () { copy(p.example, 'Copied the example'); });
        row.appendChild(ex);
      }

      if (p.note) {
        var n = document.createElement('p');
        n.className = 'note';
        n.textContent = p.note;
        row.appendChild(n);
      }

      wrap.appendChild(row);
    });

    el.codelist.appendChild(wrap);
  });
}

function metaBit(label, val) {
  var s = document.createElement('span');
  s.textContent = label + '  ';
  var b = document.createElement('b');
  b.textContent = val;
  s.appendChild(b);
  return s;
}

/* ---------- tabs ---------- */
Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
  t.addEventListener('click', function () {
    var view = t.dataset.view;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (x) {
      var on = x === t;
      x.classList.toggle('on', on);
      x.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.getElementById('styles').hidden = view !== 'styles';
    document.getElementById('codes').hidden = view !== 'codes';
    el.searchwrap.hidden = view !== 'styles';
    var onHome = !el.home.hidden;
    el.chips.hidden = view !== 'styles' || onHome;
    el.back.hidden = view !== 'styles' || onHome;
    window.scrollTo(0, 0);
  });
});

el.back.addEventListener('click', function () {
  activeCat = null;
  el.q.value = '';
  query = '';
  el.clear.hidden = true;
  Array.prototype.forEach.call(el.chips.children, function (c, n) {
    c.classList.toggle('on', n === 0);
  });
  applyFilter();
  showHome();
});

/* ---------- search input ---------- */
var deb;
el.q.addEventListener('input', function () {
  query = el.q.value;
  el.clear.hidden = !query;
  if (query) showBrowse();
  clearTimeout(deb);
  deb = setTimeout(applyFilter, 110);
});
el.clear.addEventListener('click', function () {
  el.q.value = ''; query = ''; el.clear.hidden = true; applyFilter(); el.q.focus();
});

/* ---------- infinite scroll ---------- */
if ('IntersectionObserver' in window) {
  new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) renderMore();
  }, { rootMargin: '600px' }).observe(el.sentinel);
} else {
  window.addEventListener('scroll', function () {
    if (window.innerHeight + window.scrollY > document.body.offsetHeight - 700) renderMore();
  });
}

/* ---------- boot ---------- */
Promise.all([
  fetch('data/index.json').then(function (r) { return r.json(); }),
  fetch('data/params.json').then(function (r) { return r.json(); })
]).then(function (res) {
  DB = res[0];
  PARAMS = res[1];
  for (var i = 0; i < DB.rows.length; i++) DB.rows[i][4] = i;
  el.q.placeholder = 'Search ' + DB.rows.length.toLocaleString() + ' keywords';
  buildChips();
  buildCodes();
  buildHome();
  applyFilter();
  showHome();
}).catch(function () {
  el.count.textContent = 'Could not load the reference data.';
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
