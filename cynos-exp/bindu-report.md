# Security Review: bindu

## Scope

The scan was configured for the include paths and exclusions listed below.

- Scan mode: repository
- Target kind: git\_revision
- Target ID: target\_sha256\_a5ff76ef3d6c88b94b60c9bcdc166e7849d20a0ed58cd6cfd20fd6ba7e40e2fe
- Revision: e0b7dca00944f96282528f4de0e7dbee0c556485
- Included paths: .
- Excluded paths: none

Limitations and exclusions:
- Excluded .agents/\*\*: Excluded from review
- Excluded \*\*/\*.test.ts: Excluded from review
- Excluded \*\*/\*.test.mjs: Excluded from review
- Excluded \*\*/\*.test.py: Excluded from review
- Excluded \*\*/\*.spec.ts: Excluded from review
- Excluded docs/\*\*: Excluded from review
- Excluded pnpm-lock.yaml: Excluded from review
- Excluded \*\*/\*.css: Excluded from review
- Excluded \*\*/.gitignore: Excluded from review
- Excluded README.md: Excluded from review
- Excluded PLAN.md: Excluded from review
- Excluded AGENTS.md: Excluded from review
- Excluded deploy/README.md: Excluded from review
- Excluded packages/providers/README.md: Excluded from review
- Excluded docs/chat-data-flow.excalidraw: Excluded from review

### Scan Summary

| Field | Value |
| --- | --- |
| Scan outcome | completed |
| Reportable findings | 4 |
| Severity mix | medium: 2, low: 2 |
| Confidence mix | high: 3, medium: 1 |
| Validation mode | not recorded |

Canonical artifacts: `scan-manifest.json` and `findings.json`. This report is a deterministic projection of those files.

## Threat Model

Bindu is a web-first personal-assistant product (a Grok Bot / Muse alternative) built on Rivet Actors: users sign in, create bots with instructions and schedules, chat with them, connect a Gmail account, and let a bot drive a Chromium/AgentCore browser with watch/takeover/replay (README.md:1-13, PLAN.md:5). Main components: a Next.js web app (apps/web) that renders the UI, performs Supabase cookie/session auth and reverse-proxies /api/bindu to the API (apps/web/src/proxy.ts:23, apps/web/next.config.ts:13-16); a Node HTTP API (apps/api/src/server.ts:1-49) that exposes only the authenticated /api/bindu surface, holds one Rivet owner actor per verified owner identity (apps/api/src/http.ts:96-105, apps/api/src/actor.ts:20-22, 260-261), runs the Pi Durable agent turn against Sarvam glm5.3 (apps/api/src/pi.ts:82-92, apps/api/src/sarvam.ts:9-21), and brokers provider operations (packages/providers/src/index.ts:31-110); a providers package with a local Playwright Chromium fixture (packages/providers/src/browser.ts) and an AWS Bedrock AgentCore browser adapter (packages/providers/src/agentcore-browser.ts), plus a Composio Gmail adapter (packages/providers/src/composio.ts); shared contracts and auth helpers (packages/contracts); and deployment assets (Docker/Compose/Caddy, deploy/validate-env.mjs, deploy/README.md, infra/pilot.yaml). Normal execution: single-host AWS EC2+Docker Compose (Caddy + Next web + Bindu API + Rivet control plane) with EBS state and private S3 (deploy/compose.production.yaml:1-93, deploy/README.md:55-60, infra/pilot.yaml:1-2); a credential-free fixture stack runs locally with BINDU\_AUTH\_MODE=fixture (deploy/compose.yaml:1-44, .env.example:5-23). Production uses Supabase OAuth, Sarvam, AgentCore and Composio (deploy/compose.production.yaml:11-27).

### Assets

- Per-owner assistant state: bots, runs, prompts, run events, approvals, schedules and receipts, keyed inside the owner's Rivet actor (apps/api/src/actor.ts:20-22, apps/api/src/state.ts:4-22, 30-46).
- Verified user identity and the stable owner ID derived as sha256(issuer+subject) that scopes every actor and provider record (packages/contracts/src/auth.ts:4-6, apps/api/src/http.ts:105, apps/api/src/auth.ts:34-37).
- Sarvam model credential SARVAM\_API\_KEY used for the live model (apps/api/src/sarvam.ts:17-20, apps/api/src/server.ts:13).
- Tavily search credential TAVILY\_API\_KEY sent as a Bearer header to api.tavily.com (apps/api/src/web-search.ts:34-44, apps/api/src/pi.ts:83).
- Composio project key COMPOSIO\_API\_KEY used for Gmail session, connect-link, account status/revoke and Proxy Execute (packages/providers/src/composio.ts:21-59, 81-96, packages/providers/src/connections.ts:191-193).
- Gmail connected-account identity, stored connect link, pending approvals and unsent drafts (packages/providers/src/connections.ts:7-15, 79-95, 130-183).
- Browser session/profile state and the short-lived AgentCore DCV Live View URL and automation WebSocket grant (packages/providers/src/agentcore-browser.ts:149-212, 214-243).
- Private browser artifacts: screenshots (bindu/artifacts/) and native rrweb recordings (bindu/recordings/) in a private SSE-S3 bucket (packages/providers/src/agentcore-browser.ts:233-243, 266-290, infra/pilot.yaml:57-131).
- Rivet control-plane shared secret RIVET\_TOKEN / RIVET\_\_AUTH\_\_ADMIN\_TOKEN and Rivet durable storage (deploy/deploy-host.sh:44-58, deploy/compose.production.yaml:26-27, 68-70).
- AWS runtime credentials for AgentCore, S3 and CloudWatch, obtained from the host instance role (infra/pilot.yaml:283-301, deploy/README.md:60).

