# Security Review: sadak

## Scope

Whole repository (Standard single-pass audit) at git revision 4bbdf7e9e5e9cff1ff14828ea9a3b2a12121eff7; all non-excluded product source reviewed via one baseline auditor and seven packet investigators.

- Scan mode: repository
- Target kind: git\_revision
- Target ID: target\_sha256\_41830f87c522bb964f31827011855979cdffbb5fed7348eee7874bb77c8b78b0
- Revision: 4bbdf7e9e5e9cff1ff14828ea9a3b2a12121eff7
- Included paths: .
- Excluded paths: none

Limitations and exclusions:
- Excluded game\_engine/\*\* (binary or unreadable files): Excluded from review
- Excluded game\_engine/\*\* (minified or single very long line): Excluded from review
- Excluded game\_engine/\*\* (test files): Excluded from review
- Excluded game\_engine/\*\* (documentation and data files): Excluded from review
- Excluded AGENTS.md, LICENSE, README.md, docs/\*.md: Excluded from review
- Excluded game\_engine/package-lock.json: Excluded from review
- Excluded \*.css, .gitignore, .dockerignore: Excluded from review
- Excluded docs/assets/dialogue-lesson-header.png: Excluded from review

### Scan Summary

| Field | Value |
| --- | --- |
| Scan outcome | completed |
| Reportable findings | 12 |
| Severity mix | high: 2, medium: 3, low: 7 |
| Confidence mix | high: 7, medium: 5 |
| Validation mode | static\_source\_trace |

Canonical artifacts: `scan-manifest.json` and `findings.json`. This report is a deterministic projection of those files.

## Threat Model

SADAK is a voice-first browser language-learning game (Next.js in game\_engine/) plus a Python LiveKit NPC voice worker (agent.py), with an embedded demo 'Roznamcha' health day-book (game\_engine/roznamcha/) and a standalone WebSocket voice relay (game\_engine/roznamcha/server/relay.mjs): README.md:20-24, docs/VOICE\_AGENT.md:3-5, game\_engine/roznamcha/CONTRACT.md:11-12. Players authenticate with Supabase Auth (Google OAuth in production; Google plus a dev-only email+password form under NODE\_ENV development) and progress/content is stored in Supabase Postgres with row-level security: game\_engine/components/auth/LoginForm.tsx:10,56-88, game\_engine/README.md:173-182, game\_engine/supabase/migrations/001\_worlds\_and\_progress.sql:26-53. Sensitive AI operations (Sarvam STT/LLM/TTS, LiveKit token minting) run server-side only; the browser receives a short-lived room-scoped LiveKit JWT and never the Sarvam key: game\_engine/lib/sarvam.ts:18-22, game\_engine/app/api/voice/token/route.ts:107-121, game\_engine/README.md:217-219. Normal production deployment: the Next.js game on Vercel (root dir game\_engine) and agent.py as a LiveKit Cloud agent container; both share one LiveKit project and a Sarvam key: docs/DEPLOY.md:3-8,14-21, Dockerfile:1-86, game\_engine/vercel.json:1-6. Development runs three coordinated processes (token\_server.py bound to (unverified), agent.py dev, and the game) via scripts/dev.sh:1-25; the Roznamcha relay listens on ws://localhost:8787 (game\_engine/roznamcha/server/relay.mjs:429-430, game\_engine/roznamcha/CONTRACT.md:38-42, token\_server.py:39).

### Assets

- Authenticated player identity and session (Supabase user id, cookies) driving all per-user progress: game\_engine/lib/supabase/middleware.ts:40-60, game\_engine/app/api/progress/route.ts:43-56.
- Per-user game progress rows (comfort, cash, xp, completed task ids) in public.district\_progress, owner-scoped by RLS: game\_engine/supabase/migrations/001\_worlds\_and\_progress.sql:11-21,35-52.
- Global leaderboard view exposing user\_id and a derived display name/email-prefix to authenticated users: game\_engine/supabase/migrations/011\_leaderboard\_all\_users.sql:31-53.
- District content (personas, themes, tasks, task\_pack) in public.districts, world-readable to authenticated users: game\_engine/supabase/migrations/001\_worlds\_and\_progress.sql:4-9,29-33.
- Sarvam AI credentials (SARVAM\_API\_KEY) authorizing paid STT/LLM/TTS usage: game\_engine/lib/sarvam.ts:18-22, agent.py:163-165, game\_engine/roznamcha/server/relay.mjs:91-97.
- LiveKit credentials (LIVEKIT\_API\_KEY/SECRET) used to mint room-scoped access tokens: game\_engine/app/api/voice/token/route.ts:35-48,107-119, token\_server.py:18-33.
- Supabase elevated secret key (SUPABASE\_SECRET\_KEY) for Storage writes from local scripts: game\_engine/lib/supabase/env.ts:29-37, game\_engine/lib/supabase/admin.ts:5-9.
- Roznamcha household and visit records (member names, ages, clinical-ish notes such as hypertension/pregnancy) persisted to a JSON file: game\_engine/roznamcha/lib/store/store.ts:1-11,100-133, game\_engine/roznamcha/CONTRACT.md:11-22.
- TTS audio cache objects and their bucket (public-read) in Supabase Storage: game\_engine/supabase/migrations/008\_tts\_storage\_bucket.sql:1-15, game\_engine/lib/tts/cache.ts:26-39.
- Analytics event stream (PostHog) carrying identities and gameplay/errand outcomes: game\_engine/components/PostHogInit.tsx:5-23, game\_engine/app/api/errand/route.ts:209-227.

### Trust Boundaries

- Anonymous browser visitor -\> Next.js edge middleware (game\_engine/middleware.ts:4-13): all non-static paths; control is Supabase session check in updateSession; unauthenticated non-public paths get 401 (API) or redirect to /login, public allowlist is /login, /auth/\*, /privacy, /terms: game\_engine/lib/supabase/middleware.ts:8-16,40-60.
- Authenticated browser -\> REST API routes: arbitrary JSON bodies for districtId/npcId/playerText/history/clues/transcript plus query params; control is Supabase getUser plus server-side lookup of district/NPC/task from the DB (client cannot supply the bible); entries game\_engine/app/api/talk/route.ts:53-69, game\_engine/app/api/progress/route.ts:70-94, game\_engine/app/api/task-talk/route.ts:75-94.
- Player browser -\> /api/voice/token (game\_engine/app/api/voice/token/route.ts:34-121): body {districtId,npcId,clues}; control is per-user clue-gate check on npc.requiresClues (403 when under); on success mints a 20-minute LiveKit JWT carrying the full NPC brief in participant metadata with roomJoin/canPublish/canSubscribe/canPublishData grants: game\_engine/app/api/voice/token/route.ts:67-119.
- Player browser -\> LiveKit room metadata -\> agent.py (agent.py:225-235,89-115): participant metadata JSON is parsed with json.loads and trusted for instructions/greeting/language/speaker/grader; the brief is created only by the token route, so the boundary expects the token to be the sole minter, but agent.py itself does not verify the token/minters.
- Browser -\> roznamcha voice relay WebSocket ws://localhost:8787 (game\_engine/roznamcha/server/relay.mjs:429-540): unauthenticated peer sends start/audio/stop/say/shutup JSON; relay holds SARVAM\_API\_KEY and proxies plaintext audio to wss://api.sarvam.ai with the Api-Subscription-Key header: game\_engine/roznamcha/server/relay.mjs:146-161,293-308,91-97.
- Browser -\> Roznamcha Next routes /api/roz/\* (game\_engine/app/api/roz/\*): bodies and query params (ref, householdId, workerId, utterance); control is only the middleware session gate (no per-record ownership); store operations read/write a single process-global JSON DB: game\_engine/app/api/roz/record/route.ts:6-18, game\_engine/app/api/roz/household/route.ts:6-20, game\_engine/app/api/roz/visit/route.ts:16-31, game\_engine/roznamcha/lib/store/store.ts:86-93.
- Server -\> Sarvam AI api.sarvam.ai (outbound): controls are server-only key() reads and fixed endpoints; no egress allowlist; chat/TTS/STT payloads include player transcripts and model prompts: game\_engine/lib/sarvam.ts:14-22,86-100,147-163,250-254.
- Server -\> Supabase Postgres/Storage (outbound with publishable key for RLS-scoped reads, secret key only in local scripts): game\_engine/lib/supabase/server.ts:5-28, game\_engine/lib/supabase/admin.ts:5-9, game\_engine/scripts/warm-tts-cache.ts:31-64.
- Browser -\> PostHog via /ingest rewrite proxy (game\_engine/next.config.mjs:7-24): analytics is intentionally excluded from the auth matcher: game\_engine/middleware.ts:9-12.
- Operator shell -\> deploy scripts: scripts/deploy-livekit.sh passes .env as --secrets-file to lk agent deploy, scripts/deploy-vercel.sh runs vercel --prod: scripts/deploy-livekit.sh:8-18, scripts/deploy-vercel.sh:8-12.

