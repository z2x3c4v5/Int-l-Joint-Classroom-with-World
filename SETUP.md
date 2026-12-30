# Setup — make the app actually work

The app has two modes (teacher picks per session): **🗺 ZEP map** (walk
around 4 rooms; when exactly 2 students are in a room an AI tutor leads their
talk) and **🤝 AI Match** (auto 1:1 pairing). It needs three external services. You create the accounts
(only you can — they're tied to your billing); then the backend gets deployed.

| Service | Used for | Cost |
|---|---|---|
| **Firebase** (Blaze plan) | login, database, server functions | Pay-as-you-go, but the free tier covers small classes. A card is required for Blaze. |
| **LiveKit Cloud** | camera / microphone | Free tier for testing; ~$50/mo at full scale |
| **OpenAI or Gemini** | AI class assistant and tutor | Pay per use |

Firebase services needed: **Authentication, Firestore, Functions, Storage**
(board images) and **Realtime Database** (avatar positions in ZEP map mode).

---

## 1. Firebase project

1. https://console.firebase.google.com → **Add project**. Give it a name.
2. **Build → Authentication → Get started → Sign-in method →** enable
   **Anonymous**.
3. **Build → Firestore Database → Create database →** Production mode → pick a
   location (`asia-southeast1` Singapore, the same place as the server functions) → Enable.
4. **Build → Storage → Get started** (accept defaults).
4b. **Build → Realtime Database → Create database** (locked mode). Copy its
   URL into `VITE_FB_DATABASE_URL`.
5. **Upgrade to Blaze:** bottom-left gear / "Upgrade" → **Blaze (pay as you go)**
   and add a card. (Cloud Functions require Blaze.)
6. Get the **web config:** gear icon → **Project settings → General →** scroll to
   **Your apps →** click the **`</>` (Web)** icon → register an app (no hosting
   needed) → copy the `firebaseConfig` values into your `.env`
   (`VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`,
   `VITE_FB_APP_ID`, `VITE_FB_STORAGE_BUCKET`, `VITE_FB_MSG_SENDER_ID`).

## 2. LiveKit Cloud

1. https://cloud.livekit.io → sign up → create a project.
2. **Settings → Keys →** create an API key. Copy three things:
   - **Project URL** → `wss://...` → goes in `VITE_LIVEKIT_URL`
   - **API Key** and **API Secret** → used as Function secrets (step 5)

## 3. AI key (OpenAI, or Gemini: see README "Choosing the AI")

1. https://platform.openai.com → **API keys → Create new secret key**. Copy it
   (used as a Function secret in step 5). Make sure billing is enabled.

## 4. Frontend settings

Copy `.env.example` to `.env` and fill in every `VITE_*` value.

## 5. Backend secrets + deploy (needs the Firebase CLI)

On a computer with Node 20+ and this repo checked out:

```bash
npm install -g firebase-tools
firebase login                      # opens a browser
firebase use --add                  # pick the project you created in step 1

# Set the four server-side secrets (you'll be prompted to paste each value):
firebase functions:secrets:set LIVEKIT_API_KEY
firebase functions:secrets:set LIVEKIT_API_SECRET
firebase functions:secrets:set OPENAI_API_KEY
firebase functions:secrets:set TEACHER_PASSCODE      # any password you choose

# Deploy rules + functions:
cd functions && npm install && cd ..
firebase deploy --only firestore:rules,storage:rules,database,functions
```

`TEACHER_PASSCODE` is the password you'll type to open `/teacher`.

The website itself goes to the same Firebase project:

```bash
npm install && npm run build
firebase deploy --only hosting
```

## 6. Try it

1. Open `/teacher`, enter your passcode, **create a session** (e.g. `KR-MY-2026`)
   and set it **live**.
2. Open `/` in two browser windows. In one pick **🇰🇷 Korea**, in the other
   **🌐 Overseas**, same class code.
3. They auto-pair into a 1:1 room, cameras connect, and the AI tutor starts
   talking on its own.