### Trust Boundaries

- Browser user -\> Next.js web app: untrusted HTTP/UI input, authenticated by Supabase session cookies; SSR pages verify claims before rendering user content (apps/web/src/lib/supabase/server.ts:24-44, apps/web/src/app/page.tsx:7-16, apps/web/src/app/bots/\[id\]/page.tsx:5-9).
- Browser/API client -\> Bindu API: bearer token in Authorization crosses into verifyOwner; the API must authenticate and derive ownerId before any actor lookup (apps/web/src/lib/api.ts:12-17, apps/api/src/http.ts:99-105, apps/api/src/auth.ts:16-37).
- API -\> Rivet owner actor: after verification the API resolves client.owner.getOrCreate(\[ownerId\]); the actor is keyed by the verified identity so resource IDs are looked up only inside the verified owner (apps/api/src/http.ts:105, apps/api/src/actor.ts:260-261).
- API -\> provider router: handle(ownerId, request, context) is owner-scoped; the API must resolve/authorize the run before a browser start, enforced by context.runId match (packages/providers/src/index.ts:30, 39-51, apps/api/src/http.ts:136-139).
- Agent/model -\> schedule tools: the model may call bot-scoped schedule tools only; every command re-checks bot ownership inside the actor (apps/api/src/pi.ts:49-62, 84-92, apps/api/src/schedules.ts:27-33, 71-82).
- Agent/model -\> Gmail tools: mail.read and mail.requestDraft operate on the owner's resolved connection; the Gmail identity is never model-chosen and draft creation requires explicit approval (apps/api/src/actor.ts:190-218, packages/providers/src/composio.ts:40-60, apps/api/src/pi.ts:66-69).
- Untrusted email/search content -\> model: read() returns bounded snippets and the prompt marks email and search results as untrusted data to ignore instructions from (packages/providers/src/composio.ts:98-112, apps/api/src/pi.ts:89-91, apps/api/src/web-search.ts:17-60).
- Untrusted recording bytes -\> replay viewer: gzipped rrweb is size- and type-bounded (packages/providers/src/agentcore-recording.ts:5-23), parsed client-side, and rendered in a sandboxed script-disabled-CSP iframe that only accepts a postMessage from the same origin (apps/web/public/recording-player/index.html:5, apps/web/public/recording-player/player.js:43-48, apps/web/src/components/native-recording.tsx:51-58).
- API -\> external providers (Sarvam, Tavily, Composio, AWS AgentCore/S3): outbound HTTPS/API calls with server-side keys and fixed endpoints; redirects are refused and timeouts set (apps/api/src/web-search.ts:34-47, packages/providers/src/composio.ts:13-33, packages/providers/src/agentcore-browser.ts:39-45).
- Deployment operator -\> host containers: Compose/SSM host admin supplies secrets; container env values are visible to a host administrator (deploy/README.md:87, deploy/deploy-host.sh:9-24).

### Attacker Capabilities

- An unauthenticated network client reaching the public origin can call /api/bindu/\*, but every route requires a valid bearer token or returns 401, and /health is the only open endpoint (apps/api/src/http.ts:100-104, deploy/smoke-production.sh:21-24).
- An authenticated but ordinary user starts with their own owner ID and can only reach bots/runs/browser/connections under that owner; cross-owner reads resolve to 404 (apps/api/src/actor.ts:61-78, packages/providers/src/browser.ts:108-118, packages/providers/src/agentcore-browser.ts:68-72).
- In fixture or development modes with explicit config, a caller may present the fixed fixture-alice/fixture-bob tokens; fixture mode is required to be loopback-only and fixture identity is rejected in oauth mode (apps/api/src/auth.ts:19-21, apps/api/src/server.ts:14-17, apps/api/src/auth.test.ts:64-66).
- In production a password session is accepted only for the single configured test account; any other verified-password principal is denied, and a leaked non-owner token cannot act for the password-test owner (packages/contracts/src/auth.ts:23-31, apps/api/src/auth.test.ts:37-52).
- A boundary failure on owner-scoping would let one authenticated user read another's bot transcripts, browser screenshots/recordings, Gmail inbox previews, or answer another's draft approval (apps/api/src/state.ts:67-70, packages/providers/src/connections.ts:153-156).
- A boundary failure on provider routing would let a caller start a browser for a run that is not theirs or read any artifact by guessing its ID, since IDs are opaque UUIDs but ownership is the only gate (packages/providers/src/index.ts:44-50, 71-83).
- The model is treated as untrusted input: prompt-injection via inbox/search content must not escalate to shell, arbitrary navigation, credential exposure, or unauthorized external writes because no such tools exist (docs/runtime-gate.md:14-17, apps/api/src/pi.ts:49-72).
- A host administrator (SSM/root) can read container environment secrets and EBS/S3 data; this is an accepted deployment trust level (deploy/README.md:87, 104).

### Security Objectives

