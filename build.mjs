// Construiește aplicația independentă: aplică modificările minime pe codul original și o împachetează cu esbuild.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';

const root = path.dirname(new URL(import.meta.url).pathname);
const src = p => path.join(root, 'src', p);
const STAMP = Date.now().toString(36);
const out = path.join(root, 'docs');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

let js = fs.readFileSync(src('app.orig.js'), 'utf8');
function rep(from, to) {
  if (!js.includes(from)) throw new Error('Nu găsesc textul de înlocuit: ' + from.slice(0, 60));
  js = js.replace(from, () => to);
}

// 1) colecția „access” (emailurile antrenorilor), vizibilă doar președintelui
rep("sent: d => ({ m: str(d.m), k: str(d.k), at: str(d.at) })", "sent: d => ({ m: str(d.m), k: str(d.k), at: str(d.at) }),\n  access: d => ({ e: str(d.e) })");
rep("const PRIV = ['payments', 'contacts', 'sent'];", "const PRIV = ['payments', 'contacts', 'sent', 'access'];");

// 2) acțiuni noi: adaugă / șterge email antrenor
rep("const A = {\n", `const A = {
  addacc() {
    const e = clean($('#acc-new').value).toLowerCase();
    if (!/^[^\\s@\\/]+@[^\\s@\\/]+\\.[^\\s@\\/]+$/.test(e)) return flash('Scrie un email valid.');
    $('#acc-new').value = '';
    save('access', e, { e }).then(ok => { if (ok) flash('Email adăugat.'); });
  },
  delacc(b) { const id = b.dataset.id; sure('a' + id, () => remove('access', id)); },
`);

// 3) ecranul Setări: acces prin email + mutarea datelor
const oldAcc = js.slice(js.indexOf("  <h2>Acces pentru antrenori</h2>"), js.indexOf("</div></div>`;\n}\n\n/* ---------- randare"));
if (!oldAcc.includes('Contributor')) throw new Error('Nu găsesc cardul de acces');
js = js.replace(oldAcc, () => `  <h2>Acces pentru antrenori</h2><div class="card">\${Object.entries(S.access).sort((a, b) => a[0].localeCompare(b[0])).map(([id, a]) => \`<div class="row" style="margin:6px 0"><span class="grow">\${esc(a.e)}</span><button class="btn d" data-act="delacc" data-id="\${esc(id)}">\${U.conf === 'a' + id ? 'Sigur?' : 'Șterge'}</button></div>\`).join('') || '<div class="mute sm">Niciun antrenor adăugat încă.</div>'}<div class="row" style="margin-top:10px"><input id="acc-new" type="email" class="grow" placeholder="Email antrenor" autocomplete="off" autocapitalize="off" data-keep="accnew" data-go="accb"><button id="accb" class="btn p" data-act="addacc">Adaugă</button></div><div class="note">Antrenorul își face cont în aplicație cu acest email, confirmă mesajul primit și își alege numele din listă. Nu vede plățile, contactele părinților sau rapoartele.</div></div>
  <h2>Mutare date</h2><div class="card"><div class="note">Importă fișierul cu datele de până acum. Datele din fișier înlocuiesc înregistrările cu aceleași coduri.</div><textarea id="imp-text" rows="4" class="full" placeholder="Sau lipește aici textul din fișier" autocomplete="off" autocapitalize="off" spellcheck="false" style="margin-top:8px"></textarea><div class="row wr" style="margin-top:8px"><input id="imp-file" type="file" accept=".json,application/json" class="grow"><button class="btn p" data-act="impdata">Importă</button></div><div id="imp-out" class="note" role="status">`);

// 3b) antrenorul vede doar grupele lui
for (const f of ['patches2.json', 'patches3.json', 'patches4.json']) for (const [a, b] of JSON.parse(fs.readFileSync(src(f), 'utf8'))) rep(a, b);

