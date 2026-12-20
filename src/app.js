'use strict';

/* =====================================================================
   Sport4Kids — prezență și abonamente, mai multe locații și antrenori
   Roluri: proprietarul (președintele) vede tot; ceilalți (antrenorii)
   văd doar prezențele. Plățile, contactele părinților și mesajele trimise
   sunt păstrate în colecții pe care baza de date le deschide doar
   proprietarului (vezi regulile declarate la publicare).
   ===================================================================== */

const ZILE = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const LUNI = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'];
const DT = /^\d{4}-\d\d-\d\d$/;

/* ---------- helpers ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = v => (typeof v === 'string' ? v : '');
const arr = v => (Array.isArray(v) ? v : []);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const parseD = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const weekday = s => (parseD(s).getDay() + 6) % 7;
const fmt = s => (s ? s.split('-').reverse().join('.') : '');
const num = n => new Intl.NumberFormat('ro-RO').format(n);
const money = n => num(Math.round((Number(n) || 0) * 100) / 100) + ' lei';
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const uid = () => Math.random().toString(36).slice(2, 12);
const sum = a => a.reduce((x, y) => x + y, 0);
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const ymLabel = ym => LUNI[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
function ses(n) { if (n === 1) return '1 ședință'; const r = n % 100; return n + ((n !== 0 && (r === 0 || r >= 20)) ? ' de ședințe' : ' ședințe'); }
const ram = n => ses(n) + (n === 1 ? ' rămasă' : ' rămase');
const neach = n => ses(n) + (n === 1 ? ' neachitată' : ' neachitate');
const byN = (a, b) => a[1].n.localeCompare(b[1].n, 'ro');

/* ---------- date și forma documentelor ---------- */
const FIX = {
  locations: d => ({ n: str(d.n) }),
  trainers: d => ({ n: str(d.n) }),
  groups: d => ({
    n: str(d.n),
    d: Number.isInteger(d.d) && d.d >= 0 && d.d <= 6 ? d.d : -1,
    h: /^\d\d:\d\d$/.test(d.h) ? d.h : '',
    lb: str(d.lb), loc: str(d.loc), tr: str(d.tr), tr2: str(d.tr2),
    cap: +d.cap > 0 ? Math.floor(+d.cap) : 20,
    t: +d.t || 0
  }),
  members: d => ({ name: str(d.name), g: arr(d.g).map(String), t: +d.t || 0 }),
  subs: d => ({ m: str(d.m), d: DT.test(d.d) ? d.d : '', n: +d.n || 0, l: str(d.l), i: str(d.i) }),
  att: d => ({ m: str(d.m), ym: str(d.ym), r: arr(d.r).filter(x => x && DT.test(x.d)).map(x => ({ d: x.d, g: str(x.g), by: str(x.by) })) }),
  who: d => ({ t: str(d.t) }),
  meta: d => ({ v: str(d.v) }),
  payments: d => ({ m: str(d.m), d: DT.test(d.d) ? d.d : '', p: +d.p || 0, n: +d.n || 0, l: str(d.l), i: str(d.i) }),
  contacts: d => ({ par: str(d.par), ph: str(d.ph), ok: d.ok === true, okd: str(d.okd) }),
  sent: d => ({ m: str(d.m), k: str(d.k), at: str(d.at) }),
  access: d => ({ e: str(d.e) })
};
const CORE = ['locations', 'trainers', 'groups', 'members', 'subs', 'att', 'who', 'meta'];
const PRIV = ['payments', 'contacts', 'sent', 'access'];

const S = {};
CORE.concat(PRIV).forEach(c => { S[c] = {}; });
const R = { db: null, user: null, downloads: null, owner: false, uid: null, got: new Set(), need: 99, slow: false, nodb: false, timer: 0 };
const U = { tab: 'panou', gid: null, date: today(), q: '', open: null, conf: null, ym: today().slice(0, 7), fl: '', ft: '', asCoach: false, addGrp: false, showAll: false };
let X = { subsBy: {}, attBy: {} };
let PENDING = null;
const MSG = {};

/* ---------- indexuri și calcule ---------- */
function buildIndex() {
  const subsBy = {}, attBy = {};
  Object.entries(S.subs).forEach(([id, s]) => { if (s.d) (subsBy[s.m] = subsBy[s.m] || []).push({ id, ...s }); });
  Object.values(S.att).forEach(a => { (attBy[a.m] = attBy[a.m] || []).push(...a.r); });
  X = { subsBy, attBy };
}
const attKey = (mid, date) => mid + '_' + date.slice(0, 7);
const isPresent = (mid, date, gid) => { const a = S.att[attKey(mid, date)]; return !!a && a.r.some(x => x.d === date && x.g === gid); };
const groupMembers = gid => Object.keys(S.members).filter(id => S.members[id].g.includes(gid)).sort(byName);
function byName(a, b) { return S.members[a].name.localeCompare(S.members[b].name, 'ro'); }
const locName = id => (S.locations[id] ? S.locations[id].n : '');
const trName = id => (S.trainers[id] ? S.trainers[id].n : '');
const CLUB_DEFAULT = 'Sport4Kids';
const clubName = () => (S.meta.club && S.meta.club.v) || CLUB_DEFAULT;
const gTr = g => [g.tr, g.tr2].filter((x, k, a) => x && a.indexOf(x) === k);
const hasTr = (g, id) => !!id && gTr(g).includes(id);
const trNames = g => gTr(g).map(trName).filter(Boolean).join(', ');

function gname(g) {
  if (g.d >= 0 && g.h) return ZILE[g.d] + ' ' + g.h + (g.lb ? ', ' + g.lb : '');
  return g.n || 'Grupă fără nume';
}
function gsort(a, b) {
  const x = a[1], y = b[1];
  return (x.d < 0 ? 9 : x.d) - (y.d < 0 ? 9 : y.d) || x.h.localeCompare(y.h) || x.n.localeCompare(y.n, 'ro') || x.t - y.t;
}

function info(mid) {
  const subs = (X.subsBy[mid] || []).slice().sort((a, b) => a.d.localeCompare(b.d));
  const att = X.attBy[mid] || [];
  const paid = sum(subs.map(s => s.n)), used = att.length, left = paid - used;
  const last = subs.length ? subs[subs.length - 1] : null;
  const exp = last ? addDays(last.d, 30) : '';
  const lastAtt = att.reduce((a, x) => (x.d > a ? x.d : a), '');
  const t0 = today();
  let kind, text, sub = '', tone;
  if (left < 0) { kind = 'debt'; text = 'Restanță: ' + ses(-left) + ' de achitat'; tone = 'bad'; }
  else if (!subs.length) { kind = 'none'; text = 'Fără abonament'; tone = 'warn'; }
  else if (exp < t0) { kind = 'expired'; text = 'Abonament expirat'; sub = 'La ' + fmt(exp) + (left > 0 ? ', ' + ram(left) : ''); tone = 'warn'; }
  else { kind = left === 0 ? 'finished' : 'ok'; text = left === 0 ? 'Ședințe epuizate' : ram(left); sub = 'Valabil până la ' + fmt(exp); tone = left ? 'ok' : 'warn'; }
  const valid = subs.length > 0 && exp >= t0;
  const soon = valid && left > 0 && exp <= addDays(t0, 7);
  const stale = kind === 'expired' && daysBetween(exp, t0) > 60;
  const ref = lastAtt || (last ? last.d : '');
  const idle = valid && left > 0 && ref && daysBetween(ref, t0) >= 21 ? daysBetween(ref, t0) : 0;
  return { subs, paid, used, left, last, exp, lastAtt, kind, text, sub, tone, soon, stale, idle };
}

