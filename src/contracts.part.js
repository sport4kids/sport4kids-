/* ---------- contracte: părintele completează fișa, președintele le vede ---------- */
const CTV = '__CTV__';
const CT_DEC = __CTDEC__;
const CT_GDPR = __CTGDPR__;
const CT_FOTO = __CTFOTO__;
const CT = {};
U.ct = null; U.cform = null; U.cview = null; U.cseen = 0;
try { U.cseen = +localStorage.getItem('s4k-cseen') || 0; } catch (e) { /* fără stocare locală */ }
const CT_SW = { '0': 'deloc', '1': 'puțin', '2': 'bine' };
const CT_YN = { da: 'DA', nu: 'NU' };
const CT_SUB = { '4': '4 ședințe pe lună – 400 lei (100 lei/ședință)', '8': '8 ședințe pe lună – 600 lei (75 lei/ședință)', 'p': 'Performanță: 20 de ședințe pe lună (5 pe săptămână) – 800 lei (40 lei/ședință)' };
const CT_PAY = { numerar: 'numerar', transfer: 'transfer', card: 'card' };
const ctHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const ctTime = t => (t ? new Date(t).toLocaleString('ro-RO', { dateStyle: 'short', timeStyle: 'short' }) : '');

function ctRows(c) {
  return [
    ['Părinte', c.par], ['Telefon / WhatsApp', c.ph], ['E-mail', c.mail],
    ['Copil', c.kid], ['Data nașterii', fmt(c.dob)], ['Știe să înoate', CT_SW[c.sw] || ''], ['Se teme de apă', CT_YN[c.fear] || ''],
    ['Alergii, afecțiuni', c.al || 'nimic'],
    ['Persoană de contact 1', c.c1], ['Persoană de contact 2', c.c2], ['Cine poate prelua copilul', c.pick],
    ['Grupa', c.grp], ['Abonament', CT_SUB[c.sub] || ''], ['Plata', CT_PAY[c.pay] || ''],
    ['Foto/video, uz intern', CT_YN[c.p1] || ''], ['Publicare pe paginile clubului', CT_YN[c.p2] || ''], ['Reclame plătite', CT_YN[c.p3] || ''],
    ['Declarații și informare despre date', c.dec ? 'acceptate' : 'neacceptate'], ['Contractul', c.acc ? 'citit și acceptat' : 'neacceptat'],
    ['Semnătură (nume scris de părinte)', c.sig], ['Trimis', ctTime(c.t)]
  ].filter(r => r[1] !== '' && r[1] != null);
}
const ctRowsHtml = c => ctRows(c).map(([k, v]) => `<div class="item"><span class="mute sm">${esc(k)}</span><span style="text-align:right">${esc(v)}</span></div>`).join('');