// contracte: textele din fișă se iau direct din contract.html, ca să rămână identice cu cele din contract
{
  const html = fs.readFileSync(src('contract.html'), 'utf8');
  const txt = h => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const para = lead => {
    const m = html.match(new RegExp('<p><strong>' + lead + '</strong>([\\s\\S]*?)</p>'));
    if (!m) throw new Error('Nu găsesc în contract paragraful: ' + lead);
    return txt(m[1]);
  };
  const dec = para('Declarații\\.');
  const gdpr = para('Datele dumneavoastră\\.');
  const foto = [...html.matchAll(/<li>\s*<p>([^<]*?): ☐ DA ☐ NU<\/p>\s*<\/li>/g)].map(m => txt(m[1]));
  if (foto.length !== 3) throw new Error('Nu găsesc cele 3 rânduri foto/video în contract');
  const ctv = crypto.createHash('sha256').update(html).digest('hex').slice(0, 10);
  const part = fs.readFileSync(src('contracts.part.js'), 'utf8')
    .replace('__CTV__', () => ctv).replace('__CTDEC__', () => JSON.stringify(dec))
    .replace('__CTGDPR__', () => JSON.stringify(gdpr)).replace('__CTFOTO__', () => JSON.stringify(foto));
  rep('/* ---------- randare ---------- */', part + '\n/* ---------- randare ---------- */');
}

// 4) texte care vorbeau despre Claude / Share
rep("Invită antrenorii din meniul Share al aplicației.", "Adaugă emailurile antrenorilor la Acces pentru antrenori.");
rep("Deschide aplicația din contul tău Claude ca să vezi datele.", "Autentifică-te ca să vezi datele.");

// 5) buton de ieșire în antet
rep("${toggle}</header>", "${toggle}<button class=\"lnk\" data-act=\"logout\">Ieșire</button></header>");

fs.writeFileSync(src('app.js'), js);
fs.writeFileSync(src('entry.js'), "import './backend.js';\nimport './app.js';\n");

await build({
  entryPoints: [src('entry.js')],
  bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'],
  outfile: path.join(out, 'app.js'), legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info'
});

// pagina, manifestul, service worker-ul și resursele
let html = fs.readFileSync(src('index.orig.html'), 'utf8');
html = html
  .replace(/<link rel="artifact-thumbnail"[^>]*>\n?/, '')
  .replace(/<meta name="claude:search"[^>]*>\n?/, '')
  .replace('<link rel="apple-touch-icon" sizes="512x512" href="icon.png">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#12160f">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Sport4Kids">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">')
  .replace('<link rel="icon" type="image/png" href="icon.png">', '<link rel="icon" type="image/png" href="icon-192.png">')
  .replace('href="style.css"', 'href="style.css?v=' + STAMP + '"')
  .replace('<script src="app.js"></script>', '<script src="config.js?v=' + STAMP + '"></script>\n<script src="app.js?v=' + STAMP + '"></script>');
if (!html.includes('config.js') || !html.includes('manifest.webmanifest')) throw new Error('index.html nu a fost modificat corect');
fs.writeFileSync(path.join(out, 'index.html'), html);

let css = fs.readFileSync(src('style.css'), 'utf8');
css += `
/* ecran de autentificare */
#s4k-auth { position: fixed; inset: 0; z-index: 50; background: var(--bg); overflow-y: auto; display: flex; align-items: flex-start; justify-content: center; padding: calc(24px + env(safe-area-inset-top, 0px)) 16px 24px; }
#s4k-auth[hidden] { display: none; }
.auth-card { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 12px; }
.auth-logo { width: 100%; max-width: 280px; margin: 8px auto 4px; background: #fff; border-radius: 14px; padding: 8px 12px; }
.auth-card h1 { font-size: 22px; text-align: center; }
.auth-card label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--mute); }
.auth-card input { font-size: 16px; }
.auth-note { margin: 0; text-align: center; color: var(--mute); font-size: 14px; }
.auth-err { min-height: 20px; color: var(--bad); font-size: 14px; text-align: center; }
#s4k-toast { position: fixed; left: 12px; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); z-index: 60; background: var(--card); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; text-align: center; }
#s4k-toast[hidden] { display: none; }
.auth-links { display: flex; justify-content: space-between; gap: 12px; }
`;
fs.writeFileSync(path.join(out, 'style.css'), css);

for (const f of ['logo.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.webmanifest', 'sw.js', 'config.js', '.nojekyll', 'contract.html', 'contract.pdf']) {
  fs.copyFileSync(src(f), path.join(out, f));
}
console.log('Gata: ' + fs.readdirSync(out).join(', '));

// service worker cu versiune proprie la fiecare build, ca telefonul să ia imediat varianta nouă
{
  const f = path.join(out, 'sw.js');
  let w = fs.readFileSync(f, 'utf8');
  w = w.replace("const V = 's4k-v1';", "const V = 's4k-" + STAMP + "';")
       .replace("fetch(r).then(", "fetch(r, { cache: 'no-store' }).then(");
  if (!w.includes(STAMP) || !w.includes('no-store')) throw new Error('sw.js nu a fost actualizat');
  fs.writeFileSync(f, w);
}