function monthStats(ym) {
  const r = { rev: 0, n: 0, att: 0, loc: {}, tr: {} };
  const L = id => (r.loc[id] = r.loc[id] || { rev: 0, n: 0, att: 0 });
  const T = id => (r.tr[id] = r.tr[id] || { rev: 0, n: 0, att: 0, rep: 0 });
  const lid = id => (S.locations[id] ? id : '');
  const tid = id => (S.trainers[id] ? id : '');
  Object.values(S.payments).forEach(p => {
    if (!p.d || p.d.slice(0, 7) !== ym) return;
    r.rev += p.p; r.n++;
    const a = L(lid(p.l)); a.rev += p.p; a.n++;
    const b = T(tid(p.i)); b.rev += p.p; b.n++;
  });
  Object.values(S.att).forEach(doc => {
    doc.r.forEach(x => {
      if (x.d.slice(0, 7) !== ym) return;
      r.att++;
      const g = S.groups[x.g];
      L(lid(g ? g.loc : '')).att++;
      const t = T(tid(x.by)); t.att++;
      if (g && gTr(g).length && x.by && !hasTr(g, x.by)) t.rep++;
    });
  });
  return r;
}

function alertLists() {
  const debt = [], soon = [], idle = [];
  Object.keys(S.members).forEach(id => {
    const i = info(id);
    if (i.left < 0) debt.push([id, i]);
    else if (i.subs.length && !i.stale && (i.kind === 'expired' || i.kind === 'finished' || i.soon)) soon.push([id, i]);
    if (i.idle) idle.push([id, i]);
  });
  const sorter = (a, b) => S.members[a[0]].name.localeCompare(S.members[b[0]].name, 'ro');
  return { debt: debt.sort(sorter), soon: soon.sort(sorter), idle: idle.sort(sorter) };
}

/* ---------- mesaje către părinți ---------- */
function msgBody(kind, id, i) {
  const m = S.members[id], c = S.contacts[id];
  const hi = c && c.par ? 'Bună ziua, ' + c.par + '!' : 'Bună ziua!';
  const n = m.name;
  if (kind === 'debt') return `${hi} ${n} a participat la ${neach(-i.left)}. Vă rugăm să ne spuneți când puteți regla plata. Mulțumim!`;
  if (kind === 'renew') {
    if (i.kind === 'expired') return `${hi} Abonamentul lui ${n} a expirat pe ${fmt(i.exp)}${i.left > 0 ? ' și mai are ' + ram(i.left) : ''}. Dacă doriți să îl reînnoiți, scrieți-ne. Mulțumim!`;
    if (i.kind === 'finished') return `${hi} ${n} a folosit toate ședințele din abonament. Dacă doriți să continue, vă rugăm să reînnoiți abonamentul. Mulțumim!`;
    return `${hi} Abonamentul lui ${n} expiră pe ${fmt(i.exp)} și mai are ${ram(i.left)}. Vă rugăm să ne spuneți dacă doriți să îl reînnoiți. Mulțumim!`;
  }
  return `${hi} Am observat că ${n} nu a mai venit la antrenamente de ${Math.floor(i.idle / 7)} săptămâni. Totul este în regulă? Mai are ${ram(i.left)}, valabile până pe ${fmt(i.exp)}. Vă așteptăm cu drag!`;
}
const msgText = (kind, id, i) => msgBody(kind, id, i) + '\n\n' + clubName();
const reasonOf = (kind, i) => (kind === 'debt' ? 'Restanță: ' + ses(-i.left) + ' de achitat'
  : kind === 'renew' ? (i.kind === 'expired' ? 'Abonament expirat' : i.kind === 'finished' ? 'Ședințe epuizate' : 'Expiră pe ' + fmt(i.exp))
  : 'Nu a mai venit de ' + i.idle + ' zile');

function buildMsgs() {
  const out = [], none = [];
  Object.keys(S.members).forEach(id => {
    const i = info(id);
    let kind = '', key = '';
    if (i.left < 0) { kind = 'debt'; key = id + '_debt_' + (-i.left); }
    else if (i.subs.length && !i.stale && (i.kind === 'expired' || i.kind === 'finished' || i.soon)) { kind = 'renew'; key = id + '_renew_' + i.last.id; }
    else if (i.idle) { kind = 'idle'; key = id + '_idle_' + (i.lastAtt || i.last.d).replace(/\D/g, ''); }
    if (!kind) return;
    const c = S.contacts[id];
    const reachable = c && c.ok && waNumber(c.ph);
    if (!reachable) { none.push({ id, kind, i }); return; }
    const text = msgText(kind, id, i);
    MSG[key] = text;
    out.push({ id, kind, key, i, c, text, sent: S.sent[key] || null });
  });
  const sorter = (a, b) => S.members[a.id].name.localeCompare(S.members[b.id].name, 'ro');
  return { pending: out.filter(x => !x.sent).sort(sorter), sent: out.filter(x => x.sent).sort(sorter), none: none.sort((a, b) => S.members[a.id].name.localeCompare(S.members[b.id].name, 'ro')) };
}
const pendingCount = () => (R.owner ? buildMsgs().pending.length : 0);