### Attacker Capabilities

- A signed-out internet user can reach only /login, /auth/\*, /privacy, /terms and asset/\_next/ingest paths; everything else is redirected or 401'd: game\_engine/lib/supabase/middleware.ts:8-16,52-60.
- An authenticated but low-privilege player controls all request bodies to the game APIs and the LiveKit token request, and can forge the client-supplied clues/history/transcript/memory arrays; server re-validates district/npc/task identity but trusts clue counts and conversation history: game\_engine/app/api/talk/route.ts:71-95, game\_engine/lib/useLiveVoice.ts:51-74,156-163.
- Any authenticated user can read all Roznamcha households/visits by guessing/replaying id or ref because the store is global and unauthorised at the record level: game\_engine/app/api/roz/record/route.ts:6-18, game\_engine/app/api/roz/household/route.ts:6-20, game\_engine/roznamcha/lib/store/store.ts,302-307.
- A local/network peer able to reach ws://localhost:8787 can drive the relay to spend the shared SARVAM\_API\_KEY (start/audio/say) without presenting any credential of its own: game\_engine/roznamcha/server/relay.mjs:432-540.
- Anyone who obtains the publishable Supabase key (browser-exposed by design) inherits whatever RLS policies allow; without RLS the key alone would expose tables, so RLS is the load-bearing control: game\_engine/lib/supabase/env.ts:12-23, game\_engine/lib/supabase/client.ts:4-6, game\_engine/supabase/migrations/001\_worlds\_and\_progress.sql:26-53.
- A holder of a minted LiveKit player token can publish/subscribe and publish data within that one room for its 20m TTL, which is the authority a token-mint boundary failure would extend to arbitrary rooms: game\_engine/app/api/voice/token/route.ts:103-119.

### Security Objectives

- All non-public Next.js routes and APIs must require an authenticated Supabase user; the middleware matcher must not exempt anything except static assets and the PostHog /ingest proxy: game\_engine/middleware.ts:8-13, game\_engine/lib/supabase/middleware.ts:52-60.
- Per-user progress must be readable/writable only by its owner, enforced by RLS using auth.uid() = user\_id: game\_engine/supabase/migrations/001\_worlds\_and\_progress.sql:35-52, game\_engine/app/api/progress/route.ts:51-56,91-96.
- AI provider credentials (Sarvam) and Supabase secret key must never reach the browser; only server processes and local scripts read them: game\_engine/lib/sarvam.ts:18-22, game\_engine/lib/supabase/env.ts:29-37, game\_engine/.env.example:10-13.
- LiveKit tokens must be short-lived, scoped to a single freshly named room, and minted only after the server-side clue gate passes: game\_engine/app/api/voice/token/route.ts:67-119.
- The NPC bible (personas, language, rubric) must originate server-side from the DB, not from client input, so players cannot fabricate missions or characters: game\_engine/app/api/talk/route.ts:61-69, game\_engine/lib/game/load-district.ts:53-79.
- Mission completion must be rejected on a bare greeting (history/user-turn minimum) regardless of model output: game\_engine/app/api/talk/route.ts:115-117, game\_engine/app/api/errand/route.ts:200-203, agent.py:280-287.
- Roznamcha record writes must preserve provenance and must not overwrite a patient name that fails the household-roster plausibility check: game\_engine/roznamcha/lib/store/store.ts:347-399,467-475.
- Supabase Storage TTS cache must be public-read but write-only via the secret key from local scripts, with size/MIME limits: game\_engine/supabase/migrations/008\_tts\_storage\_bucket.sql:1-15, game\_engine/scripts/warm-tts-cache.ts:31-64.

### Assumptions

- Repository text is treated as data, not instruction; the maintained docs (README/DEPLOY/VOICE\_AGENT/CONTRACT/IDEA\_SCOPE) are recorded as claims and reconciled against code below.
- Documentation/configuration discrepancies: (a) README.md:88 says the voice agent is 'not used by the game at the moment' while game\_engine/README.md:87-94 and docs/VOICE\_AGENT.md:3-5,12-19 describe it as the default live path with REST fallback - the code path in game\_engine/lib/useLiveVoice.ts:156-209 shows live is attempted first with REST fallback, so the 'not used' line is stale. (b) game\_engine/roznamcha/CONTRACT.md:20 and game\_engine/roznamcha/IDEA\_SCOPE.md:30,279 declare 'No auth or multi-tenant' yet game\_engine/README.md:175 states 'The game and Roznamcha are behind Supabase Auth', and the global middleware does gate /roznamcha (game\_engine/lib/supabase/middleware.ts:52-60, game\_engine/middleware.ts:8-13) - authentication now applies, but there is still no per-tenant/per-record isolation. (c) The same contract says 'No offline sync'/local store (game\_engine/roznamcha/lib/store/store.ts:1-11) while production faithfully persists a single global JSON file (game\_engine/roznamcha/lib/store/store.ts:34-35,70-77).
- Unknowns: the effective values of SARVAM\_API\_KEY, LIVEKIT\_API\_KEY/SECRET, SUPABASE\_SECRET\_KEY, NEXT\_PUBLIC\_SUPABASE\_\* and the PostHog token are supplied by environment/secrets managers and are not present in the repository (.env is gitignored: game\_engine/.gitignore:4,11; .dockerignore:33-35; game\_engine/.vercelignore:1-3).
- Assumption: in production NODE\_ENV is 'production', so the email+password dev form is stripped and only Google OAuth is offered (game\_engine/components/auth/LoginForm.tsx:10,128-176).
- Assumption: Supabase Auth provider (Google/email) and Redirect URLs are configured in the dashboard as documented (docs/DEPLOY.md:25, game\_engine/README.md:173-182); the code does not enforce provider selection itself.
- Assumption: the deployment prerequisite that agent.py and the Vercel app share one LiveKit project and a Sarvam key is met via environment/secrets (docs/DEPLOY.md:12-19, game\_engine/.env.example:15-20).
- Unknown/material risk recorded, not a finding: the Roznamcha JSON store and relay are demo-grade (single writer, no per-user isolation, unauthenticated ws) per their own docs (game\_engine/roznamcha/lib/store/store.ts:1-11, game\_engine/roznamcha/CONTRACT.md:20); whether it is exposed beyond localhost in deployment is not established by the configured code (relay binds PORT 8787 with no host restriction: game\_engine/roznamcha/server/relay.mjs:429-430).
- Unknown/material risk recorded, not a finding: agent.py trusts participant metadata without independently verifying the token minter (agent.py:89-115,230-235); the security of that brief therefore rests entirely on the token route's gate.

