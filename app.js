'use strict';
const $ = s => document.querySelector(s);
const D = window.DATA;
const KEY = 'pt-app-v2';
function h(t, a = {}, ...c) {
  const e = document.createElement(t);
  for (const k in a) {
    if (a[k] == null || a[k] === false) continue;
    if (k === 'class') e.className = a[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]);
    else e.setAttribute(k, a[k]);
  }
  c.flat(2).filter(x => x != null && x !== false).forEach(x => e.append(x));
  return e;
}
/* ---------- Speicher ---------- */
let st = {};
try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
st.p = st.p || {};
st.ans = st.ans || {};
st.set = Object.assign({ lek: '', mode: 'karte', dir: 'de', neu: 15, mute: false }, st.set);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

/* ---------- Daten ---------- */
const cards = D.karten.map(([l, pt, de, n]) => ({ l, pt, de, n, id: l + '|' + pt + '|' + de }));
const LEK = D.lektionen.filter(x => !x.test);
const DAY = 864e5, IV = [0, 1, 3, 7, 14, 30];
const FN = ['Fach 1', 'Fach 2', 'Fach 3', 'Fach 4', 'Fach 5', 'Fach 6'];
const FLAB = ['jede Runde', 'nach 1 Tag', 'nach 3 Tagen', 'nach 7 Tagen', 'nach 14 Tagen', 'nach 30 Tagen'];
const FCOL = ['#c4412f', '#d9822b', '#e0b020', '#7fae3a', '#1f8a5b', '#1d3f9e'];
const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const boxOf = c => st.p[c.id] ? st.p[c.id].b : -1;
const isDue = c => st.p[c.id] && st.p[c.id].d <= Date.now();
const isNew = c => !st.p[c.id];
function when(ts) {
  const d = Math.round((ts - today0()) / DAY);
  return d <= 0 ? 'heute' : d === 1 ? 'morgen' : 'in ' + d + ' Tagen';
}
function grade(c, ok) {
  const b = ok ? Math.min(Math.max(boxOf(c), 0) + 1, 5) : 0;
  const t = today0(); t.setDate(t.getDate() + IV[b]);
  st.p[c.id] = { b, d: t.getTime() }; save();
  return st.p[c.id];
}
let tt0;
function toast(m) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = m; t.classList.add('on');
  clearTimeout(tt0); tt0 = setTimeout(() => t.classList.remove('on'), 2200);
}

/* ---------- Sprache ---------- */
const TTS = 'speechSynthesis' in window;
let voices = [], keep = [], hinted = false;
const loadVoices = () => { if (TTS) voices = speechSynthesis.getVoices(); };
loadVoices(); if (TTS) speechSynthesis.onvoiceschanged = loadVoices;
const spText = t => t.replace(/\(.*?\)/g, '').replace(/…/g, '').replace(/\s*\/\s*/g, ', ');
function utter(t, pitch = 1) {
  const u = new SpeechSynthesisUtterance(spText(t));
  u.lang = 'pt-PT'; u.rate = 0.9; u.pitch = pitch; u.volume = 1;
  const v = voices.find(x => x.lang.replace('_', '-') === 'pt-PT') || voices.find(x => x.lang.toLowerCase().startsWith('pt'));
  if (v) u.voice = v;
  u.onend = u.onerror = () => { keep = keep.filter(x => x !== u); };
  keep.push(u);                                  // iOS verwirft sonst manchmal Utterances (Garbage Collection)
  return u;
}
function speakAll(list) {
  if (!TTS) { toast('Dieser Browser kann nicht vorlesen.'); return; }
  loadVoices();
  if (voices.length && !voices.some(v => v.lang.toLowerCase().startsWith('pt')) && !hinted) {
    hinted = true; toast('Keine portugiesische Stimme gefunden: iPhone-Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen');
  }
  const go = () => { speechSynthesis.resume(); list.forEach(u => speechSynthesis.speak(u)); };
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(go, 60); } else go();
}
const say = (t, pitch) => { if (!st.set.mute) speakAll([utter(t, pitch)]); };
const sayList = arr => { if (!st.set.mute) speakAll(arr.map(([t, p]) => utter(t, p))); };
const stopSay = () => { if (TTS) speechSynthesis.cancel(); };
// iOS: Sprachausgabe erst nach einer ersten Berührung freischalten
addEventListener('pointerdown', function unlock() {
  removeEventListener('pointerdown', unlock);
  if (!TTS) return;
  const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
}, { once: true });

