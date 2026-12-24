(() => {
'use strict';
const $ = s => document.querySelector(s);
const H = window.Host;                       // the Android side
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const mine = Object.assign({ added: {}, hidden: [], pins: [], names: {}, told: false, opens: {}, folder: {}, titles: {}, tops: [], order8: [] }, store.get('mine', {}));
const save = () => store.set('mine', mine);
const cats = window.CATALOG;
const baseName = {};
cats.forEach(c => c.apps.forEach(([p, n]) => { baseName[p] = n; }));

let info = {};        // package -> {s: 'in' | 'away' | 'none', size, can}
let busy = {};        // package -> text while it is being brought back
let open = null;      // category id on screen
let queue = null;
let roll = Object.assign({ list: [] }, store.get('roll', {}));   // every app on the phone, as last seen

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<svg class="ic ${c}"><use href="#i-${n}"/></svg>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const buzz = k => H.haptic(k);
const mb = b => b / 1048576;
const size = b => mb(b) >= 1000 ? [(mb(b) / 1024).toFixed(1), 'GB'] : [String(Math.round(mb(b))), 'MB'];

// ---------------------------------------------------------------- who belongs where
const appsOf = c => {
  const list = c.apps.map(a => a[0]).filter(p => !mine.hidden.includes(c.id + ':' + p) && !(mine.added[p] && mine.added[p] !== c.id));
  for (const [p, id] of Object.entries(mine.added)) if (id === c.id && !list.includes(p)) list.push(p);
  return list;
};
const nameOf = p => mine.names[p] || baseName[p] || p;
const st = p => (info[p] || { s: 'none' }).s;
const here = c => appsOf(c).filter(p => st(p) !== 'none');
const canPut = p => st(p) === 'in' && !mine.pins.includes(p) && info[p].can !== false;
const all = () => [...new Set(cats.flatMap(appsOf))];

/** Apps opened from the home-screen widget count as opened too. */
function countTaps() {
  const t = Object.entries(JSON.parse(H.taps()));
  t.forEach(([p, n]) => { mine.opens[p] = (mine.opens[p] || 0) + n; });
  if (t.length) save();
}
function refresh() {
  info = JSON.parse(H.state(JSON.stringify([...new Set([...all(), ...roll.list.map(a => a.p)])])));
  for (const p in busy) if (st(p) === 'in') delete busy[p];
  draw();
}

// ---------------------------------------------------------------- drawing (nodes are kept, so changes animate)
const icon = (p, cls = '', n = nameOf(p)) => {
  const s = st(p);
  return `<span class="app ${s === 'none' ? '' : 'pic'} ${s === 'away' ? 'away' : ''} ${cls}">${esc(n[0].toUpperCase())}${s === 'none' ? '' : `<img alt="" loading="lazy" src="/icon/${encodeURIComponent(p)}?${s}" onerror="this.parentNode.classList.remove('pic');this.remove()">`}</span>`;
};
const tiles = {};
function buildTiles() {
  cats.forEach(c => {
    const t = el('div', 'soft tile' + (c.id === 'other' ? ' wide' : ''));
    t.innerHTML = `<button class="open"><span class="icons"></span><b>${esc(c.name)}</b><small></small></button><button class="soft go"></button>`;
    t.querySelector('.open').onclick = () => { buzz('tick'); go(c.id); };
    t.querySelector('.go').onclick = () => {
      const h = here(c), away = h.filter(p => st(p) === 'away');
      if (!h.length) go(c.id); else if (away.length) bringBack(away, c.name); else putAway(h.filter(canPut), c.name);
    };
    $('#tiles').append(t);
    tiles[c.id] = t;
  });
}
const setHTML = (n, h) => { if (n._h !== h) { n._h = h; n.innerHTML = h; } };
function draw() {
  let freed = 0, can = 0, nIn = 0, nAway = 0;
  for (const p of all()) {
    const i = info[p]; if (!i || i.s === 'none') continue;
    if (i.s === 'away') { nAway++; freed += i.size || 0; } else { nIn++; if (canPut(p)) can += i.size || 0; }
  }
  const showCan = nAway === 0;
  const [n, u] = size(showCan ? can : freed);
  $('#space').textContent = n; $('#spaceUnit').textContent = u;
  $('#spaceLabel').textContent = showCan ? 'can be freed' : 'put away';
  const part = nIn + nAway ? nAway / (nIn + nAway) : 0;
  $('#ring').style.strokeDasharray = `${part * 100} 100`;
  $('#ring').style.opacity = part ? 1 : 0;
  $('#summary').textContent = nIn + nAway ? `${plural(nIn, 'app')} on your phone, ${nAway} put away` : 'Open a group to add your first apps';
  $('#knob').disabled = !all().some(canPut);

  cats.forEach(c => {
    const t = tiles[c.id], h = here(c), away = h.filter(p => st(p) === 'away').length;
    t.classList.toggle('sunk', h.length > 0 && away === h.length);
    const show = [...h].sort((a, b) => (st(a) === 'away') - (st(b) === 'away')).slice(0, 2);
    setHTML(t.querySelector('.icons'), show.map(p => icon(p)).join('') + (h.length > 2 ? `<span class="more">+${h.length - 2}</span>` : ''));
    t.querySelector('small').textContent = !h.length ? c.hint : away === h.length ? `All ${h.length > 1 ? h.length + ' ' : ''}put away` : away ? `${h.length - away} here, ${away} away` : `${h.length} on your phone`;
    const act = !h.length ? 'plus' : away ? 'out' : 'in';
    const g = t.querySelector('.go');
    setHTML(g, ic(act));
    g.disabled = act === 'in' && !h.some(canPut);
    g.setAttribute('aria-label', act === 'plus' ? `Add apps to ${c.name}` : act === 'out' ? `Bring back ${c.name}` : `Put away ${c.name}`);
  });
  if (open) drawGroup();
  drawShelf();
}

const rows = {};
function drawGroup() {
  const c = cats.find(x => x.id === open), h = here(c), away = h.filter(p => st(p) === 'away'), put = h.filter(canPut);
  $('#gName').textContent = c.name;
  $('#gSub').textContent = h.length ? `${h.length - away.length} on your phone, ${away.length} put away` : c.hint;
  $('#allOut').disabled = !away.length; $('#allIn').disabled = !put.length;
  const box = $('#rows');
  h.forEach((p, i) => {
    let r = rows[p];
    if (!r) {
      r = rows[p] = el('div', 'soft row', `<button class="hit"><span class="i"></span><span class="t"><b></b><small></small></span></button><span class="p"></span><button class="switch" role="switch"><i></i></button>`);
      r.querySelector('.hit').onclick = () => { buzz('tick'); appSheet(p); };
      r.querySelector('.switch').onclick = () => st(p) === 'away' ? bringBack([p]) : mine.pins.includes(p) ? toast('You asked to keep this one. Tap its name to change that.') : info[p].can === false ? cantSheet(p) : putAway([p]);
    }
    const s = st(p), i0 = info[p], pin = mine.pins.includes(p);
    r.classList.toggle('sunk', s === 'away'); r.classList.toggle('busy', !!busy[p]);
    setHTML(r.querySelector('.i'), icon(p));
    r.querySelector('b').textContent = nameOf(p);
    r.querySelector('small').textContent = busy[p] || (s === 'away' ? 'Put away, login kept' : (pin ? 'Always stays' : i0.can === false ? "Can't be put away" : 'On your phone') + (i0.size ? ` · ${size(i0.size).join(' ')}` : ''));
    setHTML(r.querySelector('.p'), pin ? ic('pin', 'pin') : '');
    const sw = r.querySelector('.switch');
    sw.setAttribute('aria-checked', s === 'in'); sw.setAttribute('aria-label', `${nameOf(p)} on phone`);
    if (box.children[i] !== r) box.insertBefore(r, box.children[i] || null);
  });
  while (box.children.length > h.length) box.lastChild.remove();
  if (!h.length) box.append(el('div', 'soft sunk empty', c.id === 'other' ? 'Tap + to add any app from your phone.' : 'None of these are on your phone yet. Pick one below, or tap + to add your own.'));
  const none = appsOf(c).filter(p => st(p) === 'none');
  $('#getWrap').hidden = !none.length;
  const key = none.join();
  if ($('#gets')._k !== key) {
    $('#gets')._k = key; $('#gets').replaceChildren(...none.map(p => {
      const b = el('button', 'soft get', `${esc(nameOf(p))}${ic('plus')}`);
      b.setAttribute('aria-label', `Get ${nameOf(p)} from the Play Store`);
      b.onclick = () => { buzz('tick'); H.get(p); };
      return b;
    }));
  }
}
// ---------------------------------------------------------------- all apps: eight big folders
const FOLDERS = [
  ['social', 'Socials', ['chat']], ['money', 'Money & UPI', ['money']], ['work', 'AI & work', ['work', 'read']], ['quick', 'Food & quick', ['food', 'quick']],
  ['shop', 'Shopping', ['shop', 'home']], ['travel', 'Travel', ['cabs', 'trips']], ['fun', 'Fun & photos', ['fun', 'photo', 'games']], ['more', 'Docs & phone', ['gov', 'health', 'own', 'tools', 'misc']],
].map(([id, name, kinds]) => ({ id, name, kinds }));
// Moves made in 0.3, when there were many smaller types, land in the matching folder.
if (mine.place) {
  for (const p in mine.place) { const f = FOLDERS.find(x => x.kinds.includes(mine.place[p])); if (f && !mine.folder[p]) mine.folder[p] = f.id; }
  delete mine.place; delete mine.kinds; delete mine.order; save();
}
const folderName = f => mine.titles[f.id] || f.name;
const folderOf = a => FOLDERS.find(f => f.id === mine.folder[a.p]) || FOLDERS.find(f => f.kinds.includes(window.SORTER.kindOf(a)));
// A sensible order before there are any taps to count: the apps most people open daily.
const DAILY = ['com.whatsapp', 'com.google.android.apps.nbu.paisa.user', 'com.phonepe.app', 'com.instagram.android', 'com.samsung.android.dialer', 'com.google.android.dialer', 'com.google.android.youtube', 'com.android.chrome', 'com.google.android.gm', 'com.sec.android.app.camera', 'com.sec.android.gallery3d', 'com.google.android.apps.photos', 'com.google.android.apps.maps', 'com.anthropic.claude', 'com.openai.chatgpt', 'com.google.android.apps.bard', 'net.one97.paytm', 'in.org.npci.upiapp', 'com.snapchat.android', 'org.telegram.messenger', 'com.microsoft.teams', 'com.microsoft.office.outlook', 'in.amazon.mShop.android.shopping', 'com.flipkart.android', 'com.myntra.android', 'com.meesho.supply', 'com.digilocker.android', 'com.android.settings', 'com.sec.android.app.myfiles', 'com.ubercab', 'com.rapido.passenger', 'com.makemytrip', 'com.ixigo.train.ixitrain'];
const daily = p => { const i = DAILY.indexOf(p); return i < 0 ? DAILY.length : i; };
const uses = a => mine.opens[a.p] || 0;
const top = a => mine.tops.includes(a.p);
const byUse = (a, b) => top(b) - top(a) || (st(a.p) === 'away') - (st(b.p) === 'away') || uses(b) - uses(a) || daily(a.p) - daily(b.p) || a.n.localeCompare(b.n);
/** Everything on the phone, plus apps that are put away. */
function everyone() {
  const on = roll.list.filter(a => st(a.p) !== 'none');
  const have = new Set(on.map(a => a.p));
  for (const p of all()) if (st(p) === 'away' && !have.has(p)) on.push({ p, n: nameOf(p), c: -1 });
  return on;
}
const cell = (a, label) => `<button class="cell" data-p="${esc(a.p)}" aria-label="${esc(a.n)}">${icon(a.p, '', a.n)}${label ? `<span class="t">${esc(a.n)}</span>` : ''}</button>`;
let order = null;      // set once per visit, so folders never jump while you're looking
function sortFolders() {
  const n = {}; everyone().forEach(a => { const f = folderOf(a).id; n[f] = (n[f] || 0) + uses(a); });
  const base = FOLDERS.map(f => f.id);
  order = mine.order8.length === base.length ? mine.order8 : [...base].sort((a, b) => (n[b] || 0) - (n[a] || 0) || base.indexOf(a) - base.indexOf(b));
}
const inside = f => everyone().filter(a => folderOf(a) === f).sort(byUse);
function drawShelf() {
  const list = everyone();
  $('#count').textContent = list.length ? plural(list.length, 'app') : '';
  if (!list.length) return;
  if (!order) sortFolders();
  setHTML($('#shelf'), order.map(id => {
    const f = FOLDERS.find(x => x.id === id), g = inside(f), many = g.length > 6;
    return `<div class="soft fold" data-f="${f.id}"><button class="lid" data-f="${f.id}" aria-label="Open ${esc(folderName(f))}, ${plural(g.length, 'app')}"><b>${esc(folderName(f))}</b></button>
      <div class="in">${g.slice(0, many ? 5 : 6).map(a => cell(a)).join('')}${many ? `<button class="cell all" data-f="${f.id}" aria-label="All ${g.length} apps"><span>+${g.length - 5}</span></button>` : ''}</div></div>`;
  }).join(''));
  share();
}
/** Hands the folders to the home-screen widget, a moment after the last change. */
let sending = 0;
function share() {
  clearTimeout(sending);
  sending = setTimeout(() => H.folders(JSON.stringify(order.map(id => {
    const f = FOLDERS.find(x => x.id === id), g = inside(f);
    return { id, name: folderName(f), n: g.length, apps: g.slice(0, 12).map(a => ({ p: a.p, n: a.n })) };
  }))), 300);
}
const offerWidget = () => { $('#towidget').hidden = H.widget() !== 'off'; };
$('#towidget').onclick = () => { buzz('tick'); H.addWidget(); };
function openApp(p) {
  if (st(p) === 'away') return bringBack([p]);
  mine.opens[p] = (mine.opens[p] || 0) + 1; save();
  H.open(p);
}
/** Tap opens; press and hold shows what else can be done. Works on the page and inside an open folder. */
function handle(box) {
  let t = 0, held = false, x0 = 0, y0 = 0;
  const off = () => { clearTimeout(t); t = 0; };
  box.addEventListener('pointerdown', e => {
    const a = e.target.closest('[data-p]'), f = e.target.closest('[data-f]'); held = false; off(); if (!a && !f) return;
    x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { held = true; buzz('done'); if (a) holdSheet(a.dataset.p); else editFolder(f.dataset.f); }, 430);
  });
  box.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) off(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => box.addEventListener(n, off));
  box.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  box.addEventListener('click', e => {
    if (held) { held = false; return; }
    const a = e.target.closest('[data-p]'), f = e.target.closest('[data-f]');
    if (a) { buzz('tick'); shut(); openApp(a.dataset.p); } else if (f) { buzz('tick'); openFolder(f.dataset.f); }
  });
}
handle($('#shelf'));
function openFolder(id) {
  const f = FOLDERS.find(x => x.id === id), g = inside(f);
  const b = el('div', 'openfold', `<div class="fhead"><h2>${esc(folderName(f))}</h2><button class="soft round" aria-label="Edit folder">${ic('pen')}</button></div>${g.length ? `<div class="grid">${g.map(a => cell(a, true)).join('')}</div>` : '<p>Nothing here yet. Press and hold any app to move it here.</p>'}`);
  b.querySelector('.round').onclick = () => { buzz('tick'); editFolder(id); };
  if (g.length) handle(b.querySelector('.grid'));
  sheet(b);
}
function editFolder(id) {
  const f = FOLDERS.find(x => x.id === id);
  const b = el('div', '', `<h2>Edit folder</h2><input class="search" maxlength="20" aria-label="Folder name"><div class="duo" style="margin:14px 0 0"><button class="soft pill"><span>Move earlier</span></button><button class="soft pill"><span>Move later</span></button></div><div class="acts"><button class="soft main">Done</button>${mine.order8.length ? '<button class="plain">Let use decide the order</button>' : ''}</div>`);
  const i = b.querySelector('input'); i.value = folderName(f);
  const keep = () => { const v = i.value.trim(); if (v && v !== f.name) mine.titles[id] = v; else delete mine.titles[id]; save(); drawShelf(); };
  i.onkeydown = e => { if (e.key === 'Enter') shut(); };
  const [up, down] = b.querySelectorAll('.pill');
  const step = d => { const o = [...order], at = o.indexOf(id), to = at + d; if (to < 0 || to >= o.length) return; [o[at], o[to]] = [o[to], o[at]]; order = mine.order8 = o; save(); drawShelf(); ends(); buzz('tick'); };
  const ends = () => { up.disabled = order[0] === id; down.disabled = order[order.length - 1] === id; };
  up.onclick = () => step(-1); down.onclick = () => step(1); ends();
  b.querySelector('.main').onclick = () => shut();
  const auto = b.querySelector('.plain'); if (auto) auto.onclick = () => { mine.order8 = []; save(); sortFolders(); drawShelf(); shut(); };
  sheet(b, keep);
}
function holdSheet(p) {
  const a = everyone().find(x => x.p === p); if (!a) return;
  const f = folderOf(a), away = st(p) === 'away';
  const b = el('div', '', `<div class="who">${icon(p, '', a.n)}<div><h2>${esc(a.n)}</h2><p>${esc(folderName(f))}${away ? ' · put away' : info[p].size ? ` · ${size(info[p].size).join(' ')}` : ''}</p></div></div><div class="menu"></div>`);
  const m = b.querySelector('.menu');
  const item = (i, text, fn, stay) => { const x = el('button', '', ic(i) + `<span>${text}</span>`); x.onclick = () => { buzz('tick'); if (!stay) shut(); fn(); }; m.append(x); };
  if (away) item('out', 'Bring back', () => bringBack([p])); else item('open', 'Open', () => openApp(p));
  item('pin', top(a) ? 'Stop keeping it first' : 'Keep first in this folder', () => { mine.tops = top(a) ? mine.tops.filter(x => x !== p) : [...mine.tops, p]; save(); drawShelf(); });
  item('move', 'Move to another folder', () => moveSheet(a), true);
  if (!away && !a.y && info[p].can !== false) item('in', 'Put away', () => {
    if (mine.pins.includes(p)) return toast('You asked to always keep this one. Change that in the Vault page.');
    if (!all().includes(p)) { mine.added[p] = 'other'; mine.names[p] = a.n; save(); refresh(); }   // so it has a place to come back from
    putAway([p]);
  });
  item('info', 'App settings', () => H.info(p));
  sheet(b);
}
function moveSheet(a) {
  const now = folderOf(a);
  const b = el('div', '', `<h2>Move ${esc(a.n)} to</h2><div class="kinds"></div>`);
  b.querySelector('.kinds').append(...order.map(id => FOLDERS.find(f => f.id === id)).map(f => {
    const x = el('button', 'soft get', esc(folderName(f))); x.setAttribute('aria-pressed', f === now);
    x.onclick = () => { buzz('tick'); mine.folder[a.p] = f.id; save(); shut(); drawShelf(); toast(`${a.n} is now in ${folderName(f)}`); };
    return x;
  }));
  sheet(b);
}
$('#look').onclick = () => {
  buzz('tick');
  const b = el('div', 'openfold', `<input class="search" type="search" placeholder="Find an app" aria-label="Find an app" enterkeyhint="go" autocomplete="off" style="margin-top:0"><div class="grid"></div>`);
  const i = b.querySelector('input'), g = b.querySelector('.grid');
  const find = () => {
    const q = i.value.trim().toLowerCase();
    const hit = everyone().filter(a => a.n.toLowerCase().includes(q)).sort((x, y) => (q ? y.n.toLowerCase().startsWith(q) - x.n.toLowerCase().startsWith(q) : 0) || byUse(x, y));
    setHTML(g, hit.slice(0, 24).map(a => cell(a, true)).join('') || '<p>No app by that name.</p>');
  };
  i.oninput = find; i.onkeydown = e => { const f = g.querySelector('[data-p]'); if (e.key === 'Enter' && f) { shut(); openApp(f.dataset.p); } };
  handle(g); find(); sheet(b); setTimeout(() => i.focus(), 350);
};

