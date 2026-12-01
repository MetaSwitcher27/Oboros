# Oboros
<<<<<<< HEAD

Application web d'anonymisation / ré-injection de documents (PDF, DOCX, images, TXT) avec traitement **100 % local** : aucune donnée ne quitte votre infrastructure.

- **Backend** : FastAPI, SQLAlchemy, PostgreSQL 16
- **NLP local** : Presidio (regex + validations Luhn), spaCy `fr_core_news_lg`, Ollama (Mistral / Llama 3) avec vérification mot pour mot anti-hallucination
- **Documents** : PyMuPDF (PDF), python-docx (DOCX), Tesseract (images et PDF scannés)
- **Frontend** : Next.js + Tailwind, fond Canvas « vague de points lumineux » animé (une bande en haut derrière le titre, une en bas), ondulation au clic partout, balayage de dégradé entre les pages

## Lancement

```bash
cp .env.example .env

# Clés à générer et à coller dans .env
python3 -c "import os,base64;print('MASTER_KEY_B64=' + base64.b64encode(os.urandom(32)).decode())"
python3 -c "import secrets;print('JWT_SECRET=' + secrets.token_urlsafe(48))"
python3 -c "import secrets;print('OTP_PEPPER=' + secrets.token_urlsafe(32))"

# Renseigner aussi ADMIN_EMAIL / ADMIN_PASSWORD (compte admin créé au démarrage)
docker compose up -d --build
docker compose exec ollama ollama pull mistral
```

Interface : http://localhost:3000. En mode développement, les codes OTP sont affichés dans les logs du backend (`OTP_DELIVERY=console`) ; passer à `smtp`, `twilio` ou `infobip` en production.

## Architecture

```
oboros/
├── docker-compose.yml          db (schema.sql en init), ollama, backend, frontend
├── .env.example
├── backend/
│   ├── sql/schema.sql          users, otp_codes, sessions, encrypted_mappings,
│   │                           reinjection_runs, audit_logs (append-only via trigger)
│   └── app/
│       ├── main.py, config.py, database.py, models.py, schemas.py
│       ├── security.py         AES-256-GCM, sous-clés HKDF, Argon2, JWT
│       ├── audit.py, deps.py
│       ├── routers/            auth, sessions, admin
│       └── services/
│           ├── otp.py          OTP haché HMAC, TTL 10 min, 5 essais
│           ├── detector.py     regex + spaCy + LLM, priorité regex > llm > ner
│           ├── labels.py       étiquettes uniques [NOM_1], [HOTEL_1]…
│           ├── mapping.py, storage.py, pipeline.py
│           └── documents/      patterns (moteur de substitution commun),
│                               pdf_engine, docx_engine, image_engine, text_engine
└── frontend/
    ├── app/                    login, register, verify, dashboard, anonymize,
    │                           reinject, admin, sessions/[id]
    ├── components/             WaveCanvas, DiffViewer, EntityTable,
    │                           DropZone, OtpInput, ReinjectPanel, AppShell…
    └── lib/                    api.ts, types.ts
```

### Principes de conception

- **Un seul moteur de substitution** (le plus long d'abord, bornes de mot, blancs souples) partagé par tous les formats et dans les deux sens : anonymisation (valeur → `[ÉTIQUETTE]`) et ré-injection (`[ÉTIQUETTE]` → valeur).
- **PDF** : rédaction réelle (`add_redact_annot` + `apply_redactions`), réécriture avec police proche et taille réduite si nécessaire, puis `scrub()`. Les pages scannées passent par l'OCR.
- **DOCX** : substitution au niveau des nœuds `w:t` (entités réparties sur plusieurs runs, tableaux, en-têtes, zones de texte) ; métadonnées vidées.
- **Contrôle de fuite** : après anonymisation, si une valeur sensible subsiste, la session passe en statut `review`.

## Sécurité

- Chiffrement **AES-256-GCM** du mapping et des fichiers au repos ; sous-clés HKDF distinctes par usage ; AAD liée à l'identifiant de session (un blob ne se déchiffre pas dans une autre session).
- Authentification par cookie **HttpOnly, SameSite=Lax** (pas de localStorage), mots de passe **Argon2**, 2FA OTP à la connexion (`REQUIRE_LOGIN_2FA`), réponses anti-énumération.
- Rôle **Utilisateur** : aucune route de modification ou suppression de session. Rôle **Admin** : `/admin` (sessions PATCH/DELETE, utilisateurs, journaux d'audit filtrables).
- **Journal d'audit append-only** garanti par trigger PostgreSQL ; l'affichage des valeurs réelles (`/sessions/{id}/compare`) est journalisé (`MAPPING_REVEAL`).
- Clé maîtresse : à stocker dans un gestionnaire de secrets en production (Vault, KMS). Sa perte rend les sessions irrécupérables.

## Tests

```bash
cd backend
PYTHONPATH=. JWT_SECRET=... OTP_PEPPER=... MASTER_KEY_B64=... STORAGE_DIR=/tmp/ag pytest
```

Un script de vérification des moteurs (substitution, numérotation, aller-retour DOCX multi-runs, AES-GCM/AAD, TXT) a été exécuté avec succès dans l'environnement de génération.

## Limites connues

- **Non testés** dans l'environnement de génération : pipeline PDF (PyMuPDF), OCR, détection NLP (spaCy/Ollama) et frontend (build Next.js). La syntaxe Python de tous les modules a été compilée sans erreur, mais ces parties doivent être validées sur vos documents réels.
- Le texte incrusté dans des images à l'intérieur d'un PDF ou d'un DOCX n'est pas traité.
- Les variantes de casse (« DUPONT » / « Dupont ») produisent des étiquettes distinctes.
- Champs de formulaire et annotations PDF non traités.
- L'OCR des étiquettes entre crochets est fragile : préférer les PDF/DOCX natifs pour la ré-injection.
- Traitement synchrone : à remplacer par une file de tâches (Celery/RQ) à grande échelle.
- Pas de limitation de débit (rate limiting) : à ajouter devant l'API (reverse proxy ou middleware).
=======
Oboros is a web app that automatically replaces sensitive data in a document (names, places, hotels, phone numbers, emails, IBANs, credit cards, SIRET…) with unique tags like [NAME_1] or [HOTEL_1], while keeping the original document's layout.
<<<<<<< HEAD
>>>>>>> 4b53fdfac037dcbc83c8888b1562278ce1e3269a
=======
>>>>>>> 
>>>>>>> f31de16801d14a726e484326413a58c47419f959
