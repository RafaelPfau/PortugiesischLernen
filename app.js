'use strict';
const $ = s => document.querySelector(s);
const D = window.DATA;
const KEY = 'pt-app-v1';
function h(t, a = {}, ...c) {
  const e = document.createElement(t);
  for (const k in a) {
    if (k === 'class') e.className = a[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]);
    else e.setAttribute(k, a[k]);
  }
  c.flat(2).filter(x => x != null && x !== false).forEach(x => e.append(x));
  return e;
}
let st = {};
try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
st.p = st.p || {};
st.set = Object.assign({ lek: '', mode: 'karte', dir: 'de' }, st.set);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

const cards = D.vokabeln.map(v => ({ ...v, id: v.lektion + '|' + v.pt }));
const lekt = [...new Set(cards.map(c => c.lektion))];
const DAY = 864e5, IV = [0, 1, 3, 7, 16, 35];   // Tage bis zur nächsten Wiederholung je Stufe
const isDue = c => { const p = st.p[c.id]; return !p || p.d <= Date.now(); };
function grade(c, ok) {
  const p = st.p[c.id] || { b: 0, d: 0 };
  p.b = ok ? Math.min(p.b + 1, 5) : 0;
  p.d = Date.now() + IV[p.b] * DAY;
  st.p[c.id] = p; save();
}