// the two pages, and the dock that follows the finger
const track = $('#track'), tabs = $('#tabs');
let tab = 'cup';
const onTrack = () => {
  const at = Math.min(1, Math.max(0, track.scrollLeft / (track.clientWidth || 1)));
  tabs.style.setProperty('--at', at);
  const now = at > .5 ? 'alls' : 'cup';
  tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === now));
  if (now !== tab) { tab = now; if (tab === 'alls') { sortFolders(); drawShelf(); H.apps(); } }
};
track.addEventListener('scroll', onTrack, { passive: true });
const turn = v => track.scrollTo({ left: v === 'alls' ? track.clientWidth : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
tabs.onclick = e => { const v = e.target.dataset.v; if (v) { buzz('tick'); if (v === tab) $('#' + v).scrollTo({ top: 0, behavior: 'smooth' }); else turn(v); } };

function go(id) { open = id; for (const k in rows) delete rows[k]; $('#rows').replaceChildren(); $('#group').scrollTop = 0; drawGroup(); $('#group').classList.add('on'); $('#group').setAttribute('aria-hidden', 'false'); $('#home').classList.add('behind'); }
function leave() { open = null; $('#group').classList.remove('on'); $('#group').setAttribute('aria-hidden', 'true'); $('#home').classList.remove('behind'); }

// ---------------------------------------------------------------- sheets
let onClose = null;
function sheet(node, close) { onClose = close || null; $('#toast').classList.remove('on'); $('#sheetBody').replaceChildren(node); $('#sheet').classList.add('on'); $('#sheet').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on'); }
function shut() { $('#sheet').classList.remove('on'); $('#sheet').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on'); const f = onClose; onClose = null; if (f) f(); }
$('#scrim').onclick = () => { if (!queue) shut(); };
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

function putAway(list, group) {
  if (!list.length) return toast('Nothing here to put away.');
  buzz('tick');
  const bytes = list.reduce((a, p) => a + (info[p].size || 0), 0);
  if (mine.told && list.length === 1) return start('away', list);
  const what = list.length === 1 ? nameOf(list[0]) : group ? `${plural(list.length, 'app')} in ${group}` : plural(list.length, 'app');
  const b = el('div', '', `<h2>Put away ${esc(what)}?</h2><p>Frees about ${size(bytes).join(' ')}.</p>
    <ul class="facts">
      <li>${ic('check')}<span>Your login and app data stay on the phone.</span></li>
      <li>${ic('minus')}<span>No notifications while an app is away, so wait if an order or ride is running.</span></li>
      <li>${ic('minus')}<span>Permissions such as location are asked again later.</span></li>
    </ul>
    <div class="acts"><button class="soft main">${ic('in')}Put away</button><button class="plain">Not now</button></div>`);
  b.querySelector('.main').onclick = () => { mine.told = true; save(); start('away', list); };
  b.querySelector('.plain').onclick = shut;
  sheet(b);
}
function bringBack(list) { buzz('tick'); start('back', list); }

function start(mode, list) {
  queue = { mode, n: list.length, i: 0 };
  const b = el('div', 'q', `<div class="dial"><svg class="ring" viewBox="0 0 200 200"><circle id="qRing" cx="100" cy="100" r="82" pathLength="100" style="stroke-width:7"/></svg><div class="soft knob2"><span id="qIcon"></span></div></div>
    <h2 id="qName"></h2><p id="qText"></p><button class="plain" style="margin-top:14px">Stop</button>`);
  b.querySelector('.plain').onclick = () => H.stop();
  sheet(b);
  step(list[0], 0);
  H.run(mode, JSON.stringify(list));
}
function step(p, i) {
  if (!queue) return;
  queue.i = i;
  $('#qRing').style.strokeDasharray = `${Math.max(3, i / queue.n * 100)} 100`;
  $('#qIcon').innerHTML = icon(p);
  $('#qName').textContent = nameOf(p);
  $('#qText').textContent = (queue.n > 1 ? `${i + 1} of ${queue.n}. ` : '') + 'Confirm on the pop-up.';
}

function appSheet(p) {
  const s = st(p), pin = mine.pins.includes(p), c = cats.find(x => x.id === open);
  const b = el('div', '', `<div class="who">${icon(p)}<div><h2>${esc(nameOf(p))}</h2><p>${s === 'away' ? 'Put away, login kept' : `On your phone${info[p].size ? ` · ${size(info[p].size).join(' ')}` : ''}`}</p></div></div><div class="menu"></div>`);
  const m = b.querySelector('.menu');
  const item = (i, text, f) => { const x = el('button', '', ic(i) + `<span>${text}</span>`); x.onclick = () => { buzz('tick'); shut(); f(); }; m.append(x); };
  if (s === 'away') item('out', 'Bring back', () => bringBack([p]));
  else {
    item('open', 'Open', () => H.open(p));
    item('pin', pin ? 'Let it be put away' : 'Always keep on my phone', () => { mine.pins = pin ? mine.pins.filter(x => x !== p) : [...mine.pins, p]; save(); draw(); toast(pin ? `${nameOf(p)} can be put away again` : `${nameOf(p)} will always stay`); });
  }
  item('minus', `Remove from ${esc(c.name)}`, () => { if (mine.added[p] === c.id) delete mine.added[p]; if (c.apps.some(a => a[0] === p)) mine.hidden.push(c.id + ':' + p); save(); refresh(); toast('Removed from this group. The app itself is untouched.'); });
  item('info', 'App settings', () => H.info(p));
  sheet(b);
}
function cantSheet(p) {
  const b = el('div', '', `<h2>${esc(nameOf(p))} can't be put away</h2><p>Android only allows this for apps installed from a store that can bring them back. You can check its settings page for an Archive button.</p><div class="acts"><button class="soft main">Open app settings</button><button class="plain">Close</button></div>`);
  b.querySelector('.main').onclick = () => { shut(); H.info(p); };
  b.querySelector('.plain').onclick = shut;
  sheet(b);
}

let picker = null;
$('#add').onclick = () => {
  buzz('tick');
  const c = cats.find(x => x.id === open);
  const b = el('div', '', `<h2>Add to ${esc(c.name)}</h2><input class="search" type="search" placeholder="Find an app" aria-label="Find an app"><div class="pick"><p>Looking at your apps…</p></div><div class="acts" style="margin-top:14px"><button class="soft main">Done</button></div>`);
  b.style.cssText = 'display:flex;flex-direction:column;min-height:0';
  b.querySelector('.main').onclick = shut;
  picker = { b, c, apps: [] };
  b.querySelector('.search').oninput = drawPick;
  sheet(b, () => { picker = null; refresh(); });
  H.installed();
};
function drawPick() {
  if (!picker) return;
  const { b, c, apps } = picker, q = b.querySelector('.search').value.trim().toLowerCase();
  const list = apps.filter(a => a.n.toLowerCase().includes(q));
  b.querySelector('.pick').replaceChildren(...(list.length ? list.map(a => {
    const isIn = () => appsOf(c).includes(a.p);
    const other = cats.find(x => x !== c && appsOf(x).includes(a.p));
    const x = el('button', '', `<span class="app pic">${esc(a.n[0].toUpperCase())}<img alt="" loading="lazy" src="/icon/${encodeURIComponent(a.p)}?in" onerror="this.parentNode.classList.remove('pic');this.remove()"></span><span class="t">${esc(a.n)}${other ? `<small>Now in ${esc(other.name)}</small>` : ''}</span><span class="tick">${ic('check')}</span>`);
    x.setAttribute('aria-pressed', isIn());
    x.onclick = () => {
      buzz('tick');
      const k = c.id + ':' + a.p;
      if (isIn()) { if (mine.added[a.p] === c.id) delete mine.added[a.p]; if (c.apps.some(y => y[0] === a.p)) mine.hidden.push(k); }
      else { mine.hidden = mine.hidden.filter(y => y !== k); mine.added[a.p] = c.id; if (!baseName[a.p]) mine.names[a.p] = a.n; }
      save(); x.setAttribute('aria-pressed', isIn());
    };
    return x;
  }) : [el('p', '', 'No app by that name.')]));
}

/** A folder tapped in the widget opens here. On the very first start the apps are still being read. */
let waiting = null;
function showFolder(id) {
  if (!FOLDERS.some(f => f.id === id)) return;
  if (!roll.list.length) { waiting = id; return; }
  waiting = null;
  if (open) leave();
  shut(); track.scrollTo({ left: track.clientWidth, behavior: 'instant' });
  setTimeout(() => openFolder(id), 60);
}

// ---------------------------------------------------------------- messages from Android
window.onHost = m => {
  if (m.t === 'step') step(m.p, m.i);
  else if (m.t === 'state') { countTaps(); refresh(); offerWidget(); H.apps(); }
  else if (m.t === 'apps') { roll = { list: m.list }; store.set('roll', roll); refresh(); if (waiting) showFolder(waiting); }
  else if (m.t === 'busy') { if (m.text) busy[m.p] = m.text; else delete busy[m.p]; if (open) drawGroup(); }
  else if (m.t === 'installed') { if (picker) { picker.apps = m.list; drawPick(); } }
  else if (m.t === 'note') toast(`${nameOf(m.p)}: ${m.text}`);
  else if (m.t === 'insets') { document.documentElement.style.setProperty('--top', m.top + 'px'); document.documentElement.style.setProperty('--bottom', m.bottom + 'px'); }
  else if (m.t === 'launch' && m.a) { shut(); if (st(m.a) === 'away') setTimeout(() => bringBack([m.a]), 450); else toast('That app is no longer on your phone.'); }
  else if (m.t === 'launch' && m.f) showFolder(m.f);
  else if (m.t === 'launch') { const c = cats.find(x => x.id === m.c); if (c) { go(c.id); const a = here(c).filter(p => st(p) === 'away'); if (a.length) setTimeout(() => bringBack(a), 450); } }
  else if (m.t === 'done') {
    const q = queue; queue = null;
    $('#qRing') && ($('#qRing').style.strokeDasharray = '100 100');
    refresh();
    setTimeout(shut, 380);
    buzz(m.ok ? 'done' : 'tick');
    if (q && m.ok) toast(q.mode === 'away' ? `${plural(m.ok, 'app')} put away${m.bytes ? `, ${size(m.bytes).join(' ')} freed` : ''}` : `Bringing back ${plural(m.ok, 'app')}. The Play Store is downloading.`);
    else if (q) toast(q.mode === 'away' ? 'Nothing was put away.' : m.maybe ? 'If you said yes, the download starts in a moment.' : 'Nothing was brought back.');
  }
};
window.goBack = () => { if ($('#sheet').classList.contains('on')) { if (queue) H.stop(); else shut(); return true; } if (open) { leave(); return true; } if (tab === 'alls') { turn('cup'); return true; } return false; };

// ---------------------------------------------------------------- theme: a circle opens from the switch
function paint(dark) { document.documentElement.classList.toggle('dark', dark); $('#theme').setAttribute('aria-checked', dark); H.bars(dark); }
$('#theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  buzz('tick'); store.set('dark', dark);
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return paint(dark);
  const r = $('#theme').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => paint(dark)).ready.then(() =>
    document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 620, easing: 'cubic-bezier(.4,0,.1,1)', pseudoElement: '::view-transition-new(root)' }));
};
$('#back').onclick = () => { buzz('tick'); leave(); };
$('#allOut').onclick = () => bringBack(here(cats.find(c => c.id === open)).filter(p => st(p) === 'away'));
$('#allIn').onclick = () => { const c = cats.find(x => x.id === open); putAway(here(c).filter(canPut), c.name); };
$('#knob').onclick = () => putAway(all().filter(canPut));

paint(store.get('dark', matchMedia('(prefers-color-scheme: dark)').matches));
buildTiles();
countTaps();
refresh();
offerWidget();
onTrack();
H.apps();
H.ready(JSON.stringify(cats.slice(0, 4).map(c => ({ id: c.id, name: c.name }))));
})();
