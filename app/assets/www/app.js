(() => {
'use strict';
const $ = s => document.querySelector(s);
const H = window.Host;                       // the Android side
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const mine = Object.assign({ added: {}, hidden: [], pins: [], names: {}, told: false, place: {}, kinds: [], opens: {}, order: 'kind' }, store.get('mine', {}));
const save = () => store.set('mine', mine);
const cats = window.CATALOG;
const baseName = {};
cats.forEach(c => c.apps.forEach(([p, n]) => { baseName[p] = n; }));

let info = {};        // package -> {s: 'in' | 'away' | 'none', size, can}
let busy = {};        // package -> text while it is being brought back
let open = null;      // category id on screen
let queue = null;
let roll = Object.assign({ usage: false, list: [] }, store.get('roll', {}));   // every app on the phone, as last seen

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
// ---------------------------------------------------------------- all apps
const kinds = () => [...window.SORTER.kinds, ...mine.kinds];
const kindOf = a => {
  if (mine.place[a.p] && kinds().some(k => k.id === mine.place[a.p])) return mine.place[a.p];
  const cup = mine.added[a.p];
  return cup && cup !== 'other' ? cup : window.SORTER.kindOf(a);
};
const uses = a => roll.usage ? a.u || 0 : mine.opens[a.p] || 0;
const byUse = (a, b) => uses(b) - uses(a) || (roll.usage ? (b.m || 0) - (a.m || 0) : 0) || a.n.localeCompare(b.n);
const full = new Set();
/** Everything on the phone, plus apps that are put away. */
function everyone() {
  const on = roll.list.filter(a => st(a.p) !== 'none');
  const have = new Set(on.map(a => a.p));
  for (const p of all()) if (st(p) === 'away' && !have.has(p)) on.push({ p, n: nameOf(p), c: -1 });
  return on;
}
const since = m => { const d = Math.floor((Date.now() - m) / 864e5); return !m ? 'Not opened lately' : d < 1 ? 'Opened today' : d < 2 ? 'Opened yesterday' : `Opened ${d} days ago`; };
const cell = (a, fresh) => `<button class="cell${fresh ? ' new' : ''}" data-p="${esc(a.p)}">${icon(a.p, '', a.n)}<span class="t">${esc(a.n)}</span></button>`;
function drawShelf() {
  const list = everyone(), q = $('#find').value.trim().toLowerCase();
  $('#count').textContent = list.length ? plural(list.length, 'app') : '';
  $('#how').style.setProperty('--at', mine.order === 'use' ? 1 : 0);
  $('#how').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === mine.order));
  setHTML($('#ask'), roll.usage || !list.length || q ? '' : `<div class="soft askcard"><b>Put your most-used apps first</b><p>App Vault needs to see which apps you open. It has no internet access, so this stays on your phone.</p><button class="soft pill" id="allow">Allow</button></div>`);
  if (!list.length) return setHTML($('#shelf'), '<div class="soft sunk empty">Looking at your apps…</div>');
  const sorted = [...list].sort(byUse);
  if (q) {
    const hit = sorted.filter(a => a.n.toLowerCase().includes(q)).sort((a, b) => b.n.toLowerCase().startsWith(q) - a.n.toLowerCase().startsWith(q));
    return setHTML($('#shelf'), hit.length ? `<div class="soft shelf"><div class="grid">${hit.map(a => cell(a)).join('')}</div></div>` : '<div class="soft sunk empty">No app by that name.</div>');
  }
  if (mine.order === 'use') {
    return setHTML($('#shelf'), `<div class="soft shelf">${sorted.map((a, i) => { const n = uses(a); return `<button class="line" data-p="${esc(a.p)}"><span class="no">${i + 1}</span>${icon(a.p, '', a.n)}<span class="t">${esc(a.n)}<small>${st(a.p) === 'away' ? 'Put away' : !roll.usage ? (n ? `Opened ${plural(n, 'time')} from here` : 'Not opened from here yet') : n ? `Opened ${plural(n, 'time')} this week` : since(a.m)}</small></span></button>`; }).join('')}</div>`);
  }
  const groups = {};
  sorted.forEach(a => (groups[kindOf(a)] ||= []).push(a));
  const weight = g => g.reduce((s, a) => s + uses(a), 0);
  const order = kinds().filter(k => groups[k.id]).sort((a, b) => (a.id === 'misc') - (b.id === 'misc') || weight(groups[b.id]) - weight(groups[a.id]));
  const top = sorted.filter(a => uses(a) > 0 && st(a.p) === 'in').slice(0, 8);
  setHTML($('#shelf'), (top.length >= 4 ? `<div class="soft shelf"><div class="hd"><b>Most used</b><span>${roll.usage ? 'This week' : 'From here'}</span></div><div class="grid">${top.map(a => cell(a)).join('')}</div></div>` : '') +
    order.map(k => {
      const g = groups[k.id], more = g.length > 8, all8 = full.has(k.id);
      const head = `<b>${esc(k.name)}</b><span>${g.length}${more ? ic('down') : ''}</span>`;
      return `<div class="soft shelf${all8 ? ' full' : ''}">${more ? `<button class="hd" data-k="${esc(k.id)}" aria-expanded="${all8}">${head}</button>` : `<div class="hd">${head}</div>`}<div class="grid">${g.slice(0, all8 ? 999 : 8).map((a, i) => cell(a, all8 && i > 7 && popped === k.id)).join('')}</div></div>`;
    }).join(''));
}
let popped = null;
function openApp(p) {
  if (st(p) === 'away') return bringBack([p]);
  mine.opens[p] = (mine.opens[p] || 0) + 1; save();
  H.open(p);
}
// tap opens; press and hold shows what else can be done
{
  let t = 0, held = false, x0 = 0, y0 = 0;
  const box = $('#shelf'), off = () => { clearTimeout(t); t = 0; };
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-p]'); held = false; off(); if (!b) return;
    x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { held = true; buzz('done'); holdSheet(b.dataset.p); }, 430);
  });
  box.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) off(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => box.addEventListener(n, off));
  box.addEventListener('contextmenu', e => e.preventDefault());
  box.addEventListener('click', e => {
    if (held) { held = false; return; }
    const b = e.target.closest('[data-p]'), h = e.target.closest('[data-k]');
    if (b) { buzz('tick'); openApp(b.dataset.p); }
    else if (h) { buzz('tick'); const k = h.dataset.k; if (full.has(k)) full.delete(k); else full.add(k); popped = k; drawShelf(); popped = null; }
  });
}
function holdSheet(p) {
  const a = everyone().find(x => x.p === p); if (!a) return;
  const k = kinds().find(x => x.id === kindOf(a));
  const b = el('div', '', `<div class="who">${icon(p, '', a.n)}<div><h2>${esc(a.n)}</h2><p>${esc(k.name)}${roll.usage && a.m ? ` · ${since(a.m).toLowerCase()}` : ''}</p></div></div><div class="menu"></div>`);
  const m = b.querySelector('.menu');
  const item = (i, text, f, stay) => { const x = el('button', '', ic(i) + `<span>${text}</span>`); x.onclick = () => { buzz('tick'); if (!stay) shut(); f(); }; m.append(x); };
  if (st(p) === 'away') item('out', 'Bring back', () => bringBack([p]));
  else {
    item('open', 'Open', () => openApp(p));
    if (!a.y && info[p].can !== false) item('in', 'Put away', () => {
      if (mine.pins.includes(p)) return toast('You asked to keep this one. Its group in App Vault can change that.');
      if (!all().includes(p)) { mine.added[p] = 'other'; mine.names[p] = a.n; save(); refresh(); }   // so it has a place to come back from
      putAway([p]);
    });
  }
  item('move', 'Move to another group', () => moveSheet(a), true);
  item('info', 'App settings', () => H.info(p));
  sheet(b);
}
function moveSheet(a) {
  const now = kindOf(a);
  const b = el('div', '', `<h2>Where does ${esc(a.n)} belong?</h2><div class="kinds"></div><div class="newkind"><input class="search" placeholder="Or name a new group" maxlength="24" aria-label="New group name"><button class="soft round" aria-label="Create group">${ic('check')}</button></div>`);
  b.style.cssText = 'display:flex;flex-direction:column;min-height:0';
  const to = (id, name) => { buzz('tick'); mine.place[a.p] = id; mine.kinds = mine.kinds.filter(k => k.id === id || Object.values(mine.place).includes(k.id)); save(); shut(); drawShelf(); toast(`${a.n} is now in ${name}`); };
  b.querySelector('.kinds').append(...kinds().map(k => { const x = el('button', 'soft get', esc(k.name)); x.setAttribute('aria-pressed', k.id === now); x.onclick = () => to(k.id, k.name); return x; }));
  const make = () => {
    const name = b.querySelector('input').value.trim(); if (!name) return b.querySelector('input').focus();
    let k = kinds().find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!k) { k = { id: 'my' + Date.now().toString(36), name }; mine.kinds.push(k); }
    to(k.id, k.name);
  };
  b.querySelector('.round').onclick = make;
  b.querySelector('input').onkeydown = e => { if (e.key === 'Enter') make(); };
  sheet(b);
}
$('#ask').onclick = e => {
  if (!e.target.closest('#allow')) return;
  buzz('tick');
  const b = el('div', '', `<h2>Let App Vault see app usage</h2><ol class="steps"><li><span>Tap Open settings, find App Vault and switch it on.</span></li><li><span>If it says “restricted setting”, tap App info below, then the three dots at the top right, then Allow restricted settings.</span></li><li><span>Come back here and tap Open settings again.</span></li></ol>
    <div class="acts"><button class="soft main">Open settings</button><button class="plain">App info</button></div>`);
  b.querySelector('.main').onclick = () => { buzz('tick'); H.askUsage(); };
  b.querySelector('.plain').onclick = () => { buzz('tick'); H.info(H.me()); };
  sheet(b);
};
$('#how').onclick = e => { const v = e.target.dataset.v; if (!v || v === mine.order) return; buzz('tick'); mine.order = v; save(); drawShelf(); };
$('#find').oninput = drawShelf;
$('#find').onkeydown = e => { if (e.key === 'Enter') { const f = $('#shelf [data-p]'); if (f && $('#find').value.trim()) { $('#find').blur(); openApp(f.dataset.p); } } };

