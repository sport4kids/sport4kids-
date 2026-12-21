/* Sport4Kids: înlocuiește mediul Claude cu Firebase (autentificare + Firestore).
   Expune același contract pe care îl folosește aplicația: window.claude.use('db' | 'user' | 'downloads'). */
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, signOut, setPersistence, browserLocalPersistence
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, deleteDoc, onSnapshot, getDoc, writeBatch
} from 'firebase/firestore';

const CFG = window.S4K_CONFIG || {};
const OWNER = String(CFG.ownerEmail || '').trim().toLowerCase();
const IMPORT_COLS = ['locations', 'trainers', 'groups', 'members', 'subs', 'att', 'who', 'meta', 'payments', 'contacts', 'sent'];

const el = (h) => { const t = document.createElement('div'); t.innerHTML = h.trim(); return t.firstElementChild; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

/* ---------- ecran de autentificare ---------- */
let panel = null;
function showPanel(html) {
  if (!panel) { panel = el('<div id="s4k-auth" role="dialog" aria-modal="true"></div>'); document.body.appendChild(panel); }
  panel.innerHTML = '<div class="auth-card"><img class="auth-logo" src="logo.png" alt="Sport4Kids">' + html + '</div>';
  panel.hidden = false;
  return panel;
}
function hidePanel() { if (panel) panel.hidden = true; }
const $p = s => panel.querySelector(s);
const roErr = (e) => {
  const c = e && e.code || '';
  if (/invalid-email/.test(c)) return 'Emailul nu pare corect.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'Email sau parolă greșite.';
  if (/email-already-in-use/.test(c)) return 'Există deja un cont cu acest email. Folosește „Intră”.';
  if (/weak-password/.test(c)) return 'Parola trebuie să aibă cel puțin 6 caractere.';
  if (/too-many-requests/.test(c)) return 'Prea multe încercări. Așteaptă câteva minute și încearcă din nou.';
  if (/network/.test(c)) return 'Nu am conexiune la internet.';
  return 'Nu a mers. Încearcă din nou.';
};

function loginScreen(auth, mode) {
  const signup = mode === 'signup';
  showPanel(`<h1>${signup ? 'Cont nou' : 'Autentificare'}</h1>
    <p class="auth-note">${signup ? 'Folosește emailul pe care l-a adăugat președintele clubului.' : 'Intră cu emailul și parola ta.'}</p>
    <label>Email<input id="a-em" type="email" autocomplete="username" inputmode="email" autocapitalize="off"></label>
    <label>Parolă<input id="a-pw" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
    <div id="a-err" class="auth-err" role="alert"></div>
    <button id="a-go" class="btn p">${signup ? 'Creează cont' : 'Intră'}</button>
    <div class="auth-links">
      <button id="a-sw" class="lnk">${signup ? 'Am deja cont' : 'Cont nou'}</button>
      ${signup ? '' : '<button id="a-fp" class="lnk">Am uitat parola</button>'}
    </div>`);
  const err = t => { $p('#a-err').textContent = t || ''; };
  $p('#a-sw').onclick = () => loginScreen(auth, signup ? 'login' : 'signup');
  const fp = $p('#a-fp');
  if (fp) fp.onclick = async () => {
    const em = clean($p('#a-em').value);
    if (!em) return err('Scrie emailul, apoi apasă din nou.');
    try { await sendPasswordResetEmail(auth, em); err('Ți-am trimis un email pentru a-ți schimba parola.'); }
    catch (e) { err(roErr(e)); }
  };
  const go = async () => {
    const em = clean($p('#a-em').value), pw = $p('#a-pw').value;
    if (!em || !pw) return err('Completează emailul și parola.');
    $p('#a-go').disabled = true; err('');
    try {
      if (signup) {
        const c = await createUserWithEmailAndPassword(auth, em, pw);
        try { await sendEmailVerification(c.user); } catch (e) { /* se poate retrimite */ }
      } else await signInWithEmailAndPassword(auth, em, pw);
    } catch (e) { err(roErr(e)); const b = $p('#a-go'); if (b) b.disabled = false; }
  };
  $p('#a-go').onclick = go;
  panel.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') go(); };
}

function verifyScreen(auth, user) {
  showPanel(`<h1>Confirmă emailul</h1>
    <p class="auth-note">Ți-am trimis un mesaj la <b>${esc(user.email)}</b>. Deschide linkul din el (uită-te și în Spam), apoi revino aici.</p>
    <div id="a-err" class="auth-err" role="alert"></div>
    <button id="a-ok" class="btn p">Am confirmat</button>
    <div class="auth-links"><button id="a-re" class="lnk">Retrimite mesajul</button><button id="a-out" class="lnk">Ieșire</button></div>`);
  const err = t => { $p('#a-err').textContent = t || ''; };
  $p('#a-ok').onclick = async () => {
    try { await user.reload(); await user.getIdToken(true); } catch (e) { return err(roErr(e)); }
    if (auth.currentUser && auth.currentUser.emailVerified) location.reload(); else err('Emailul nu pare confirmat încă.');
  };
  $p('#a-re').onclick = async () => { try { await sendEmailVerification(user); err('Mesaj trimis din nou.'); } catch (e) { err(roErr(e)); } };
  $p('#a-out').onclick = () => signOut(auth);
}

function noAccessScreen(auth, user, recheck) {
  showPanel(`<h1>Nu ai acces încă</h1>
    <p class="auth-note">Cere președintelui să adauge emailul <b>${esc(user.email)}</b> în Setări, la „Acces pentru antrenori”. Apoi apasă butonul de mai jos.</p>
    <button id="a-ck" class="btn p">Verifică din nou</button>
    <div class="auth-links"><button id="a-out" class="lnk">Ieșire</button></div>`);
  $p('#a-ck').onclick = recheck;
  $p('#a-out').onclick = () => signOut(auth);
}

/* ---------- Firebase ---------- */
function startFirebase() {
  if (!CFG.firebase || !CFG.firebase.apiKey) {
    showPanel('<h1>Configurare lipsă</h1><p class="auth-note">Aplicația nu este conectată încă la baza de date.</p>');
    return { ready: new Promise(() => { }), db: null };
  }
  const app = initializeApp(CFG.firebase);
  const auth = getAuth(app);
  const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  let me = null;

  const ready = new Promise(resolve => {
    setPersistence(auth, browserLocalPersistence).catch(() => { });
    const check = async (user) => {
      if (!user) return loginScreen(auth, 'login');
      if (!user.emailVerified) return verifyScreen(auth, user);
      const email = String(user.email || '').toLowerCase();
      let tr = '';
      if (email !== OWNER) {
        let ok = false;
        try { const s = await getDoc(doc(fs, 'access', email)); ok = s.exists(); tr = ok ? String((s.data() || {}).tr || '') : ''; } catch (e) { ok = false; }
        if (!ok) return noAccessScreen(auth, user, () => check(auth.currentUser));
      }
      me = { uid: user.uid, email, owner: email === OWNER, tr };
      hidePanel();
      resolve(me);
    };
    onAuthStateChanged(auth, user => { if (!me) check(user); });
  });

  const db = {
    collection: (c) => ({
      onSnapshot: (ok, bad) => onSnapshot(collection(fs, c),
        snap => ok({ docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() })) }), bad)
    }),
    doc: (path) => {
      const ref = doc(fs, ...path.split('/'));
      return { set: d => setDoc(ref, d), delete: () => deleteDoc(ref) };
    }
  };

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act="logout"]');
    if (b) signOut(auth).then(() => location.reload());
  });
  setupImport(async (rows) => {
    for (let i = 0; i < rows.length; i += 400) {
      const batch = writeBatch(fs);
      rows.slice(i, i + 400).forEach(r => batch.set(doc(fs, r.col, r.id), r.data));
      await batch.commit();
    }
  });

  return { ready, db };
}