function waNumber(ph) {
  let d = String(ph || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '40' + d.slice(1);
  else if (/^7\d{8}$/.test(d)) d = '40' + d;
  d = d.replace(/\D/g, '');
  d = d.replace(/^400(?=7)/, '40');
  return d.length >= 9 && d.length <= 15 ? d : '';
}

/* ---------- identitate antrenor ---------- */
function meTrainer() {
  let id = '';
  if (R.uid && S.who[R.uid]) id = S.who[R.uid].t;
  else if (!R.uid) { try { id = localStorage.getItem('trainer') || ''; } catch (e) { /* fără stocare locală */ } }
  return S.trainers[id] ? id : '';
}

/* ---------- scriere în baza de date ---------- */
async function save(col, id, data) {
  const prev = S[col][id];
  S[col][id] = FIX[col](data);
  render();
  try { await R.db.doc(col + '/' + id).set(data); return true; }
  catch (e) {
    if (prev) S[col][id] = prev; else delete S[col][id];
    flash('Nu s-a putut salva. Verifică conexiunea și încearcă din nou.'); render(); return false;
  }
}
async function remove(col, id) {
  const prev = S[col][id];
  delete S[col][id];
  render();
  try { await R.db.doc(col + '/' + id).delete(); return true; }
  catch (e) { if (prev) S[col][id] = prev; flash('Nu s-a putut șterge. Încearcă din nou.'); render(); return false; }
}
function flash(t) { const e = $('#msg'); e.textContent = t; clearTimeout(flash.t); flash.t = setTimeout(() => { e.textContent = ''; }, 5000); }
function sure(k, fn) { if (U.conf === k) { U.conf = null; fn(); } else { U.conf = k; render(); } }

/* ---------- componente ---------- */
function dots(i) {
  const n = Math.max(i.paid, i.used);
  if (!n || n > 12) return '';
  let h = '';
  for (let k = 0; k < n; k++) h += '<i class="' + (k >= i.paid ? 'x' : k < i.used ? 'f' : '') + '"></i>';
  return '<div class="dots" aria-hidden="true">' + h + '</div>';
}
function whoHtml(id, i) {
  const m = S.members[id];
  return `<div class="grow"><b>${esc(m.name)}</b><div class="st ${i.tone}">${esc(i.text)}</div>${i.sub ? `<div class="mute sm">${esc(i.sub)}</div>` : ''}${i.idle ? `<div class="warn sm">Nu a mai venit de ${i.idle} zile</div>` : ''}${dots(i)}</div>`;
}
function selOpts(map, val, ph) {
  return `<option value="">${esc(ph)}</option>` + Object.entries(map).sort(byN).map(([id, x]) => `<option value="${esc(id)}"${id === val ? ' selected' : ''}>${esc(x.n)}</option>`).join('');
}
function list(items, f, empty) {
  return items.length ? items.map(f).join('') : `<div class="mute sm">${esc(empty || 'Nimic de semnalat.')}</div>`;
}

function gcard(id, g, mode) {
  const ms = groupMembers(id);
  const np = ms.filter(m => isPresent(m, U.date, id)).length;
  const sub = [locName(g.loc), trNames(g)].filter(Boolean).join(', ');
  const timed = g.d >= 0 && g.h;
  const title = timed ? g.h : gname(g);
  const second = timed ? ZILE[g.d] + (g.lb ? ', ' + g.lb : '') : '';
  const right = mode === 'seats'
    ? `<b>${ms.length}</b> / ${g.cap}<span class="mute sm blk">locuri</span>`
    : `<b>${np}</b> / ${ms.length}<span class="mute sm blk">prezenți</span>`;
  return `<button class="card gbtn" data-act="open" data-id="${esc(id)}"><span class="grow"><span class="big">${esc(title)}</span>${second ? `<span class="mute sm blk">${esc(second)}</span>` : ''}${sub ? `<span class="mute sm blk">${esc(sub)}</span>` : ''}</span><span class="cnt">${right}</span></button>`;
}

function groupForm(g, ctx) {
  return `<div class="grid2">
    <label>Ziua<select id="ge-d" data-keep="${ctx}">${ZILE.map((z, i) => `<option value="${i}"${g.d === i ? ' selected' : ''}>${z}</option>`).join('')}</select></label>
    <label>Ora<input type="time" id="ge-h" value="${esc(g.h || '18:00')}" data-keep="${ctx}"></label>
    <label>Locația<select id="ge-loc" data-keep="${ctx}">${selOpts(S.locations, g.loc, 'Fără locație')}</select></label>
    <label>Primul antrenor<select id="ge-tr" data-keep="${ctx}">${selOpts(S.trainers, g.tr, 'Fără antrenor')}</select></label>
    <label>Al doilea antrenor, opțional<select id="ge-tr2" data-keep="${ctx}">${selOpts(S.trainers, g.tr2, 'Fără al doilea antrenor')}</select></label>
    <label>Denumire, opțional<input id="ge-lb" value="${esc(g.lb)}" placeholder="de ex. începători" autocomplete="off" data-keep="${ctx}"></label>
    <label>Locuri<input type="number" id="ge-cap" min="1" value="${g.cap}" inputmode="numeric" data-keep="${ctx}"></label>
  </div>`;
}
function readGroupForm() {
  const h = $('#ge-h').value, cap = parseInt($('#ge-cap').value, 10);
  if (!/^\d\d:\d\d$/.test(h)) { flash('Alege ora grupei.'); return null; }
  if (!(cap > 0)) { flash('Numărul de locuri trebuie să fie cel puțin 1.'); return null; }
  let tr = $('#ge-tr').value, tr2 = $('#ge-tr2').value;
  if (tr2 && tr2 === tr) { flash('Alege doi antrenori diferiți.'); return null; }
  if (tr2 && !tr) { tr = tr2; tr2 = ''; }
  return { d: parseInt($('#ge-d').value, 10), h, lb: clean($('#ge-lb').value), loc: $('#ge-loc').value, tr, tr2, cap };
}

/* ---------- ecrane comune ---------- */
function head() {
  const ready = R.db && R.got.size >= R.need;
  const role = !R.owner ? 'Antrenor' : U.asCoach ? 'Previzualizare ecran antrenor' : 'Președinte';
  const toggle = R.owner && ready ? `<button class="btn" data-act="role">${U.asCoach ? 'Înapoi la panou' : 'Vezi ca antrenor'}</button>` : '';
  return `<header class="top"><div class="grow brand"><span class="plate"><img class="logo" src="logo.png" alt="Sport4Kids"></span><h1 class="vh">${esc(clubName())}</h1><div class="mute sm">${esc(ready ? role : '')}</div></div>${toggle}<button class="lnk" data-act="logout">Ieșire</button></header>`;
}
const TABS = [['panou', 'Panou'], ['grupe', 'Grupe'], ['abonati', 'Abonați'], ['mesaje', 'Mesaje'], ['setari', 'Setări']];
function tabs() {
  const n = pendingCount();
  return '<nav class="tabs" aria-label="Secțiuni">' + TABS.map(([k, l]) => `<button class="btn tab${U.tab === k ? ' on' : ''}" data-act="tab" data-v="${k}">${l}${k === 'mesaje' && n ? ' (' + n + ')' : ''}</button>`).join('') + '</nav>';
}

function vGroup(owner) {
  const gid = U.gid, g = S.groups[gid];
  if (!g) { U.gid = null; return owner ? vGroups() : vCoachHome(); }
  const ms = groupMembers(gid);
  const np = ms.filter(m => isPresent(m, U.date, gid)).length;
  const free = Object.keys(S.members).filter(m => !S.members[m].g.includes(gid)).sort(byName);
  const dl = parseD(U.date).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
  const sub = [locName(g.loc), trNames(g)].filter(Boolean).join(', ');
  const rows = ms.map(id => {
    const i = info(id), on = isPresent(id, U.date, gid), e = esc(id);
    return `<div class="card row">${whoHtml(id, i)}<div class="col"><button class="btn big-btn${on ? ' on' : ''}" aria-pressed="${on}" data-act="tog" data-id="${e}">${on ? '✓ Prezent' : 'Prezent'}</button><button class="lnk" data-act="rmm" data-id="${e}">${U.conf === 'r' + id ? 'Sigur? Scoate' : 'Scoate din grupă'}</button></div></div>`;
  }).join('');
  return `<div class="row"><button class="btn" data-act="back">Înapoi</button><div class="grow"><h2>${esc(gname(g))}</h2>${sub ? `<div class="mute sm">${esc(sub)}</div>` : ''}</div></div>
  <div class="card"><div class="row wr"><input type="date" id="dt" value="${U.date}" aria-label="Data" data-chg="date"><button class="btn" data-act="today">Azi</button></div><div class="mute sm" style="margin-top:8px">${esc(dl)}: ${np} din ${ms.length} prezenți</div></div>
  ${rows || '<p class="empty">Nicio persoană în grupă. Adaugă prima mai jos.</p>'}
  <div class="card"><div class="row"><input id="am" class="grow" list="dlm" placeholder="Nume copil" autocomplete="off" data-keep="g${esc(gid)}" data-go="aa"><button id="aa" class="btn p" data-act="addm">Adaugă</button></div><datalist id="dlm">${free.map(x => `<option value="${esc(S.members[x].name)}">`).join('')}</datalist><div class="note">Scrie un nume nou sau alege unul existent. Locuri ocupate: ${ms.length} din ${g.cap}.</div></div>
  ${owner ? `<h2>Setări grupă</h2><div class="card">${groupForm(g, 'ge' + gid)}<div class="row wr"><button class="btn p" data-act="savegrp">Salvează</button><button class="btn d" data-act="delgrp">${U.conf === 'g' + gid ? 'Sigur? Șterge grupa' : 'Șterge grupa'}</button></div></div>` : ''}`;
}

/* ---------- ecranul antrenorului ---------- */
function vCoachHome() {
  if (U.gid) return vGroup(false);
  const me = meTrainer(), tr = Object.entries(S.trainers).sort(byN);
  let who = '';
  if (me) who = `<div class="row"><div class="grow"><b>Bună, ${esc(trName(me))}</b></div><button class="lnk" data-act="unme">Nu sunt eu</button></div>`;
  else if (tr.length) who = `<div class="card"><b>Cine ești?</b><div class="row wr" style="margin-top:8px">${tr.map(([id, t]) => `<button class="btn" data-act="me" data-id="${esc(id)}">${esc(t.n)}</button>`).join('')}</div></div>`;
  const wd = weekday(U.date);
  const all = Object.entries(S.groups).sort(gsort);
  const mine = all.filter(([, g]) => g.d === wd && hasTr(g, me));
  const others = all.filter(([, g]) => g.d === wd && !hasTr(g, me));
  const rest = all.filter(([, g]) => g.d !== wd);
  const dl = parseD(U.date).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
  let body = '';
  if (!all.length) body = '<p class="empty">Nu există grupe încă. Președintele le adaugă din panou.</p>';
  else {
    if (me) body += `<h2>Grupele mele azi</h2>` + (mine.length ? mine.map(([id, g]) => gcard(id, g)).join('') : '<p class="note">Nu ai grupe în această zi.</p>');
    if (others.length) body += `<h2>${me ? 'Alte grupe în această zi' : 'Grupe în această zi'}</h2>` + others.map(([id, g]) => gcard(id, g)).join('');
    if (rest.length) body += `<div style="margin-top:14px"><button class="btn" data-act="showall">${U.showAll ? 'Ascunde celelalte grupe' : 'Celelalte grupe (' + rest.length + ')'}</button></div>` + (U.showAll ? rest.map(([id, g]) => gcard(id, g)).join('') : '');
  }
  return `${who}<div class="card row wr"><input type="date" id="dt" value="${U.date}" aria-label="Data" data-chg="date"><button class="btn" data-act="today">Azi</button><span class="grow mute sm">${esc(dl)}</span></div>${body}`;
}

/* ---------- panoul președintelui ---------- */
function delta(cur, prev, isMoney, pv) {
  const d = cur - prev;
  const when = 'față de ' + LUNI[+pv.slice(5) - 1].toLowerCase();
  if (d === 0) return 'la fel ca ' + LUNI[+pv.slice(5) - 1].toLowerCase();
  const sgn = d > 0 ? '+' : '−';
  const abs = isMoney ? money(Math.abs(d)) : num(Math.abs(d));
  const pct = prev > 0 ? ` (${sgn}${Math.round(Math.abs(d) / prev * 100)}%)` : '';
  return `${sgn}${abs}${pct} ${when}`;
}
function vPanou() {
  const ym = U.ym, pv = shiftYm(ym, -1), cur = monthStats(ym), old = monthStats(pv);
  const tone = (c, p) => (c > p ? 'ok' : c < p ? 'bad' : 'mute');
  const kpi = (label, c, p, m) => `<div class="card kpi"><span class="mute sm">${label}</span><b>${m ? money(c) : num(c)}</b><span class="sm ${tone(c, p)}">${esc(delta(c, p, m, pv))}</span></div>`;
  const first = !Object.keys(S.locations).length && !Object.keys(S.trainers).length;

  const locRows = Object.entries(S.locations).sort(byN).map(([id, l]) => [l.n, cur.loc[id] || { rev: 0, n: 0, att: 0 }]);
  if (cur.loc[''] && (cur.loc[''].rev || cur.loc[''].n || cur.loc[''].att)) locRows.push(['Fără locație', cur.loc['']]);
  const trRows = Object.entries(S.trainers).sort(byN).map(([id, t]) => [t.n, cur.tr[id] || { rev: 0, n: 0, att: 0, rep: 0 }]);
  if (cur.tr[''] && (cur.tr[''].rev || cur.tr[''].n || cur.tr[''].att)) trRows.push(['Fără antrenor', cur.tr['']]);

  const al = alertLists();
  const seats = Object.entries(S.groups).map(([id, g]) => ({ id, g, free: g.cap - groupMembers(id).length })).filter(x => x.free > 0).sort((a, b) => b.free - a.free || gsort([a.id, a.g], [b.id, b.g]));
  const nm = id => esc(S.members[id].name);
  const year = ym.slice(0, 4);
  const yrs = Array.from({ length: 12 }, (_, k) => monthStats(year + '-' + pad(k + 1)));

  return `${first ? '<div class="banner"><b>Primii pași</b><div class="note">Adaugă locațiile și antrenorii în Setări, apoi grupele în secțiunea Grupe. Adaugă emailurile antrenorilor la Acces pentru antrenori.</div></div>' : ''}
  <div class="row"><button class="btn" data-act="mprev" aria-label="Luna precedentă">‹</button><h2 class="grow" style="text-align:center">${esc(ymLabel(ym))}</h2><button class="btn" data-act="mnext" aria-label="Luna următoare">›</button></div>
  <div class="kpis">${kpi('Încasat', cur.rev, old.rev, true)}${kpi('Abonamente vândute', cur.n, old.n, false)}${kpi('Prezențe', cur.att, old.att, false)}</div>
  <h2>Pe locații</h2><div class="card"><table><tr><th>Locația</th><th>Încasat</th><th>Abon.</th><th>Prezențe</th></tr>${locRows.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${money(v.rev)}</td><td>${v.n}</td><td>${v.att}</td></tr>`).join('') || '<tr><td colspan="4" class="mute">Nicio locație adăugată.</td></tr>'}</table></div>
  <h2>Pe antrenori</h2><div class="card"><table><tr><th>Antrenor</th><th>Încasat</th><th>Abon.</th><th>Prezențe</th><th>Înlocuiri</th></tr>${trRows.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${money(v.rev)}</td><td>${v.n}</td><td>${v.att}</td><td>${v.rep}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">Niciun antrenor adăugat.</td></tr>'}</table><div class="note">Încasările se atribuie antrenorului ales la abonament. Înlocuirile sunt prezențe marcate la o grupă în care antrenorul nu este trecut.</div></div>
  <div class="row wr"><button class="btn" data-act="csvpay">Încasările lunii (CSV)</button><button class="btn" data-act="csvatt">Prezențele lunii (CSV)</button></div>
  <div class="note">Fișierele CSV se deschid direct în Excel.</div>
  <h2>Restanțe (${al.debt.length})</h2><div class="card">${list(al.debt, ([id, i]) => `<div class="item"><span>${nm(id)}</span><span class="bad">${esc(ses(-i.left))} de achitat</span></div>`)}</div>
  <h2>Expiră sau au expirat (${al.soon.length})</h2><div class="card">${list(al.soon, ([id, i]) => `<div class="item"><span>${nm(id)}</span><span class="mute">${esc(i.kind === 'finished' ? 'ședințe epuizate' : fmt(i.exp) + ', ' + ram(i.left))}</span></div>`)}</div>
  <h2>Nu au mai venit de 3 săptămâni (${al.idle.length})</h2><div class="card">${list(al.idle, ([id, i]) => `<div class="item"><span>${nm(id)}</span><span class="mute">${i.idle} zile, ${esc(ram(i.left))}</span></div>`)}</div>
  <h2>Grupe cu locuri libere (${seats.length})</h2><div class="card">${list(seats, x => `<div class="item"><span>${esc(gname(x.g))}${[locName(x.g.loc), trNames(x.g)].filter(Boolean).length ? `<span class="mute sm blk">${esc([locName(x.g.loc), trNames(x.g)].filter(Boolean).join(', '))}</span>` : ''}</span><span>${x.free} ${x.free === 1 ? 'loc' : 'locuri'}</span></div>`, 'Toate grupele sunt pline.')}</div>
  <h2>Pe luni, ${esc(year)}</h2><div class="card"><table><tr><th>Luna</th><th>Încasat</th><th>Abon.</th><th>Prezențe</th></tr>${yrs.map((v, k) => `<tr><td>${LUNI[k]}</td><td>${money(v.rev)}</td><td>${v.n}</td><td>${v.att}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td>${money(sum(yrs.map(v => v.rev)))}</td><td>${sum(yrs.map(v => v.n))}</td><td>${sum(yrs.map(v => v.att))}</td></tr></table></div>`;
}

function vGroups() {
  const locs = Object.keys(S.locations).length, trs = Object.keys(S.trainers).length;
  const gs = Object.entries(S.groups).filter(([, g]) => (!U.fl || g.loc === U.fl) && (!U.ft || hasTr(g, U.ft))).sort(gsort);
  const filters = locs > 1 || trs > 1 ? `<div class="row wr"><select id="fl" aria-label="Locație" data-chg="fl">${selOpts(S.locations, U.fl, 'Toate locațiile')}</select><select id="ft" aria-label="Antrenor" data-chg="ft">${selOpts(S.trainers, U.ft, 'Toți antrenorii')}</select></div>` : '';
  const blank = { d: 0, h: '18:00', lb: '', loc: U.fl, tr: U.ft, tr2: '', cap: 20 };
  return `<div class="row wr" style="margin-top:6px"><button class="btn p" data-act="showaddgrp">${U.addGrp ? 'Închide' : 'Adaugă grupă'}</button></div>
  ${U.addGrp ? `<div class="card">${groupForm(blank, 'new')}<button class="btn p" data-act="creategrp">Creează grupa</button></div>` : ''}
  ${filters}${gs.length ? gs.map(([id, g]) => gcard(id, g, 'seats')).join('') : '<p class="empty">Nicio grupă aici. Adaugă una sau schimbă filtrele.</p>'}`;
}

function vMembers() {
  const q = norm(U.q);
  const ids = Object.keys(S.members).filter(x => norm(S.members[x].name).includes(q)).sort(byName);
  const cards = ids.map(id => {
    const i = info(id), e = esc(id), gs = S.members[id].g.map(g => S.groups[g]).filter(Boolean).sort((a, b) => gsort(['', a], ['', b])).map(gname);
    const c = S.contacts[id];
    const op = U.open && U.open.id === id ? U.open.kind : '';
    return `<div class="card"><div class="row">${whoHtml(id, i)}</div>
      ${gs.length ? `<div class="mute sm" style="margin-top:6px">Grupe: ${esc(gs.join(', '))}</div>` : ''}
      ${c && c.par ? `<div class="mute sm">Părinte: ${esc(c.par)}${c.ok ? '' : ', fără acord pentru mesaje'}</div>` : ''}
      <div class="row wr" style="margin-top:10px"><button class="btn" data-act="subform" data-id="${e}">${op === 'sub' ? 'Închide' : 'Abonament nou'}</button><button class="btn" data-act="parform" data-id="${e}">${op === 'par' ? 'Închide' : 'Părinte'}</button><button class="btn d" data-act="delmem" data-id="${e}">${U.conf === 'm' + id ? 'Sigur? Șterge' : 'Șterge'}</button></div>
      ${op === 'sub' ? subForm(id, i) : ''}${op === 'par' ? parForm(id) : ''}</div>`;
  }).join('');
  return `<div class="card"><div class="row"><input id="nm" class="grow" placeholder="Abonat nou" autocomplete="off" data-keep="nm" data-go="nmb"><button id="nmb" class="btn p" data-act="newmem">Adaugă</button></div></div>
  <input id="q" type="search" class="full" placeholder="Caută după nume" value="${esc(U.q)}" autocomplete="off" aria-label="Caută după nume" data-keep="q" data-chg="q">
  ${cards || `<p class="empty">${U.q ? 'Niciun rezultat.' : 'Nu ai niciun abonat încă. Adaugă primul mai sus.'}</p>`}`;
}
function subForm(id, i) {
  const g0 = S.members[id].g.map(k => S.groups[k]).filter(Boolean).sort((a, b) => gsort(['', a], ['', b]))[0];
  const dl = (i.last && i.last.l) || (g0 && g0.loc) || '', dt = (i.last && i.last.i) || (g0 && g0.tr) || '';
  const hist = i.subs.slice().reverse().map(s => {
    const p = S.payments[s.id];
    return `<div class="row hs"><span class="grow">${fmt(s.d)}: ${esc(ses(s.n))}, ${p ? money(p.p) : 'preț lipsă'}${locName(s.l) ? ', ' + esc(locName(s.l)) : ''}${trName(s.i) ? ', ' + esc(trName(s.i)) : ''}</span><button class="lnk" data-act="delsub" data-id="${esc(s.id)}">${U.conf === 's' + s.id ? 'Sigur?' : 'Șterge'}</button></div>`;
  }).join('');
  return `<div class="sub"><div class="grid2">
    <label>Început<input type="date" id="sf-d" value="${today()}" data-keep="s${esc(id)}"></label>
    <label>Ședințe<input type="number" id="sf-n" min="1" value="4" inputmode="numeric" data-keep="s${esc(id)}"></label>
    <label>Preț (lei)<input type="number" id="sf-p" min="0" step="any" inputmode="decimal" data-keep="s${esc(id)}"></label>
    <label>Locația<select id="sf-l" data-keep="s${esc(id)}">${selOpts(S.locations, dl, 'Fără locație')}</select></label>
    <label>Antrenor<select id="sf-i" data-keep="s${esc(id)}">${selOpts(S.trainers, dt, 'Fără antrenor')}</select></label>
  </div><button class="btn p" data-act="savesub" data-id="${esc(id)}">Salvează abonamentul</button>${hist ? `<div style="margin-top:10px">${hist}</div>` : ''}</div>`;
}
function parForm(id) {
  const c = S.contacts[id] || { par: '', ph: '', ok: false };
  return `<div class="sub"><div class="grid2">
    <label>Nume părinte<input id="pf-par" value="${esc(c.par)}" autocomplete="off" data-keep="p${esc(id)}"></label>
    <label>Telefon WhatsApp<input id="pf-ph" type="tel" value="${esc(c.ph)}" placeholder="07xx xxx xxx" autocomplete="off" data-keep="p${esc(id)}"></label>
  </div>
  <label class="check"><input type="checkbox" id="pf-ok"${c.ok ? ' checked' : ''} data-keep="p${esc(id)}">Părintele a acceptat să primească mesaje pe WhatsApp de la club</label>
  <div class="note">Datele de contact sunt vizibile doar pentru tine. Numerele fără prefix sunt considerate românești (+40).</div>
  <button class="btn p" data-act="savepar" data-id="${esc(id)}">Salvează</button></div>`;
}

function vMessages() {
  const b = buildMsgs();
  const card = x => {
    const c = x.c, wa = waNumber(c.ph), enc = encodeURIComponent(x.text);
    return `<div class="card"><div class="grow"><b>${esc(S.members[x.id].name)}</b><div class="st ${x.kind === 'debt' ? 'bad' : 'warn'}">${esc(reasonOf(x.kind, x.i))}</div><div class="mute sm">${esc([c.par, c.ph].filter(Boolean).join(', '))}</div></div>
      <textarea class="msgbox" rows="5" readonly aria-label="Mesaj pentru ${esc(S.members[x.id].name)}">${esc(x.text)}</textarea>
      <div class="row wr">
        <a class="btn p" href="https://wa.me/${wa}?text=${enc}" target="_blank" rel="noopener">Trimite pe WhatsApp</a>
        <button class="btn" data-act="copy" data-key="${esc(x.key)}">Copiază</button>
        <button class="btn" data-act="sent" data-key="${esc(x.key)}" data-id="${esc(x.id)}">Am trimis</button>
      </div></div>`;
  };
  return `<div class="note" style="margin-top:12px">Mesajele sunt scrise și pregătite pentru părinții care au acordat acordul. Apeși „Trimite pe WhatsApp”, se deschide conversația cu textul gata scris, îl trimiți, apoi te întorci și apeși „Am trimis”, ca să nu îl repeți.</div>
  <h2>De trimis (${b.pending.length})</h2>
  ${b.pending.length ? b.pending.map(card).join('') : '<div class="card mute sm">Niciun mesaj de trimis acum.</div>'}
  ${b.sent.length ? `<h2>Trimise (${b.sent.length})</h2><div class="card">${b.sent.map(x => `<div class="item"><span>${esc(S.members[x.id].name)}<span class="mute sm blk">${esc(reasonOf(x.kind, x.i))}, trimis pe ${esc(fmt(x.sent.at))}</span></span><button class="lnk" data-act="unsent" data-key="${esc(x.key)}">Anulează</button></div>`).join('')}</div>` : ''}
  ${b.none.length ? `<h2>Fără număr de WhatsApp sau fără acord (${b.none.length})</h2><div class="card">${b.none.map(x => `<div class="item"><span>${esc(S.members[x.id].name)}<span class="mute sm blk">${esc(reasonOf(x.kind, x.i))}</span></span><button class="lnk" data-act="gopar" data-id="${esc(x.id)}">Adaugă contact</button></div>`).join('')}</div>` : ''}
  <h2>Trimitere automată</h2><div class="card"><div class="note">Aplicația nu poate trimite singură mesaje pe WhatsApp. Trimiterea automată cere un cont WhatsApp Business conectat printr-un furnizor autorizat, cu mesaje-șablon aprobate de WhatsApp. Până atunci, fiecare mesaj se trimite dintr-o singură apăsare.</div></div>`;
}

function vSettings() {
  const club = S.meta.club ? S.meta.club.v : '';
  const trUse = id => Object.values(S.groups).filter(g => hasTr(g, id)).length;
  const lcUse = id => Object.values(S.groups).filter(g => g.loc === id).length;
  const locs = Object.entries(S.locations).sort(byN).map(([id, l]) => `<div class="row" style="margin:6px 0"><input id="lc-${esc(id)}" class="grow" value="${esc(l.n)}" aria-label="Nume locație" autocomplete="off" data-keep="lc${esc(id)}"><button class="btn" data-act="savelc" data-id="${esc(id)}">Salvează</button><button class="btn d" data-act="dellc" data-id="${esc(id)}">${U.conf === 'l' + id ? 'Sigur?' : 'Șterge'}</button></div>${lcUse(id) ? `<div class="note">Folosită de ${lcUse(id)} grupe.</div>` : ''}`).join('');
  const trs = Object.entries(S.trainers).sort(byN).map(([id, t]) => {
    const linked = Object.entries(S.who).filter(([, w]) => w.t === id).length;
    return `<div class="row" style="margin:6px 0"><input id="tr-${esc(id)}" class="grow" value="${esc(t.n)}" aria-label="Nume antrenor" autocomplete="off" data-keep="tr${esc(id)}"><button class="btn" data-act="savetr" data-id="${esc(id)}">Salvează</button><button class="btn d" data-act="deltr" data-id="${esc(id)}">${U.conf === 't' + id ? 'Sigur?' : 'Șterge'}</button></div><div class="note">${trUse(id)} grupe, ${linked} ${linked === 1 ? 'cont legat' : 'conturi legate'}${linked ? ' <button class="lnk" data-act="unlink" data-id="' + esc(id) + '">Deconectează conturile</button>' : ''}</div>`;
  }).join('');
  return `<h2>Clubul</h2><div class="card"><div class="row"><input id="club" class="grow" value="${esc(club)}" placeholder="${CLUB_DEFAULT}" autocomplete="off" data-keep="club" data-go="clubb"><button id="clubb" class="btn p" data-act="saveclub">Salvează</button></div><div class="note">Apare în mesajele către părinți. Dacă îl lași gol, se folosește „${CLUB_DEFAULT}”.</div></div>
  <h2>Locații</h2><div class="card">${locs || '<div class="mute sm">Nicio locație încă.</div>'}<div class="row" style="margin-top:10px"><input id="lc-new" class="grow" placeholder="Locație nouă" autocomplete="off" data-keep="lcnew" data-go="lcb"><button id="lcb" class="btn p" data-act="addlc">Adaugă</button></div></div>
  <h2>Antrenori</h2><div class="card">${trs || '<div class="mute sm">Niciun antrenor încă.</div>'}<div class="row" style="margin-top:10px"><input id="tr-new" class="grow" placeholder="Antrenor nou" autocomplete="off" data-keep="trnew" data-go="trb"><button id="trb" class="btn p" data-act="addtr">Adaugă</button></div></div>
  <h2>Acces pentru antrenori</h2><div class="card">${Object.entries(S.access).sort((a, b) => a[0].localeCompare(b[0])).map(([id, a]) => `<div class="row" style="margin:6px 0"><span class="grow">${esc(a.e)}</span><button class="btn d" data-act="delacc" data-id="${esc(id)}">${U.conf === 'a' + id ? 'Sigur?' : 'Șterge'}</button></div>`).join('') || '<div class="mute sm">Niciun antrenor adăugat încă.</div>'}<div class="row" style="margin-top:10px"><input id="acc-new" type="email" class="grow" placeholder="Email antrenor" autocomplete="off" autocapitalize="off" data-keep="accnew" data-go="accb"><button id="accb" class="btn p" data-act="addacc">Adaugă</button></div><div class="note">Antrenorul își face cont în aplicație cu acest email, confirmă mesajul primit și își alege numele din listă. Nu vede plățile, contactele părinților sau rapoartele.</div></div>
  <h2>Mutare date</h2><div class="card"><div class="note">Importă fișierul cu datele de până acum. Datele din fișier înlocuiesc înregistrările cu aceleași coduri.</div><textarea id="imp-text" rows="4" class="full" placeholder="Sau lipește aici textul din fișier" autocomplete="off" autocapitalize="off" spellcheck="false" style="margin-top:8px"></textarea><div class="row wr" style="margin-top:8px"><input id="imp-file" type="file" accept=".json,application/json" class="grow"><button class="btn p" data-act="impdata">Importă</button></div><div id="imp-out" class="note" role="status"></div></div>`;
}

/* ---------- randare ---------- */
function screen() {
  if (R.nodb) return head() + '<p class="empty">Autentifică-te ca să vezi datele.</p>';
  if (!R.db || R.got.size < R.need) return head() + `<p class="empty">${R.slow ? 'Conexiunea întârzie. Mai încercăm.' : 'Se încarcă datele…'}</p>`;
  const owner = R.owner && !U.asCoach;
  if (!owner) return head() + vCoachHome();
  if (U.gid) return head() + vGroup(true);
  const v = { panou: vPanou, grupe: vGroups, abonati: vMembers, mesaje: vMessages, setari: vSettings }[U.tab] || vPanou;
  return head() + tabs() + v();
}
function captureForm() {
  const o = {};
  document.querySelectorAll('#app [data-keep]').forEach(e => { o[e.id] = { c: e.dataset.keep, v: e.type === 'checkbox' ? e.checked : e.value }; });
  const a = document.activeElement;
  const f = a && a.id && a.hasAttribute && a.hasAttribute('data-keep') ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  return { o, f };
}
function applyDrafts(o) {
  Object.keys(o).forEach(id => {
    const e = document.getElementById(id);
    if (!e || e.dataset.keep !== o[id].c) return;
    if (e.type === 'checkbox') e.checked = !!o[id].v; else if (e.value !== o[id].v) e.value = o[id].v;
  });
}
function render() {
  const root = $('#app');
  if (!root) return;
  const keep = captureForm();
  buildIndex();
  root.innerHTML = screen();
  applyDrafts(keep.o);
  if (PENDING && R.db && R.got.size >= R.need) { applyDrafts(PENDING); PENDING = null; }
  if (keep.f) {
    const e = document.getElementById(keep.f.id);
    if (e) { e.focus(); try { if (keep.f.s != null) e.setSelectionRange(keep.f.s, keep.f.e); } catch (_) { /* tipuri fără selecție */ } }
  }
}

/* ---------- export CSV ---------- */
function csvCell(c) {
  if (c == null) return '';
  if (typeof c === 'number') return String(c).replace('.', ',');
  let s = String(c);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
async function download(name, rows) {
  if (!R.downloads) return flash('Descărcarea nu este disponibilă în acest context.');
  const data = '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  try { await R.downloads.save({ filename: name, data }); }
  catch (e) { if (!e || e.code !== 'declined') flash('Nu s-a putut descărca fișierul.'); }
}
function exportPay() {
  const rows = Object.values(S.payments).filter(p => p.d && p.d.slice(0, 7) === U.ym).sort((a, b) => a.d.localeCompare(b.d));
  const out = [['Data', 'Abonat', 'Locația', 'Antrenor', 'Ședințe', 'Preț (lei)']];
  rows.forEach(p => out.push([fmt(p.d), S.members[p.m] ? S.members[p.m].name : '(șters)', locName(p.l), trName(p.i), p.n, p.p]));
  out.push(['', 'Total', '', '', sum(rows.map(p => p.n)), sum(rows.map(p => p.p))]);
  download('incasari-' + U.ym + '.csv', out);
}
function exportAtt() {
  const out = [['Data', 'Abonat', 'Grupa', 'Locația', 'Antrenorii grupei', 'Marcat de']];
  const rows = [];
  Object.values(S.att).forEach(doc => doc.r.forEach(x => { if (x.d.slice(0, 7) === U.ym) rows.push([x.d, doc.m, x]); }));
  rows.sort((a, b) => a[0].localeCompare(b[0]) || (S.members[a[1]] ? S.members[a[1]].name : '').localeCompare(S.members[b[1]] ? S.members[b[1]].name : '', 'ro'));
  rows.forEach(([d, m, x]) => { const g = S.groups[x.g]; out.push([fmt(d), S.members[m] ? S.members[m].name : '(șters)', g ? gname(g) : '(grupă ștearsă)', g ? locName(g.loc) : '', g ? trNames(g) : '', trName(x.by)]); });
  download('prezente-' + U.ym + '.csv', out);
}

/* ---------- acțiuni ---------- */
async function toggleAtt(mid) {
  const date = U.date, key = attKey(mid, date), cur = S.att[key] || { m: mid, ym: date.slice(0, 7), r: [] };
  const r = cur.r.slice(), i = r.findIndex(x => x.d === date && x.g === U.gid);
  if (i >= 0) r.splice(i, 1); else r.push({ d: date, g: U.gid, by: meTrainer() });
  if (!r.length) return remove('att', key);
  return save('att', key, { m: mid, ym: date.slice(0, 7), r });
}
async function deleteMember(id) {
  for (const [k, s] of Object.entries(S.subs)) if (s.m === id) await remove('subs', k);
  for (const [k, a] of Object.entries(S.att)) if (a.m === id) await remove('att', k);
  if (S.contacts[id]) await remove('contacts', id);
  await remove('members', id);
}
async function cleanKey(col, key) { if (S[col][key]) await remove(col, key); }

const A = {
  addacc() {
    const e = clean($('#acc-new').value).toLowerCase();
    if (!/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(e)) return flash('Scrie un email valid.');
    $('#acc-new').value = '';
    save('access', e, { e }).then(ok => { if (ok) flash('Email adăugat.'); });
  },
  delacc(b) { const id = b.dataset.id; sure('a' + id, () => remove('access', id)); },
  tab(b) { U.tab = b.dataset.v; U.gid = null; U.open = null; U.conf = null; render(); },
  role() { U.asCoach = !U.asCoach; U.gid = null; U.conf = null; render(); },
  open(b) { U.gid = b.dataset.id; U.conf = null; render(); },
  back() { U.gid = null; U.conf = null; render(); },
  today() { U.date = today(); render(); },
  showall() { U.showAll = !U.showAll; render(); },
  me(b) {
    if (R.uid) save('who', R.uid, { t: b.dataset.id });
    else { try { localStorage.setItem('trainer', b.dataset.id); } catch (e) { /* ignorat */ } render(); }
  },
  unme() {
    if (R.uid) remove('who', R.uid);
    else { try { localStorage.removeItem('trainer'); } catch (e) { /* ignorat */ } render(); }
  },
  tog(b) { toggleAtt(b.dataset.id); },
  rmm(b) {
    const id = b.dataset.id;
    sure('r' + id, () => { const m = S.members[id]; save('members', id, { name: m.name, g: m.g.filter(x => x !== U.gid), t: m.t }); });
  },
  async addm() {
    const g = S.groups[U.gid], name = clean($('#am').value);
    if (!name) return flash('Scrie numele copilului.');
    const id = Object.keys(S.members).find(k => norm(S.members[k].name) === norm(name));
    if (id && S.members[id].g.includes(U.gid)) return flash('Este deja în această grupă.');
    if (groupMembers(U.gid).length >= g.cap) return flash('Grupa are deja ' + g.cap + ' locuri ocupate.');
    $('#am').value = '';
    if (id) { const m = S.members[id]; await save('members', id, { name: m.name, g: m.g.concat(U.gid), t: m.t }); }
    else await save('members', uid(), { name, g: [U.gid], t: Date.now() });
  },
  mprev() { U.ym = shiftYm(U.ym, -1); render(); },
  mnext() { U.ym = shiftYm(U.ym, 1); render(); },
  csvpay: exportPay,
  csvatt: exportAtt,
  showaddgrp() { U.addGrp = !U.addGrp; render(); },
  async creategrp() {
    const v = readGroupForm(); if (!v) return;
    U.addGrp = false;
    await save('groups', uid(), { n: '', ...v, t: Date.now() });
  },
  savegrp() {
    const v = readGroupForm(); if (!v) return;
    const g = S.groups[U.gid];
    if (v.cap < groupMembers(U.gid).length) return flash('Grupa are deja mai mulți copii decât locurile alese.');
    save('groups', U.gid, { n: g.n, ...v, t: g.t }).then(ok => { if (ok) flash('Salvat.'); });
  },
  delgrp() {
    sure('g' + U.gid, async () => {
      const gid = U.gid;
      for (const [id, m] of Object.entries(S.members)) if (m.g.includes(gid)) await save('members', id, { name: m.name, g: m.g.filter(x => x !== gid), t: m.t });
      U.gid = null;
      await remove('groups', gid);
    });
  },
  async newmem() {
    const name = clean($('#nm').value);
    if (!name) return flash('Scrie numele abonatului.');
    if (Object.values(S.members).some(m => norm(m.name) === norm(name))) return flash('Există deja un abonat cu acest nume.');
    const id = uid();
    $('#nm').value = '';
    U.open = { id, kind: 'sub' };
    await save('members', id, { name, g: [], t: Date.now() });
  },
  subform(b) { const id = b.dataset.id; U.open = U.open && U.open.id === id && U.open.kind === 'sub' ? null : { id, kind: 'sub' }; U.conf = null; render(); },
  parform(b) { const id = b.dataset.id; U.open = U.open && U.open.id === id && U.open.kind === 'par' ? null : { id, kind: 'par' }; U.conf = null; render(); },
  async savesub(b) {
    const id = b.dataset.id, d = $('#sf-d').value, n = parseInt($('#sf-n').value, 10), p = parseFloat(String($('#sf-p').value).replace(',', '.'));
    if (!DT.test(d) || !(n > 0) || !(p >= 0)) return flash('Completează data, numărul de ședințe și prețul.');
    const l = $('#sf-l').value, i = $('#sf-i').value, sid = uid();
    $('#sf-p').value = '';
    if (!await save('payments', sid, { m: id, d, p, n, l, i })) return;
    await save('subs', sid, { m: id, d, n, l, i });
  },
  delsub(b) {
    const id = b.dataset.id;
    sure('s' + id, async () => { await remove('subs', id); await remove('payments', id); });
  },
  async savepar(b) {
    const id = b.dataset.id, old = S.contacts[id];
    const ok = $('#pf-ok').checked;
    await save('contacts', id, { par: clean($('#pf-par').value), ph: clean($('#pf-ph').value), ok, okd: ok ? (old && old.ok ? old.okd : today()) : '' });
    flash('Salvat.');
  },
  delmem(b) { const id = b.dataset.id; sure('m' + id, async () => { U.open = null; await deleteMember(id); }); },
  gopar(b) { U.tab = 'abonati'; U.q = ''; U.open = { id: b.dataset.id, kind: 'par' }; render(); },
  async copy(b) {
    const text = MSG[b.dataset.key] || '';
    try { await navigator.clipboard.writeText(text); flash('Mesaj copiat.'); }
    catch (e) { flash('Nu am putut copia. Ține apăsat pe text și copiază-l.'); }
  },
  sent(b) { save('sent', b.dataset.key, { m: b.dataset.id, k: b.dataset.key, at: today() }); },
  unsent(b) { remove('sent', b.dataset.key); },
  saveclub() { save('meta', 'club', { v: clean($('#club').value) }).then(ok => { if (ok) flash('Salvat.'); }); },
  addlc() { const n = clean($('#lc-new').value); if (!n) return flash('Scrie numele locației.'); $('#lc-new').value = ''; save('locations', uid(), { n }); },
  savelc(b) { const n = clean($('#lc-' + b.dataset.id).value); if (!n) return flash('Numele nu poate fi gol.'); save('locations', b.dataset.id, { n }); },
  dellc(b) {
    const id = b.dataset.id;
    if (Object.values(S.groups).some(g => g.loc === id)) return flash('Locația este folosită de grupe. Mută întâi grupele la altă locație.');
    sure('l' + id, () => remove('locations', id));
  },
  addtr() { const n = clean($('#tr-new').value); if (!n) return flash('Scrie numele antrenorului.'); $('#tr-new').value = ''; save('trainers', uid(), { n }); },
  savetr(b) { const n = clean($('#tr-' + b.dataset.id).value); if (!n) return flash('Numele nu poate fi gol.'); save('trainers', b.dataset.id, { n }); },
  deltr(b) {
    const id = b.dataset.id;
    if (Object.values(S.groups).some(g => hasTr(g, id))) return flash('Antrenorul are grupe. Mută întâi grupele la alt antrenor.');
    sure('t' + id, async () => { for (const [k, w] of Object.entries(S.who)) if (w.t === id) await remove('who', k); await remove('trainers', id); });
  },
  async unlink(b) { for (const [k, w] of Object.entries(S.who)) if (w.t === b.dataset.id) await remove('who', k); }
};
const C = {
  date(v) { if (DT.test(v)) { U.date = v; render(); } },
  fl(v) { U.fl = v; render(); },
  ft(v) { U.ft = v; render(); },
  q(v) { U.q = v; render(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && A[b.dataset.act]) A[b.dataset.act](b);
});
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.chg; if (k && C[k]) C[k](e.target.value); });
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.chg === 'q') C.q(e.target.value); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.go) { e.preventDefault(); const t = document.getElementById(e.target.dataset.go); if (t) t.click(); }
});