// the two pages, and the dock that follows the finger
const track = $('#track'), tabs = $('#tabs');
let tab = 'cup';
const onTrack = () => {
  const at = Math.min(1, Math.max(0, track.scrollLeft / (track.clientWidth || 1)));
  tabs.style.setProperty('--at', at);
  const now = at > .5 ? 'alls' : 'cup';
  tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === now));
  if (now !== tab) { tab = now; $('#find').blur(); if (tab === 'alls') H.apps(); }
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

// ---------------------------------------------------------------- messages from Android
window.onHost = m => {
  if (m.t === 'step') step(m.p, m.i);
  else if (m.t === 'state') { refresh(); H.apps(); }
  else if (m.t === 'apps') {
    const got = !roll.usage && m.usage;
    roll = { usage: m.usage, list: m.list }; store.set('roll', roll); refresh();
    if (got) { shut(); toast('Your most-used apps now come first'); }
  }
  else if (m.t === 'busy') { if (m.text) busy[m.p] = m.text; else delete busy[m.p]; if (open) drawGroup(); }
  else if (m.t === 'installed') { if (picker) { picker.apps = m.list; drawPick(); } }
  else if (m.t === 'note') toast(`${nameOf(m.p)}: ${m.text}`);
  else if (m.t === 'insets') { document.documentElement.style.setProperty('--top', m.top + 'px'); document.documentElement.style.setProperty('--bottom', m.bottom + 'px'); }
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
window.goBack = () => { if ($('#sheet').classList.contains('on')) { if (queue) H.stop(); else shut(); return true; } if (open) { leave(); return true; } if (tab === 'alls') { if ($('#find').value) { $('#find').value = ''; drawShelf(); } else turn('cup'); return true; } return false; };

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
refresh();
onTrack();
H.apps();
H.ready(JSON.stringify(cats.slice(0, 4).map(c => ({ id: c.id, name: c.name }))));
})();