/* ---------- Text-Helfer ---------- */
const norm = s => s.toLowerCase().normalize('NFC').replace(/\(.*?\)/g, '').replace(/[….!?¿,;:]/g, '').replace(/\s+/g, ' ').trim();
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const plain = s => fold(norm(s));
function rich(str) {           // <i>, <b> und Zeilenumbrüche -> DOM, ohne innerHTML
  const f = document.createDocumentFragment(); let i = false, b = false;
  String(str).split(/(<\/?[ib]>|\n)/).forEach(tk => {
    if (tk === '<i>') i = true; else if (tk === '</i>') i = false;
    else if (tk === '<b>') b = true; else if (tk === '</b>') b = false;
    else if (tk === '\n') f.append(document.createElement('br'));
    else if (tk) {
      let n = document.createTextNode(tk);
      if (b) { const e = document.createElement('b'); e.append(n); n = e; }
      if (i) { const e = document.createElement('i'); e.append(n); n = e; }
      f.append(n);
    }
  });
  return f;
}
const lab = (l, k) => l === 'a' ? String.fromCharCode(97 + k) + ')' : l === 'A' ? String.fromCharCode(65 + k) + ')' : (k + 1) + '.';
const seg = (opts, val, fn, sc) => h('div', { class: 'seg' + (sc ? ' sc' : '') },
  opts.map(([k, l]) => h('button', { class: k === val ? 'on' : '', onclick: () => fn(k) }, l)));

/* ---------- Zustand ---------- */
let view = 'ueben', q = [], sess = '', shown = false, res = null, typed = '';
let bi = 0, bg = null, curId = '', kb = null;
const scoreShown = {}, aufOpen = {};
let vq = '', vg = '', vsel = null, vt = 0, vhide = false, vrev = {}, vinfo = false;

const pool = () => cards.filter(c => !st.set.lek || c.l == st.set.lek);
function mkq(o = {}) {
  const p = pool();
  if (o.box === -1) return p.filter(isNew).slice(0, st.set.neu);
  if (o.box != null) return p.filter(c => boxOf(c) === o.box);
  if (o.all) return p.slice();
  return p.filter(isDue).concat(p.filter(isNew).slice(0, st.set.neu));
}
function build(o) {
  q = mkq(o).sort(() => Math.random() - .5);
  sess = o && o.box != null ? (o.box === -1 ? 'Neue Karten' : FN[o.box] + ' üben') : '';
  shown = false; res = null; typed = '';
}
function lekSelect() {
  const s = h('select', { 'aria-label': 'Lektion', onchange: e => { st.set.lek = e.target.value; save(); build(); render(); } },
    h('option', { value: '' }, 'Alle Lektionen'),
    LEK.map(x => h('option', { value: x.nr }, 'Lektion ' + x.nr + ' – ' + x.titel)));
  s.value = st.set.lek; return s;
}
const topbar = () => h('div', { class: 'top' }, h('span', { class: 'logo' }, 'Português'),
  h('button', { class: 'mute', 'aria-label': st.set.mute ? 'Ton einschalten' : 'Ton ausschalten',
    onclick: () => { st.set.mute = !st.set.mute; save(); if (st.set.mute) stopSay(); render(); } },
    st.set.mute ? '🔇 Ton aus' : '🔊 Ton an'));