/* ---------- pornire ---------- */
function watch(col) {
  R.db.collection(col).onSnapshot(snap => {
    const o = {};
    snap.docs.forEach(d => { o[d.id] = FIX[col](d.data() || {}); });
    S[col] = o;
    R.got.add(col);
    if (R.got.size >= R.need) { clearTimeout(R.timer); R.slow = false; }
    render();
  }, () => { R.got.add(col); flash('Conexiunea cu datele s-a întrerupt.'); render(); });
}
async function start(saved) {
  if (saved && typeof saved === 'object') {
    if (saved.tab) U.tab = saved.tab;
    if (saved.gid) U.gid = saved.gid;
    if (DT.test(saved.date)) U.date = saved.date;
    if (/^\d{4}-\d\d$/.test(saved.ym)) U.ym = saved.ym;
    U.asCoach = !!saved.asCoach;
    PENDING = saved.drafts || null;
  }
  render();
  const cl = window.claude;
  let db = null;
  try { db = cl ? await cl.use('db') : null; } catch (e) { /* fără bază de date */ }
  if (!db) { R.nodb = true; render(); return; }
  R.db = db;
  try { R.user = await cl.use('user'); } catch (e) { /* fără identitate */ }
  try { R.owner = !!(R.user && await R.user.isOwner()); } catch (e) { /* neproprietar */ }
  try { R.uid = R.user ? await R.user.id() : null; } catch (e) { /* fără id */ }
  try { R.downloads = await cl.use('downloads'); } catch (e) { /* fără descărcări */ }
  const cols = CORE.concat(R.owner ? PRIV : []);
  R.need = cols.length;
  R.timer = setTimeout(() => { R.slow = true; render(); }, 10000);
  cols.forEach(watch);
  render();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) {
  hot.snapshot(() => {
    const drafts = {};
    document.querySelectorAll('#app [data-keep]').forEach(e => { drafts[e.id] = { c: e.dataset.keep, v: e.type === 'checkbox' ? e.checked : e.value }; });
    return { tab: U.tab, gid: U.gid, date: U.date, ym: U.ym, asCoach: U.asCoach, drafts };
  });
}
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
