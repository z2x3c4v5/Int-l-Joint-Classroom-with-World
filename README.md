# Global Classroom

Self-hosted ZEP-style virtual classroom for international K-12 English exchange
sessions. Built on **Firebase + LiveKit Cloud** so 70 simultaneous students
with camera and microphone enabled stay under ~₩50,000/month.

## Three classroom modes

The teacher picks the mode when creating a session in `/teacher`.

### 🎓 Led class (default)
The teacher moves the whole class from step to step; nobody wanders off.
1. **Waiting room** – pupils arrive, check camera and mic, add their slides.
2. **Gather** – "Let everyone in" brings all of them in at once. They see the
   teacher large; their own camera and mic are off. The teacher can share a screen.
3. **1:1 Buddy Talk** (1:1 짝꿍 톡) – one button pairs Korea with overseas and
   puts every pair in its own private room straight away. Pupils present slides
   to their buddy (default) or talk with question cards. Whoever finishes early
   goes on to small talk. Partners don't repeat until they have to. The teacher
   can visit any room, add a minute, or re-match latecomers.

Presentations are always 1:1: there is no stage and no team mode. Only with
uneven numbers does a third pupil join a pair, so that nobody sits alone.
Pupils can send camera and mic only in their own room (enforced in the LiveKit
token). Slides are up to 10 pages, pictures or a PDF, each page moderated.

Every screen follows one rule: what the class looks at is biggest, faces are to
its right (below it on an upright phone), buttons are at the bottom.

**AI class assistant** (teacher only): "plan 40 minutes about dinosaurs" becomes
steps with buttons. It never acts alone; with the checkbox on, the plan moves
on by the clock and pupils left alone are matched. It is sent head counts and
room numbers, never names. "Basic plan" works without any AI key.

**Today's topic**: lessons have a fixed topic, so the teacher types it when
creating the class (Korean, English, or both). It is on the waiting-room screen,
the AI translates it and writes the 1:1 questions and small-talk cards once, and
it is the background for questions about slides. Without AI, plain questions
that fit any topic are used. General topics are still one tap away.

**The app hosts the 1:1.** It shows who met whom, picks who presents first
(whoever has started least often, then whoever has questions ready, then by lot)
and tells each speaker "Start your presentation!" on screen and by voice. This is
a free rule in `functions/src/show.ts`, not an AI call. Rooms of three work the
same way.

**Every 1:1 ends in small talk, by itself.** A quarter of the time is kept for
it, so that slow pairs get it too. After the last question the friends give each
other a sticker; when all have (or after 15 seconds) the first small-talk question
appears for the whole room at once. The question-card activity does the same.

**Small talk goes on until the next buddy.** When the time is up nobody is sent
back: pairs keep talking until the teacher presses "Meet the next buddy" or
"End and gather". Forgotten calls close after 15 minutes (`OVERTIME_MS`).

**First words, three times each** (`src/lib/drill.ts`, `Drill.tsx`): six phrases
in the waiting room ("Can I get your name, please?", "Can you see my poster?" …).
Hear it, say it; the next one opens after three. The mic only checks on the
device that there was a voice, not which words. Overseas pupils practise the
same phrases in Korean. The teacher sees how far everyone is.

**English screens** are for pupils who speak it well: names in Hangul are shown
in letters (`src/lib/romanize.ts`), and they are asked to speak slowly and help
a buddy who gets stuck. They practise their first words in Korean.

**World small talk** (`functions/src/world.ts`) is **on hold**: questions from the
weather and time in the two schools' cities. `WORLD_TALK` switches it back on.

**The pupils' own work is the lesson** (`functions/src/show.ts`): the AI reads
every deck once, right after the upload, and prepares what to say (pupils usually bring
one slide: 4-6 short sentences that lead through its parts), a short summary and key words for the listener, five questions about these
very slides, and two small-talk questions. When a talk ends the list of questions
comes up in English (with Korean), to pick from, hear and read out; the presenter
sees the chosen question and how an answer can begin.

**Who moves the pair on** (`whoEnds`, `mayEnd`, `graceMs`): talk, questions,
talk, questions, then small talk with the time that is left. Speakers end their
own talk; the next talk begins when the next speaker says so, after at least two
different questions; the last speaker ends the last question time. When the time
is up a step runs on for up to 30 seconds, taken from small talk, and then moves
on by itself, so no room gets stuck. The server checks all of this.

**The room leads itself** (`useQuiet.ts`, `Lead.tsx`): after 12 seconds of silence the
sentence to say lights up (and is read aloud on Korean screens), a question is
chosen, and small talk moves on by itself once everybody has answered.