/* ---------- mod demonstrativ (doar pentru teste locale) ---------- */
function startDemo() {
  const KEY = 's4k-demo';
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }
  const listeners = {};
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignorat */ } };
  const emit = c => (listeners[c] || []).forEach(f => f());
  const q = new URLSearchParams(location.search);
  const me = { uid: q.get('uid') || 'demo-uid', email: q.get('as') === 'trainer' ? 'antrenor@example.com' : 'owner@example.com', owner: q.get('as') !== 'trainer', tr: q.get('tr') || '' };
  const db = {
    collection: (c) => ({
      onSnapshot: (ok) => {
        const f = () => ok({ docs: Object.entries(store[c] || {}).map(([id, d]) => ({ id, data: () => JSON.parse(JSON.stringify(d)) })) });
        (listeners[c] = listeners[c] || []).push(f); setTimeout(f, 0);
      }
    }),
    doc: (path) => {
      const [c, id] = path.split('/');
      return {
        set: async d => { (store[c] = store[c] || {})[id] = JSON.parse(JSON.stringify(d)); persist(); emit(c); },
        delete: async () => { if (store[c]) delete store[c][id]; persist(); emit(c); }
      };
    }
  };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-act="logout"]')) alert('Demo: ieșire'); });
  setupImport(async (rows) => { rows.forEach(r => { (store[r.col] = store[r.col] || {})[r.id] = r.data; }); persist(); [...new Set(rows.map(r => r.col))].forEach(emit); });
  return { ready: Promise.resolve(me), db };
}