/* ---------- Üben ---------- */
function ueben() {
  const s = st.set, r = h('div');
  r.append(lekSelect());
  r.append(seg([['karte', 'Karteikarte'], ['schreiben', 'Schreiben']], s.mode, k => { s.mode = k; save(); shown = false; res = null; render(); }));
  if (s.mode === 'karte')
    r.append(seg([['de', 'Deutsch → Português'], ['pt', 'Português → Deutsch']], s.dir, k => { s.dir = k; save(); shown = false; render(); }));

  if (!q.length) {
    const nx = mkq();
    if (nx.length) {
      r.append(h('div', { class: 'empty' }, h('h2', {}, sess || nx.length ? 'Bereit für die nächste Runde' : ''),
        h('p', {}, nx.filter(isDue).length + ' fällig, ' + nx.filter(isNew).length + ' neu.'),
        h('button', { class: 'btn main wide', onclick: () => { build(); render(); } }, 'Runde starten (' + nx.length + ')')));
    } else {
      const fut = pool().filter(c => st.p[c.id]).map(c => st.p[c.id].d).sort((a, b) => a - b)[0];
      r.append(h('div', { class: 'empty' }, h('h2', {}, 'Für heute alles geschafft'),
        h('p', {}, fut ? 'Die nächsten Karten kommen ' + when(fut) + ' wieder dran.' : 'In dieser Auswahl gibt es keine Karten.'),
        h('button', { class: 'btn wide', onclick: () => { build({ all: true }); render(); } }, 'Trotzdem alles üben')));
    }
    return r;
  }
  const c = q[0], de = s.mode === 'schreiben' || s.dir === 'de';
  r.append(h('div', { class: 'count' }, (sess ? sess + ' · ' : '') + q.length + (q.length === 1 ? ' Karte offen' : ' Karten offen')));
  const answer = ok => {
    const p = grade(c, ok); q.shift(); if (!ok) q.push(c);
    toast(ok ? '→ ' + FN[p.b] + ' · wieder ' + when(p.d) : 'Zurück in Fach 1 · kommt gleich nochmal');
    shown = false; res = null; typed = ''; render();
  };
  const btns = hl => h('div', { class: 'row' },
    h('button', { class: 'btn bad' + (hl === 0 ? ' hl' : ''), onclick: () => answer(false) }, 'Nochmal üben'),
    h('button', { class: 'btn ok' + (hl === 1 ? ' hl' : ''), onclick: () => answer(true) }, 'Kann ich'));
  const spk = !s.mute && h('button', { class: 'spk', 'aria-label': 'Vorlesen', onclick: ev => { ev.stopPropagation(); say(c.pt); } }, '🔊');
  const chip = h('span', { class: 'fachchip' }, boxOf(c) < 0 ? 'Neu' : FN[boxOf(c)]);

  if (s.mode === 'karte') {
    const front = de ? c.de : c.pt, back = de ? c.pt : c.de;
    r.append(h('div', { class: 'card flip ' + (shown ? 'back' : 'front'),
      onclick: () => { shown = !shown; if (shown && de) say(c.pt); render(); } },
      chip, (shown || !de) && spk,
      h('div', { class: 'word' }, shown ? back : front),
      shown && c.n ? h('div', { class: 'note' }, c.n) : null,
      !shown ? h('div', { class: 'hint' }, 'Antippen zum Umdrehen') : null));
    if (shown) r.append(btns());
  } else {
    r.append(h('div', { class: 'card front', style: 'min-height:170px;cursor:default' }, chip, h('div', { class: 'word' }, c.de)));
    if (!res) {
      const inp = h('input', { type: 'text', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
        placeholder: 'Auf Portugiesisch schreiben', 'aria-label': 'Antwort' });
      const chk = () => {
        typed = inp.value;
        const alts = c.pt.split('/');
        res = alts.some(x => norm(x) === norm(typed)) ? 'ok' : alts.some(x => plain(x) === plain(typed)) ? 'akzent' : 'falsch';
        if (res === 'ok') say(c.pt);
        render();
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') chk(); });
      r.append(h('div', { class: 'write' }, inp, h('button', { class: 'btn main', onclick: chk }, 'Prüfen')));
      setTimeout(() => inp.focus(), 50);
    } else {
      const msg = { ok: 'Richtig', akzent: 'Fast richtig – achte auf die Akzente', falsch: 'Nicht ganz' }[res];
      r.append(h('div', { class: 'res' }, h('b', { class: res }, msg),
        res !== 'ok' ? h('div', { class: 'note' }, 'Deine Eingabe: ' + (typed || '–')) : null,
        h('div', { class: 'ans' }, c.pt), c.n ? h('div', { class: 'note' }, c.n) : null,
        !s.mute && h('button', { class: 'link', style: 'color:var(--blue)', onclick: () => say(c.pt) }, '🔊 Anhören')));
      r.append(btns(res === 'ok' ? 1 : 0));
    }
  }
  return r;
}

/* ---------- Kasten ---------- */
function kasten() {
  if (kb !== null) return fachListe();
  const r = h('div'), p = pool(), now = Date.now();
  r.append(lekSelect());
  const dueN = p.filter(isDue).length, newN = p.filter(isNew).length;
  r.append(h('button', { class: 'btn main wide', onclick: () => { build(); view = 'ueben'; render(); } },
    dueN || newN ? dueN + ' fällig · ' + Math.min(newN, st.set.neu) + ' neu – jetzt üben' : 'Nichts fällig'));

  // Vorschau: wann kommen Karten dran
  const days = Array(7).fill(0); let later = 0; const t0 = today0();
  p.filter(c => st.p[c.id]).forEach(c => {
    const d = Math.max(0, Math.round((st.p[c.id].d - t0) / DAY));
    if (d < 7) days[d]++; else later++;
  });
  const mx = Math.max(1, ...days), wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  r.append(h('h3', { class: 'h3', style: 'margin-top:6px' }, 'Wann kommen die Karten dran?'));
  r.append(h('div', { class: 'fc' }, days.map(n => h('div', {}, h('b', {}, n || ''), h('i', { style: 'height:' + (n / mx * 80) + 'px;' + (n ? '' : 'opacity:.25') })))));
  r.append(h('div', { class: 'fl' }, days.map((n, i) => {
    const d = new Date(t0); d.setDate(d.getDate() + i);
    return h('span', {}, i === 0 ? 'Heute' : i === 1 ? 'Morgen' : wd[d.getDay()]);
  })));
  if (later) r.append(h('div', { class: 'sub', style: 'margin-top:6px' }, 'Später: ' + later + ' Karten'));

  r.append(h('h3', { class: 'h3' }, 'Dein Karteikasten'));
  r.append(h('div', { class: 'sub' }, 'Richtig: Karte rutscht ein Fach weiter. Falsch: zurück in Fach 1. Tippe ein Fach an, um die Karten darin zu sehen.'));
  const mk = (b, name, sub) => {
    const cs = b === -1 ? p.filter(isNew) : p.filter(c => boxOf(c) === b);
    const due = b === -1 ? 0 : cs.filter(isDue).length;
    const nxt = b === -1 ? 0 : cs.filter(c => st.p[c.id].d > now).map(c => st.p[c.id].d).sort((a, b) => a - b)[0];
    const info = !cs.length ? 'leer' : b === -1 ? cs.length + ' noch nicht gelernt'
      : (due ? due + ' fällig' : 'nichts fällig') + (nxt ? ' · nächste ' + when(nxt) : '');
    return h('button', { class: 'fach', style: '--fc:' + (b === -1 ? '#8a94b8' : FCOL[b]), disabled: cs.length ? null : '',
      onclick: () => { kb = b; render(); $('#app').scrollTop = 0; } },
      h('div', { class: 'ft' }, h('span', {}, name), h('span', {}, cs.length)),
      h('div', { class: 'fs' }, sub + ' · ' + info),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (p.length ? cs.length / p.length * 100 : 0) + '%' })));
  };
  r.append(mk(-1, 'Neu', 'noch nicht angefasst'));
  FN.forEach((n, b) => r.append(mk(b, n + (b === 5 ? ' · gelernt' : ''), FLAB[b])));

  r.append(h('h3', { class: 'h3' }, 'Einstellungen'));
  r.append(h('div', { class: 'sub' }, 'Neue Karten pro Runde'));
  r.append(seg([[5, '5'], [10, '10'], [15, '15'], [30, '30']], st.set.neu, k => { st.set.neu = k; save(); build(); render(); }));
  r.append(h('h3', { class: 'h3' }, 'Fortschritt pro Lektion'));
  LEK.forEach(x => {
    const cs = cards.filter(c => c.l === x.nr), ok = cs.filter(c => boxOf(c) >= 3).length;
    r.append(h('div', { class: 'st' }, h('div', { class: 't' }, h('span', {}, 'Lektion ' + x.nr + ' – ' + x.titel), h('span', {}, ok + '/' + cs.length)),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (cs.length ? ok / cs.length * 100 : 0) + '%' })),
      h('div', { class: 'm' }, 'Ab Fach 4 zählt eine Karte als sicher')));
  });
  r.append(h('button', { class: 'link', onclick: () => {
    if (confirm('Gesamten Lernstand zurücksetzen?')) { st.p = {}; save(); build(); render(); }
  } }, 'Lernstand zurücksetzen'));
  return r;
}