const norm = s => s.toLowerCase().normalize('NFC').replace(/[.!?¿,;:]/g, '').replace(/\s+/g, ' ').trim();
const plain = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function say(t) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t.replace(/\//g, ',').replace(/\(.*?\)/g, ''));
  u.lang = 'pt-PT'; u.rate = 0.9;
  const vs = speechSynthesis.getVoices();
  const v = vs.find(x => x.lang.replace('_', '-') === 'pt-PT') || vs.find(x => x.lang.startsWith('pt'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

let view = 'ueben', q = [], shown = false, res = null, typed = '';
let vi = 0, tt = 0, hide = false, rev = {};

function build(all) {
  const pool = cards.filter(c => !st.set.lek || c.lektion === st.set.lek);
  q = (all ? pool : pool.filter(isDue)).sort(() => Math.random() - .5);
  shown = false; res = null;
}
const seg = (opts, val, fn) => h('div', { class: 'seg' },
  opts.map(([k, l]) => h('button', { class: k === val ? 'on' : '', onclick: () => fn(k) }, l)));

function ueben() {
  const s = st.set, r = h('div');
  const sel = h('select', { 'aria-label': 'Lektion', onchange: e => { s.lek = e.target.value; save(); build(); render(); } },
    h('option', { value: '' }, 'Alle Lektionen'), lekt.map(l => h('option', { value: l }, l)));
  sel.value = s.lek;
  r.append(sel);
  r.append(seg([['karte', 'Karteikarte'], ['schreiben', 'Schreiben']], s.mode, k => { s.mode = k; save(); shown = false; res = null; render(); }));
  if (s.mode === 'karte')
    r.append(seg([['de', 'Deutsch → Português'], ['pt', 'Português → Deutsch']], s.dir, k => { s.dir = k; save(); shown = false; render(); }));

  if (!q.length) {
    r.append(h('div', { class: 'empty' },
      h('h2', {}, 'Für heute alles geschafft'),
      h('p', {}, 'Es ist nichts mehr fällig.'),
      h('button', { class: 'btn main', onclick: () => { build(true); render(); } }, 'Trotzdem alles üben')));
    return r;
  }
  const c = q[0], de = s.mode === 'schreiben' || s.dir === 'de';
  r.append(h('div', { class: 'count' }, q.length + (q.length === 1 ? ' Karte offen' : ' Karten offen')));
  const answer = ok => { grade(c, ok); q.shift(); if (!ok) q.push(c); shown = false; res = null; typed = ''; render(); };
  const btns = (hl) => h('div', { class: 'row' },
    h('button', { class: 'btn bad' + (hl === 0 ? ' hl' : ''), onclick: () => answer(false) }, 'Nochmal üben'),
    h('button', { class: 'btn ok' + (hl === 1 ? ' hl' : ''), onclick: () => answer(true) }, 'Kann ich'));
  const spk = h('button', { class: 'spk', 'aria-label': 'Vorlesen', onclick: ev => { ev.stopPropagation(); say(c.pt); } }, '🔊');

  if (s.mode === 'karte') {
    const front = de ? c.de : c.pt, back = de ? c.pt : c.de;
    r.append(h('div', { class: 'card flip ' + (shown ? 'back' : 'front'),
      onclick: () => { shown = !shown; if (shown && de) say(c.pt); render(); } },
      (shown || !de) && spk,
      h('div', { class: 'word' }, shown ? back : front),
      shown && c.notiz ? h('div', { class: 'note' }, c.notiz) : null,
      !shown ? h('div', { class: 'hint' }, 'Antippen zum Umdrehen') : null));
    if (shown) r.append(btns());
  } else {
    r.append(h('div', { class: 'card front', style: 'min-height:170px;cursor:default' },
      h('div', { class: 'word' }, c.de)));
    if (!res) {
      const inp = h('input', { type: 'text', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
        placeholder: 'Auf Portugiesisch schreiben', 'aria-label': 'Antwort' });
      const chk = () => {
        typed = inp.value;
        const alts = c.pt.split('/');
        res = alts.some(x => norm(x) === norm(typed)) ? 'ok'
          : alts.some(x => plain(x) === plain(typed)) ? 'akzent' : 'falsch';
        if (res === 'ok') say(c.pt);
        render();
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') chk(); });
      r.append(h('div', { class: 'write' }, inp, h('button', { class: 'btn main', onclick: chk }, 'Prüfen')));
      setTimeout(() => inp.focus(), 50);
    } else {
      const msg = { ok: 'Richtig', akzent: 'Fast richtig – achte auf die Akzente', falsch: 'Nicht ganz' }[res];
      r.append(h('div', { class: 'res' },
        h('b', { class: res }, msg),
        res !== 'ok' ? h('div', { class: 'note' }, 'Deine Eingabe: ' + (typed || '–')) : null,
        h('div', { class: 'ans' }, c.pt),
        c.notiz ? h('div', { class: 'note' }, c.notiz) : null,
        h('button', { class: 'link', style: 'color:var(--blue)', onclick: () => say(c.pt) }, '🔊 Anhören')));
      r.append(btns(res === 'ok' ? 1 : 0));
    }
  }
  return r;
}

function verben() {
  const V = D.verben, r = h('div');
  if (!V.length) return h('p', {}, 'Noch keine Verben in data.js.');
  const v = V[vi] || V[0], tn = Object.keys(v.formen), tk = tn[tt] || tn[0];
  r.append(h('div', { class: 'chips' }, V.map((x, i) =>
    h('button', { class: 'chip' + (i === vi ? ' on' : ''), onclick: () => { vi = i; tt = 0; rev = {}; render(); } }, x.inf))));
  r.append(h('h2', { class: 'v' }, v.inf), h('div', { class: 'sub' }, v.de + ' · ' + v.art));
  if (tn.length > 1) r.append(seg(tn.map((t, i) => [i, t]), tt, i => { tt = i; rev = {}; render(); }));
  const pron = ['eu', 'tu', 'ele / ela / você', 'nós', 'eles / elas / vocês'];
  v.formen[tk].forEach((f, i) => {
    const k = vi + tk + i, hid = hide && !rev[k];
    r.append(h('div', { class: 'vr' }, h('span', { class: 'pr' }, pron[i]),
      h('button', { class: 'fm' + (hid ? ' hid' : ''), 'aria-label': hid ? 'Form aufdecken' : f,
        onclick: () => { if (hid) { rev[k] = 1; render(); } say(f); } }, hid ? '' : f)));
  });
  r.append(h('div', { class: 'toggle' }, h('button', { class: 'btn', onclick: () => { hide = !hide; rev = {}; render(); } },
    hide ? 'Formen anzeigen' : 'Formen verdecken (abfragen)')));
  return r;
}

function stand() {
  const r = h('div');
  r.append(h('h2', { class: 'v' }, 'Lernstand'), h('div', { class: 'sub' }, 'Sicher = fünf Wiederholungsstufen ab Stufe 3'));
  lekt.forEach(l => {
    const cs = cards.filter(c => c.lektion === l);
    const sicher = cs.filter(c => (st.p[c.id] || {}).b >= 3).length, due = cs.filter(isDue).length;
    r.append(h('div', { class: 'st' },
      h('div', { class: 't' }, h('span', {}, l), h('span', {}, sicher + '/' + cs.length)),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (cs.length ? sicher / cs.length * 100 : 0) + '%' })),
      h('div', { class: 'm' }, due + ' fällig')));
  });
  r.append(h('button', { class: 'link', onclick: () => {
    if (confirm('Gesamten Lernstand zurücksetzen?')) { st.p = {}; save(); build(); render(); }
  } }, 'Lernstand zurücksetzen'));
  return r;
}

function render() {
  $('#app').replaceChildren(view === 'ueben' ? ueben() : view === 'verben' ? verben() : stand());
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
}
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; render(); }));
if ('speechSynthesis' in window) speechSynthesis.getVoices();
build(); render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