/* ---------- import date (din exportul vechi) ---------- */
function setupImport(write) {
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-act="impdata"]');
    if (!b) return;
    const inp = document.getElementById('imp-file'), out = document.getElementById('imp-out'), ta = document.getElementById('imp-text');
    const say = t => {
      if (out) out.textContent = t;
      let tt = document.getElementById('s4k-toast');
      if (!tt) { tt = document.createElement('div'); tt.id = 's4k-toast'; tt.setAttribute('role', 'status'); document.body.appendChild(tt); }
      tt.textContent = t; tt.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { tt.hidden = true; }, 6000);
    };
    const hasFile = inp && inp.files && inp.files[0], hasText = ta && ta.value.trim();
    if (!hasFile && !hasText) return say('Alege fișierul sau lipește textul cu date.');
    try {
      const json = JSON.parse(hasFile ? await inp.files[0].text() : ta.value);
      const rows = [];
      IMPORT_COLS.forEach(c => Object.entries(json[c] || {}).forEach(([id, data]) => {
        if (data && typeof data === 'object') rows.push({ col: c, id, data });
      }));
      if (!rows.length) return say('Fișierul nu conține date de importat.');
      say('Se importă ' + rows.length + ' înregistrări…');
      await write(rows);
      say('Gata: ' + rows.length + ' înregistrări importate.');
      if (ta) ta.value = '';
    } catch (err) { say('Importul nu a reușit. Verifică fișierul.'); }
  });
}

/* ---------- descărcări ---------- */
const downloads = {
  async save({ filename, data }) {
    const file = new File([data], filename, { type: 'text/csv;charset=utf-8' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      try { await navigator.share({ files: [file], title: filename }); return; }
      catch (e) { if (e && e.name === 'AbortError') { const x = new Error('declined'); x.code = 'declined'; throw x; } }
    }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
};

/* ---------- contractul window.claude ---------- */
const be = CFG.demo ? startDemo() : startFirebase();
window.claude = {
  use: async (name) => {
    if (name === 'db') { await be.ready; return be.db; }
    if (name === 'user') { const m = await be.ready; return { isOwner: async () => m.owner, id: async () => m.uid, trainer: async () => m.tr || '' }; }
    if (name === 'downloads') return downloads;
    return null;
  }
};

if ('serviceWorker' in navigator && !CFG.demo) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { }); });
}