function fachListe() {
  const b = kb, p = pool(), r = h('div');
  const cs = (b === -1 ? p.filter(isNew) : p.filter(c => boxOf(c) === b))
    .sort((x, y) => b === -1 ? x.l - y.l : st.p[x.id].d - st.p[y.id].d);
  r.append(h('button', { class: 'back', onclick: () => { kb = null; render(); } }, '← Karteikasten'));
  r.append(h('h2', { class: 'v' }, b === -1 ? 'Neu' : FN[b]),
    h('div', { class: 'sub' }, (b === -1 ? 'noch nicht angefasst' : FLAB[b]) + ' · ' + cs.length + (cs.length === 1 ? ' Karte' : ' Karten')));
  if (!cs.length) r.append(h('p', { class: 'sub' }, 'Dieses Fach ist leer.'));
  else r.append(h('button', { class: 'btn main wide', onclick: () => { build({ box: b }); view = 'ueben'; kb = null; render(); } }, 'Dieses Fach üben'));
  cs.forEach(c => r.append(h('button', { class: 'vrow', onclick: () => say(c.pt) },
    h('span', { class: 'vp' }, c.pt, h('br'), h('span', { class: 'vd2' }, c.de)),
    h('span', { class: 'vd', style: 'flex:none;text-align:right;font-size:13px' },
      b === -1 ? 'Lektion ' + c.l : isDue(c) ? 'fällig' : 'wieder ' + when(st.p[c.id].d)))));
  return r;
}