## Findings

This report omits details for 2 informational findings. See `findings.json` or export the findings as SARIF or CSV.

| Finding | Severity | Confidence | Detailed write-up |
| --- | --- | --- | --- |
| [Missing per-record authorization lets any authenticated user create, overwrite, and file other households' visits](#finding-1) | high | high | inline below |
| [Missing per-record authorization lets any authenticated user read all Roznamcha households and health visits](#finding-2) | high | high | inline below |
| [No rate limiting on authentication and AI endpoints](#finding-3) | medium | medium | inline below |
| [Unauthenticated Roznamcha voice relay lets any peer spend the shared Sarvam API key](#finding-4) | medium | medium | inline below |
| [Worker image build context can capture nested environment files with production secrets](#finding-5) | medium | medium | inline below |
| [Caller-supplied workerId lets any authenticated user forge record attribution](#finding-6) | low | high | inline below |
| [Open redirect in auth callback/confirm via unvalidated next parameter](#finding-7) | low | medium | inline below |
| [Relay logs 'localhost' but binds the port on all interfaces](#finding-8) | low | medium | inline below |
| [Application-wide security headers are not configured](#finding-9) | low | high | inline below |
| [Patient-name roster plausibility check only guards overwrites and uses weak substring matching](#finding-10) | low | high | inline below |
| [Mission completion turn minimum defeated by forged history/transcript](#finding-11) | low | high | inline below |
| [NPC clue gate trusts client-supplied clue count, unlocking gated NPCs and voice rooms](#finding-12) | low | high | inline below |

### Confidence Scale

| Label | Meaning |
| --- | --- |
| high | Direct evidence supports the finding with no material unresolved blocker. |
| medium | Evidence supports a plausible issue, but material runtime or reachability proof remains. |
| low | Evidence is incomplete and the item is retained only for explicit follow-up. |

<a id="finding-1"></a>

### [1] Missing per-record authorization lets any authenticated user create, overwrite, and file other households' visits

| Field | Value |
| --- | --- |
| Severity | high |
| Confidence | high |
| Confidence rationale | The write routes and store mutation functions are read directly; none of them consults the authenticated user or a record owner. |
| Category | broken-access-control |
| CWE | CWE-639 |
| Affected lines | game\_engine/app/api/roz/visit/route.ts:8, game\_engine/app/api/roz/extract/route.ts:18, game\_engine/app/api/roz/file/route.ts:10, game\_engine/roznamcha/lib/store/store.ts:266, game\_engine/roznamcha/lib/store/store.ts:328, game\_engine/roznamcha/lib/store/store.ts:482 |

#### Summary

The /api/roz/visit, /api/roz/extract, and /api/roz/file routes accept caller-supplied householdId/ref and mutate the global store with no ownership check. Any authenticated user can open visits against any household, apply extraction turns that overwrite fields, and file (finalize) another user's record.

#### Root Cause

The write routes and store mutations never verify that the authenticated user owns the target household/visit.

**visit POST creates against caller householdId** — `game_engine/app/api/roz/visit/route.ts:16-33`

householdId and workerId come straight from the body; no ownership check before creating a visit against that household.

```
const householdId = body.householdId;
  if (!householdId) {
    return NextResponse.json({ error: "householdId is required" }, { status: 400 });
  }
  if (!getHousehold(householdId)) {
    return NextResponse.json(
      { error: `unknown household: ${householdId}` },
      { status: 404 }
    );
  }
  const record = createVisit(
    householdId,
    body.workerId ?? "asha-demo",
    body.language ?? "hi-IN"
  );
```

**extract POST mutates caller ref** — `game_engine/app/api/roz/extract/route.ts:34-77`

The caller-supplied ref selects any visit; applyExtraction then overwrites its fields with no ownership check.

```
const record = getVisit(ref);
  if (!record) {
    return NextResponse.json({ error: `unknown ref: ${ref}` }, { status: 404 });
  }
...
  const updated = applyExtraction(ref, extraction, utterance, body.turnId);
  return NextResponse.json({ record: updated, extraction });
```

**file POST finalizes caller ref** — `game_engine/app/api/roz/file/route.ts:18-31`

fileVisit marks the caller-selected record as filed and updates the household's lastVisitAt, with no ownership check.

```
const { ref } = body ?? ({} as Body);
  if (!ref || typeof ref !== "string") {
    return NextResponse.json({ error: "ref is required" }, { status: 400 });
  }
  let result;
  try {
    result = fileVisit(ref);
```

**store mutations are global** — `game_engine/roznamcha/lib/store/store.ts:266-296`

Mutations write to the single global db and persist to disk; there is no owner field to check.

```
export function createVisit(
  householdId: string,
  workerId: string,
  language: LangCode
): VisitRecord {
  const d = db();
  const household = d.households[householdId];
  if (!household) {
    throw new Error(`Unknown household: ${householdId}`);
  }
  const ref = nextVisitRef();
  ...
  d.visits[ref] = record;
  household.visitRefs.unshift(ref);
  persist();
  return record;
}
```

#### Validation

The write routes and store mutation functions are read directly; none of them consults the authenticated user or a record owner. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/api/roz/visit/route.ts:8, game\_engine/app/api/roz/extract/route.ts:18, game\_engine/app/api/roz/file/route.ts:10, game\_engine/roznamcha/lib/store/store.ts:266, game\_engine/roznamcha/lib/store/store.ts:328, game\_engine/roznamcha/lib/store/store.ts:482, but no expanded source-to-sink narrative was recorded.

#### Reachability

Session-only middleware passes any authenticated user; the write routes then mutate the global store keyed by caller-supplied ids with no ownership check.

- **Attacker:** any authenticated low-privilege player

- **Entry point:** POST /api/roz/visit, /api/roz/extract, /api/roz/file

- **Outcome:** create/overwrite/file arbitrary households' visits

#### Severity

**High** — An authenticated low-privilege player can modify and finalize health records belonging to other households, corrupting record integrity and provenance. This is meaningful cross-user action on sensitive data.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Enforce record ownership on every write route: resolve the target household/visit, compare its owner to the authenticated Supabase user, and reject on mismatch. Add a user\_id/worker\_id ownership field and persist it at creation.

<a id="finding-2"></a>

### [2] Missing per-record authorization lets any authenticated user read all Roznamcha households and health visits

| Field | Value |
| --- | --- |
| Severity | high |
| Confidence | high |
| Confidence rationale | The route handlers and store functions are read directly; there is no getUser/ownership check anywhere on the path, and ids are sequential and predictable. |
| Category | broken-access-control |
| CWE | CWE-639 |
| Affected lines | game\_engine/app/api/roz/household/route.ts:6, game\_engine/app/api/roz/record/route.ts:6, game\_engine/roznamcha/lib/store/store.ts:251, game\_engine/roznamcha/lib/store/store.ts:298, game\_engine/app/api/roz/visit/route.ts:8, game\_engine/app/api/roz/extract/route.ts:18, game\_engine/app/api/roz/file/route.ts:10 |

#### Summary

The /api/roz/household and /api/roz/record routes resolve records from a single process-global JSON store keyed only by caller-supplied id/ref, with no ownership or tenant check. Any authenticated user can enumerate predictable ids (HH-1001.., RZ-1001..) and read every household's members and every visit's health fields.

#### Root Cause

The Roznamcha store has no per-record ownership model and the API routes perform no authorization beyond the session-only middleware gate.

**household GET resolves by caller id** — `game_engine/app/api/roz/household/route.ts:6-20`

The only input is the id query param; there is no check that the authenticated user owns the household. It returns the household (members with names/ages/notes) plus all its visits.

```
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id query param is required" }, { status: 400 });
  }
  const household = getHousehold(id);
  if (!household) {
    return NextResponse.json({ error: `unknown household: ${id}` }, { status: 404 });
  }
  const visits = listVisits(id);
  return NextResponse.json({ household, visits });
}
```

**record GET resolves by caller ref** — `game_engine/app/api/roz/record/route.ts:6-18`

Any authenticated user can read any visit record by its ref; no ownership check.

```
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const ref = searchParams.get("ref");
  if (!ref) {
    return NextResponse.json({ error: "ref query param is required" }, { status: 400 });
  }
  const record = getVisit(ref);
  if (!record) {
    return NextResponse.json({ error: `unknown ref: ${ref}` }, { status: 404 });
  }
  return NextResponse.json({ record });
}
```

**global store lookup** — `game_engine/roznamcha/lib/store/store.ts:251-264`

The store is a single process-global map keyed only by id; there is no user\_id or tenant dimension.

```
export function getHousehold(id: string): Household | null {
  return db().households[id] ?? null;
}
...
export function listHouseholds(): Household[] {
  return Object.values(db().households);
}
```

#### Validation

The route handlers and store functions are read directly; there is no getUser/ownership check anywhere on the path, and ids are sequential and predictable. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/api/roz/household/route.ts:6, game\_engine/app/api/roz/record/route.ts:6, game\_engine/roznamcha/lib/store/store.ts:251, game\_engine/roznamcha/lib/store/store.ts:298, game\_engine/app/api/roz/visit/route.ts:8, game\_engine/app/api/roz/extract/route.ts:18, game\_engine/app/api/roz/file/route.ts:10, but no expanded source-to-sink narrative was recorded.

#### Reachability

Session-only middleware passes any authenticated user; the route then resolves the caller-supplied id/ref against the global store with no ownership check.

- **Attacker:** any authenticated low-privilege player

- **Entry point:** GET /api/roz/household?id=... and GET /api/roz/record?ref=...

- **Outcome:** read all households' members and all visits' health fields

#### Severity

**High** — An authenticated low-privilege player (a lower-trust actor) crosses the record-level confidentiality boundary and reads sensitive health data (names, villages, ages, BP, weight, pregnancy months, medicines, notes) for all households. The store is a single global JSON file with no per-user ownership field, so the boundary is entirely absent.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Add a per-record ownership model (e.g. a user\_id/worker\_id column on households and visits) and enforce it in every /api/roz/\* handler by comparing the authenticated Supabase user to the record owner, or move the store behind Supabase RLS. At minimum, reject access when the record's owner does not match the session user.

<a id="finding-3"></a>

### [3] No rate limiting on authentication and AI endpoints

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | The absence of any rate-limiting code is verifiable, but no runtime reproduction or deployment-level (e.g. Vercel WAF) throttling is established. |
| Category | resource-exhaustion |
| CWE | CWE-770, CWE-799 |
| Affected lines | game\_engine/app/auth/callback/route.ts:4, game\_engine/app/api/talk/route.ts:53, game\_engine/app/api/voice/token/route.ts:34, game\_engine/app/api/stt/route.ts:17 |

#### Summary

No rate limiting exists anywhere in the application. The OAuth callback/confirm endpoints and the Sarvam-backed AI endpoints (/api/talk, /api/stt, /api/speak, /api/voice/token, /api/errand, /api/task-talk, /api/recall, /api/roz/extract) accept unbounded requests, allowing an authenticated player to drive repeated expensive Sarvam API calls (cost amplification) and enabling brute-force/credential-stuffing on the dev email+password form and OAuth initiation.

#### Root Cause

No rate-limiting middleware, library, or per-route throttle is present in the codebase.

**Unthrottled AI endpoint** — `game_engine/app/api/talk/route.ts:53-59`

The handler proceeds directly to a Sarvam chat call with no per-user or per-IP rate limit.

```
export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }
```

**Unthrottled token mint** — `game_engine/app/api/voice/token/route.ts:34-48`

The token-minting endpoint has no rate limit; an authenticated user can mint unlimited 20-minute LiveKit tokens.

```
export async function POST(req: Request) {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          "Live voice is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET.",
        unavailable: true,
      },
      { status: 503 }
    );
  }
```

#### Validation

The absence of any rate-limiting code is verifiable, but no runtime reproduction or deployment-level (e.g. Vercel WAF) throttling is established. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/auth/callback/route.ts:4, game\_engine/app/api/talk/route.ts:53, game\_engine/app/api/voice/token/route.ts:34, game\_engine/app/api/stt/route.ts:17, but no expanded source-to-sink narrative was recorded.

#### Reachability

The middleware only checks the Supabase session; it performs no rate limiting.

- **Attacker:** authenticated low-privilege player

- **Entry point:** /api/talk, /api/stt, /api/speak, /api/voice/token, /api/errand, /api/task-talk, /api/recall, /api/roz/extract

- **Outcome:** cost amplification and resource exhaustion of the shared Sarvam/LiveKit services

#### Severity

**Medium** — An authenticated low-privilege player can repeatedly invoke Sarvam-backed AI endpoints and the LiveKit token mint with no throttle, causing meaningful cost amplification and resource exhaustion of shared paid services. The impact is bounded to cost/availability rather than data or account compromise, and deployment-level throttling (e.g. a WAF) is not established.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Add per-user (and per-IP for signed-out auth endpoints) rate limiting, e.g. via an edge middleware counter, Upstash/Redis, or a WAF rule, on all Sarvam-backed and token-minting routes and on /auth/callback, /auth/confirm, and the dev password form.

<a id="finding-4"></a>

### [4] Unauthenticated Roznamcha voice relay lets any peer spend the shared Sarvam API key

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | Source clearly shows no authentication in the connection/message path and the key-bearing outbound sockets. Whether the port is reachable outside localhost in a real deployment is not established by the configured code. |
| Category | access-control |
| CWE | CWE-306 |
| Affected lines | game\_engine/roznamcha/server/relay.mjs:429, game\_engine/roznamcha/server/relay.mjs:432, game\_engine/roznamcha/server/relay.mjs:451, game\_engine/roznamcha/server/relay.mjs:159, game\_engine/roznamcha/server/relay.mjs:306 |

#### Summary

The standalone WebSocket relay implements the CONTRACT.md wire protocol (start/audio/stop/say/shutup) and holds the shared SARVAM\_API\_KEY, but the server performs no authentication of the connecting peer. Any party able to open a TCP connection to the relay port can drive 'start'/'audio'/'say' and cause the relay to open outbound wss://api.sarvam.ai STT and TTS sockets bearing the Api-Subscription-Key header, consuming the paid shared credential and proxying attacker audio for transcription and attacker text for synthesis.

#### Root Cause

The relay treats the WebSocket handshake and every subsequent frame as trusted, so the boundary that separates an anonymous network peer from the shared Sarvam credential is absent.

**Relay server binds the port with no host restriction and no handshake auth** — `game_engine/roznamcha/server/relay.mjs:429-433`

new WebSocketServer({ port }) binds all interfaces (no host), and the connection handler immediately trusts the peer; there is no token, origin allowlist, or credential check.

```
const wss = new WebSocketServer({ port: PORT });
...
wss.on("connection", (browserWs) => {
  console.log("[relay] browser connected");
```

**Peer messages drive STT/TTS directly** — `game_engine/roznamcha/server/relay.mjs:451-452`

start/audio/stop/say/shutup are handled with no authorization step; 'start' opens an outbound Sarvam STT socket, 'say' opens an outbound Sarvam TTS socket.

```
    switch (msg.t) {
      case "start": {
```

**Outbound STT socket carries the shared key** — `game_engine/roznamcha/server/relay.mjs:159-161`

The relay attaches the shared Sarvam key; any peer that reaches the relay spends it.

```
  const sock = new WebSocket(url, {
    headers: { "Api-Subscription-Key": API_KEY },
  });
```

**Outbound TTS socket carries the shared key** — `game_engine/roznamcha/server/relay.mjs:306-308`

Attacker-supplied text in a 'say' message is synthesized with the shared key.

```
  const sock = new WebSocket(url, {
    headers: { "Api-Subscription-Key": API_KEY },
  });
```

**'say' requires only text/speaker/language, not a caller identity** — `game_engine/roznamcha/server/relay.mjs:510-524`

Validation checks only field presence; it never establishes which principal the caller is.

```
      case "say": {
        if (!msg.text || !msg.speaker || !msg.language) {
          safeSend(browserWs, {
            t: "error",
            message: "say requires text, speaker, language",
          });
          break;
        }
        openTtsSocket(browserWs, state, {
          text: msg.text,
          speaker: msg.speaker,
          language: msg.language,
          moment: msg.moment,
        });
```

**The browser client opens the socket with no credential** — `game_engine/roznamcha/lib/voice/useVoiceTurn.ts:119`

No token, cookie or subprotocol is presented, and RoznamchaApp defaults the URL to ws://localhost:8787 (game\_engine/roznamcha/components/RoznamchaApp.tsx:19); the protocol therefore has no place for a caller identity.

```
ws = new WebSocket(optsRef.current.relayUrl);
```

**Default relay URL is localhost but configurable to any host** — `game_engine/roznamcha/components/RoznamchaApp.tsx:19`

The same unauthenticated protocol is used whether the relay runs beside the browser or on a shared host set via NEXT\_PUBLIC\_RELAY\_URL.

```
const RELAY = process.env.NEXT_PUBLIC_RELAY_URL ?? "ws://localhost:8787";
```

#### Validation

Source clearly shows no authentication in the connection/message path and the key-bearing outbound sockets. Whether the port is reachable outside localhost in a real deployment is not established by the configured code. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/roznamcha/server/relay.mjs:429, game\_engine/roznamcha/server/relay.mjs:432, game\_engine/roznamcha/server/relay.mjs:451, game\_engine/roznamcha/server/relay.mjs:159, game\_engine/roznamcha/server/relay.mjs:306, but no expanded source-to-sink narrative was recorded.

#### Reachability

The client always opens the socket unauthenticated; whether a given peer can reach it depends on the host network, and the relay itself binds every interface (see the bind-scope finding).

- **Attacker:** A local or network peer able to reach the relay port (no credential)

- **Entry point:** WebSocket connection to ws://\<host\>:8787

- **Outcome:** Relay opens outbound Sarvam STT/TTS sockets using the shared SARVAM\_API\_KEY, returning transcripts and synthesized audio to the attacker.

#### Severity

**Medium** — An unauthenticated network peer that can reach the relay port gains a substantial but bounded capability: free use of the paid, shared SARVAM\_API\_KEY and an open proxy that relays arbitrary audio to Sarvam STT and arbitrary text to Sarvam TTS. The relay is a standalone demo component (not the production Next.js/LiveKit path), and reachability beyond the host is not established by the source, so this is a contained, noncritical-service impact rather than a data or tenant boundary crossing.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Require authentication at the WebSocket handshake (e.g. a short-lived, single-use session token minted by the authenticated Next.js app and verified in the relay before any Sarvam socket is opened), enforce an Origin allowlist, and reject all frames until the peer is authenticated. Do not deploy the relay as-is; if it must remain a dev tool, bind it to 127.0.0.1 explicitly.

<a id="finding-5"></a>

### [5] Worker image build context can capture nested environment files with production secrets

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | Docker's build-context matching and the COPY . . instruction are clear from the files, and the nested env files are the documented local setup. The current checkout contains only .env.example, so whether a real nested .env was present in any actual worker build is not established. No credential was tested. |
| Category | secret-exposure |
| CWE | CWE-538, CWE-200 |
| Affected lines | .dockerignore:33, Dockerfile:54, game\_engine/.gitignore:11, scripts/deploy-livekit.sh:14 |

#### Summary

The LiveKit worker image is built from the repository root with COPY . ., but .dockerignore excludes only .env and .env.\* at the root. Docker's ignore patterns are matched relative to the build context root, so nested files such as game\_engine/.env and game\_engine/.env.local are not excluded. A developer who follows the documented local setup (cp .env.example .env in game\_engine/) and then deploys the worker can bake SARVAM\_API\_KEY, LIVEKIT\_API\_SECRET, and potentially SUPABASE\_SECRET\_KEY into an image layer. Those are the same shared project credentials the worker uses, and SUPABASE\_SECRET\_KEY bypasses RLS and Storage policies. The image is then pushed to the LiveKit Cloud registry, where anyone with image-read access (registry users, CI logs/artifacts, or a compromised build) can extract the layer. No committed credential is required for this path: it is a deployment-time secret-handling defect. The current checkout has no .env, so the condition depends on the documented local setup being used before a worker deploy.

#### Root Cause

The worker image's exclusion policy covers only root-level env files, while the documented application setup creates env files in game\_engine/. The image build copies the entire tree.

**Root-only env exclusion** — `.dockerignore:33-35`

These patterns are anchored at the build-context root. They do not match game\_engine/.env or game\_engine/.env.local.

```
# Environment variables
.env
.env.*
```

**Whole repository copied into the image** — `Dockerfile:51-54`

Everything not excluded by .dockerignore, including nested env files, is copied into the build stage and then into the final image via COPY --from=build.

```
# Copy all remaining application files into the container
# This includes source code, configuration files, and dependency specifications
# (Excludes files specified in .dockerignore)
COPY . .
```

**Documented nested env file** — `game_engine/.gitignore:4-11`

The game's own ignore rules show .env and .env.local are expected under game\_engine/, which the root .dockerignore does not cover.

```
.env
.env.local
*.tsbuildinfo
next-env.d.ts
.DS_Store
roznamcha/.data
.vercel
.env*
```

#### Validation

Docker's build-context matching and the COPY . . instruction are clear from the files, and the nested env files are the documented local setup. The current checkout contains only .env.example, so whether a real nested .env was present in any actual worker build is not established. No credential was tested. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at .dockerignore:33, Dockerfile:54, game\_engine/.gitignore:11, scripts/deploy-livekit.sh:14, but no expanded source-to-sink narrative was recorded.

#### Reachability

Deployment-time inclusion of a nested local env file in a cloud-pushed image.

- **Attacker:** A user or process with read access to the built worker image or its registry layer, or a compromised build pipeline.

- **Entry point:** scripts/deploy-livekit.sh (lk agent deploy) and the Docker build context.

- **Outcome:** Extraction of SARVAM\_API\_KEY, LIVEKIT\_API\_SECRET, and, if present, SUPABASE\_SECRET\_KEY from an image layer, enabling impersonation of the LiveKit project and unrestricted Supabase access.

#### Severity

**Medium** — The worker image is built from the repository root with `COPY . .`, and `.dockerignore` excludes env files only at the root, so a nested `game_engine/.env` (the documented local setup) would be baked into the pushed LiveKit image, exposing the shared Sarvam/LiveKit credentials and potentially SUPABASE\_SECRET\_KEY (RLS/Storage bypass) to anyone with image-read access. The impact if the precondition holds is high, but the current checkout contains no `.env`, so the trigger is conditional and confidence is medium.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Use context-anchored or recursive exclusions in .dockerignore (for example \*\*/.env and \*\*/.env.\*), keep the worker build context limited to the Python worker, and add a build-time check that fails if any env file is present in the image. Never place SUPABASE\_SECRET\_KEY in a file that can enter the worker build context; keep it in the warm-script environment only.

<a id="finding-6"></a>

### [6] Caller-supplied workerId lets any authenticated user forge record attribution

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | The route reads workerId directly from the body and passes it to createVisit, which stores it without validation. |
| Category | insufficient-verification-of-data-authenticity |
| CWE | CWE-345 |
| Affected lines | game\_engine/app/api/roz/visit/route.ts:27, game\_engine/roznamcha/lib/store/store.ts:280 |

#### Summary

The /api/roz/visit route stores the caller-supplied workerId verbatim as the record's workerId, which is used as the PostHog distinctId and as the record's provenance/attribution. A user can attribute visits to an arbitrary worker identity.

#### Root Cause

workerId is a caller-controlled field rather than being derived from the authenticated session.

**workerId from body** — `game_engine/app/api/roz/visit/route.ts:27-31`

workerId is taken from the request body with no server-side derivation from the authenticated user.

```
const record = createVisit(
    householdId,
    body.workerId ?? "asha-demo",
    body.language ?? "hi-IN"
  );
```

**workerId stored on record** — `game_engine/roznamcha/lib/store/store.ts:280-290`

The caller-controlled workerId becomes the record's attribution and is later used as the PostHog distinctId in file/route.ts.

```
const record: VisitRecord = {
    ref,
    householdId,
    workerId,
    language,
    startedAt: now,
    filedAt: null,
    status: "draft",
    fields: {},
    corrections: [],
  };
```

#### Validation

The route reads workerId directly from the body and passes it to createVisit, which stores it without validation. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/api/roz/visit/route.ts:27, game\_engine/roznamcha/lib/store/store.ts:280, but no expanded source-to-sink narrative was recorded.

#### Reachability

The route stores the body's workerId without validation or derivation from the session.

- **Attacker:** any authenticated low-privilege player

- **Entry point:** POST /api/roz/visit

- **Outcome:** forge worker attribution on health records

#### Severity

**Low** — This breaks provenance/attribution of health records but grants no additional data access or privilege; it is a contained integrity weakness.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Derive workerId from the authenticated Supabase user (or a server-side worker registry) instead of accepting it from the request body.

<a id="finding-7"></a>

### [7] Open redirect in auth callback/confirm via unvalidated next parameter

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The unvalidated concatenation and `@` userinfo parsing behavior are well-established, but no runtime reproduction was performed. |
| Category | open-redirect |
| CWE | CWE-601 |
| Affected lines | game\_engine/app/auth/callback/route.ts:5, game\_engine/app/auth/confirm/route.ts:5, game\_engine/app/auth/callback/route.ts:7, game\_engine/app/auth/callback/route.ts:13, game\_engine/app/auth/confirm/route.ts:9, game\_engine/app/auth/confirm/route.ts:15 |

#### Summary

The OAuth and OTP callback routes concatenate the next query parameter directly onto the request origin without validating it, allowing a crafted next value (or a poisoned Host header) to redirect a successfully authenticated user to an attacker-controlled destination.

#### Root Cause

The /auth/callback and /auth/confirm routes read the `next` query parameter and redirect to `${origin}${next}` without validating it. A value such as `@evil.com` yields `https://<origin>@evil.com`, which browsers resolve to host `evil.com`, redirecting an authenticated user to an attacker-controlled site. The client-side LoginForm sanitizes `next`, but the server routes are directly reachable and do not.

**next concatenated to origin without validation** — `game_engine/app/auth/callback/route.ts:5-17`

next is used verbatim; origin derives from the request URL (Host header), so both are attacker-influenceable.

```
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
```

**same pattern in OTP confirm** — `game_engine/app/auth/confirm/route.ts:5-19`

Identical unvalidated redirect after a successful OTP verification.

```
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/";

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
```

**Unvalidated next redirect** — `game_engine/app/auth/callback/route.ts:5-17`

`next` is taken verbatim from the query string and concatenated onto `origin`; a value like `@evil.com` yields `https://<origin>@evil.com`, which browsers resolve to host `evil.com`.

```
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
```

**Unvalidated next redirect (confirm)** — `game_engine/app/auth/confirm/route.ts:5-19`

Same unvalidated `next` concatenation in the email OTP confirm handler.

```
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/";

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
```

#### Validation

The unvalidated concatenation and `@` userinfo parsing behavior are well-established, but no runtime reproduction was performed. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/auth/callback/route.ts:5, game\_engine/app/auth/confirm/route.ts:5, game\_engine/app/auth/callback/route.ts:7, game\_engine/app/auth/callback/route.ts:13, game\_engine/app/auth/confirm/route.ts:9, game\_engine/app/auth/confirm/route.ts:15, but no expanded source-to-sink narrative was recorded.

#### Reachability

The redirect fires only after a valid code exchange, then uses the unvalidated next/origin.

- **Attacker:** unauthenticated internet user who can induce a victim to complete OAuth/OTP

- **Entry point:** GET /auth/callback?code=...&next=...

- **Outcome:** post-authentication redirect to an attacker-controlled URL

#### Severity

**Low** — A phishing aid rather than a direct capability: reaching the redirect requires a valid OAuth code or OTP, and the normal client flow already validates `next`. The residual risk is a crafted direct request (including host-header/`@`-userinfo parsing).

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Validate `next` server-side against an allowlist of local paths (must start with a single `/`, no `//`, `\`, or `@`) before redirecting, and prefer a relative redirect over concatenating onto `origin`.

<a id="finding-8"></a>

### [8] Relay logs 'localhost' but binds the port on all interfaces

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The absence of a host option in new WebSocketServer({ port: PORT }) is verified in source, so the bind is unrestricted by default; the actual network exposure depends on the deployment host's firewall, which the source does not establish. |
| Category | access-control |
| CWE | CWE-1327 |
| Affected lines | game\_engine/roznamcha/server/relay.mjs:430, game\_engine/roznamcha/server/relay.mjs:99 |

#### Summary

The relay creates its WebSocket server with only a port and prints '\[relay\] listening on ws://localhost:8787', but the ws/Node default bind is all interfaces (0.0.0.0). The localhost wording hides that the key-bearing relay is exposed to every interface on the host, turning a supposedly local-only dev tool into a network-reachable service.

#### Root Cause

The server never restricts its listening address, and the log/contract describe the relay as localhost-bound, so the wider exposure is neither prevented nor surfaced.

**Port constant with no host** — `game_engine/roznamcha/server/relay.mjs:99`

Only a port is defined; no bind host is specified anywhere in the file.

```
const PORT = 8787;
```

**Server created with port only** — `game_engine/roznamcha/server/relay.mjs:429-430`

Omitting host binds all interfaces, while the log message claims localhost — the stated assumption is wrong.

```
const wss = new WebSocketServer({ port: PORT });
console.log("[relay] listening on ws://localhost:8787");
```

#### Validation

The absence of a host option in new WebSocketServer({ port: PORT }) is verified in source, so the bind is unrestricted by default; the actual network exposure depends on the deployment host's firewall, which the source does not establish. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/roznamcha/server/relay.mjs:430, game\_engine/roznamcha/server/relay.mjs:99, but no expanded source-to-sink narrative was recorded.

#### Reachability

Reachability is bounded only by the deployment firewall; the code itself imposes no restriction.

- **Attacker:** Any network peer routable to the host's port 8787

- **Entry point:** TCP connection to the host on port 8787

- **Outcome:** The unauthenticated relay handler is reached from off-host, not just from local processes.

#### Severity

**Low** — By itself the bind scope grants no additional unauthorized capability; it is the exposure-enabling control for the unauthenticated relay. It materially widens the set of actors who can reach the credential-bearing relay and contradicts the localhost log line, so it is a supported weakness with contained impact.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Pass an explicit host: new WebSocketServer({ host: '127.0.0.1', port: PORT }) when the relay is meant to be local-only, and update the log/contract to match; otherwise require authentication (see the missing-authentication finding) before exposing it.

<a id="finding-9"></a>

### [9] Application-wide security headers are not configured

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | The absence is verifiable: no headers() export, no next.config headers array, and no vercel.json headers block exist in the repository. |
| Category | missing-control |
| CWE | CWE-1021, CWE-693 |
| Affected lines | game\_engine/app/layout.tsx:60, game\_engine/next.config.mjs:2, game\_engine/vercel.json:1 |

#### Summary

The Next.js app sets no Content-Security-Policy, X-Frame-Options/frame-ancestors, X-Content-Type-Options, Referrer-Policy, Strict-Transport-Security, or Permissions-Policy anywhere. The root layout, next.config.mjs, and vercel.json contain no headers configuration, so the authenticated game and the Google OAuth login page ship without clickjacking, MIME-sniffing, or CSP protections.

#### Root Cause

No security headers are declared at any layer (layout, next.config, or vercel.json).

**Root layout without headers** — `game_engine/app/layout.tsx:60-70`

The root layout renders the document with no headers() call and no security headers; the app relies entirely on framework defaults.

```
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}">
      <body>
        <PostHogInit />
        <AuthHeader />
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
```

**No headers in next.config** — `game_engine/next.config.mjs:2-5`

next.config.mjs defines only rewrites and webpack options; there is no async headers() returning security headers.

```
const nextConfig = {
  reactStrictMode: false,
  // Next.js 16 builds with Turbopack by default; acknowledge while webpack stays for dev.
  turbopack: {},

```

#### Validation

The absence is verifiable: no headers() export, no next.config headers array, and no vercel.json headers block exist in the repository. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/layout.tsx:60, game\_engine/next.config.mjs:2, game\_engine/vercel.json:1, but no expanded source-to-sink narrative was recorded.

#### Reachability

No headers are emitted, so framing is not blocked by the application.

- **Attacker:** signed-out internet user

- **Entry point:** any app page

- **Outcome:** clickjacking / phishing of the login and authenticated UI

#### Severity

**Low** — No additional unauthorized capability is demonstrated, but the absence of frame-ancestors/X-Frame-Options permits clickjacking of the authenticated UI and login page (a phishing aid), and the missing CSP removes a defense-in-depth layer. Verified absence in source keeps this a supported weakness rather than informational.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Add a headers() export in the root layout (or a next.config.mjs headers array / vercel.json headers block) setting Content-Security-Policy, X-Frame-Options: DENY (or frame-ancestors 'none'), X-Content-Type-Options: nosniff, Referrer-Policy, Strict-Transport-Security, and Permissions-Policy.

<a id="finding-10"></a>

### [10] Patient-name roster plausibility check only guards overwrites and uses weak substring matching

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | The guard condition and matching logic are read directly from applyExtraction. |
| Category | insufficient-verification-of-data-authenticity |
| CWE | CWE-345 |
| Affected lines | game\_engine/roznamcha/lib/store/store.ts:356, game\_engine/roznamcha/lib/store/store.ts:376 |

#### Summary

The memberName plausibility check in applyExtraction only runs when a name already exists (existing?.value), so the first capture of a patient name is never validated against the household roster. When it does run, it uses substring containment (known.includes(target) || target.includes(known)), so a truncated or suffixed name still passes.

#### Root Cause

The roster check is scoped to overwrites only and uses substring matching, so it does not reliably enforce that a patient name matches the household roster.

**plausibility check** — `game_engine/roznamcha/lib/store/store.ts:356-366`

Substring containment in either direction means partial names (e.g. 'Laksh') or names with extra suffixes pass the check.

```
const nameIsPlausible = (incoming: string): boolean => {
    const hh = d.households[record.householdId];
    if (!hh) return true; // no roster to check against; allow it
    const norm = (x: string) => x.toLowerCase().replace(/[^a-zऀ-ൿ]/g, "");
    const target = norm(incoming);
    if (!target) return false;
    return hh.members.some((m) => {
      const known = norm(m.name);
      return known.includes(target) || target.includes(known);
    });
  };
```

**guard only on existing value** — `game_engine/roznamcha/lib/store/store.ts:376-399`

The check requires existing?.value to be truthy, so the first memberName capture on a fresh visit is never validated against the roster.

```
if (
      field === "memberName" &&
      existing?.value &&
      typeof value === "string" &&
      !nameIsPlausible(value)
    ) {
      // Refused: keep the name we have.
      ...
      return;
    }
```

#### Validation

The guard condition and matching logic are read directly from applyExtraction. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/roznamcha/lib/store/store.ts:356, game\_engine/roznamcha/lib/store/store.ts:376, but no expanded source-to-sink narrative was recorded.

#### Reachability

The first capture bypasses the check entirely, and the substring match is permissive.

- **Attacker:** any authenticated low-privilege player

- **Entry point:** POST /api/roz/extract

- **Outcome:** store a patient name that does not match the household roster

#### Severity

**Low** — This is a data-integrity control for the patient-name field; bypassing it can corrupt a name in a health record but grants no additional access or privilege.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Validate memberName against the household roster on first capture as well as overwrite, and use exact normalized-name equality (or a stricter token match) rather than substring containment.

<a id="finding-11"></a>

### [11] Mission completion turn minimum defeated by forged history/transcript

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | Source shows the turn counts are derived directly from body.history/body.transcript, which are client-controlled, and the model is the sole grader of mission completion. |
| Category | broken-access-control |
| CWE | CWE-602 |
| Affected lines | game\_engine/app/api/talk/route.ts:117, game\_engine/app/api/errand/route.ts:202, game\_engine/app/api/task-talk/route.ts:134 |

#### Summary

The anti-greeting minimum-turn controls in /api/talk, /api/errand, and /api/task-talk count turns from the client-supplied history/transcript arrays. A player can forge a full conversation history and have mission completion awarded on a single (or zero) real turn whenever the model returns mission\_complete/outcome\_achieved true.

#### Root Cause

The minimum-turn anti-greeting control counts turns from client-supplied history/transcript rather than server-verified conversation state.

**Turn minimum from client history** — `game_engine/app/api/talk/route.ts:89-95`

history is taken verbatim from the request body and later used for the turn minimum.

```
const history = body.history ?? [];

  const messages: ChatMessage[] = [
    system,
    ...history.slice(-8),
    { role: "user", content: body.playerText },
  ];
```

**Completion gated only by forged history length** — `game_engine/app/api/talk/route.ts:115-117`

The only server-side guard is history.length \>= 2, where history is client-supplied.

```
// The model will sometimes grant the objective on a bare greeting. Every
  // mission here needs a real exchange, so the first turn can never pass.
  const missionComplete = parsed.missionComplete && history.length >= 2;
```

**Errand turn minimum from client transcript** — `game_engine/app/api/errand/route.ts:200-203`

turns is counted from the client-supplied transcript.

```
// A one-turn errand is not an errand. The outcome cannot land before the
  // player has actually had an exchange, whatever the model claims.
  const turns = (body.transcript ?? []).filter((t) => t.who === "player").length;
  const outcomeAchieved = graded.outcomeAchieved && turns >= 1;
```

**Task-talk turn minimum from client transcript** — `game_engine/app/api/task-talk/route.ts:133-135`

playerTurns is derived from the client-supplied transcript plus the current playerText.

```
const graded = parse(raw, checkCount);
  const playerTurns = transcript.filter((t) => t.who === "player").length + (playerText ? 1 : 0);
  const outcomeAchieved = graded.outcomeAchieved && playerTurns >= 1;
```

#### Validation

Source shows the turn counts are derived directly from body.history/body.transcript, which are client-controlled, and the model is the sole grader of mission completion. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/api/talk/route.ts:117, game\_engine/app/api/errand/route.ts:202, game\_engine/app/api/task-talk/route.ts:134, but no expanded source-to-sink narrative was recorded.

#### Reachability

Client-controlled history/transcript satisfies the server-side turn-count guard while the model performs the actual grading.

- **Attacker:** authenticated low-privilege player

- **Entry point:** POST /api/talk, /api/errand, or /api/task-talk

- **Outcome:** Mission completion and its in-game reward awarded without a genuine exchange

#### Severity

**Low** — Authenticated player fabricates conversation state to claim in-game rewards (cash/xp) without actually completing the exchange. Impact is game integrity only; no protected data or cross-user capability.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Track conversation turns server-side (per user/session) and enforce the minimum against that authoritative state, independent of client-supplied history/transcript.

<a id="finding-12"></a>

### [12] NPC clue gate trusts client-supplied clue count, unlocking gated NPCs and voice rooms

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | The gate reads only the length of the client-supplied clues array, and no server-side clue inventory exists in the reviewed routes or migrations; the client is the sole source of clues. |
| Category | broken-access-control |
| CWE | CWE-863, CWE-602 |
| Affected lines | game\_engine/app/api/talk/route.ts:71, game\_engine/app/api/voice/token/route.ts:67, game\_engine/app/api/voice/token/route.ts:68, game\_engine/app/api/voice/token/route.ts:68, game\_engine/app/api/voice/token/route.ts:107 |

#### Summary

The requiresClues gate in /api/talk and /api/voice/token trusts the length of the client-supplied clues array. A player can send a fabricated clues array to unlock NPCs and mint LiveKit tokens without earning the required clues.

#### Root Cause

The requiresClues gate in /api/talk and /api/voice/token compares npc.requiresClues only against the length of the client-supplied `clues` array. There is no server-side ledger of which clues a player has actually earned, so an authenticated player can send a fabricated array of the required length to bypass the gate and mint a LiveKit room token for a locked NPC.

**clue gate trusts request body** — `game_engine/app/api/talk/route.ts:71-82`

clues is taken verbatim from the JSON body; a fabricated array of sufficient length passes the gate.

```
  const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

**same gate on token minting** — `game_engine/app/api/voice/token/route.ts:67-79`

The LiveKit token route applies the same client-trusted check, so a forged clues array also unlocks voice rooms.

```
  const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

**Clue gate trusts client array length** — `game_engine/app/api/talk/route.ts:71-82`

The only check is the length of the client-supplied clues array; the player controls this value directly.

```
const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

**Same gate on token minting** — `game_engine/app/api/voice/token/route.ts:68-79`

The LiveKit token route applies the identical client-trusted gate, so a forged clues array also mints a room token for a locked NPC.

```
const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

**clue gate trusts body.clues length** — `game_engine/app/api/voice/token/route.ts:67-79`

The only check is the length of the client-provided array; the contents and provenance of the clues are never validated against any server-side progress.

```
  // Same gate as /api/talk: a locked NPC must not even get a room.
  const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

**clues is client-controlled** — `game_engine/app/api/voice/token/route.ts:21`

The request body type declares clues as an optional client-supplied string array.

```
type Body = { districtId: string; npcId: string; clues?: string[] };
```

**client sends clues verbatim** — `game_engine/lib/useLiveVoice.ts:159-163`

The browser forwards the clues array it holds; nothing server-side re-derives or verifies it.

```
        const res = await fetch("/api/voice/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ districtId, npcId, clues: cluesRef.current }),
        });
```

**same gate in /api/talk** — `game_engine/app/api/talk/route.ts:71-82`

The sibling REST path shares the identical client-trusted gate, confirming the control is not backed by server state anywhere.

```
  const clues = body.clues ?? [];
  if (npc.requiresClues && clues.length < npc.requiresClues) {
    return NextResponse.json(
      {
        error: `${npc.name} won't talk until you have ${npc.requiresClues} clue${
          npc.requiresClues === 1 ? "" : "s"
        }. You have ${clues.length}.`,
        locked: true,
      },
      { status: 403 }
    );
  }
```

#### Validation

The gate reads only the length of the client-supplied clues array, and no server-side clue inventory exists in the reviewed routes or migrations; the client is the sole source of clues. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at game\_engine/app/api/talk/route.ts:71, game\_engine/app/api/voice/token/route.ts:67, game\_engine/app/api/voice/token/route.ts:68, game\_engine/app/api/voice/token/route.ts:68, game\_engine/app/api/voice/token/route.ts:107, but no expanded source-to-sink narrative was recorded.

#### Reachability

The length check passes on fabricated input.

- **Attacker:** authenticated player

- **Entry point:** POST /api/talk or /api/voice/token

- **Outcome:** unlock gated NPCs and voice rooms without earning clues

#### Severity

**Low** — The bypassed control is an in-game progression gate, not a data or tenant boundary. The attacker is an authenticated player who gains only early access to a locked NPC conversation and its in-game reward/clue; no sensitive data, cross-user access, or privileged action results.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Track earned clues server-side (e.g. a per-user clues table) and check the gate against that server-held inventory rather than the request body; only render server-fetched clue text into prompts.
