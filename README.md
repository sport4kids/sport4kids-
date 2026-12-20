# Sport4Kids

Aplicație de prezențe, abonamente și rapoarte lunare pentru clubul Sport4Kids. Se instalează pe telefon din browser (Adaugă pe ecranul principal) și are cont propriu, cu email și parolă.

- `docs/`: aplicația gata construită, publicată prin GitHub Pages.
- `src/`: codul sursă. `node build.mjs` reface `docs/`.
- `firestore.rules`: regulile de securitate din Firebase (proiectul `sport4kids-9a2af`).

Datele (abonați, plăți, contacte) stau doar în Firestore, niciodată în acest depozit.