/* ---------- Buch ---------- */
function blk(b) {
  switch (b.t) {
    case 'p': return h('p', { class: 'p' }, rich(b.x));
    case 'sec': return h('h3', { class: 'h3' }, rich(b.x));
    case 'sub': return h('h4', { class: 'h4' }, rich(b.x));
    case 'ul': case 'ol':
      return h('div', { class: 'li' }, b.i.map((x, k) => h('div', { class: 'lr' }, h('span', { class: 'lb' }, b.t === 'ul' ? '•' : lab(b.l, k)), h('span', {}, rich(x)))));
    case 'tab': {
      const t = h('table');
      b.r.forEach((row, ri) => {
        const tr = h('tr');
        row.forEach(c => {
          const o = typeof c === 'string' ? { x: c } : c;
          const td = h(b.h && ri === 0 ? 'th' : 'td', o.c ? { colspan: o.c } : {}); td.append(rich(o.x)); tr.append(td);
        });
        t.append(tr);
      });
      return h('div', { class: 'tw' }, t);
    }
    case 'vok':
      return h('div', { class: 'vk' }, b.z.map(([pt, de]) => h('button', { class: 'vrow', onclick: () => say(pt) },
        h('span', { class: 'vp' }, pt), h('span', { class: 'vd' }, de))));
    case 'dialog': {
      const sp = [...new Set(b.z.map(z => z[0]))], pitch = n => [1, .8, 1.2][sp.indexOf(n) % 3];
      const c = h('div', { class: 'dlg' }, h('div', { class: 'dt' }, b.x));
      if (!st.set.mute) c.append(h('div', { class: 'row', style: 'margin:6px 0 8px' },
        h('button', { class: 'btn sm main', onclick: () => sayList(b.z.map(([s, t]) => [t, pitch(s)])) }, '▶ Dialog vorlesen'),
        h('button', { class: 'btn sm', onclick: stopSay }, '■ Stopp')));
      b.z.forEach(([s, t]) => c.append(h('button', { class: 'dl', onclick: () => say(t, pitch(s)) }, h('b', {}, s + ': '), h('span', { class: 'dtx' }, t))));
      return c;
    }
    case 'grammatik': case 'landeskunde': case 'aussprache': {
      const k = { grammatik: 'Grammatik', landeskunde: 'Landeskunde', aussprache: 'Aussprache' }[b.t];
      const d = h('details', { class: 'box ' + b.t, open: '' }, h('summary', {}, h('span', { class: 'k' }, k), h('span', {}, rich(b.x))));
      b.b.forEach(x => d.append(blk(x))); return d;
    }
    case 'box': return h('div', { class: 'quote' }, b.b.map(blk));
    case 'aufg': return aufg(b);
  }
  return h('span');
}
/* ---------- Aufgaben zum Ausfüllen ---------- */
function solArr(l, ol) {
  if (!l || !ol || ol.l === '1' || /Freie Antwort/i.test(l)) return null;
  const re = /(?:^|\n|\s·\s)([a-zA-Z])\)\s([\s\S]*?)(?=(?:\n|\s·\s)[a-zA-Z]\)\s|$)/g; let m; const out = [];
  while ((m = re.exec(l))) out.push(m[2].trim());
  return out.length === ol.i.length ? out : null;
}
function judge(t, ans) {
  if (!t.trim()) return 'falsch';
  const alts = [ans].concat(ans.split('/'));
  if (alts.some(a => norm(a) === norm(t))) return 'ok';
  if (alts.some(a => plain(a) === plain(t))) return 'akzent';
  return 'falsch';
}
function ex(b, ol, sols) {
  const pre = curId + '|' + b.nr + '|', wrap = h('div', { class: 'ex' }), outs = [], inps = [];
  const show = k => {
    const a = st.ans[pre + k], o = outs[k]; o.replaceChildren();
    if (!a || !a.r) return;
    if (a.r === 'ok') o.append(h('span', { class: 'okk' }, a.m ? '✓ als richtig gewertet' : '✓ richtig'));
    else {
      o.append(h('span', { class: a.r === 'akzent' ? 'akk' : 'bdd' }, (a.r === 'akzent' ? '≈ Fast, Akzente prüfen: ' : '✗ Lösung: ') + sols[k]));
      if (a.r === 'falsch') o.append(h('button', { class: 'mini', onclick: () => { a.r = 'ok'; a.m = 1; save(); show(k); } }, 'Als richtig werten'));
    }
  };
  ol.i.forEach((it, k) => {
    const a = st.ans[pre + k] || {};
    const inp = h('input', { type: 'text', class: 'ai', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
      'aria-label': 'Antwort ' + lab(ol.l, k), value: a.v || '' });
    const out = h('div', { class: 'ao' }); outs.push(out); inps.push(inp);
    inp.addEventListener('input', () => { st.ans[pre + k] = { v: inp.value }; out.replaceChildren(); save(); });
    wrap.append(h('div', { class: 'ei' }, h('div', { class: 'lr' }, h('span', { class: 'lb' }, lab(ol.l, k)), h('span', {}, rich(it))), inp, out));
    show(k);
  });
  wrap.append(h('div', { class: 'row' },
    h('button', { class: 'btn main', onclick: () => { inps.forEach((inp, k) => { st.ans[pre + k] = { v: inp.value, r: judge(inp.value, sols[k]) }; show(k); }); save(); } }, 'Prüfen'),
    h('button', { class: 'btn', onclick: () => { inps.forEach((inp, k) => { inp.value = ''; delete st.ans[pre + k]; outs[k].replaceChildren(); }); save(); } }, 'Leeren')));
  return wrap;
}
function aufg(b) {
  const key = curId + '|' + b.nr;
  const d = h('details', { class: 'aufg' }, h('summary', {}, 'Aufgabe ' + b.nr + ' · ', rich(b.x), b.pt ? ' (' + b.pt + ' P.)' : ''));
  if (aufOpen[key]) d.open = true;
  d.addEventListener('toggle', () => { aufOpen[key] = d.open; });
  const ol = b.b.find(x => x.t === 'ol'), sols = solArr(b.l, ol);
  b.b.forEach(x => d.append(x === ol && sols ? ex(b, ol, sols) : blk(x)));
  if (!sols && ol) d.append(h('p', { class: 'sub' }, 'Freie Aufgabe: schreib auf Papier oder im Kopf und vergleiche mit der Lösung.'));
  if (b.l) {
    const sol = h('div', { class: 'sol', hidden: '' }, rich(b.l));
    const bt = h('button', { class: 'btn', onclick: () => { sol.hidden = !sol.hidden; bt.textContent = sol.hidden ? 'Lösung zeigen' : 'Lösung verbergen'; } }, 'Lösung zeigen');
    d.append(bt, sol);
  }
  return d;
}
function eachAufg(x, fn) {
  x.g.forEach(([g, bl]) => { if (g === 'Aufgaben') bl.filter(b => b.t === 'aufg').forEach(b => { const ol = b.b.find(y => y.t === 'ol'); fn(b, ol, solArr(b.l, ol)); }); });
}
function scoreOf(x) {
  let got = 0, max = 0, freeMax = 0, free = 0;
  eachAufg(x, (b, ol, sols) => {
    if (!sols) { free++; freeMax += b.pt || 0; return; }
    max += b.pt || 0; let sc = 0;
    ol.i.forEach((_, k) => { const a = st.ans[x.nr + '|' + b.nr + '|' + k] || {}; sc += a.r === 'ok' ? 1 : a.r === 'akzent' ? .5 : 0; });
    got += (b.pt || 0) * sc / ol.i.length;
  });
  return { got, max, free, freeMax };
}
function scoreCard(x) {
  const c = h('div', { class: 'res', style: 'margin-top:16px' }), s = scoreOf(x);
  c.append(h('b', {}, 'Auswertung'));
  if (scoreShown[x.nr]) {
    c.append(h('div', { class: 'ans' }, (Math.round(s.got * 10) / 10) + ' von ' + s.max + ' Punkten'));
    c.append(h('div', { class: 'note' }, 'Gezählt sind alle Aufgaben mit prüfbaren Antworten (Akzentfehler zählen halb).'
      + (s.free ? ' Dazu kommen bis zu ' + s.freeMax + ' Punkte aus ' + s.free + ' freien Aufgaben, die du selbst nach dem Lösungsschlüssel bewertest.' : '')));
    if (x.ausw) c.append(h('div', { class: 'note', style: 'white-space:pre-line' }, x.ausw));
  } else c.append(h('div', { class: 'note' }, 'Fülle die Aufgaben aus und lass dann alles prüfen.'));
  c.append(h('div', { class: 'row' },
    h('button', { class: 'btn main', onclick: () => {
      eachAufg(x, (b, ol, sols) => { if (!sols) return; ol.i.forEach((_, k) => {
        const key = x.nr + '|' + b.nr + '|' + k, a = st.ans[key] || {};
        if (!a.m) st.ans[key] = { v: a.v || '', r: judge(a.v || '', sols[k]) }; }); });
      save(); scoreShown[x.nr] = true; render(); } }, 'Alles prüfen'),
    h('button', { class: 'btn', onclick: () => {
      if (!confirm('Alle Antworten dieses Tests löschen?')) return;
      Object.keys(st.ans).filter(k => k.startsWith(x.nr + '|')).forEach(k => delete st.ans[k]);
      save(); scoreShown[x.nr] = false; render(); } }, 'Alles löschen')));
  return c;
}