**Small talk with help** (`functions/src/smalltalk.ts`): easy questions with
answers to tap. The sentence is read aloud on the pupil's own device (built-in
voice, free) and appears on the friend's screen, so a child with little English
can take part. **Quick phrases** ("Can you say that again, please?") work the same
way in every pair room. Ready-made sentences only: no typing, no AI, no cost.

**Waiting room**: pupils land here first and check their camera and mic, add
slides and practise their first words until the teacher presses start. No call is open
yet, so waiting uses no LiveKit minutes (only the teacher's own connection does).

**Presentations in Buddy Talk**, always 1:1: each pupil presents slides to the
buddy and answers questions from the list afterwards. As soon as
a pupil's slides pass the automatic safety check, the AI reads them and writes
the lines, the summary and five questions (`readMyDeck`); the teacher can change them but need not. After
the talk the listener chooses "I will ask my own question" or one from the list. Pairs then give each other stickers, and the
AI drafts feedback for everyone from the counts and the teacher's quick checks; the
teacher edits it and sends it to all at once. The AI gets slide pictures and counts, never names or voices.
Without slides or an AI key, basic questions and sentences are used. The rules
are in `functions/src/show.ts`, shared by server, app and demo.

**AI help for a stuck pair** (off by default; the teacher switches it on). *Hints*: after 20
seconds of silence, or at a tap, two example answers and a follow-up question
for the card they are on; 3 per activity. *Interpreter*
(built but switched off, `VOICE_ENABLED` in `functions/src/help.ts`): 20 seconds of live
speech translation both ways, as captions and voice; 2 per activity. Limits are
kept by the server (`functions/src/help.ts`). Voices go to the AI only during
those 20 seconds. The interpreter needs `AI_PROVIDER=openai`.

Works on phones and tablets, both ways up. Try it with no backend:
`npm run dev`, then `/preview/class`.

### 🗺 Free mode (4-room ZEP layout)
- Students walk a 2D map with arrow keys / WASD / touch joystick
- **Hallway proximity A/V**: outside the rooms, you see and hear people near
  you; as they walk away their video fades/blurs and their voice gets quieter,
  then they drop out entirely (tracks unsubscribed — no bandwidth, no leak)
- Four named rooms (Polite / Leading / Useful / Smart) act as Private Areas:
  step inside → camera + mic auto-connect to the rest of the room only
- Welcome board at the centre + a presentation board per room
- Students upload images **or paste Google Slides links** to any board; the
  whole room sees the new content within ~1 second
- Cloud Vision SafeSearch + teacher-panel moderation gate every upload
- Screen sharing inside a room (LiveKit screen-share track)

### 🤝 AI Match mode (1:1 auto-matching with an AI coach)
- Students enter, pick their country (🇰🇷 Korea / 🌐 Overseas) and a topic
- They land in a waiting room; a Firestore-triggered Cloud Function pairs the
  first Korean + first Overseas student, preferring matching topics
- Both students are auto-dropped into a private 1:1 LiveKit room
- An **AI facilitator** drops short coaching prompts into a
  side panel — "Hi Mary and Hiroshi, what's your favourite food?"
- Buttons: *New question* (ask the coach for a new topic), *Help me* (paste
  what you tried, get an easy sentence), 🔊 (speech synthesis read-aloud)
- *Find another partner* puts both students back into the queue

## Stack

| Layer | Tech | Notes |
|---|---|---|
| Frontend | Vite + React 19 + TypeScript + Tailwind v4 | DOM-based avatars |
| Realtime positions | Firebase Realtime Database | Throttled to 12 Hz |
| Realtime presentation objects + match queue + AI coach | Firestore `onSnapshot` | |
| Auth | Firebase Anonymous Auth | Nickname only |
| Storage | Firebase Storage | Auto-resize to 1280px JPEG |
| Media | LiveKit Cloud | Simulcast + Dynacast + Adaptive Stream |
| Token / pair / moderation | Firebase Functions v2 | |
| Matchmaking | Firestore `onDocumentCreated` trigger | Transaction-safe |
| AI | OpenAI or Gemini | `functions/src/ai.ts`; see "Choosing the AI" |
| Image moderation | Cloud Vision SafeSearch | |
| Hosting | Firebase Hosting | same project as the backend |

## Setup

```bash
# 1. Install
npm install
cd functions && npm install && cd ..

# 2. Create Firebase project (once, in the Firebase console)
#    - Enable Anonymous Authentication
#    - Create a Firestore database (production mode) in asia-southeast1
#    - Create a Realtime Database in asia-southeast1 (Singapore), next to the functions
#    - Enable Storage
#    - Upgrade to Blaze plan (free tier still applies)
#    - Enable Cloud Vision API in Google Cloud Console

# 3. Create a LiveKit Cloud project at https://cloud.livekit.io
#    Copy the WS URL, API Key, and API Secret.

# 4. Configure environment
cp .env.example .env
# fill in Firebase web config + LiveKit URL + teacher passcode

# 5. Set Function secrets
firebase use <your-project-id>
firebase functions:secrets:set LIVEKIT_API_KEY
firebase functions:secrets:set LIVEKIT_API_SECRET
firebase functions:secrets:set TEACHER_PASSCODE
firebase functions:secrets:set OPENAI_API_KEY

# 6. Deploy rules + functions
firebase deploy --only firestore:rules,storage:rules,database,functions

# 7. Run locally
npm run dev      # http://localhost:5174

# 8. Production deploy
npm run build && firebase deploy --only hosting
```

## URLs

* `/` — student entry (class code + nickname → classroom or waiting room)
* `/teacher` — moderation panel + session management (passcode gate)
* `/preview/class` — led-class demo with pretend students (no Firebase required)
* `/preview` — static demo of the 4-room layout (no Firebase required)

## Choosing the AI

Set these in `functions/.env` (see `functions/.env.example`) and redeploy:

* `AI_PROVIDER=openai` (default, `gpt-6-luna`) or `gemini` (`gemini-3.5-flash-lite`)
* `AI_MODEL=` to use another model when a provider retires one

The `OPENAI_API_KEY` secret holds the key of whichever company you chose.

## Language

Korean IP → Korean, elsewhere → English, on any host. The `country` function
looks the address up in a bundled table (IPFire Location database, CC BY-SA 4.0)
and stores nothing. No answer → device time zone. The 한|EN button always wins.

## Capacity / cost (Korea + 3 overseas schools, 70 students, cams on)

* LiveKit Cloud: **Build is free** (5,000 participant-minutes/month, hard cap);
  **Ship is US$50/month** (150,000 minutes). 70 students × 60 min ≈ 4,300
  minutes per lesson. Check livekit.com/pricing before relying on this.
* Firebase free tier covers Auth + RTDB + Firestore + Storage + 2M Function
  invocations
* Vision SafeSearch: 1,000 calls/month free
* AI: a fraction of a cent per request with the default small models

## Light and steady

Measured with a tablet-like CPU (4x slower) on a 1.6 Mbps, 150 ms line, local servers:

| | before | now |
|---|---|---|
| Downloaded until the entry form shows | 239 KB | 91 KB |
| Time until the entry form shows | 2.1 s | 1.1 s |
| Teacher's "start" → both faces moving | 3.1 s | 2.2 s |
| 1:1 call, sending / receiving | 644 / 529 kbps | 465 / 347 kbps |

* The entry form does not need Firebase; that, the classroom and the font are
  fetched behind it. Do not import `lib/firebase`, `lib/door` or `lib/storage`
  from `App.tsx` or `NicknameEntry.tsx` other than with `import()`.
* Faces are 360p at 15 fps. Weak line for 12 s → sound only, by itself, with a
  button to bring the faces back. Dropped line → rejoins by itself.
* The slides of a room are loaded before they are needed.
* The functions run in Singapore (`REGION`, `VITE_FB_REGION`). While a teacher
  has the class open, the page keeps the functions awake. For no cold starts at
  all set `minInstances: 1` on them (small monthly cost).
* A pupil receives only their own slides and those of the people they listen to.
* Tried with 60 pupils (30 + 30) against the local emulators, 2 real browsers and
  58 scripted ones: 30 pairs were made and reached everyone in 0.2 s. Not tried:
  60 live video calls at once.
* The font holds only the letters used: `scripts/font.py`.

## Security notes

* LiveKit tokens are minted server-side and scoped to a `{sessionCode}__{paId}`
  room. Two regexes (session, room) are validated before each issue.
* Firestore rules force `status: 'pending'` on every client image/slides
  write; only the SafeSearch Function and the teacher panel (via Admin SDK)
  set `approved`/`rejected`.
* Queue entries can only be written by the user themselves; the matchmaker
  Function is the only writer that flips `waiting → paired`.
* All teacher Callables (`createSession`, `setSessionActive`, `moderateObject`)
  validate `TEACHER_PASSCODE` server-side; the frontend gate is UX only.
* Storage path uploads cap at 8 MB image/* and require the parent session to
  be active.

## Known limitations / future work

* PowerPoint files: convert to PDF or paste a Google Slides embed link.
* No persistent transcripts of pair rooms.
* The AI coach speaks but doesn't listen — turn-taking is between the two
  human students. Voice-listening (Whisper) is a future extension.
* Mobile Safari requires a user gesture before camera/mic. The Join /
  Find-partner buttons satisfy this.