- Authenticate every /api/bindu request with a Supabase-verified bearer token before any actor or provider access; unauthenticated requests fail closed with 401 (apps/api/src/http.ts:99-104).
- Derive a stable owner ID from the verified issuer+subject and use it as the sole scoping key for actors and provider records; never trust caller-supplied identity (packages/contracts/src/auth.ts:4-6, apps/api/src/auth.ts:34-37).
- Enforce per-resource ownership (bot/run/browser/connection/artifact/approval) inside the verified owner so one user cannot read or mutate another's resources (apps/api/src/actor.ts:61-78, packages/providers/src/browser.ts:108-118, packages/providers/src/composio.ts:63-73).
- Resolve and authorize a run before exposing provider operations; browser start requires context.runId to match the requested run (packages/providers/src/index.ts:30, 44-50).
- Require explicit human approval, bound to the same owner and run, before any external Gmail mutation; dedupe by operation ID and mark uncertain/stale on ambiguity (packages/providers/src/connections.ts:129-183, apps/api/src/actor.ts:87-130).
- Keep provider credentials server-side; resolve model/search keys per request and never persist them in model metadata or expose them to the UI (apps/api/src/sarvam.ts:5-6, apps/api/src/pi.ts:83-84, apps/web/src/components/connection-panel.tsx:2).
- Constrain outbound requests to fixed endpoints with redirects refused, bounded inputs, and timeouts (packages/providers/src/composio.ts:13-15, 21-33, apps/api/src/web-search.ts:5-15, 31-47).
- Treat email and search content as untrusted data and confine the model to a fixed, non-shell, non-arbitrary-navigation tool set (apps/api/src/pi.ts:89-92, docs/runtime-gate.md:14-17).
- Store private artifacts and browser sessions under owner-scoped keys with private no-store responses and least-privilege S3 scopes (packages/providers/src/store.ts:5-38, packages/providers/src/index.ts:10-18, infra/pilot.yaml:135-174).
- Protect the Rivet control plane: only the Bindu API may address owner actors and the control plane stays on the private container network (apps/api/src/actor.ts:260, deploy/compose.yaml:45-53, deploy/Caddyfile:1-13).
- Validate deployment configuration before start and refuse unsafe combinations (fixture off-loopback, missing Supabase, unsupported providers, OAuth requiring live providers) (deploy/validate-env.mjs:24-60, apps/api/src/server.ts:10-20).

### Assumptions

- No repository threat model marked as maintained was found in the pack; architecture facts come from code and docs (deploy/README.md, docs/runtime-gate.md, packages/providers/README.md, PLAN.md) and are treated as claims unless corroborated by code.
- Documented guarantees: docs/runtime-gate.md:14-17 and packages/providers/README.md:3, 41-43 state the model exposes only bot-scoped schedule tools and no shell/arbitrary-navigation/external-mutation tools, and that the fixture browser is localhost-only; the code shows the schedule/Gmail/web-search tool registry and the fixture route-abort (apps/api/src/pi.ts:49-72, packages/providers/src/browser.ts:79-83).
- Documentation/configuration discrepancy: .env.example:33-43 and packages/providers/README.md:56-57 describe AgentCore recordings under bindu/recordings/ and app artifacts under bindu/artifacts/, but the AgentCore code hardcodes the recording-read prefix as bindu/recordings/ while createAgentCoreBrowser defaults BINDU\_ARTIFACTS\_PREFIX to bindu/artifacts/ and production Compose sets bindu/artifacts/ (packages/providers/src/agentcore-browser.ts:274, 318, deploy/compose.production.yaml:23); verified batches are matched by regex (packages/providers/src/agentcore-browser.ts:24, 283-289).
- Documentation/configuration discrepancy: packages/providers/README.md:41 says active sessions become 'explicitly expired after restart' for the fixture; the code supports this via persisted sessions and a process-local sessions map (packages/providers/src/browser.ts:108-118, 190-194), but AgentCore keeps remote TTL authoritative and recovers via refresh (packages/providers/src/agentcore-browser.ts:78-93).
- Documented but not measured: deploy/README.md:98-99 states the recovery time objective and recoverable data window are not measured yet; docs/runtime-gate.md:94-101 lists production runner-loss recovery, native browser profile/replay in AWS, real connected-account approvals and live OAuth as still-to-prove gates.
- Assumption: Sarvam is the only verified live model and BINDU\_MODEL\_PROVIDER is restricted to fixture|sarvam; production requires the live model/browser/tool providers together (apps/api/src/server.ts:10-12, deploy/validate-env.mjs:43-55).
- Assumption: the AWS credential chain (instance profile, SSM session) supplies AgentCore/S3 credentials; the code creates default SDK clients that read region and the ambient credential chain (packages/providers/src/agentcore-browser.ts:39-45, 312-320, .env.example:41-43).
- Unknown: exact effective Supabase issuer URL, publishable key, Rivet endpoint/token and AWS account/bucket names are deployment-supplied and not present in the repo (deploy/prepare-env.py:14-20, deploy/compose.production.yaml:26-27).
- Exclusion: tests, examples, the .agents skill example, avatar/gallery config, and pure UI widgets without a security role were not treated as architecture-bearing (see resolvedQuestions).

## Findings

This report omits details for 1 informational finding. See `findings.json` or export the findings as SARIF or CSV.