function buch() {
  const r = h('div');
  const opts = [['Einleitung']].concat(D.lektionen.map(x => [x.test ? x.nr + ' – ' + x.titel : 'Lektion ' + x.nr + ' – ' + x.titel]));
  const sel = h('select', { 'aria-label': 'Lektion', onchange: e => { bi = +e.target.value; bg = null; render(); $('#app').scrollTop = 0; } },
    opts.map((o, i) => h('option', { value: i }, o[0])));
  sel.value = bi; r.append(sel);
  if (bi === 0) { D.einleitung.forEach(b => r.append(blk(b))); return r; }
  const x = D.lektionen[bi - 1]; curId = x.nr;
  if (x.ziel) r.append(h('p', { class: 'p' }, rich(x.ziel)));
  const names = x.g.map(g => g[0]);
  if (!names.includes(bg)) bg = names[0];
  r.append(seg(names.map(n => [n, n]), bg, k => { bg = k; render(); }, true));
  x.g.find(g => g[0] === bg)[1].forEach(b => r.append(blk(b)));
  if (bg === 'Aufgaben' && x.test) r.append(scoreCard(x));
  return r;
}

/* ---------- Verben ---------- */
const PRON = ['eu', 'tu', 'ele / ela / você', 'nós', 'eles / elas / vocês'];
function verben() {
  const V = D.verben, r = h('div');
  if (vinfo) {
    r.append(h('button', { class: 'back', onclick: () => { vinfo = false; render(); } }, '← Zurück'), h('h2', { class: 'v' }, 'Zeiten und Regeln'));
    V.info.forEach(b => r.append(blk(b))); return r;
  }
  if (vsel != null) {
    const v = V.liste[vsel];
    r.append(h('button', { class: 'back', onclick: () => { vsel = null; render(); } }, '← Alle Verben'));
    r.append(h('h2', { class: 'v' }, v.inf), h('div', { class: 'sub' }, v.de + ' · ' + v.typ));
    r.append(seg(V.zeiten.map((z, i) => [i, z]), vt, i => { vt = i; vrev = {}; render(); }, true));
    v.f[vt].forEach((f, i) => {
      const k = vsel + ':' + vt + ':' + i, hid = vhide && !vrev[k];
      r.append(h('div', { class: 'vr' }, h('span', { class: 'pr' }, PRON[i]),
        h('button', { class: 'fm' + (hid ? ' hid' : ''), 'aria-label': hid ? 'Form aufdecken' : f,
          onclick: () => { if (hid) { vrev[k] = 1; render(); } say(f); } }, hid ? '' : f)));
    });
    r.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { vhide = !vhide; vrev = {}; render(); } }, vhide ? 'Formen anzeigen' : 'Formen verdecken (abfragen)')));
    r.append(h('div', { class: 'xtra' },
      h('div', {}, 'Partizip: ' + v.p + ' · Gerúndio: ' + v.ger), v.imp ? h('div', {}, v.imp) : null, v.n ? h('div', {}, v.n) : null));
    return r;
  }
  r.append(h('button', { class: 'btn wide', onclick: () => { vinfo = true; render(); $('#app').scrollTop = 0; } }, 'Zeiten und Regeln im Überblick'));
  const inp = h('input', { type: 'search', placeholder: 'Verb suchen (Portugiesisch oder Deutsch)', 'aria-label': 'Verb suchen', value: vq });
  const sel = h('select', { 'aria-label': 'Gruppe', onchange: e => { vg = e.target.value; fill(); } },
    h('option', { value: '' }, 'Alle Gruppen (' + V.liste.length + ')'), V.gruppen.map((g, i) => h('option', { value: i }, g)));
  sel.value = vg;
  const list = h('div', { class: 'vlist' });
  const fill = () => {
    list.replaceChildren(); const qq = fold(vq.trim()); let last = -1;
    V.liste.forEach((v, i) => {
      if (vg !== '' && v.g != vg) return;
      if (qq && !fold(v.inf).includes(qq) && !fold(v.de).includes(qq)) return;
      if (!qq && vg === '' && v.g !== last) { list.append(h('div', { class: 'vg' }, V.gruppen[v.g])); }
      last = v.g;
      list.append(h('button', { class: 'vi', onclick: () => { vsel = i; vt = 0; vrev = {}; render(); $('#app').scrollTop = 0; } }, h('b', {}, v.inf), h('span', {}, v.de)));
    });
    if (!list.children.length) list.append(h('p', { class: 'sub' }, 'Kein Verb gefunden.'));
  };
  inp.addEventListener('input', e => { vq = e.target.value; fill(); });
  r.append(inp, sel, list); fill();
  return r;
}

/* ---------- Rahmen ---------- */
function render() {
  const body = { ueben, buch, verben, kasten }[view]();
  $('#app').replaceChildren(topbar(), body);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
}
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => {
  if (view === b.dataset.v) kb = null;
  view = b.dataset.v; vinfo = false; render(); $('#app').scrollTop = 0;
}));
// Seite selbst nicht wegziehen lassen (Leiste bleibt stehen), außer in scrollbaren Bereichen
document.addEventListener('touchmove', e => {
  const a = $('#app');
  if (e.target.closest && e.target.closest('.sc,.tw,.chips,input,select')) return;
  if (!a.contains(e.target) || a.scrollHeight <= a.clientHeight + 1) e.preventDefault();
}, { passive: false });
build(); render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