/* părinte */
function watchCt(id) {
  R.db.doc('contracts/' + id).onSnapshot(snap => {
    CT[id] = snap ? FIX.contracts(snap.data() || {}) : null;
    R.got.add('c' + id);
    render();
  }, () => { R.got.add('c' + id); render(); });
}
function ctCard(id) {
  const c = CT[id], k = PK[id] || {}, e = esc(id);
  const nm = k.n ? ' – ' + esc(str(k.n)) : '';
  if (c) {
    return `<div class="card"><b>Contract completat ✓${nm}</b><div class="note">Trimis la ${esc(ctTime(c.t))}. Pentru modificări, scrie clubului.</div><div class="row wr" style="margin-top:8px"><button class="btn" data-act="ctview" data-id="${e}">${U.cview === id ? 'Ascunde datele' : 'Vezi datele trimise'}</button></div>${U.cview === id ? '<div style="margin-top:8px">' + ctRowsHtml(c) + '</div>' : ''}</div>`;
  }
  return `<div class="card"><b>Contract de completat${nm}</b><div class="note">Completează fișa copilului și acceptă contractul. Durează câteva minute.</div><button class="btn p" data-act="ctform" data-id="${e}">Completează contractul</button></div>`;
}
function vContractForm(id) {
  const k = PK[id] || {}, x = 'cf' + id, e = esc(id);
  const grp = arr(k.groups).map(g => [g.n, g.loc].filter(Boolean).join(', ')).filter(Boolean).join('; ');
  const sel = (i, opts, ph) => `<select id="${i}" data-keep="${x}"><option value="">${ph}</option>${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
  const yn = [['da', 'DA'], ['nu', 'NU']];
  const g = 'display:grid;gap:10px;margin-top:8px';
  return head() + `<div class="card"><button class="btn" data-act="ctback">‹ Înapoi</button><h2>Contract – ${esc(str(k.n))}</h2><div class="note">Completează toate câmpurile. Datele sunt văzute doar de club. Contractul complet îl poți citi <a href="contract.html" target="_blank" rel="noopener">aici</a>.</div></div>
  <div class="card"><b>Părinte sau reprezentant legal</b><div style="${g}">
    <label>Nume și prenume<input id="cf-par" autocomplete="name" data-keep="${x}"></label>
    <label>Telefon / WhatsApp<input id="cf-ph" type="tel" inputmode="tel" autocomplete="tel" data-keep="${x}"></label>
    <label>E-mail<input id="cf-mail" type="email" inputmode="email" autocapitalize="off" value="${esc(R.email || '')}" data-keep="${x}"></label></div></div>
  <div class="card"><b>Copil: ${esc(str(k.n))}</b><div style="${g}">
    <label>Data nașterii<input id="cf-dob" type="date" max="${today()}" data-keep="${x}"></label>
    <label>Știe să înoate?${sel('cf-sw', [['0', 'deloc'], ['1', 'puțin'], ['2', 'bine']], 'Alege')}</label>
    <label>Se teme de apă?${sel('cf-fear', yn, 'Alege')}</label>
    <label>Alergii, afecțiuni sau altceva important (dacă nu sunt, scrie „nimic”)<textarea id="cf-al" rows="2" data-keep="${x}"></textarea></label></div></div>
  <div class="card"><b>Urgențe</b><div style="${g}">
    <label>Persoană de contact 1 (nume, telefon)<input id="cf-c1" data-keep="${x}"></label>
    <label>Persoană de contact 2 (nume, telefon)<input id="cf-c2" data-keep="${x}"></label>
    <label>Cine poate prelua copilul de la curs<input id="cf-pick" data-keep="${x}"></label></div></div>
  <div class="card"><b>Abonament și plată</b>${grp ? `<div class="note">Grupa: ${esc(grp)}</div>` : ''}<div style="${g}">
    <label>Abonament${sel('cf-sub', Object.entries(CT_SUB), 'Alege')}</label>
    <label>Cum plătiți${sel('cf-pay', [['numerar', 'numerar'], ['transfer', 'transfer'], ['card', 'card']], 'Alege')}</label></div></div>
  <div class="card"><b>Acord foto/video (facultativ)</b><div class="note">Alege DA sau NU la fiecare rând; detaliile sunt la punctul 10 din contract. Dacă alegi NU, nu folosim imagini cu copilul.</div><div style="${g}">
    ${CT_FOTO.map((t, i) => `<label>${esc(t)}${sel('cf-p' + (i + 1), yn, 'Alege')}</label>`).join('')}</div></div>
  <div class="card"><b>Declarații</b><div class="note" style="color:var(--ink)">${esc(CT_DEC)}</div>
    <label class="check row" style="margin-top:8px"><input type="checkbox" id="cf-dec" data-keep="${x}"><span>Declar și sunt de acord cu cele de mai sus.</span></label></div>
  <div class="card"><b>Datele dumneavoastră</b><div class="note" style="color:var(--ink)">${esc(CT_GDPR)}</div>
    <label class="check row" style="margin-top:8px"><input type="checkbox" id="cf-acc" data-keep="${x}"><span>Am citit <a href="contract.html" target="_blank" rel="noopener">contractul</a> și informarea despre date și sunt de acord cu ele.</span></label></div>
  <div class="card"><b>Semnătură</b><div class="note">Scrie numele tău complet, la fel ca mai sus. Apăsând „Trimite”, accepți contractul.</div><div style="${g}">
    <label>Nume și prenume<input id="cf-sig" autocomplete="off" data-keep="${x}"></label></div>
    <button class="btn p" style="margin-top:10px;width:100%" data-act="ctsend" data-id="${e}">Trimite contractul</button></div>`;
}
function ctCheck(d) {
  if (d.par.length < 5 || d.par.indexOf(' ') < 0) return 'Scrie numele și prenumele tău.';
  if (!waNumber(d.ph)) return 'Scrie un număr de telefon valid.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.mail)) return 'Scrie un email valid.';
  if (!DT.test(d.dob) || d.dob >= today() || d.dob < '1990-01-01') return 'Alege data nașterii copilului.';
  if (!ctHas(CT_SW, d.sw)) return 'Alege cât de bine știe copilul să înoate.';
  if (!ctHas(CT_YN, d.fear)) return 'Alege dacă se teme de apă.';
  if (d.c1.length < 6) return 'Scrie o persoană de contact (nume și telefon).';
  if (d.pick.length < 3) return 'Scrie cine poate prelua copilul.';
  if (!ctHas(CT_SUB, d.sub)) return 'Alege abonamentul.';
  if (!ctHas(CT_PAY, d.pay)) return 'Alege cum plătiți.';
  if (!ctHas(CT_YN, d.p1) || !ctHas(CT_YN, d.p2) || !ctHas(CT_YN, d.p3)) return 'Alege DA sau NU la fiecare rând din acordul foto/video.';
  if (!d.dec) return 'Bifează declarațiile.';
  if (!d.acc) return 'Bifează că ai citit contractul.';
  if (norm(d.sig) !== norm(d.par)) return 'Semnătura trebuie să fie numele tău complet, la fel ca mai sus.';
  return '';
}
const CTA = {
  ctform(b) { U.cform = b.dataset.id; U.cview = null; render(); window.scrollTo(0, 0); },
  ctback() { U.cform = null; render(); window.scrollTo(0, 0); },
  ctview(b) { U.cview = U.cview === b.dataset.id ? null : b.dataset.id; render(); },
  async ctsend(b) {
    const id = b.dataset.id, v = i => clean(($('#' + i) || {}).value || ''), k = PK[id] || {};
    const d = {
      e: R.email || '', m: id, t: Date.now(), cv: CTV,
      par: v('cf-par'), ph: v('cf-ph'), mail: v('cf-mail').toLowerCase(), kid: str(k.n), dob: v('cf-dob'),
      sw: v('cf-sw'), fear: v('cf-fear'), al: v('cf-al') || 'nimic', c1: v('cf-c1'), c2: v('cf-c2'), pick: v('cf-pick'),
      grp: arr(k.groups).map(g => [g.n, g.loc].filter(Boolean).join(', ')).filter(Boolean).join('; '),
      sub: v('cf-sub'), pay: v('cf-pay'), p1: v('cf-p1'), p2: v('cf-p2'), p3: v('cf-p3'),
      dec: !!($('#cf-dec') || {}).checked, acc: !!($('#cf-acc') || {}).checked, sig: v('cf-sig')
    };
    const bad = ctCheck(d);
    if (bad) return flash(bad);
    b.disabled = true; b.textContent = 'Se trimite…';
    try {
      await R.db.doc('contracts/' + id).set(d);
      CT[id] = FIX.contracts(d); U.cform = null; U.cview = id;
      flash('Contractul a fost trimis. Mulțumim!'); window.scrollTo(0, 0);
    } catch (e) { flash('Nu s-a putut trimite. Verifică conexiunea și încearcă din nou.'); }
    render();
  },
  /* președinte */
  ctopen(b) { U.ct = b.dataset.id; U.conf = null; render(); window.scrollTo(0, 0); },
  ctclose() { U.ct = null; U.conf = null; render(); },
  ctprint() { window.print(); },
  ctdel(b) { const id = b.dataset.id; sure('ct' + id, async () => { U.ct = null; await remove('contracts', id); }); }
};
function ctUnseen() { return Object.values(S.contracts).filter(c => c.t > U.cseen).length; }
function ctSeen() {
  const m = Math.max(0, ...Object.values(S.contracts).map(c => c.t));
  if (m > U.cseen) { U.cseen = m; try { localStorage.setItem('s4k-cseen', String(m)); } catch (e) { /* ignorat */ } }
}
function ctDetail(id) {
  const c = S.contracts[id];
  return `<div class="card noprint"><div class="row wr"><button class="btn" data-act="ctclose">‹ Contracte</button><button class="btn" data-act="ctprint">Tipărește</button></div></div>
  <div class="card"><h2 style="margin-top:0">Contract – ${esc(c.kid)}</h2><div class="note">SPORTFORKIDS (Sport4Kids), CUI 50497195. Acceptat electronic de părinte, în aplicație.</div>${ctRowsHtml(c)}<div class="note">Versiunea textului acceptat: ${esc(c.cv)}${c.cv === CTV ? ' (cea actuală)' : ' (text mai vechi)'}</div></div>
  <div class="card noprint"><div class="note">Dacă părintele a greșit ceva, șterge contractul și îl completează din nou. Textul contractului: <a href="contract.html" target="_blank" rel="noopener">contract.html</a>.</div><button class="btn d" data-act="ctdel" data-id="${esc(id)}">${U.conf === 'ct' + id ? 'Sigur? Șterge contractul' : 'Șterge contractul'}</button></div>`;
}
function vContracts() {
  if (U.ct && S.contracts[U.ct]) return ctDetail(U.ct);
  U.ct = null;
  const list = Object.entries(S.contracts).sort((a, b) => b[1].t - a[1].t);
  const miss = [];
  Object.values(S.parents).forEach(p => p.kids.forEach(k => { if (!S.contracts[k] && S.members[k]) miss.push([S.members[k].name, p.e]); }));
  miss.sort((a, b) => a[0].localeCompare(b[0], 'ro'));
  const rows = list.map(([id, c]) => `<div class="card"><div class="row"><div class="grow"><b>${esc(c.kid)}</b>${c.t > U.cseen ? ' <span class="warn sm">nou</span>' : ''}<div class="note">Părinte: ${esc(c.par)}. ${esc(ctTime(c.t))}${c.sub ? '. ' + esc(c.sub === 'p' ? 'Performanță' : c.sub + ' ședințe') : ''}</div></div><button class="btn" data-act="ctopen" data-id="${esc(id)}">Deschide</button></div></div>`).join('');
  return `<h2>Contracte (${list.length})</h2>${rows || '<p class="empty">Niciun contract completat încă. Părinții îl completează din contul lor.</p>'}
  ${miss.length ? `<h2>Fără contract (${miss.length})</h2><div class="card">${miss.map(([n, e]) => `<div class="item"><span>${esc(n)}</span><span class="mute sm">${esc(e)}</span></div>`).join('')}<div class="note">Copii ai căror părinți au acces în aplicație, dar nu au completat încă contractul.</div></div>` : ''}`;
}