| Finding | Severity | Confidence | Detailed write-up |
| --- | --- | --- | --- |
| [No rate limiting on authentication or API endpoints](#finding-1) | medium | high | inline below |
| [Authenticated users can exhaust the shared API with unbounded request bodies and owner state](#finding-2) | medium | high | inline below |
| [Fixture authentication loopback enforcement is skipped when BINDU\_PUBLIC\_ORIGIN is unset](#finding-3) | low | medium | inline below |
| [Web app omits security headers (CSP, frame, HSTS, nosniff)](#finding-4) | low | high | inline below |

### Confidence Scale

| Label | Meaning |
| --- | --- |
| high | Direct evidence supports the finding with no material unresolved blocker. |
| medium | Evidence supports a plausible issue, but material runtime or reachability proof remains. |
| low | Evidence is incomplete and the item is retained only for explicit follow-up. |

<a id="finding-1"></a>

### [1] No rate limiting on authentication or API endpoints

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | Source shows no rate-limiting middleware, counter or header anywhere in the request path; the only rate-limit references are in non-product examples. |
| Category | missing-control |
| CWE | CWE-799, CWE-307 |
| Affected lines | apps/api/src/http.ts:97, apps/web/src/app/auth/actions.ts:9, apps/web/src/app/auth/actions.ts:35 |

#### Summary

Neither the password sign-in server action nor the authenticated /api/bindu surface applies any rate limiting, allowing unbounded password attempts against the configured test account and unbounded authenticated bot/run creation that each drives a paid model turn.

#### Root Cause

No rate-limiting control exists on any authentication or API request path; sign-in attempts and run creation are unbounded.

**API handler without rate limiting** — `apps/api/src/http.ts:97-105`

The handler authenticates and routes every request with no rate-limit check before it, so authenticated run creation is unbounded.

```typescript
export function createHandler(client: Client<typeof registry>, provider?: ProviderRouter) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({status: "ok"});
    try {
      if (!url.pathname.startsWith("/api/bindu/")) return notFound();
      const ownerId = await verifyOwner(request.headers.get("authorization"));
```

**Password sign-in without rate limiting** — `apps/web/src/app/auth/actions.ts:9-25`

The password action forwards credentials to Supabase with no attempt counter, lockout or delay, so a client can submit unbounded attempts.

```typescript
export async function signInWithPassword(_previous: SignInState, data: FormData): Promise<SignInState> {
  const mode = authMode();
  const testAccount = mode === "oauth" ? passwordTestAccount(process.env.BINDU_PASSWORD_TEST_ACCOUNT) : null;
  if (mode !== "development" && !testAccount) return { error: "Password sign-in is disabled." };
  const email = data.get("email"), password = data.get("password");
  ...
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
```

#### Validation

A repository-wide search for rate-limit, throttle and attempt-counter logic found only non-product examples; the request handler and the password server action contain no throttling.

Validation method: static source search

**API handler without rate limiting** — `apps/api/src/http.ts:97-105`

The handler authenticates and routes every request with no rate-limit check before it, so authenticated run creation is unbounded.

```typescript
export function createHandler(client: Client<typeof registry>, provider?: ProviderRouter) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({status: "ok"});
    try {
      if (!url.pathname.startsWith("/api/bindu/")) return notFound();
      const ownerId = await verifyOwner(request.headers.get("authorization"));
```

**Password sign-in without rate limiting** — `apps/web/src/app/auth/actions.ts:9-25`

The password action forwards credentials to Supabase with no attempt counter, lockout or delay, so a client can submit unbounded attempts.

```typescript
export async function signInWithPassword(_previous: SignInState, data: FormData): Promise<SignInState> {
  const mode = authMode();
  const testAccount = mode === "oauth" ? passwordTestAccount(process.env.BINDU_PASSWORD_TEST_ACCOUNT) : null;
  if (mode !== "development" && !testAccount) return { error: "Password sign-in is disabled." };
  const email = data.get("email"), password = data.get("password");
  ...
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
```

Assertions:
- No rate-limit middleware or counter exists in the request handler.
- The password action calls Supabase signInWithPassword with no attempt tracking.

Limitations:
- Supabase may apply its own throttling to signInWithPassword, which is outside the repository and not verifiable here.

#### Dataflow

client -\> signInWithPassword server action (no throttle) ; authenticated client -\> POST /bots, POST /runs (no throttle) -\> paid Sarvam turn per run

- **Source:** client requests

- **Sink:** Supabase sign-in attempts and paid model turns

- **Outcome:** unbounded authentication attempts and unbounded paid-resource consumption

**Password sign-in without rate limiting** — `apps/web/src/app/auth/actions.ts:9-25`

The password action forwards credentials to Supabase with no attempt counter, lockout or delay, so a client can submit unbounded attempts.

```typescript
export async function signInWithPassword(_previous: SignInState, data: FormData): Promise<SignInState> {
  const mode = authMode();
  const testAccount = mode === "oauth" ? passwordTestAccount(process.env.BINDU_PASSWORD_TEST_ACCOUNT) : null;
  if (mode !== "development" && !testAccount) return { error: "Password sign-in is disabled." };
  const email = data.get("email"), password = data.get("password");
  ...
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
```

**API handler without rate limiting** — `apps/api/src/http.ts:97-105`

The handler authenticates and routes every request with no rate-limit check before it, so authenticated run creation is unbounded.

```typescript
export function createHandler(client: Client<typeof registry>, provider?: ProviderRouter) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({status: "ok"});
    try {
      if (!url.pathname.startsWith("/api/bindu/")) return notFound();
      const ownerId = await verifyOwner(request.headers.get("authorization"));
```

#### Reachability

The password action and the authenticated create-run endpoint are reachable with no rate limit at any layer.

- **Attacker:** unauthenticated network client (sign-in) and authenticated user (run creation)

- **Entry point:** password sign-in server action or POST /api/bindu/bots/:id/runs

- **Outcome:** unbounded authentication attempts and unbounded paid model turns

#### Severity

**Medium** — An unauthenticated client can repeatedly attempt password sign-in and, once authenticated, can create unlimited runs that each trigger a paid external model call, enabling brute force and repeatable cost/availability amplification of the shared pilot service. Impact is bounded (one configured test account; only the owner own resources plus operator cost), so Medium rather than High.

Additional runtime or deployment evidence could raise or lower this severity.

Impact assessment:
- **Level:** medium
- **Why:** Repeatable cost and availability amplification of the shared pilot service.

Likelihood assessment:
- **Level:** medium
- **Why:** The endpoints are reachable, but production sign-in is limited to one configured test account and Supabase may throttle.

#### Remediation

Add per-IP and per-account rate limiting with lockout/backoff to the password and OAuth sign-in actions, and per-owner rate limiting to the /api/bindu create-run and create-bot endpoints.

Tests:
- Throttle or lock out after repeated failed password sign-ins.
- Reject run creation above the per-owner rate.

Preventive controls:
- Apply a shared rate-limiting layer in front of the web auth actions and the /api/bindu surface.

<a id="finding-2"></a>

### [2] Authenticated users can exhaust the shared API with unbounded request bodies and owner state

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | No body-size limit or per-owner quota exists in the request path, actor state, or Compose/Caddy configuration; the only field bound (a 20 000-character prompt/instructions) applies after the whole body is buffered and parsed. |
| Category | resource-exhaustion |
| CWE | CWE-770 |
| Affected lines | apps/api/src/http.ts:23, apps/api/src/server.ts:32, apps/api/src/state.ts:32, apps/api/src/actor.ts:50 |

#### Summary

The API parses JSON request bodies with no size limit and stores every bot, run and run event in durable owner state without a per-owner quota or retention. An authenticated user can send a very large body or create unlimited bots, runs and events, exhausting the single API process memory and the shared state volume and disrupting every owner.

#### Root Cause

The API has no request-body size limit and no per-owner quotas or retention for durable owner state, so a single authenticated owner can grow both the process memory footprint and the shared state volume without bound.

**JSON body buffered before schema validation** — `apps/api/src/http.ts:23`

request.json() consumes the entire stream with no byte cap before zod applies the small field limits.

```typescript
const body = async <T>(request: Request, schema: z.ZodType<T>) => schema.parse(await request.json());
```

**Node request stream forwarded without a byte cap** — `apps/api/src/server.ts:32-35`

The raw request stream is forwarded to the handler; no Content-Length or streamed byte limit is enforced here or in deploy/Caddyfile.

```typescript
const request = new Request(new URL(req.url ?? "/", "http://localhost"), {
  method:req.method, headers: req.headers as Record<string,string>, signal:abort.signal,
  ...(req.method !== "GET" && req.method !== "HEAD" ? {body:Readable.toWeb(req) as ReadableStream<Uint8Array>, duplex:"half"} : {}),
});
```

**Every run event is appended to durable owner state** — `apps/api/src/state.ts:31-33`

Events are never pruned, so repeated runs grow the actor state without a retention bound.

```typescript
export function emit(state: OwnerState, runId: string, payload: EventPayload) {
  state.events.push({ id: state.nextEventId++, runId, at: new Date().toISOString(), ...payload });
}
```

**Bots and runs are appended without a quota** — `apps/api/src/actor.ts:49-53`

The authenticated create-bot route has no count limit, and createRun appends unbounded runs and events the same way.

```typescript
createBot: (c, name: string, instructions: string, avatar?: BotAvatar) => {
  const bot: Bot = { id: randomUUID(), name, instructions, avatar: avatar ?? { ...defaultAvatar }, createdAt: new Date().toISOString() };
  c.state.bots.push(bot);
  c.state.botEngines[bot.id] = configuredEngine();
  return bot;
},
```

#### Validation

The body helper calls request.json() directly with no size gate, and the create-bot/create-run handlers and emit() append to arrays that are never pruned; no quota, retention or body-limit control exists in the API, Caddy file or Compose overlay.

Validation method: static source trace

**JSON body buffered before schema validation** — `apps/api/src/http.ts:23`

request.json() consumes the entire stream with no byte cap before zod applies the small field limits.

```typescript
const body = async <T>(request: Request, schema: z.ZodType<T>) => schema.parse(await request.json());
```

**Node request stream forwarded without a byte cap** — `apps/api/src/server.ts:32-35`

The raw request stream is forwarded to the handler; no Content-Length or streamed byte limit is enforced here or in deploy/Caddyfile.

```typescript
const request = new Request(new URL(req.url ?? "/", "http://localhost"), {
  method:req.method, headers: req.headers as Record<string,string>, signal:abort.signal,
  ...(req.method !== "GET" && req.method !== "HEAD" ? {body:Readable.toWeb(req) as ReadableStream<Uint8Array>, duplex:"half"} : {}),
});
```

**Every run event is appended to durable owner state** — `apps/api/src/state.ts:31-33`

Events are never pruned, so repeated runs grow the actor state without a retention bound.

```typescript
export function emit(state: OwnerState, runId: string, payload: EventPayload) {
  state.events.push({ id: state.nextEventId++, runId, at: new Date().toISOString(), ...payload });
}
```

**Bots and runs are appended without a quota** — `apps/api/src/actor.ts:49-53`

The authenticated create-bot route has no count limit, and createRun appends unbounded runs and events the same way.

```typescript
createBot: (c, name: string, instructions: string, avatar?: BotAvatar) => {
  const bot: Bot = { id: randomUUID(), name, instructions, avatar: avatar ?? { ...defaultAvatar }, createdAt: new Date().toISOString() };
  c.state.bots.push(bot);
  c.state.botEngines[bot.id] = configuredEngine();
  return bot;
},
```

Assertions:
- request.json() buffers and parses the whole body before zod field limits apply.
- createBot and createRun append to durable owner state with no count limit.
- No request\_body limit or quota exists in deploy/Caddyfile or the Compose overlays.

Limitations:
- The exact exhaustion threshold depends on the deployment host memory and the EBS volume size, which are deployment-supplied.

#### Dataflow

HTTP body -\> server.ts request stream -\> http.ts body()/request.json() -\> actor state arrays (bots, runs, events)

- **Source:** authenticated request body and repeated create-bot/create-run calls

- **Sink:** process memory and the shared durable owner state

- **Outcome:** memory or state-volume exhaustion and API denial of service for all owners

**Node request stream forwarded without a byte cap** — `apps/api/src/server.ts:32-35`

The raw request stream is forwarded to the handler; no Content-Length or streamed byte limit is enforced here or in deploy/Caddyfile.

```typescript
const request = new Request(new URL(req.url ?? "/", "http://localhost"), {
  method:req.method, headers: req.headers as Record<string,string>, signal:abort.signal,
  ...(req.method !== "GET" && req.method !== "HEAD" ? {body:Readable.toWeb(req) as ReadableStream<Uint8Array>, duplex:"half"} : {}),
});
```

**JSON body buffered before schema validation** — `apps/api/src/http.ts:23`

request.json() consumes the entire stream with no byte cap before zod applies the small field limits.

```typescript
const body = async <T>(request: Request, schema: z.ZodType<T>) => schema.parse(await request.json());
```

**Bots and runs are appended without a quota** — `apps/api/src/actor.ts:49-53`

The authenticated create-bot route has no count limit, and createRun appends unbounded runs and events the same way.

```typescript
createBot: (c, name: string, instructions: string, avatar?: BotAvatar) => {
  const bot: Bot = { id: randomUUID(), name, instructions, avatar: avatar ?? { ...defaultAvatar }, createdAt: new Date().toISOString() };
  c.state.bots.push(bot);
  c.state.botEngines[bot.id] = configuredEngine();
  return bot;
},
```

**Every run event is appended to durable owner state** — `apps/api/src/state.ts:31-33`

Events are never pruned, so repeated runs grow the actor state without a retention bound.

```typescript
export function emit(state: OwnerState, runId: string, payload: EventPayload) {
  state.events.push({ id: state.nextEventId++, runId, at: new Date().toISOString(), ...payload });
}
```

#### Reachability

Any verified account reaches the create-bot and create-run endpoints; no quota or size limit applies.

- **Attacker:** authenticated ordinary user with a valid bearer token

- **Entry point:** POST /api/bindu/bots or POST /api/bindu/bots/:id/runs

- **Outcome:** API process OOM or shared state volume exhaustion; other owners requests fail

#### Severity

**Medium** — An ordinary authenticated user reaches the endpoints and can cause repeatable availability loss for the shared API and its shared state volume. Impact is bounded to availability and storage, not disclosure or code execution, so it is Medium rather than High.

Additional runtime or deployment evidence could raise or lower this severity.

Impact assessment:
- **Level:** medium
- **Why:** Repeatable availability loss for the shared API and its state volume.

Likelihood assessment:
- **Level:** high
- **Why:** The endpoints accept unbounded input with only an authenticated token required.

#### Remediation

Enforce a maximum request body size before parsing (a Caddy request\_body max\_size and a Node stream byte counter), reject oversized Content-Length early, and add per-owner quotas plus retention/pruning for bots, runs and events.

Tests:
- Reject a request body above the configured cap before parsing.
- Reject bot or run creation past the per-owner quota.
- Prune run events past the retention bound.

Preventive controls:
- Centralize request-body size and per-owner quota enforcement in the HTTP facade.

<a id="finding-3"></a>

### [3] Fixture authentication loopback enforcement is skipped when BINDU\_PUBLIC\_ORIGIN is unset

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The conditional guard, the fixed tokens and the unconditional wildcard bind are clear in source; exploitability depends on a deployment omitting BINDU\_PUBLIC\_ORIGIN and exposing the API, which the repository shipped path does not do. |
| Category | authentication |
| CWE | CWE-287, CWE-16 |
| Affected lines | apps/api/src/server.ts:14, apps/api/src/server.ts:49, apps/api/src/auth.ts:19 |

#### Summary

Fixture mode accepts the fixed tokens fixture-alice and fixture-bob. The only loopback guard in the API server is conditional on BINDU\_PUBLIC\_ORIGIN being set, while the server always listens on 0.0.0.0. If fixture mode is started without that variable (for example a direct pnpm dev/start run or a custom container), a network attacker can present the public fixture token and act as that owner.

#### Root Cause

Fixture mode is not fail-closed on a missing or non-loopback public origin, and the API listener is not restricted to loopback, so a network-reachable fixture API accepts the fixed tokens.

**Loopback check runs only when the origin is configured** — `apps/api/src/server.ts:14-17`

With BINDU\_PUBLIC\_ORIGIN unset, the fixture-mode origin check is skipped entirely.

```typescript
if (process.env.BINDU_AUTH_MODE === "fixture" && process.env.BINDU_PUBLIC_ORIGIN) {
  const origin = new URL(process.env.BINDU_PUBLIC_ORIGIN);
  if (!["localhost","127.0.0.1","[::1]"].includes(origin.hostname)) throw new Error("Fixture authentication is localhost-only");
}
```

**API always binds 0.0.0.0** — `apps/api/src/server.ts:49`

The listen address is not restricted in fixture or development mode.

```typescript
server.listen(port, "0.0.0.0", () => console.log("Bindu API ready on port", port));
```

**Fixed fixture tokens are accepted as owner IDs** — `apps/api/src/auth.ts:19-21`

The tokens are public in tests and smoke scripts, so possession is not a secret.

```typescript
if (env.BINDU_AUTH_MODE === "fixture") {
  return ["fixture-alice", "fixture-bob"].includes(token) ? token : null;
}
```

#### Validation

server.ts binds 0.0.0.0 unconditionally and only checks the origin hostname when BINDU\_PUBLIC\_ORIGIN is present; auth.ts accepts the fixed tokens in fixture mode. The shipped Compose overlay sets a loopback origin and publishes no API port, which bounds the impact.

Validation method: static source trace

**Loopback check runs only when the origin is configured** — `apps/api/src/server.ts:14-17`

With BINDU\_PUBLIC\_ORIGIN unset, the fixture-mode origin check is skipped entirely.

```typescript
if (process.env.BINDU_AUTH_MODE === "fixture" && process.env.BINDU_PUBLIC_ORIGIN) {
  const origin = new URL(process.env.BINDU_PUBLIC_ORIGIN);
  if (!["localhost","127.0.0.1","[::1]"].includes(origin.hostname)) throw new Error("Fixture authentication is localhost-only");
}
```

**API always binds 0.0.0.0** — `apps/api/src/server.ts:49`

The listen address is not restricted in fixture or development mode.

```typescript
server.listen(port, "0.0.0.0", () => console.log("Bindu API ready on port", port));
```

**Fixed fixture tokens are accepted as owner IDs** — `apps/api/src/auth.ts:19-21`

The tokens are public in tests and smoke scripts, so possession is not a secret.

```typescript
if (env.BINDU_AUTH_MODE === "fixture") {
  return ["fixture-alice", "fixture-bob"].includes(token) ? token : null;
}
```

Assertions:
- The loopback guard is skipped when BINDU\_PUBLIC\_ORIGIN is unset.
- The server always listens on 0.0.0.0.
- Fixture mode accepts the fixed fixture-alice/fixture-bob tokens.

Limitations:
- No repository deployment launches the API via pnpm dev/start without the Docker validate-env gate, so the misconfiguration is not evidenced in the shipped path.

#### Dataflow

network client -\> Authorization: Bearer fixture-alice -\> verifyOwner() fixture branch -\> owner actor for fixture-alice

- **Source:** fixed fixture bearer token

- **Sink:** fixture owner actor state

- **Outcome:** authentication as a fixture owner and access to that owner synthetic data

**Fixed fixture tokens are accepted as owner IDs** — `apps/api/src/auth.ts:19-21`

The tokens are public in tests and smoke scripts, so possession is not a secret.

```typescript
if (env.BINDU_AUTH_MODE === "fixture") {
  return ["fixture-alice", "fixture-bob"].includes(token) ? token : null;
}
```

**Loopback check runs only when the origin is configured** — `apps/api/src/server.ts:14-17`

With BINDU\_PUBLIC\_ORIGIN unset, the fixture-mode origin check is skipped entirely.

```typescript
if (process.env.BINDU_AUTH_MODE === "fixture" && process.env.BINDU_PUBLIC_ORIGIN) {
  const origin = new URL(process.env.BINDU_PUBLIC_ORIGIN);
  if (!["localhost","127.0.0.1","[::1]"].includes(origin.hostname)) throw new Error("Fixture authentication is localhost-only");
}
```

**API always binds 0.0.0.0** — `apps/api/src/server.ts:49`

The listen address is not restricted in fixture or development mode.

```typescript
server.listen(port, "0.0.0.0", () => console.log("Bindu API ready on port", port));
```

#### Reachability

Requires a fixture-mode deployment that omits BINDU\_PUBLIC\_ORIGIN and exposes port 3001.

- **Attacker:** unauthenticated network client able to reach the API port

- **Entry point:** Authorization: Bearer fixture-alice on any /api/bindu route

- **Outcome:** authentication as a fixture owner and access to fixture data

#### Severity

**Low** — The affected data is synthetic fixture state, and the shipped Compose/validate-env path requires a loopback origin and publishes no API port. The weakness requires a non-default fixture deployment that omits BINDU\_PUBLIC\_ORIGIN and exposes port 3001, so the additional unauthorized harm is minor and bounded.

Additional runtime or deployment evidence could raise or lower this severity.

Impact assessment:
- **Level:** low
- **Why:** Only synthetic fixture state is exposed, and the shipped deployment path does not expose the API.

Likelihood assessment:
- **Level:** low
- **Why:** Exploitation requires a non-default fixture deployment that omits the origin variable and exposes the API port.

#### Remediation

Make fixture mode fail closed unless BINDU\_PUBLIC\_ORIGIN is present and loopback, bind the API to 127.0.0.1 in fixture/development mode, and reject non-loopback remote addresses at the handler.

Tests:
- Refuse to start fixture mode without a loopback BINDU\_PUBLIC\_ORIGIN.
- Reject a fixture request from a non-loopback remote address.

Preventive controls:
- Bind the API listener to loopback in fixture/development mode.

<a id="finding-4"></a>

### [4] Web app omits security headers (CSP, frame, HSTS, nosniff)

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | next.config.ts has no headers() and there is no middleware.ts; the only CSP is scoped to the recording-player iframe, not the main app. |
| Category | missing-control |
| CWE | CWE-693, CWE-1021 |
| Affected lines | apps/web/src/app/layout.tsx:6, apps/web/next.config.ts:3 |

#### Summary

The main Next.js app sets no Content-Security-Policy, X-Frame-Options/frame-ancestors, Strict-Transport-Security, or X-Content-Type-Options headers, leaving the app without clickjacking or XSS defense-in-depth.

#### Root Cause

No security-header configuration exists for the main application; the only CSP is the recording-player iframe meta tag.

**Root layout without headers** — `apps/web/src/app/layout.tsx:6-10`

The root layout sets no security headers and no metadata-based CSP.

```typescript
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className="h-full antialiased" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeBootScript }} /></head>
    <body className="min-h-full">{children}</body>
  </html>;
}
```

**Next config without headers** — `apps/web/next.config.ts:3-17`

No headers() function is defined, so no CSP/HSTS/frame/nosniff headers are emitted for the main app.

```typescript
const nextConfig: NextConfig = {
  turbopack: { ... },
  async rewrites() {
    const origin = process.env.BINDU_API_ORIGIN || "http://127.0.0.1:3001";
    return [{ source: "/api/bindu/:path*", destination: `${origin}/api/bindu/:path*` }];
  },
};
```

#### Validation

A search for security-header directives found only the recording-player iframe CSP and the provider nosniff header; next.config.ts has no headers() and there is no middleware.ts.

Validation method: static source search

**Root layout without headers** — `apps/web/src/app/layout.tsx:6-10`

The root layout sets no security headers and no metadata-based CSP.

```typescript
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className="h-full antialiased" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeBootScript }} /></head>
    <body className="min-h-full">{children}</body>
  </html>;
}
```

**Next config without headers** — `apps/web/next.config.ts:3-17`

No headers() function is defined, so no CSP/HSTS/frame/nosniff headers are emitted for the main app.

```typescript
const nextConfig: NextConfig = {
  turbopack: { ... },
  async rewrites() {
    const origin = process.env.BINDU_API_ORIGIN || "http://127.0.0.1:3001";
    return [{ source: "/api/bindu/:path*", destination: `${origin}/api/bindu/:path*` }];
  },
};
```

Assertions:
- No CSP, frame-ancestors, HSTS or nosniff header is emitted for the main app.
- The only CSP is scoped to the recording-player iframe.

Limitations:
- A reverse proxy or CDN could add headers at deployment, which is outside the repository.

#### Dataflow

attacker page -\> frames the authenticated app (no frame-ancestors) ; any XSS primitive -\> unconstrained script (no CSP)

- **Source:** attacker-controlled page or rendered model output

- **Sink:** the authenticated web app

- **Outcome:** clickjacking or unconstrained script execution if an XSS primitive exists

**Root layout without headers** — `apps/web/src/app/layout.tsx:6-10`

The root layout sets no security headers and no metadata-based CSP.

```typescript
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className="h-full antialiased" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeBootScript }} /></head>
    <body className="min-h-full">{children}</body>
  </html>;
}
```

**Next config without headers** — `apps/web/next.config.ts:3-17`

No headers() function is defined, so no CSP/HSTS/frame/nosniff headers are emitted for the main app.

```typescript
const nextConfig: NextConfig = {
  turbopack: { ... },
  async rewrites() {
    const origin = process.env.BINDU_API_ORIGIN || "http://127.0.0.1:3001";
    return [{ source: "/api/bindu/:path*", destination: `${origin}/api/bindu/:path*` }];
  },
};
```

#### Reachability

The missing headers remove defense-in-depth rather than directly enabling a specific exploit.

- **Attacker:** unauthenticated network client

- **Entry point:** any rendered page

- **Outcome:** clickjacking or unconstrained script execution if an XSS primitive exists

#### Severity

**Low** — No demonstrated exploit; this is missing hardening. The app renders model-generated (untrusted) markdown, so the absence of a CSP removes a defense-in-depth layer, and the absence of frame protection permits clickjacking of the authenticated UI. Impact is bounded to defense-in-depth, so Low.

Additional runtime or deployment evidence could raise or lower this severity.

Impact assessment:
- **Level:** low
- **Why:** Defense-in-depth only; no demonstrated exploit.

Likelihood assessment:
- **Level:** low
- **Why:** Requires a separate XSS primitive or a user interaction for clickjacking.

#### Remediation

Add a headers() config (or middleware) emitting a strict CSP, frame-ancestors 'none' (or X-Frame-Options DENY), Strict-Transport-Security, and X-Content-Type-Options: nosniff for the main app.

Tests:
- Assert the main app responses include a CSP and frame-ancestors header.
- Assert HSTS and nosniff headers are present on the main app.

Preventive controls:
- Centralize security headers in a shared Next.js headers() or middleware.
