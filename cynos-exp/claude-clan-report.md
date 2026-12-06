# Security Review: claude-clan

## Scope

Whole-repository Standard scan of claude-clan at revision 319a78b (358 in-scope files per host estimate); architecture mapped from the supplied knowledge base.

- Scan mode: repository
- Target kind: git\_revision
- Target ID: target\_sha256\_52d83f62ffac014e6269d393bf0855d81bcfc5cc9cb231bb0ddfe3316f98953b
- Revision: 319a78b664a4ea7e1ad1e313ba6d224107227ae0
- Included paths: .
- Excluded paths: none

Limitations and exclusions:
- Excluded test files under apps/ and packages/: Excluded from review
- Excluded binary or unreadable files under apps/: Excluded from review
- Excluded pnpm-lock.yaml: Excluded from review
- Excluded docs/, README.md, CLAUDE.md, .claude/skills/\*/SKILL.md, apps/web stylesheets, tokens.css, .gitignore: Excluded from review

### Scan Summary

| Field | Value |
| --- | --- |
| Scan outcome | completed |
| Reportable findings | 18 |
| Severity mix | high: 3, medium: 9, low: 6 |
| Confidence mix | high: 6, medium: 12 |
| Validation mode | not recorded |

Canonical artifacts: `scan-manifest.json` and `findings.json`. This report is a deterministic projection of those files.

## Threat Model

Product 'Claude City' (package name sudo-city) turns a code repository into an isometric 'city' and lets a user act as 'mayor': typed orders are relayed to Claude Agent SDK sessions that read/edit the repo, with a Fastify+WebSocket backend and a Vite/React/Phaser browser client (README.md:1-6, README.md:82-94). Main components: apps/server (Fastify + WS, scans repo, serves world snapshots, relays mayor commands, streams events), apps/web (renderer), apps/desktop (Electron shell that forks the server as a utilityProcess), apps/cli (boots server+web against a path), and packages {worldgen, layout, world, agent, cities, protocol} (README.md:82-94). Normal hosted flow: browser reaches the API through the web origin (Vercel rewrites or Vite proxy), signs in with a GitHub App, imports a repo (shallow clone under cloneRoot), and the server opens a Workspace per user+repo that runs agent sessions whose events are broadcast to sockets for that workspace (apps/web/vercel.json:1-7, apps/web/vite.config.ts:20-24, apps/server/src/routes/repos.ts:88-105, apps/server/src/index.ts:267-292). Deployment modes: hosted multi-tenant server (AWS via SSH deploy, apps/server bound to the loopback host on port 4100 behind a proxy) (.github/workflows/deploy-aws.yml:84-128, apps/server/src/index.ts:39-40); local dev `pnpm dev` server+web (package.json:11, apps/web/vite.config.ts:13-24); desktop single-user Electron that injects SUDO\_CITY\_LOCAL=1 and a per-launch token into a forked server (apps/desktop/src/server.ts:42-58). Production vs test/example: tests exist (e.g. apps/web/src/auth/demo-gate.test.ts, apps/server/test/terminal-security.test.ts) and fixtures under fixtures/repos; docs .claude/skills/\*.SKILL.md are developer docs with no runtime security role.

### Assets

- GitHub user access/refresh tokens that back each session — live authority over a user's repositories; stored encrypted in Postgres sessions rows (apps/server/src/db.ts:29-38, apps/server/src/db.ts:105-121).
- Session bearer id (httpOnly cookie) — authenticates a browser to the REST API and WS ticket minting; 256-bit opaque row id (apps/server/src/db.ts:104-107, apps/server/src/auth-context.ts:65-72).
- GitHub App client secret and client id — authorize code exchange, refresh, and token revocation (packages/cities/src/auth.ts:245-258, apps/server/src/routes/auth.ts:123-131).
- TOKEN\_ENCRYPTION\_KEY — the only secret that turns an encrypted session row back into usable GitHub tokens (apps/server/src/token-cipher.ts:31-44).
- SESSION\_SECRET — HMAC key for the login-flow CSRF `state` (packages/cities/src/auth.ts:202-227).
- ANTHROPIC\_API\_KEY / Claude Code credential — funds every agent session; shared Anthropic budget on hosted deployments (apps/server/src/local-mode.ts:21-29, apps/server/src/policy.ts:14-21).
- DATABASE\_URL — Postgres connection holding users, sessions, spend, imported repos (apps/server/src/db.ts:75-89, .env.example:36-38).
- Per-user working clones and per-user local world store — contain users' private code and uncommitted edits; eviction can delete them (apps/server/src/workspaces.ts:326-334, apps/server/src/workspaces.ts:527-556).
- Budget ceilings / spend ledger — global shared ceiling, per-user lifetime cap, and per-order cap that bound what an order may spend (apps/server/src/budget-ledger.ts:1-63, apps/server/src/workspaces.ts:261-289).
- SUDO\_CITY\_DESKTOP\_TOKEN — the bearer that authorizes the local desktop write API and WS (apps/server/src/local-mode.ts:54-63, apps/server/src/index.ts:83-96).
- Integrity of a target repository and its git remotes — the agent can edit the checkout and run git/gh; credential must not persist in .git/config (apps/server/src/clone.ts:118-139).

### Trust Boundaries

- Browser/renderer -\> web origin proxy -\> Fastify REST: cookie-authenticated requests cross with an httpOnly session cookie; server requires a resolvable session for /api/repos and /api/repos/import and mints WS tickets (apps/server/src/routes/repos.ts:9-25, apps/server/src/routes/auth.ts:105-113, apps/server/src/auth-context.ts:70-72).
- Renderer -\> WebSocket (/ws) -\> server command handler: unauthenticated sockets may browse the demo, but session.auth consumes a single-use ticket that resolves the DB session and sets userId/githubToken on the socket; repo.select requires userId (apps/server/src/index.ts:408-437, apps/server/src/index.ts:487-505, apps/server/src/index.ts:523-530).
- Desktop renderer -\> preload bridge -\> Electron IPC -\> forked server: main-process IPC handlers validate shapes and the server enforces the desktop token + loopback origin on every /api request and on /ws (apps/desktop/src/preload.ts:11-59, apps/server/src/index.ts:83-96, apps/server/src/index.ts:408-418).
- Server -\> Postgres: DATABASE\_URL is consumed by the pg Pool; GitHub tokens are written/read only via TokenCipher so the DB alone is insufficient to act as a user (apps/server/src/db.ts:75-78, apps/server/src/db.ts:143-155, apps/server/src/token-cipher.ts:18-30).
- Server -\> GitHub (OAuth + API): client secret authenticates code exchange/refresh/revocation; user tokens are sent as Bearer to api.github.com (packages/cities/src/auth.ts:245-309, apps/server/src/routes/auth.ts:123-131).
- Server -\> Anthropic Agent SDK: ANTHROPIC\_API\_KEY (or local Claude Code login) funds sessions; the SDK runs outside the command sandbox (apps/server/src/local-mode.ts:21-29, apps/server/src/policy.ts:112-118).
- Agent session -\> repo working tree and shell: canUseTool denies tool targets outside cwd and restricted Bash paths, and a public-deployment sandbox confines filesystem reads/denies secret env vars (packages/agent/src/runner.ts:504-531, packages/agent/src/tools.ts:18-82, apps/server/src/policy.ts:76-123).
- Server -\> git/gh subprocesses and GitHub token in remote URL: clone embeds x-access-token in the clone URL then rewrites origin to a credential-free URL; PR fetch passes an authenticated URL only for one invocation (apps/server/src/clone.ts:16-28, apps/server/src/clone.ts:112-139, packages/cities/src/index.ts:485-508, packages/cities/src/index.ts:519-521).
- Desktop path input -\> filesystem access: repo.openLocal is gated on local mode and the path is resolved/realpath-vetted against forbidden roots and symlink escapes before use (apps/server/src/local-path.ts:71-104, apps/server/src/index.ts:575-601).
- Web origin -\> API host: production reaches the API at https://cc-aws.ahmedfahim.dev through Vercel rewrites; cookie secure flag follows WEB\_ORIGIN scheme (apps/web/vercel.json:1-7, apps/server/src/auth-context.ts:21-22, apps/server/src/auth-context.ts:40-51).

### Attacker Capabilities

- Anonymous network client that can reach the hosted web/API: can open a websocket, browse the shared demo city, and send any well-formed MayorCommand — but cannot select a personal repo (needs userId) and cannot dispatch/permit/travel in the demo when the deployment is public (apps/server/src/index.ts:512-572, apps/server/src/policy.ts:139-154).
- Anonymous visitor able to spend shared Anthropic budget / trigger server work if the demo gate were bypassed; on a public deployment the demo is made read-only and Opus+xhigh/max are removed for exactly this reason (apps/server/src/index.ts:366-368, apps/server/src/index.ts:371-377, apps/server/src/policy.ts:14-44, apps/web/src/auth/demo-gate.ts:18-44).
- Signed-in user (valid GitHub login): can import and open their own repos, run crews in them, spend against the shared global cap and their own per-user cap; authority is scoped to their own userId:repoKey workspaces (apps/server/src/routes/repos.ts:88-105, apps/server/src/index.ts:534-571).
- Local desktop renderer (should be treated as untrusted input): sends terminal create/write/resize, folder picks and settings patches, and repo.openLocal paths; the server does not trust renderer path input and vetts it, and IPC handlers validate arg shapes (apps/server/src/local-path.ts:71, apps/server/src/index.ts:124-171).
- Any holder of the per-launch desktop token would gain the full local write API and terminal IPC surface, because local mode's only gate is that token (apps/server/src/local-mode.ts:54-63, apps/server/src/index.ts:83-96).
- A crew's Bash tool could reach other users' clones or server secrets on a shared box if the sandbox were absent; on a public deployment failIfUnavailable sandbox, per-workspace allowRead, and secret-env denial are the compensating controls (apps/server/src/policy.ts:46-123).
- A DB-write attacker without TOKEN\_ENCRYPTION\_KEY cannot mint usable tokens (AES-GCM authenticated, no plaintext fallback) (apps/server/src/token-cipher.ts:27-30, apps/server/src/token-cipher.ts:61-91).

### Security Objectives

- Only a resolvable, non-revoked session may act as a user; session ids are opaque 256-bit ids looked up by row and revocable (apps/server/src/db.ts:104-107, apps/server/src/db.ts:123-168, apps/server/src/db.ts:185-187).
- WebSocket authority is granted only by consuming a single-use, short-TTL ticket minted from a cookie-authenticated request; the raw session id is never held by page JS (apps/server/src/ticket-store.ts:16-32, apps/server/src/routes/auth.ts:100-113).
- Per-user workspace isolation: a workspace key is `${userId}:${repoKey}` and repo clone paths are traversal-checked under cloneRoot (apps/server/src/workspaces.ts:350-397, apps/server/src/workspaces.ts:326-334).
- Events are delivered only to sockets whose workspaceKey matches and (for deltas) that subscribed (apps/server/src/event-routing.ts:16-31, apps/server/src/index.ts:267-292).
- GitHub tokens are encrypted at rest (AES-256-GCM, HKDF-derived key) and never stored in git remotes after clone (apps/server/src/token-cipher.ts:46-59, apps/server/src/clone.ts:112-139).
- Budget invariants: concurrent turns cannot oversubscribe a ceiling; the persistent per-user spend is authoritative and absent read is not treated as zero (apps/server/src/budget-ledger.ts:33-47, apps/server/src/workspaces.ts:269-289, apps/server/src/workspaces.ts:315-320).
- Agent file/shell access stays inside the session cwd; sandbox denies neighbour clones, server checkout and system secret paths, and denies secret env vars, failing closed when unavailable (packages/agent/src/runner.ts:509-531, apps/server/src/policy.ts:88-123).
- Local mode fails closed: a \>=32-char desktop token is required and validated with timingSafeEqual, and origin must be loopback:port (apps/server/src/local-mode.ts:54-63, apps/server/src/index.ts:58-66, apps/server/src/index.ts:68-81, apps/server/src/index.ts:83-96).
- Outbound navigation is restricted to http(s) links opened in the OS browser; the app window refuses to navigate away from the local server (apps/desktop/src/main.ts:39-44, apps/desktop/src/main.ts:75-89).

### Assumptions

- Hosted deployment serves through a same-origin proxy: the httpOnly session cookie is only set for the app origin, so the API must be reached via the web origin; direct cross-origin use needs VITE\_API\_URL and an allowed CORS origin (apps/web/vite.config.ts:16-24, apps/server/src/index.ts:44-52, apps/server/src/auth-context.ts:51-54).
- GitHub App must have 'Expire user authorization tokens' enabled: the code treats a token response without expires\_in as misconfiguration (packages/cities/src/auth.ts:39-57) (.env.example:13).
- Public deployment requires SUDO\_CITY\_PUBLIC\_DEPLOYMENT to be set and bubblewrap installed for sandbox failIfUnavailable; the docs say to leave it unset only for local development (apps/server/src/policy.ts:46-61, .env.example:51-56).
- Documentation vs code discrepancy: .env.example says desktop BYOK keys are in the macOS Keychain-backed store and that the desktop 'scrubs ANTHROPIC\_API\_KEY in subscription mode'; the desktop config writes config.json mode 0o600 and uses safeStorage when available, falling back to base64 plaintext if encryption is unavailable (apps/desktop/src/config.ts:71-80, apps/desktop/src/config.ts:63-69) — the strong Keychain guarantee is conditional, not unconditional.
- Documentation vs code discrepancy: .env.example:40-42 says WEB\_ORIGIN is used for the post-login redirect and CORS and defaults to Vite's dev origin; code uses it for redirect target, secure-cookie derivation and CORS, and auth-context.buildAuthContext requires it (apps/server/src/auth-context.ts:29-54).
- Documentation vs code discrepancy: README says PR cities list via `gh` and the crew posts reviews through Bash with a permit (README.md:66-80); the server also has a GitHubApiClient path that can list PRs/issues and post reviews with a token directly (packages/cities/src/index.ts:220-238, packages/cities/src/index.ts:240-258, packages/cities/src/index.ts:260-290, apps/server/src/workspace.ts:358).
- Desktop config default creditMode is 'subscription' with perOrderCapUsd 5 / monthlyCapUsd 50, but the caps are only injected into the server env when creditMode === 'api-key' (apps/desktop/src/config.ts:19-25, apps/desktop/src/server.ts:60-76).
- Local cloneRoot resolves to \<tmpdir\>/sudocity and the desktop store root is Electron userData; hosted per-user clones live under one shared root, which is why sandbox allowRead is per-workspace (apps/server/src/index.ts:178-184, apps/desktop/src/server.ts:55-57, apps/server/src/policy.ts:88-111).
- Unknown/assumption: the exact external proxy/CDN and systemd unit (sudo-city.service) configuration, TLS termination, and whether login is enabled in a given deployment are not in the evidence pack; login-disabled servers expose only the demo city (apps/server/src/index.ts:134-142).
- Unknown: web client-side gate modules (gate.ts, demo-gate.ts) are defense-in-depth helpers; the authoritative enforcement is server-side demoIsLocked/policyAllows/requireCity (apps/web/src/auth/gate.ts:24-32, apps/server/src/index.ts:366-368, apps/server/src/index.ts:371-377, apps/server/src/index.ts:640-658).

## Findings

This report omits details for 2 informational findings. See `findings.json` or export the findings as SARIF or CSV.

| Finding | Severity | Confidence | Detailed write-up |
| --- | --- | --- | --- |
| [GitHub installation token exposed in git process argv to other tenants](#finding-1) | high | medium | inline below |
| [Repo-controlled .sudocity/worktrees symlink makes pruneWorktrees delete files outside the workspace](#finding-2) | high | medium | inline below |
| [Bash path/metadata filter is lexical-only and the sandbox leaves /proc and egress open](#finding-3) | high | medium | inline below |
| [GitHub access token can persist in origin when an existing clone is reused](#finding-4) | medium | medium | inline below |
| [Any user's import can evict another tenant's workspace, deleting their sessions and on-disk agent work](#finding-5) | medium | medium | inline below |
| [Local folder vetting misses user credential stores and macOS /private config aliases](#finding-6) | medium | high | inline below |
| [No rate limiting on REST or WebSocket enables anonymous rescan and connection exhaustion](#finding-7) | medium | high | inline below |
| [Public demo read-only gate leaves unauthenticated server-work and shared GitHub quota commands reachable](#finding-8) | medium | high | inline below |
| [Concurrent sessions across workspaces can oversubscribe global and per-user budget ceilings](#finding-9) | medium | medium | inline below |
| [Demo workspace root bypasses local-path vetting and is reachable by the renderer](#finding-10) | medium | medium | inline below |
| [Login CSRF: OAuth callback accepts missing state and finish hop is not bound to the initiating browser](#finding-11) | medium | high | inline below |
| [SQLite world store inside the clone is opened through symlinks, letting one workspace read and rewrite another user's world state](#finding-12) | medium | medium | inline below |
| [Demo lock does not cover session close/interrupt/rename/unarchive/subscribe](#finding-13) | low | medium | inline below |
| [Allow-always on Bash skips the restricted-command check for the rest of the session](#finding-14) | low | medium | inline below |
| [Attacker-writable issue body is rendered as Markdown once the mayor takes the issue](#finding-15) | low | medium | inline below |
| [Desktop API key stored base64-encoded when safeStorage is unavailable](#finding-16) | low | high | inline below |
| [Terminal IPC starts a shell in any renderer-supplied directory and falls back to home](#finding-17) | low | high | inline below |
| [PR diff is embedded in a markdown code fence without escaping, letting PR content render as markdown links/images](#finding-18) | low | medium | inline below |

### Confidence Scale

| Label | Meaning |
| --- | --- |
| high | Direct evidence supports the finding with no material unresolved blocker. |
| medium | Evidence supports a plausible issue, but material runtime or reachability proof remains. |
| low | Evidence is incomplete and the item is retained only for explicit follow-up. |

<a id="finding-1"></a>

### [1] GitHub installation token exposed in git process argv to other tenants

| Field | Value |
| --- | --- |
| Severity | high |
| Confidence | medium |
| Confidence rationale | The argv exposure is directly visible in the source. Reaching it requires the attacker's crew Bash to run during another tenant's clone or PR fetch (clone window up to 5 minutes, fetch much shorter) and assumes the platform leaves /proc/\<pid\>/cmdline readable to same-UID processes, which is the Linux default; neither condition was demonstrated at runtime. |
| Category | sensitive-information-exposure |
| CWE | CWE-214, CWE-522 |
| Affected lines | apps/server/src/clone.ts:28, apps/server/src/clone.ts:35, packages/cities/src/index.ts:519, packages/cities/src/index.ts:500, apps/server/src/policy.ts:89 |

#### Summary

cloneRepo and fetchPullRequestHead pass the user's GitHub installation token inside an https://x-access-token:\<token\>@github.com URL as a git command-line argument. On the shared multi-tenant host the token therefore appears in /proc/\<pid\>/cmdline, which other tenants' crews can read with an ordinary command such as `ps aux` or `pgrep -af git`. The sandbox denyRead list does not include /proc or the server user's home, so the OS-level confinement that stops crews reading a neighbour's clone does not stop them reading another user's live token while a clone or PR fetch runs.

#### Root Cause

A secret is passed as a command-line argument instead of via an fd, environment indirection, or credential helper, and the confinement policy does not deny /proc or the process table.

**token embedded in clone URL** — `apps/server/src/clone.ts:28-35`

The credentialised URL is a direct argv element of the spawned git process, so the token is world-readable in that process's command line for the whole clone.

```
const remote = `https://x-access-token:${options.githubToken}@github.com/${options.owner}/${options.name}.git`;
...
const child = spawn(
  "git",
  ["clone", "--progress", "--depth=50", "--single-branch", remote, options.destination],
```

**per-invocation authenticated remote in argv** — `packages/cities/src/index.ts:498-503`

PR fetches repeat the same argv exposure whenever a review city is built for a private repo.

```
const remote =
  slug && githubToken ? authenticatedRemote(slug, githubToken) : "origin";
await execFileAsync(
  "git",
  ["fetch", remote, `pull/${pr.number}/head:${localRef}`],
```

**sandbox deny list lacks /proc and HOME** — `apps/server/src/policy.ts:89-110`

cloneRoot and a handful of /etc paths are denied, but /proc and the server user's home are not, so a neighbouring crew can still read process command lines.

```
const denyRead = Array.from(
  new Set([
    workspace.cloneRoot,
    ...SYSTEM_SECRET_PATHS,
    ...(serverRoot && serverRoot !== workspace.repoPath ? [serverRoot] : []),
  ]),
);
```

#### Validation

The argv exposure is directly visible in the source. Reaching it requires the attacker's crew Bash to run during another tenant's clone or PR fetch (clone window up to 5 minutes, fetch much shorter) and assumes the platform leaves /proc/\<pid\>/cmdline readable to same-UID processes, which is the Linux default; neither condition was demonstrated at runtime. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/clone.ts:28, apps/server/src/clone.ts:35, packages/cities/src/index.ts:519, packages/cities/src/index.ts:500, apps/server/src/policy.ts:89, but no expanded source-to-sink narrative was recorded.

#### Reachability

Tenant A dispatches a crew whose Bash samples the process table during tenant B's clone/PR fetch and reads x-access-token from argv, then uses B's token to read B's private repositories and post reviews.

- **Attacker:** Signed-in user running a crew in their own workspace on the shared host

- **Entry point:** crew Bash tool (self-approved)

- **Outcome:** Another tenant's GitHub installation token and its repository/PR-write authority

#### Severity

**High** — A signed-in user (lower-trust actor operating an admitted untrusted crew workload) can obtain another user's reusable GitHub installation token, which grants read of that user's private repositories and pull-request write. That is cross-tenant access to sensitive customer code and reusable credentials, matching the high-access/high-impact bar; the practical ceiling is bounded by the token's GitHub App scopes (Contents read, Pull requests write, Issues read) rather than full account takeover.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Do not place the token in argv. Feed it through a credential helper (GIT\_ASKPASS script reading an fd, or `git -c credential.helper=` pointed at a short-lived helper), or use `git http.extraHeader` passed via a config file descriptor, and pass only the token-free URL on the command line. Independently, add /proc and the server user's home to the sandbox denyRead set so crews cannot read the host process table or operator credentials.

<a id="finding-2"></a>

### [2] Repo-controlled .sudocity/worktrees symlink makes pruneWorktrees delete files outside the workspace

| Field | Value |
| --- | --- |
| Severity | high |
| Confidence | medium |
| Confidence rationale | The code path is directly readable: the root is joined from repoPath without realpath containment, readdir follows the symlink, and removeWorktree unconditionally rm -rf's. What is not evidenced is the production service account's write permissions on the target directories and git's core.symlinks setting; both are defaults (Linux checkout preserves symlinks) but unverified at runtime. |
| Category | path-traversal |
| CWE | CWE-59, CWE-61 |
| Affected lines | packages/cities/src/index.ts:610, packages/cities/src/index.ts:617, packages/cities/src/index.ts:625, packages/cities/src/index.ts:606, apps/server/src/workspace.ts:876, apps/server/src/workspace.ts:374, apps/server/src/workspaces.ts:364 |

#### Summary

pruneWorktrees() computes the worktree root as \<repoPath\>/.sudocity/worktrees and then readdir()s it, `git worktree remove`s and `rm -rf`s every entry not in the kept city-id set. Nothing resolves that path or checks it is still inside the clone. The clone is attacker-controlled repository content, and git checks out a tracked `.sudocity` directory or `.sudocity/worktrees` symlink as a symlink, so a signed-in user who imports such a repository makes the server process read and delete through an attacker-chosen directory. refreshRoster() calls pruneWorktrees() on every Workspace.open, so plain import is enough; ensureMainWorktree()/ensureWorktree() also mkdir and `git worktree add` through the same symlinked path, so the same primitive writes attacker-chosen content there.

#### Root Cause

A directory whose contents are checked out from an untrusted repository is used as a trusted local path. The worktree root (and the world store) is derived from repoPath with no realpath/containment check, and the destructive prune does not reject symlinked components.

**Worktree root is a path inside the attacker-controlled clone, joined without realpath/containment** — `packages/cities/src/index.ts:610-626`

readdir(root) follows a symlinked root, and every entry whose name is not a current city id is passed to removeWorktree.

```
export async function pruneWorktrees(
  repoPath: string,
  keep: ReadonlySet<string>,
): Promise<void> {
  const root = join(repoPath, ".sudocity", "worktrees");
  let entries: string[];
  try {
    entries = await readdir(root);
  } catch {
    return;
  }

  await Promise.all(
    entries
      .filter((entry) => !keep.has(entry))
      .map((entry) => removeWorktree(repoPath, entry)),
  );
```

**removeWorktree unconditionally recursive-deletes the resolved path** — `packages/cities/src/index.ts:595-607`

The git command is best-effort and swallowed; the rm is unconditional, so entries that are not even worktrees are deleted.

```
export async function removeWorktree(
  repoPath: string,
  cityId: string,
): Promise<void> {
  const path = worktreePath(repoPath, cityId);
  await execFileAsync("git", ["worktree", "remove", "--force", path], {
    cwd: repoPath,
  }).catch(() => {
    // Already removed, or never created -- either way there's nothing left
    // to clean up via git.
  });
  await rm(path, { recursive: true, force: true });
}
```

**refreshRoster prunes on every workspace open** — `apps/server/src/workspace.ts:876-878`

Workspace.open() calls refreshRoster() (line 374), so an import alone reaches the prune.

```
    await pruneWorktrees(this.repoPath, keep).catch((error: unknown) => {
      this.log.warn({ error, workspace: this.key }, "Failed to prune stale PR worktrees");
    });
```

**Excluding the world dir from git does not remove a tracked .sudocity entry** — `apps/server/src/workspace.ts:411-421`

Only .git/info/exclude is written; a symlink already checked out from the repository stays in place.

```
  private async hideWorldStoreFromGit(): Promise<void> {
    const excludePath = join(this.repoPath, ".git", "info", "exclude");
    try {
      const existing = await readFile(excludePath, "utf8").catch(() => "");
      if (existing.split("\n").includes(WORLD_STORE_DIR)) {
        return;
      }
      await mkdir(dirname(excludePath), { recursive: true });
      await writeFile(
        excludePath,
        `${existing}${existing.endsWith("\n") || !existing ? "" : "\n"}${WORLD_STORE_DIR}\n`,
      );
```

#### Validation

The code path is directly readable: the root is joined from repoPath without realpath containment, readdir follows the symlink, and removeWorktree unconditionally rm -rf's. What is not evidenced is the production service account's write permissions on the target directories and git's core.symlinks setting; both are defaults (Linux checkout preserves symlinks) but unverified at runtime. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at packages/cities/src/index.ts:610, packages/cities/src/index.ts:617, packages/cities/src/index.ts:625, packages/cities/src/index.ts:606, apps/server/src/workspace.ts:876, apps/server/src/workspace.ts:374, apps/server/src/workspaces.ts:364, but no expanded source-to-sink narrative was recorded.

#### Reachability

Reachable without any special privilege: the only gate is a successful git clone of the attacker's own repository, which contains the symlink as ordinary tracked content.

- **Attacker:** Signed-in user with a GitHub login, importing a repository they control

- **Entry point:** POST /api/repos/import { fullName } -\> WorkspaceManager.openUserRepo -\> Workspace.open

- **Outcome:** Recursive deletion (and, via ensureMainWorktree/ensureWorktree, creation) of files in a directory chosen by repository content, as the server user

#### Severity

**High** — A signed-in user (ordinary external account in the hosted deployment) gains recursive deletion of entries in a directory of their choosing, executed as the server process, plus file creation there via git worktree add. That crosses the workspace boundary into the host filesystem and can destroy other tenants' worktrees, application files or service state. Impact is capped only by the Unix permissions of the server user, which the evidence pack does not fix, so the assessment stays High rather than Critical.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Resolve .sudocity with realpath (and each entry) and refuse to operate unless the result is inside the resolved repoPath; skip symlinked entries in pruneWorktrees; pass delete operations a directory handle validated at open time. Better, create the world store and worktrees outside the checkout (a per-user storeRoot as the desktop path already does) so repository content can never name server-side paths.

<a id="finding-3"></a>

### [3] Bash path/metadata filter is lexical-only and the sandbox leaves /proc and egress open

| Field | Value |
| --- | --- |
| Severity | high |
| Confidence | medium |
| Confidence rationale | The lexical matching, the missing /proc deny, and the open-egress default are directly visible in source; runtime reachability and the actual credential values are not demonstrated. |
| Category | injection |
| CWE | CWE-20, CWE-918 |
| Affected lines | packages/agent/src/tools.ts:63, packages/agent/src/runner.ts:520, apps/server/src/policy.ts:63, apps/server/src/policy.ts:119 |

#### Summary

isRestrictedBashCommand blocks sensitive paths and cloud metadata by matching literal substrings in the raw command. Its path patterns require a separator plus a leading slash, so relative forms (proc/1/environ), /./proc/1/environ, and decimal or encoded metadata addresses (e.g. 2852039166) are not matched. The public sandbox denyRead also omits /proc, and network egress is fully open unless an allowlist is set, so a crew can reach the server process environment (DATABASE\_URL, TOKEN\_ENCRYPTION\_KEY, ANTHROPIC\_API\_KEY) or EC2 instance-role credentials outside the repository boundary.

#### Root Cause

A raw-string denylist is the Bash boundary, with no canonicalization, backed by a sandbox that does not deny /proc and does not block egress by default.

**Path and metadata matches are literal and slash-anchored** — `packages/agent/src/tools.ts:63-72`

The first two patterns need a separator plus a leading slash before the path fragment; the third matches only the dotted-quad IP. Neither proc/1/environ, /./proc/1/environ, nor a decimal/encoded metadata address matches.

```
const RESTRICTED_BASH_PATTERNS = [
  // System runtime, environment & secret configuration paths
  /(?:^|[\s"'`=;&|])\/(?:run|proc|sys|root|etc\/systemd|etc\/environment|etc\/default|etc\/shadow|etc\/sudoers|etc\/security|var\/run|var\/log)(?:[\s"'`=;&|/]|$)/i,
  // Out-of-workspace traversals targeting sensitive files or directories
  /(?:^|[\s"'`=;&|])(?:\.\.\/)+.*(?:\.env|sudo-city|\/run|\/proc|\/etc|\/root)/i,
  // Cloud metadata services (AWS IMDS, GCP metadata, Azure instance metadata)
  /169\.254\.169\.254|metadata\.google\.internal|fd00:ec2::254/i,
  // Process debugging / inspection of host memory
  /(?:^|[\s"'`=;&|])(?:gdb|lldb|ptrace|strace|ltrace)\b/i,
];
```

**The filter consumes the raw command string** — `packages/agent/src/runner.ts:520-531`

No canonicalization or path resolution happens before matching.

```
if (
  toolName === "Bash" &&
  isRecord(input) &&
  typeof input.command === "string" &&
  isRestrictedBashCommand(input.command)
) {
  return {
    behavior: "deny",
    message: "Access denied: command references restricted system paths or out-of-workspace secrets.",
    toolUseID: options.toolUseID,
  };
}
```

**Denied system paths omit /proc** — `apps/server/src/policy.ts:63-74`

SYSTEM\_SECRET\_PATHS lists /run and /var/run but not /proc.

```
export const SYSTEM_SECRET_PATHS = [
  "/run", "/etc/systemd", "/etc/default", "/etc/environment",
  "/etc/shadow", "/etc/sudoers", "/etc/security",
  "/root", "/var/run", "/var/log",
] as const;
```

**denyRead is built only from those roots** — `apps/server/src/policy.ts:88-110`

denyRead contains cloneRoot, SYSTEM\_SECRET\_PATHS, and the server root, but no /proc, so a readable /proc/1/environ is not excluded.

```
const serverRoot = workspace.serverRoot ?? env.SUDO_CITY_REPO;
const denyRead = Array.from(
  new Set([
    workspace.cloneRoot,
    ...SYSTEM_SECRET_PATHS,
    ...(serverRoot && serverRoot !== workspace.repoPath ? [serverRoot] : []),
  ]),
);
...
denyRead,
allowRead: [workspace.repoPath],
```

**Network egress is open without an allowlist** — `apps/server/src/policy.ts:119-121`

With no allowlist the sandbox has no network section, so the process can reach the metadata service by another spelling.

```
...(allowedDomains.length > 0
  ? { network: { allowedDomains, strictAllowlist: true } }
  : {}),
```

#### Validation

The lexical matching, the missing /proc deny, and the open-egress default are directly visible in source; runtime reachability and the actual credential values are not demonstrated. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at packages/agent/src/tools.ts:63, packages/agent/src/runner.ts:520, apps/server/src/policy.ts:63, apps/server/src/policy.ts:119, but no expanded source-to-sink narrative was recorded.

#### Reachability

crew Bash -\> regex miss -\> /proc or metadata -\> credentials

- **Attacker:** Signed-in user directing their own crew on a public deployment

- **Entry point:** SessionRunner.canUseTool Bash path (packages/agent/src/runner.ts:520)

- **Outcome:** Reads host process environment or instance-role credentials outside the repository

#### Severity

**High** — A signed-in user can direct their own crew to run an evasive command, so the access is real and unprivileged. The consequence is reading server secrets or EC2 instance-role credentials, which could reach High, but it stays Medium because the evidence pack does not confirm that /proc/\<server-pid\>/environ is readable inside the sandbox, the instance role’s powers, or IMDSv2 enforcement.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Stop treating command-text matching as the boundary: deny /proc and the full home and system secret set in the sandbox, block egress at the network level on public deployments, and require IMDSv2 with hop limit 1.

<a id="finding-4"></a>

### [4] GitHub access token can persist in origin when an existing clone is reused

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | The control gap on the reuse path is clearly established by source, but the result depends on a partially-created .git surviving an interrupted/failed clone; no runtime reproduction of that intermediate state is present in the evidence. |
| Category | credential-exposure |
| CWE | CWE-312 |
| Affected lines | apps/server/src/clone.ts:28, apps/server/src/clone.ts:112, apps/server/src/workspaces.ts:370 |

#### Summary

cloneRepo embeds the user's GitHub installation token in the clone URL and relies on stripRemoteCredentials to rewrite origin after a fully successful clone. If the clone is interrupted (e.g. the 5-minute timeout) or otherwise fails after git has created .git, cloneRepo throws without rewriting origin. A later openUserRepo sees .git and reuses the checkout without verifying or repairing its origin, so the live token-bearing URL remains in .git/config for the lifetime of the clone.

#### Root Cause

The credential-removal control is coupled to the successful-return path of cloneRepo, while the reuse path in openUserRepo trusts any pre-existing .git without validating its origin.

**Credentialed URL passed to git clone, written to .git/config** — `apps/server/src/clone.ts:28-35`

git clone persists this URL verbatim into the destination's .git/config. stripRemoteCredentials exists specifically because that file would otherwise hold the token.

```
  const remote = `https://x-access-token:${options.githubToken}@github.com/${options.owner}/${options.name}.git`;

try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "git",
        ["clone", "--progress", "--depth=50", "--single-branch", remote, options.destination],
```

**Credential-free rewrite only runs after clone returns successfully** — `apps/server/src/clone.ts:112-115`

The catch block above (lines 93-110) throws after any non-zero exit or timeout, so this rewrite does not execute for interrupted clones.

```
  await stripRemoteCredentials(
    options.destination,
    `https://github.com/${options.owner}/${options.name}.git`,
  );
```

**Existing .git is reused without re-checking origin** — `apps/server/src/workspaces.ts:370-382`

A reused clone skips cloneRepo entirely, so stripRemoteCredentials never repairs a credential-bearing origin.

```
      const alreadyCloned = await access(join(repoPath, ".git"))
        .then(() => true)
        .catch(() => false);
      if (alreadyCloned) {
        options.onProgress?.("reusing existing clone");
      } else {
        await cloneRepo({
          owner: options.owner,
          name: options.name,
          destination: repoPath,
          githubToken: options.githubToken,
          onProgress: options.onProgress,
        });
```

#### Validation

The control gap on the reuse path is clearly established by source, but the result depends on a partially-created .git surviving an interrupted/failed clone; no runtime reproduction of that intermediate state is present in the evidence. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/clone.ts:28, apps/server/src/clone.ts:112, apps/server/src/workspaces.ts:370, but no expanded source-to-sink narrative was recorded.

#### Reachability

cloneRepo writes the credential, the cleanup is skipped on failure, and openUserRepo reuses the clone without re-running the cleanup.

- **Attacker:** Signed-in user (or a later process/agent that can read the affected clone on the shared host).

- **Entry point:** POST /api/repos/import, or repo.select reopening the persisted clone path.

- **Outcome:** The user's live GitHub installation token remains readable from .git/config until eviction or a fresh successful clone.

#### Severity

**Medium** — The violation breaks the explicit invariant that GitHub tokens are never stored in git remotes, and the residual value is a live reusable installation token at rest in a shared clone root. The impact is bounded because the token belongs to the importer and, on a correctly configured public deployment, the per-workspace sandbox denies neighboring crews read access to cloneRoot.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

On the reuse path in openUserRepo, verify and normalize `git remote get-url origin` before opening the workspace (or always call stripRemoteCredentials with a rebuilt credential-free URL for the validated owner/name) and confirm the token is absent. Better, teach cloneRepo a finally-style cleanup and ensure a failed/partial clone cannot enter the reuse path without origin repair.

<a id="finding-5"></a>

### [5] Any user's import can evict another tenant's workspace, deleting their sessions and on-disk agent work

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | The eviction pool, the per-user-only candidate set for the personal cap, the main-checkout-only dirty check and the recursive delete are all direct source reads. What is not evidenced is how often the hosted instance actually reaches 80 concurrent workspaces; the global cap constant and the LRU behaviour are clear, the production occupancy is not. |
| Category | authorization |
| CWE | CWE-639, CWE-284 |
| Affected lines | apps/server/src/workspaces.ts:496, apps/server/src/workspaces.ts:501, apps/server/src/workspaces.ts:512, apps/server/src/workspaces.ts:553, apps/server/src/workspace.ts:435, apps/server/src/workspace.ts:411, packages/cities/src/index.ts:614 |

#### Summary

The hosted workspace cap is process-wide and the eviction pool is every non-demo workspace, not the requesting user's. Opening a repo at the 80-workspace ceiling calls evictLru over all tenants' keys, picks the oldest that looks clean, and rm -rf's that workspace's clone. Dirtiness is checked with `git status --porcelain` only in the main checkout; a workspace's PR/issue worktrees live under the git-excluded `.sudocity/worktrees`, and the whole `.sudocity/world.db` session store lives inside the clone. So a tenant's live agent edits and entire session history are destroyed as 'clean', triggered by a different user's import. A tenant cannot evict another's workspace alone (per-user cap is 4), but once the process is at its 80-workspace ceiling any import does, so many accounts or ordinary busy-period churn is enough.

#### Root Cause

Workspace eviction is scoped to the process instead of the acting user, and 'has work to lose' is computed from the main checkout only, so another tenant's store and worktree edits are treated as disposable.

**Global-cap eviction runs over every tenant's workspace keys** — `apps/server/src/workspaces.ts:496-510`

The caller supplies only userId, yet the global branch considers keys owned by other users and evicts the oldest clean one.

```
  private async evictIfNeeded(userId: number): Promise<void> {
    const userKeys = this.workspaceKeysForUser(userId);
    if (userKeys.length >= PER_USER_WORKSPACE_CAP) {
      await this.evictLru(userKeys);
    }
    const nonDemoCount = [...this.workspaces.keys()].filter(
      (key) => key !== DEMO_KEY && !isLocalWorkspaceKey(key),
    ).length;
    if (nonDemoCount >= GLOBAL_WORKSPACE_CAP) {
      const allNonDemoKeys = [...this.workspaces.keys()].filter(
        (key) => key !== DEMO_KEY && !isLocalWorkspaceKey(key),
      );
      await this.evictLru(allNonDemoKeys);
    }
  }
```

**Victim selection and deletion are not scoped to the requester** — `apps/server/src/workspaces.ts:512-545`

No userId is compared with the victim's key; an idle workspace is a valid victim regardless of owner.

```
  private async evictLru(candidateKeys: readonly string[]): Promise<void> {
    const candidates = candidateKeys
      .map((key) => this.workspaces.get(key))
      .filter(
        (workspace): workspace is Workspace =>
          workspace !== undefined && !workspace.hasRunningAgent(),
      )
      .map((workspace) => ({ key: workspace.key, lastUsedAt: workspace.lastUsedAt, workspace }));

    const chosen = await chooseEvictionVictim(candidates, (candidate) =>
      candidate.workspace.hasUncommittedChanges(),
    );
    if (!chosen) {
      return;
    }
    ...
    await this.evict(chosen.victim.key);
```

**Eviction recursively deletes the clone, including .sudocity/world.db and worktrees** — `apps/server/src/workspaces.ts:539-555`

repoPath contains the SQLite session store and all worktrees, so the entire tenant state goes with it.

```
  private async evict(key: string): Promise<void> {
    const workspace = this.workspaces.get(key);
    if (!workspace || key === DEMO_KEY) {
      return;
    }
    this.workspaces.delete(key);
    await workspace.dispose();
    if (!workspace.deletable) {
      ...
      return;
    }
    await rm(workspace.repoPath, { recursive: true, force: true }).catch((error: unknown) => {
      this.log.warn({ error, key }, "Failed to remove an evicted workspace's clone");
    });
```

**Dirtiness is only the main checkout; worktree edits are invisible** — `apps/server/src/workspace.ts:435-451`

A workspace whose only unsaved work is inside .sudocity/worktrees (the writable issue city) reports clean, and a git failure also reports clean.

```
  async hasUncommittedChanges(): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync("git", ["status", "--porcelain"], {
        cwd: this.repoPath,
        maxBuffer: 8 * 1024 * 1024,
        timeout: 15_000,
      });
      return stdout.trim().length > 0;
    } catch (error) {
      // A missing or broken checkout has no work to protect, and treating it
      // as dirty would make it unevictable and wedge the cap.
      ...
      return false;
    }
```

**Issue cities live in a writable worktree under the excluded store directory** — `packages/cities/src/index.ts:595-607`

removeWorktree deletes worktreePath() = \<repoPath\>/.sudocity/worktrees/\<cityId\> (index.ts:402-404) wholesale; that directory is git-excluded by workspace.ts:411-421, so worktree edits never appear in the main checkout's `git status`.

```
export async function removeWorktree(
  repoPath: string,
  cityId: string,
): Promise<void> {
  const path = worktreePath(repoPath, cityId);
```

#### Validation

The eviction pool, the per-user-only candidate set for the personal cap, the main-checkout-only dirty check and the recursive delete are all direct source reads. What is not evidenced is how often the hosted instance actually reaches 80 concurrent workspaces; the global cap constant and the LRU behaviour are clear, the production occupancy is not. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/workspaces.ts:496, apps/server/src/workspaces.ts:501, apps/server/src/workspaces.ts:512, apps/server/src/workspaces.ts:553, apps/server/src/workspace.ts:435, apps/server/src/workspace.ts:411, packages/cities/src/index.ts:614, but no expanded source-to-sink narrative was recorded.

#### Reachability

The eviction decision never consults the requester's identity, so the destructive action lands on whichever tenant is LRU at the moment the cap is crossed.

- **Attacker:** Signed-in user at a hosted deployment, alone or with a handful of accounts

- **Entry point:** POST /api/repos/import / repo.select -\> WorkspaceManager.openUserRepo -\> evictIfNeeded

- **Outcome:** Recursive deletion of another tenant's clone, session store and uncommitted worktree edits

#### Severity

**Medium** — Crosses the per-user boundary to destroy another tenant's workspace: their clone, their session/transcript store and any uncommitted work in their PR/issue worktrees. Impact is real data loss and repeatable disruption rather than disclosure or code execution, and it requires the shared process to be at its 80-workspace ceiling (\>=20 signed-in accounts holding the 4-workspace per-user cap, or equivalent concurrent load), which is why this is Medium and not High.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Scope eviction to the requesting user (evict only own keys, or reject the open when the host is full), and compute dirtiness across the workspace's worktrees (git status in each .sudocity/worktrees entry, or count them as dirty). Persist sessions outside repoPath (per-user storeRoot) so eviction is a rebuild, not a history loss.

<a id="finding-6"></a>

### [6] Local folder vetting misses user credential stores and macOS /private config aliases

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | The denylist contents and the realpath re-check are directly visible; /etc being a symlink to /private/etc on macOS is standard, and the code already special-cases /private/var for temp dirs, showing it knows the aliasing exists. Which credential files a given user has is environment-dependent. |
| Category | path-traversal |
| CWE | CWE-22, CWE-552 |
| Affected lines | apps/server/src/local-path.ts:18, apps/server/src/local-path.ts:40, apps/server/src/local-path.ts:84, apps/server/src/index.ts:584 |

#### Summary

validateLocalPath authorizes a directory by rejecting a fixed denylist. The list covers /etc but not its macOS canonical form /private/etc, and covers ~/.ssh, ~/.aws, ~/.claude, ~/.config but not other credential-bearing home directories such as ~/.kube, ~/.docker, ~/.npmrc, ~/.netrc or ~/.gnupg. Any child of home that is not named passes, so a renderer path can open a directory holding reusable cloud/registry credentials as an agent workspace.

#### Root Cause

A denylist of sensitive roots stands in for a positive check that the directory is a project, and the denylist is incomplete for home credential stores and /private aliases.

**Only a short, fixed set of home and system roots is denied** — `apps/server/src/local-path.ts:18-38`

Home children not named here pass. ~/.kube, ~/.docker, ~/.npmrc and ~/.netrc all hold credentials and are absent; /private/etc is absent too.

```
const forbiddenExact = new Set(
  [
    "/",
    "/System",
    "/Library",
    "/usr",
    "/bin",
    "/sbin",
    "/etc",
    "/var",
    "/private",
    "/Applications",
    "/Volumes",
    home,
    join(home, "Library"),
    join(home, ".ssh"),
    join(home, ".claude"),
    join(home, ".config"),
    join(home, ".aws"),
  ].map((value) => resolve(value)),
);
```

**Prefix denials also omit /private** — `apps/server/src/local-path.ts:40-50`

No /private entry, so canonicalized macOS paths under /private escape the prefix rule.

```
const forbiddenPrefixes = [
  "/System",
  "/Library",
  "/usr",
  "/bin",
  "/sbin",
  "/etc",
  "/var",
  "/Applications",
  "/Volumes",
].map((value) => resolve(value));
```

**Realpath is re-checked against the same incomplete sets** — `apps/server/src/local-path.ts:84-90`

A symlink to /etc resolves to /private/etc, which isForbidden does not match. Symlink handling is correct; the root list is not.

```
const path = await realpath(lexicalPath).catch(() => undefined);
if (!path) {
  return { rejected: "not-found" };
}
if (isForbidden(path)) {
  return { rejected: "forbidden" };
}
```

#### Validation

The denylist contents and the realpath re-check are directly visible; /etc being a symlink to /private/etc on macOS is standard, and the code already special-cases /private/var for temp dirs, showing it knows the aliasing exists. Which credential files a given user has is environment-dependent. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/local-path.ts:18, apps/server/src/local-path.ts:40, apps/server/src/local-path.ts:84, apps/server/src/index.ts:584, but no expanded source-to-sink narrative was recorded.

#### Reachability

No gate beyond the vet for paths not on the list; requires a crew turn to read contents.

- **Attacker:** Desktop renderer, which the packet authorizes to send repo.openLocal paths.

- **Entry point:** apps/server/src/index.ts:584 repo.openLocal handling.

- **Outcome:** Directory disclosure outside the intended project roots, including reusable credentials.

#### Severity

**Medium** — The desktop renderer is the packet's attacker and can send repo.openLocal. On macOS the packaged target, /private/etc and home credential directories are not matched; opening one exposes it to an unsandboxed local agent that may read and exfiltrate reusable credentials. It needs the attacker to know a sensitive path and to use a crew turn, and it does not by itself cross the OS user boundary, so it is bounded below High.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Require the directory to be a git repository (or an explicit user-picked allowlist entry) and deny by default outside project roots. Add /private/etc and common credential directories (~/.kube, ~/.docker, ~/.npmrc, ~/.netrc, ~/.gnupg) as defense in depth rather than relying on enumeration.

<a id="finding-7"></a>

### [7] No rate limiting on REST or WebSocket enables anonymous rescan and connection exhaustion

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | Source shows no rate-limiting plugin (apps/server/package.json) and direct unthrottled execution of rescan (apps/server/src/workspaces.ts:947-959) and roster refresh (apps/server/src/workspaces.ts:804-882) from anonymous WS commands; full-service-DoS magnitude is not proven. |
| Category | resource-exhaustion |
| CWE | CWE-770, CWE-400 |
| Affected lines | apps/server/src/index.ts:452, apps/server/src/index.ts:661, apps/server/src/index.ts:873, apps/server/src/workspaces.ts:947, apps/server/package.json:13 |

#### Summary

The server registers no rate limiter on REST routes or the /ws message handler. An anonymous client can open many sockets and repeatedly send world.request or city.refresh against the shared demo workspace, driving full repository scans, git subprocesses, and roster refreshes without per-IP or global throttling.

#### Root Cause

No application-level request or connection rate limit is applied, and expensive demo commands are not throttled or gated server-side.

**WS messages are processed with no rate limit** — `apps/server/src/index.ts:452-456`

Every parsed message reaches the command handler without per-socket, per-IP, or global rate limiting.

```
  socket.on("message", (payload: RawData) => {
    queue = queue.then(() => handleMessage(payload)).catch((error: unknown) => {
      app.log.error({ error }, "Unhandled error in the WS message queue");
    });
  });
```

**Anonymous world.request triggers a full repository scan** — `apps/server/src/index.ts:661-673`

This command is not gated by demoIsLocked or authentication, so a visitor on the shared demo workspace can repeatedly request expensive rescans.

```
      case "world.request": {
        if (!requireCity(data.cityId)) {
          break;
        }
        void workspace.rescanWorld(data.cityId).catch((error: unknown) => {
          app.log.error({ error }, "World rescan failed");
          send(socket, {
            kind: "error",
            code: "WORLD_SCAN_FAILED",
            message: error instanceof Error ? error.message : "Repository scan failed",
          });
        });
        break;
      }
```

**rescanWorld regenerates the full world map** — `apps/server/src/workspaces.ts:947-959`

generateWorld calls scanRepository over the checkout; the only deduplication is the in-flight pendingScan promise, so a client can keep one scan running continuously by re-issuing the command after completion.

```
  async rescanWorld(cityId: CityId): Promise<GameEvent | undefined> {
    const city = this.registry.get(cityId);
    if (!city) {
      return undefined;
    }
    city.pendingScan ??= this.generateWorld(city.id, city.cwd).finally(() => {
      city.pendingScan = undefined;
    });
    city.snapshot = await city.pendingScan;
    const event = this.createWorldEvent(city, city.snapshot);
    this.onEvent(city.id, event.sessionId, event);
    return event;
  }
```

#### Validation

Source shows no rate-limiting plugin (apps/server/package.json) and direct unthrottled execution of rescan (apps/server/src/workspaces.ts:947-959) and roster refresh (apps/server/src/workspaces.ts:804-882) from anonymous WS commands; full-service-DoS magnitude is not proven. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/index.ts:452, apps/server/src/index.ts:661, apps/server/src/index.ts:873, apps/server/src/workspaces.ts:947, apps/server/package.json:13, but no expanded source-to-sink narrative was recorded.

#### Reachability

The path has no authentication or rate-limiting control, so the command reaches scanRepository once the demo workspace is selected.

- **Attacker:** Anonymous network client that can reach the hosted web/API and open a websocket

- **Entry point:** GET /ws followed by MayorCommand world.request or city.refresh

- **Outcome:** Repeatable CPU, disk, and subprocess load on the shared server checkout; connection fan-out and memory growth from unthrottled sockets

#### Severity

**Medium** — This is a credible unauthenticated resource-exhaustion path on a shared service: the demo world.request path performs a full scan of the server's checkout with no server-side debounce, and no request or connection cap limits repeated trigger and fan-out. The harm is contained to service/CPU disruption rather than data compromise.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Add per-IP/per-socket rate limits to Fastify REST routes (for example @fastify/rate-limit) and a token-bucket or global command budget for incoming WS messages. Gate or server-side debounce unauthenticated world.request and city.refresh, and cap concurrent WebSocket connections globally.

<a id="finding-8"></a>

### [8] Public demo read-only gate leaves unauthenticated server-work and shared GitHub quota commands reachable

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | The unauthenticated WebSocket handler path, the missing demoIsLocked checks, and the shared-token roster fetch are all directly visible in source. |
| Category | resource-consumption |
| CWE | CWE-400 |
| Affected lines | apps/server/src/index.ts:366, apps/server/src/index.ts:661, apps/server/src/index.ts:873, packages/cities/src/index.ts:188, apps/server/src/index.ts:873, apps/server/src/index.ts:366, apps/server/src/workspace.ts:804, apps/server/src/workspace.ts:947 |

#### Summary

demoIsLocked is checked before session.open, session.send, session.configure, permit.resolve and non-main city.travel, but not before world.request, diff.request or city.refresh. On a public deployment an unauthenticated websocket therefore retains the demo workspace and can repeatedly run full repository scans (git ls-files, git log/numstat, reading every source file), request diffs, and invoke refreshRoster. refreshRoster on the demo uses GitHubApiClient's process-wide GITHUB\_TOKEN fallback, so anonymous requesters can also burn the shared GitHub API quota. (Also reported by baseline\_auditor as demo-unauthenticated-work-trigger.)

#### Root Cause

The public-demo gate is applied only to a manually enumerated subset of commands. Other commands that make the server do work were not added to the gate, despite operating on the same unauthenticated shared workspace.

**The demo lock covers only the demo workspace and demoInteractive flag** — `apps/server/src/index.ts:366-368`

This guard must be explicitly applied per command; commands that omit it are unauthenticated on the shared demo.

```
function demoIsLocked(workspace: Workspace): boolean {
  return workspace.key === demoWorkspace.key && !crewPolicy.demoInteractive;
}
```

**world.request triggers a full repository scan without a demo lock** — `apps/server/src/index.ts:661-673`

The main demo city already exists, so an anonymous socket can drive rescanWorld() on the server's own checkout repeatedly.

```
      case "world.request": {
        if (!requireCity(data.cityId)) {
          break;
        }
        void workspace.rescanWorld(data.cityId).catch((error: unknown) => {
          app.log.error({ error }, "World rescan failed");
          send(socket, {
            kind: "error",
            code: "WORLD_SCAN_FAILED",
            message: error instanceof Error ? error.message : "Repository scan failed",
          });
        });
        break;
      }
```

**city.refresh invokes roster refresh without a demo lock** — `apps/server/src/index.ts:873-878`

refreshRoster lists PRs/issues and local worktrees; unlike travel, it is not one of the actions demoIsLocked blocks.

```
      case "city.refresh":
        void workspace.refreshRoster().catch((error: unknown) => {
          app.log.error({ error }, "Failed to refresh the city roster");
          send(socket, { kind: "error", code: "CITY_NOT_FOUND", message: "Failed to refresh open pull requests." });
        });
        break;
```

#### Validation

The unauthenticated WebSocket handler path, the missing demoIsLocked checks, and the shared-token roster fetch are all directly visible in source. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/index.ts:366, apps/server/src/index.ts:661, apps/server/src/index.ts:873, packages/cities/src/index.ts:188, apps/server/src/index.ts:873, apps/server/src/index.ts:366, apps/server/src/workspace.ts:804, apps/server/src/workspace.ts:947, but no expanded source-to-sink narrative was recorded.

#### Reachability

handleMessage -\> workspace.refreshRoster/rescanWorld, no demoIsLocked check

- **Attacker:** Anonymous network client connected to /ws

- **Entry point:** MayorCommand city.refresh and world.request with workspaceKey demo

- **Outcome:** Repeated server filesystem/git scans and GitHub API requests using shared credentials

#### Severity

**Medium** — An anonymous network client can trigger repeated, expensive server-side work even though the deployment's stated control makes the demo "read-only". The impact is resource exhaustion and shared GitHub rate-limit/CPU consumption; it does not directly spend the Anthropic budget or expose data, so High is not justified.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Apply demoIsLocked (or an equivalent unauthenticated-work policy) to world.request, diff.request, and city.refresh on the demo workspace for public deployments, and avoid using the process-wide GITHUB\_TOKEN for anonymous-triggerable roster work.

<a id="finding-9"></a>

### [9] Concurrent sessions across workspaces can oversubscribe global and per-user budget ceilings

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | The code path is fully traced, but exploitation was not executed and the amount actually billed depends on the Anthropic SDK's maxBudgetUsd enforcement and concurrency in the live deployment. |
| Category | resource-consumption |
| CWE | CWE-770 |
| Affected lines | apps/server/src/workspaces.ts:466, apps/server/src/workspace.ts:348, apps/server/src/budget-ledger.ts:22, packages/agent/src/runner.ts:221, apps/server/src/workspaces.ts:262, apps/server/src/budget-ledger.ts:33, apps/server/src/workspace.ts:737, apps/server/src/workspaces.ts:20 |

#### Summary

Each Workspace derives its BudgetLedger ceiling from WorkspaceManager.remainingBudgetFor(), which is the configured ceiling minus only settled/recorded spend. Active reservations are held in per-Workspace BudgetLedger maps, not in a process-global or per-user shared ledger. As a result two or more workspaces (or two server instances sharing the durable ledger) can each reserve the full remaining global/per-user allowance at the same time, and each SDK query is granted that reserved amount as maxBudgetUsd. Concurrent turns can therefore spend a multiple of the configured ceiling. (Also reported by baseline\_auditor as budget-ceiling-per-workspace-reservation.)

#### Root Cause

The shared global and per-user budget ceilings are evaluated independently for each Workspace, while reservations live only in that Workspace's local BudgetLedger map. No process-global reservation counter (or durable, cross-instance reservation) serializes the grants.

**Manager global ceiling counts settled workspace spend, not active reservations** — `apps/server/src/workspaces.ts:169-187`

The global ceiling sent into workspaces excludes reservations still in flight, since spentUsd() is only updated when sessions settle.

```
  private totalSpent(): number {
    return [...this.workspaces.values()].reduce(
      (total, workspace) => total + workspace.spentUsd(),
      0,
    );
  }

  /** Rationed across every open workspace's spend, not per-workspace. */
  remainingBudget(): number {
    if (this.uncapped) {
      return Number.POSITIVE_INFINITY;
    }
    if (this.budgetPolicy.kind === "local-api-key") {
      return Math.max(0, this.budgetPolicy.capUsd! - this.totalSpent());
    }
    if (this.budgetPolicy.kind === "hosted") {
      return Math.max(0, this.budgetPolicy.globalMaxUsd - this.totalSpent());
    }
    return Number.POSITIVE_INFINITY;
  }
```

**Each workspace receives the same remainingBudget callback but builds an independent BudgetLedger** — `apps/server/src/workspace.ts:348-352`

BudgetLedger is constructed inside every Workspace, so reservations are scoped to one workspace rather than the shared global/per-user allowance.

```
    this.ledger = new BudgetLedger(
      this.remainingBudget,
      (amountUsd) => this.onSpend?.(amountUsd),
      options.uncappedBudget ?? false,
    );
```

**Availability subtracts only this workspace's reservations** — `apps/server/src/budget-ledger.ts:22-30`

A sibling Workspace's concurrent reservation is invisible here, yet it draws from the same shared remainingBudget() call.

```
  available(): number {
    if (this.uncapped) {
      return Number.POSITIVE_INFINITY;
    }
    const reserved = [...this.reservations.values()].reduce(
      (total, amount) => total + amount,
      0,
    );
    return Math.max(0, this.ceiling() - reserved);
  }
```

#### Validation

The code path is fully traced, but exploitation was not executed and the amount actually billed depends on the Anthropic SDK's maxBudgetUsd enforcement and concurrency in the live deployment. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/workspaces.ts:466, apps/server/src/workspace.ts:348, apps/server/src/budget-ledger.ts:22, packages/agent/src/runner.ts:221, apps/server/src/workspaces.ts:262, apps/server/src/budget-ledger.ts:33, apps/server/src/workspace.ts:737, apps/server/src/workspaces.ts:20, but no expanded source-to-sink narrative was recorded.

#### Reachability

workspaces.buildWorkspace -\> Workspace.open -\> BudgetLedger.available/reserve -\> SessionRunner.open -\> query({ maxBudgetUsd })

- **Attacker:** Signed-in GitHub user with valid OAuth session

- **Entry point:** WebSocket session.open for multiple selected repositories

- **Outcome:** Concurrent Anthropic orders each funded up to the full shared ceiling

#### Severity

**Medium** — A signed-in attacker can open several repositories (per-user workspace cap is 4, each workspace allows 3 running sessions) and dispatch concurrent orders that each receive maxBudgetUsd equal to the full remaining shared ceiling. With default SUDO\_CITY\_MAX\_BUDGET\_USD=1 this yields up to ~12x the intended spend for one user and multiplies further across users, crossing the primary cost/billing boundary. The source establishes the complete reservation flow; runtime demonstration is not present but the SDK accepts maxBudgetUsd directly.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Hold reservations in a single WorkspaceManager-scoped (and, for multi-instance deployments, DB-backed/atomic) ledger shared by every Workspace and every user allowance. Re-evaluate the remaining allowance when each queued turn begins, not only at first query open, and include both granted reservations and settled spend in the available calculation.

<a id="finding-10"></a>

### [10] Demo workspace root bypasses local-path vetting and is reachable by the renderer

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | openDemo's lack of vetting and the interactive local demo are directly visible. The resolved demoRepoPath depends on the launch cwd, which is not established here; a Finder-launched macOS app commonly runs with cwd '/', making the condition likely. |
| Category | path-traversal |
| CWE | CWE-22, CWE-552 |
| Affected lines | apps/server/src/index.ts:108, apps/server/src/index.ts:341, apps/server/src/index.ts:512, apps/server/src/workspaces.ts:291 |

#### Summary

The demo workspace is opened from SUDO\_CITY\_REPO ?? INIT\_CWD ?? process.cwd() with no validateLocalPath call, while the same directories (home, '/') are forbidden for repo.openLocal. In local mode the demo is interactive and repo.select('demo') needs no auth, so if the resolved root is the home directory or '/', the renderer can dispatch a crew whose cwd is that root and whose tool confinement treats everything under it as inside the workspace.

#### Root Cause

Two paths into the same filesystem boundary apply different controls: repo.openLocal vets the path, openDemo does not.

**Demo root is taken from env or the process cwd with no vet** — `apps/server/src/index.ts:108`

No validateLocalPath call guards this value, unlike repo.openLocal.

```
const demoRepoPath = process.env.SUDO_CITY_REPO ?? process.env.INIT_CWD ?? process.cwd();
```

**Demo workspace is opened directly from that path** — `apps/server/src/index.ts:341`

openDemo builds a workspace over the unvetted path; locally the sandbox is undefined and crews are interactive.

```
const demoWorkspace = await workspaces.openDemo(demoRepoPath);
```

**Selecting the demo needs no authentication** — `apps/server/src/index.ts:512-521`

A renderer socket can point at the demo workspace without a userId, then open a session there.

```
if (data.repoKey === "demo") {
  clients.set(socket, {
    workspaceKey: demoWorkspace.key,
    cityId: "main",
    userId: currentState.userId,
    githubToken: currentState.githubToken,
    subscriptions: new Set(),
  });
  sendWorkspaceState(socket, demoWorkspace, "main");
  return;
}
```

#### Validation

openDemo's lack of vetting and the interactive local demo are directly visible. The resolved demoRepoPath depends on the launch cwd, which is not established here; a Finder-launched macOS app commonly runs with cwd '/', making the condition likely. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/index.ts:108, apps/server/src/index.ts:341, apps/server/src/index.ts:512, apps/server/src/workspaces.ts:291, but no expanded source-to-sink narrative was recorded.

#### Reachability

Requires the demo root to resolve to a sensitive directory; the missing vet makes that possible.

- **Attacker:** Desktop renderer with the WS bridge.

- **Entry point:** apps/server/src/index.ts:512 demo repo.select and :675 session.open.

- **Outcome:** Full-tree read/exfiltration by an agent, or startup-wide scan/resource exhaustion.

#### Severity

**Medium** — If the desktop sidecar's cwd resolves to home or /, this exposes the whole tree to an unsandboxed demo crew and also makes startup scan the entire tree (resource exhaustion). The exact cwd of the forked utility process is not in the evidence, so the impact is conditional; the missing vet is definite.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Run the demo root through validateLocalPath, or refuse to start the demo workspace when the root is home or '/'. Bind the demo workspace to a bundled sample repository instead of an ambient cwd.

<a id="finding-11"></a>

### [11] Login CSRF: OAuth callback accepts missing state and finish hop is not bound to the initiating browser

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | high |
| Confidence rationale | The source establishes the reachable path and the missing controls: state is optional at the callback (routes/auth.ts:34-43) and /api/auth/finish validates only ticket presence (routes/auth.ts:68-81). No origin/state binding exists on either hop. |
| Category | csrf |
| CWE | CWE-352 |
| Affected lines | apps/server/src/routes/auth.ts:26, apps/server/src/routes/auth.ts:68, apps/server/src/routes/auth.ts:74, packages/cities/src/auth.ts:145 |

#### Summary

The GitHub login flow performs a code exchange and installs a session cookie without binding either hop to the browser that started the flow. /auth/github/callback only validates the state when present, and /api/auth/finish accepts any valid one-time code delivered by URL. An anonymous attacker can therefore cause a victim's browser to adopt the attacker's GitHub session and carry out app activity under the attacker's identity.

#### Root Cause

The login flow is not bound to the browser that initiated it: the OAuth state check degrades to no check when state is absent, and the cookie-setting finish hop consumes an unbound one-time code.

**Callback validates state only when provided** — `apps/server/src/routes/auth.ts:40-43`

An absent state passes this check, so the GitHub code is exchanged and a session is created without proving the callback was initiated by this browser.

```
      if (state && !verifyState(state, auth.stateSecret, new Date())) {
        await reply.code(400).send({ error: "Invalid or expired state" });
        return;
      }
```

**Finish endpoint installs the session cookie from a bare URL code** — `apps/server/src/routes/auth.ts:68-81`

The one-time code is a bearer URL parameter: whoever opens it gets the corresponding session cookie, with no check that the opener started the login.

```
  app.get<{ Querystring: { code?: string } }>("/api/auth/finish", async (request, reply) => {
    const sessionId = request.query.code ? auth.loginCodes.consume(request.query.code) : undefined;
    if (!sessionId) {
      await reply.redirect(`${auth.webOrigin}/#session-error=1`);
      return;
    }
    reply.setCookie(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      secure: auth.secureCookies,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
    });
    await reply.redirect(auth.webOrigin);
  });
```

#### Validation

The source establishes the reachable path and the missing controls: state is optional at the callback (routes/auth.ts:34-43) and /api/auth/finish validates only ticket presence (routes/auth.ts:68-81). No origin/state binding exists on either hop. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/routes/auth.ts:26, apps/server/src/routes/auth.ts:68, apps/server/src/routes/auth.ts:74, packages/cities/src/auth.ts:145, but no expanded source-to-sink narrative was recorded.

#### Reachability

Reachable once the attacker obtains a short-lived code from their own login; exploitation requires the victim to open the crafted URL.

- **Attacker:** Anonymous network client that can reach the hosted web/API and deliver a crafted link to a browsing user

- **Entry point:** GET /api/auth/finish?code=\<attacker one-time code\> through the web origin, or GET /auth/github/callback?code=\<attacker code\> with state omitted

- **Outcome:** Victim's browser now holds the attacker's GitHub session; subsequent authenticated API calls, imports, orders, and transcripts are scoped to the attacker's identity

#### Severity

**Medium** — A lower-trust anonymous network attacker can perform login CSRF with only a victim click. The result is a session that belongs to the attacker, so the victim's prompts, imports, and transcript activity in that session are attributed to and readable by the attacker. The impact is bounded because the victim's own GitHub token/repos are not automatically loaded and a broader account takeover requires the victim to then grant that access.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Require the OAuth state on the plain authorize callback and reject missing/invalid state there. Bind /api/auth/finish to the initiating browser with a state/nonce or a short-lived same-site cookie instead of accepting a bare URL code; keep any intentionally lenient install-chain handling isolated from the login/cookie-setting path.

<a id="finding-12"></a>

### [12] SQLite world store inside the clone is opened through symlinks, letting one workspace read and rewrite another user's world state

| Field | Value |
| --- | --- |
| Severity | medium |
| Confidence | medium |
| Confidence rationale | The store path, the missing containment check and the transcript read path are all visible in source. Not verified at runtime: git preserving the symlink on checkout (the Linux default), the deployment's cloneRoot value, and whether SQLite opens a victim file already held open by the victim's workspace (same process, so expected to work). |
| Category | authorization |
| CWE | CWE-59, CWE-668 |
| Affected lines | apps/server/src/workspace.ts:353, packages/world/src/index.ts:120, apps/server/src/workspace.ts:760, apps/server/src/workspace.ts:1211, apps/server/src/workspaces.ts:364 |

#### Summary

For hosted user repos the Workspace world store is \<repoPath\>/.sudocity/world.db, and Workspace.open writes it, restores sessions from it and emits events into it. SQLiteWorldStore only mkdir's the dirname and opens the path: it never checks that .sudocity resolves inside the clone. Because the clone is repository content, a tracked `.sudocity` symlink can point at another tenant's `<cloneRoot>/<userId>/<owner>/<name>/.sudocity`, whose path is predictable from the public numeric GitHub id and repo slug. Opening the attacker's workspace then restores the victim's sessions into it, so the attacker's roster lists the victim's session ids, session.subscribe / transcript returns the victim's events, and rename/close/open-session write into the victim's world.db.

#### Root Cause

The per-workspace world store is placed inside repository content and opened without symlink containment, so the tenant whose workspace is opened chooses which world.db is read and written.

**Hosted store path is chosen inside the attacker-controlled clone** — `apps/server/src/workspace.ts:353-357`

No storeRoot is passed for hosted user repos (buildWorkspace), so the DB lives in the checkout.

```
    this.store = new SQLiteWorldStore(
      options.storeRoot
        ? join(options.storeRoot, "world.db")
        : join(this.repoPath, ".sudocity", "world.db"),
    );
```

**The store opens the joined path directly; only the dirname is created** — `packages/world/src/index.ts:120-129`

mkdirSync recursive accepts an existing symlinked directory and DatabaseSync follows the symlink, opening/creating the target.

```
  constructor(databasePath: string) {
    mkdirSync(dirname(databasePath), { recursive: true });
    this.database = new DatabaseSync(databasePath);
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
    `);
```

**Sessions restored from the store become the workspace roster** — `apps/server/src/workspace.ts:760-771`

Any session row in the linked DB is adopted by the attacker's workspace, and sendWorkspaceState ships those summaries to the attacker's socket.

```
  private restoreSessions(): void {
    for (const record of this.store.loadSessions()) {
      if (this.sessions.get(record.sessionId)) {
        continue;
      }
      const activeStatus = ["starting", "thinking", "working", "awaiting-permit", "compacting"]
        .includes(record.status)
        ? "idle"
        : record.status;
      this.sessions.add({
        sessionId: record.sessionId,
        cityId: record.cityId as CityId,
```

**Transcript read is keyed only by sessionId in that store** — `apps/server/src/workspace.ts:1211-1221`

Once the victim's session ids are in the attacker's registry, transcript() serves their stored events.

```
  transcript(
    sessionId: string,
    afterSequence?: number,
  ): { events: GameEvent[]; fromSequence: number; hasMore: boolean } | undefined {
    if (!this.sessions.get(sessionId)) {
      return undefined;
    }
    const page = this.store.readEventPage(sessionId, { afterSequence });
```

#### Validation

The store path, the missing containment check and the transcript read path are all visible in source. Not verified at runtime: git preserving the symlink on checkout (the Linux default), the deployment's cloneRoot value, and whether SQLite opens a victim file already held open by the victim's workspace (same process, so expected to work). Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/workspace.ts:353, packages/world/src/index.ts:120, apps/server/src/workspace.ts:760, apps/server/src/workspace.ts:1211, apps/server/src/workspaces.ts:364, but no expanded source-to-sink narrative was recorded.

#### Reachability

Requires guessing the victim's numeric id and repo slug and the victim having an open clone; no victim interaction beyond using the product.

- **Attacker:** Signed-in user, importing a repository they control

- **Entry point:** POST /api/repos/import -\> Workspace.open -\> SQLiteWorldStore -\> restoreSessions/transcript

- **Outcome:** Read of another tenant's session transcripts and write access to their world state

#### Severity

**Medium** — Crosses the per-user workspace boundary in both directions: reading another user's session transcripts (repository code, prompts, tool output) and injecting or altering rows in their world store. It is Medium rather than High because exploitation needs the victim's numeric GitHub id plus the exact canonical owner/name of an imported repo, the victim must currently have a clone on disk, and the read is limited to world.db rather than arbitrary files.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Keep the world store out of the checkout (create a per-user storeRoot keyed by userId+repoKey, as local folders already do) and, before opening it, realpath both the store directory and repoPath and require containment. Reject a tracked `.sudocity` symlink at clone time instead of excluding it from git.

<a id="finding-13"></a>

### [13] Demo lock does not cover session close/interrupt/rename/unarchive/subscribe

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The missing checks are visible by comparison with the gated branches. The realised impact depends on whether the demo workspace holds any sessions at all on the given deployment (restored archives vs a freshly empty demo). |
| Category | broken-access-control |
| CWE | CWE-862 |
| Affected lines | apps/server/src/index.ts:767, apps/server/src/index.ts:793, apps/server/src/index.ts:679 |

#### Summary

The sibling authorization gap: session.open, session.send, session.configure and permit.resolve return SIGN\_IN\_REQUIRED on a locked demo, but session.close, session.interrupt, session.rename, session.unarchive and session.subscribe do not consult demoIsLocked. Because the demo workspace is a single shared instance every anonymous visitor joins, an anonymous client can close, interrupt, rename, unarchive and read the transcript of any session that exists in the demo workspace (for example sessions persisted in .sudocity/world.db and restored on boot, or ones left by signed-in visitors), rather than only browsing the map.

#### Root Cause

Authorization is attached to individual command branches rather than enforced for the whole workspace class, so lifecycle commands that mutate or read shared demo state were missed.

**session.open is demo-gated** — `apps/server/src/index.ts:679-682`

Shows the intended control on a lifecycle-adjacent operation.

```
if (demoIsLocked(workspace)) {
  sendSignInRequired(socket, "dispatch a crew");
  break;
}
```

**session.close has no demo gate** — `apps/server/src/index.ts:767-781`

An anonymous demo socket can close any demo session id it can name or list.

```
case "session.close": {
  if (!(await workspace.closeSession(data.sessionId))) {
```

**session.subscribe returns transcripts with no demo gate** — `apps/server/src/index.ts:793-812`

Lets an anonymous visitor read the demo session transcript stream.

```
case "session.subscribe": {
  const transcript = workspace.transcript(data.sessionId, data.afterSequence);
```

#### Validation

The missing checks are visible by comparison with the gated branches. The realised impact depends on whether the demo workspace holds any sessions at all on the given deployment (restored archives vs a freshly empty demo). Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/server/src/index.ts:767, apps/server/src/index.ts:793, apps/server/src/index.ts:679, but no expanded source-to-sink narrative was recorded.

#### Reachability

Anonymous visitor selects the demo, lists sessions, then subscribes to or closes/renames them.

- **Attacker:** Anonymous network client

- **Entry point:** WebSocket /ws demo session commands

- **Outcome:** Tampering with and reading shared demo session state

#### Severity

**Low** — The violation lets an anonymous visitor tamper with and read shared demo sessions, but the demo is explicitly a shared, credential-free surface and on a locked public deployment it does not accumulate live work; the harm is limited to demo-state tampering and exposure of demo transcript content, with no path to another tenant's private workspace.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Apply the same demoIsLocked guard to session.close, session.interrupt, session.rename, session.unarchive and session.subscribe when the current workspace is the locked demo, or make the demo workspace per-socket/read-only at the data layer.

<a id="finding-14"></a>

### [14] Allow-always on Bash skips the restricted-command check for the rest of the session

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The session-scoped addRules for toolName Bash is visible in source; that the SDK stops calling canUseTool for auto-allowed calls follows from the permission-rule contract but was not executed here. |
| Category | access-control |
| CWE | CWE-863 |
| Affected lines | packages/agent/src/runner.ts:520, packages/agent/src/runner.ts:597 |

#### Summary

canUseTool runs isRestrictedBashCommand on each Bash input, but when the mayor answers allow-always the runner installs a session-scoped addRules allow for the whole Bash tool. The SDK then auto-approves later Bash calls without consulting canUseTool, so commands referencing restricted paths bypass the regex that is meant to stop them.

#### Root Cause

Tool-level blanket approval is broader than the per-command filter, so allow-always bypasses the filter.

**Restricted Bash check runs only in canUseTool** — `packages/agent/src/runner.ts:520-531`

The check is reached only when the SDK asks canUseTool about a Bash call.

```
if (
  toolName === "Bash" &&
  isRecord(input) &&
  typeof input.command === "string" &&
  isRestrictedBashCommand(input.command)
) {
  return {
    behavior: "deny",
    message: "Access denied: command references restricted system paths or out-of-workspace secrets.",
    toolUseID: options.toolUseID,
  };
}
```

**Allow-always adds a session-wide Bash allow rule** — `packages/agent/src/runner.ts:596-612`

The rule allows toolName Bash at session scope, so later Bash commands are auto-approved without the regex check.

```
const updatedPermissions =
  decision === "allow-always"
    ? ([
        {
          type: "addRules",
          rules: [{ toolName: permit.tool }],
          behavior: "allow",
          destination: "session",
        },
      ] satisfies PermissionUpdate[])
    : undefined;
permit.resolve({
  behavior: "allow",
  toolUseID: toolCallId,
  updatedPermissions,
});
```

#### Validation

The session-scoped addRules for toolName Bash is visible in source; that the SDK stops calling canUseTool for auto-allowed calls follows from the permission-rule contract but was not executed here. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at packages/agent/src/runner.ts:520, packages/agent/src/runner.ts:597, but no expanded source-to-sink narrative was recorded.

#### Reachability

allow-always -\> addRules{Bash,session} -\> SDK skips canUseTool -\> restricted command runs

- **Attacker:** Crew model output with a mayor who grants allow-always

- **Entry point:** permit.resolve allow-always (apps/server/src/index.ts:823)

- **Outcome:** Restricted-path Bash command executes without the lexical denial

#### Severity

**Low** — This removes a defense-in-depth filter, not the primary OS boundary, and the mayor explicitly granted blanket Bash approval. Residual harm is limited to commands the sandbox still constrains, so it is Low.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Do not grant a tool-level Bash allow rule; keep per-command checking, or re-apply isRestrictedBashCommand in a PreToolUse hook that permission rules cannot bypass.

<a id="finding-15"></a>

### [15] Attacker-writable issue body is rendered as Markdown once the mayor takes the issue

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The full source path is verified (issue body -\> prefilled prompt -\> server echo -\> Markdown). Whether a given victim takes and sends an attacker's issue is situational, and runtime CSP behavior was not tested. |
| Category | injection |
| CWE | CWE-116 |
| Affected lines | apps/web/src/lib/app-utils.ts:37, apps/server/src/workspace.ts:1027, apps/web/src/components/sessions/ChatMessage.tsx:30 |

#### Summary

Taking an issue copies promptForIssue(issue) — including the full issue body — into the order composer. When the mayor sends it, the server echoes the prompt back as a role "mayor" session.message and ChatMessage renders it with react-markdown. An issue body containing Markdown links or images therefore becomes live DOM in the mayor's transcript, and a remote image fires a request from the victim's browser. No script executes because react-markdown is used without rehype-raw.

#### Root Cause

Untrusted repository text is passed into a Markdown renderer that activates links and remote images, with no sanitization of untrusted portions.

**Issue body copied verbatim into the prefill** — `apps/web/src/lib/app-utils.ts:37-44`

issue.body is GitHub-supplied and writable by anyone who can open an issue; it is concatenated into the prompt without escaping.

```
export function promptForIssue(issue: Issue): string {
  return [
    `Fix city issue #${issue.number}: ${issue.title}`,
    issue.body ? `Issue details:\n${issue.body}` : "",
  ]
```

**Mayor messages render through react-markdown** — `apps/web/src/components/sessions/ChatMessage.tsx:30-32`

Markdown link and image syntax becomes real \<a\> and \<img\> elements; images trigger an outbound request when the transcript renders.

```
          <Markdown className="retro break-words text-[9px] leading-relaxed [&_code]:text-[8px] [&_p]:mb-1 [&_p:last-child]:mb-0 [&_pre]:p-1.5 [&_pre_code]:text-[8px]">
            {item.text}
          </Markdown>
```

#### Validation

The full source path is verified (issue body -\> prefilled prompt -\> server echo -\> Markdown). Whether a given victim takes and sends an attacker's issue is situational, and runtime CSP behavior was not tested. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/web/src/lib/app-utils.ts:37, apps/server/src/workspace.ts:1027, apps/web/src/components/sessions/ChatMessage.tsx:30, but no expanded source-to-sink narrative was recorded.

#### Reachability

Verified source path; requires the mayor to take and send the issue.

- **Attacker:** Any GitHub user able to open an issue on the victim's repository

- **Entry point:** IssueShopDialog 'Fix issue' -\> submitPrompt -\> session.open -\> server echo

- **Outcome:** Attacker-controlled Markdown rendered in the transcript; view/UA disclosure and phishing links

#### Severity

**Low** — Impact is limited to rendering attacker-chosen Markdown (phishing links, remote images/tracking beacons) inside the trusted transcript. The victim must click 'Fix issue' and then Send, and no script or privileged action results, so harm is minor. If a CSP blocks remote images the beacon portion is neutralized; CSP is outside this packet.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Render the quote of untrusted issue text as plain text (e.g. wrap it in \<pre\> or a dedicated quote component) rather than Markdown, or strip link and image nodes from issue-derived content before display. A restrictive Content-Security-Policy (img-src 'self') would also block the beacon, but is not a substitute for escaping the sink.

<a id="finding-16"></a>

### [16] Desktop API key stored base64-encoded when safeStorage is unavailable

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | Both fallback write and read paths are explicit at config.ts:71-105; the threat model already records the documentation discrepancy. |
| Category | sensitive-data |
| CWE | CWE-312 |
| Affected lines | apps/desktop/src/config.ts:71, apps/desktop/src/config.ts:89, apps/desktop/src/main.ts:213 |

#### Summary

setApiKey writes safeStorage ciphertext when encryption is available, but otherwise stores Buffer.from(key).toString('base64'); readApiKey decodes that back and also falls back to decoding on decrypt failure. Config is 0o600, but base64 is reversible encoding, so any reader of config.json (same-user process, backup, or host malware) recovers the Anthropic key, contrary to the documented Keychain guarantee.

#### Root Cause

At-rest protection silently degrades from OS encryption to reversible encoding with no user signal, and the reader prefers the weak form on error.

**Fallback stores reversible base64 under an 'encrypted' field** — `apps/desktop/src/config.ts:71-79`

The else branch is encoding, not encryption.

```
export function setApiKey(key: string): void {
  const config = readConfig();
  if (safeStorage.isEncryptionAvailable()) {
    config.encryptedApiKey = safeStorage.encryptString(key).toString("base64");
  } else {
    config.encryptedApiKey = Buffer.from(key).toString("base64");
  }
  config.creditMode = "api-key";
  writeConfig(config);
}
```

**Read path decodes plaintext and also on decrypt failure** — `apps/desktop/src/config.ts:89-105`

A decrypt failure yields base64-decoded plaintext rather than failing closed.

```
export function readApiKey(): string | undefined {
  const encrypted = readConfig().encryptedApiKey;
  if (!encrypted) {
    return undefined;
  }
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(encrypted, "base64"));
    }
    return Buffer.from(encrypted, "base64").toString("utf8");
  } catch {
    try {
      return Buffer.from(encrypted, "base64").toString("utf8");
    } catch {
      return undefined;
    }
  }
}
```

#### Validation

Both fallback write and read paths are explicit at config.ts:71-105; the threat model already records the documentation discrepancy. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/desktop/src/config.ts:71, apps/desktop/src/config.ts:89, apps/desktop/src/main.ts:213, but no expanded source-to-sink narrative was recorded.

#### Reachability

Requires the fallback state and file read access; no network access needed.

- **Attacker:** A process or backup with read access to the user's Electron userData directory.

- **Entry point:** apps/desktop/src/main.ts:213 set-api-key.

- **Outcome:** Recovery of a usable Anthropic API key.

#### Severity

**Low** — Recovery needs read access to a user-owned 0o600 file, and the key's authority is Anthropic billing rather than system access. A real credential exposure, but with a meaningful existing-reader prerequisite and bounded scope.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Fail closed when safeStorage is unavailable: refuse to persist the key or require explicit opt-in with a warning, and never fall back to base64. Treat decrypt failure as unreadable instead of decoding.

<a id="finding-17"></a>

### [17] Terminal IPC starts a shell in any renderer-supplied directory and falls back to home

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | high |
| Confidence rationale | Handler and fallback are visible directly at main.ts:124-128 and terminal.ts:74-93; no cwd allowlist exists in this path. |
| Category | path-traversal |
| CWE | CWE-22 |
| Affected lines | apps/desktop/src/main.ts:124, apps/desktop/src/terminal.ts:74, apps/desktop/src/terminal.ts:86 |

#### Summary

claude-city:terminal-create accepts any object, casts it, and passes cwd into createTerminal. createTerminal accepts any existing directory and silently substitutes homedir() when cwd is missing or invalid. There is no realpath/denylist check like validateLocalPath and no check that cwd belongs to the active workspace, so the renderer can spawn a login shell in the home directory or any sensitive path that repo.openLocal would reject.

#### Root Cause

Terminal cwd is treated as a UI hint, not a security-sensitive path, and is not constrained to the opened workspace.

**IPC trusts the renderer's object shape** — `apps/desktop/src/main.ts:124-128`

No cwd string type-check, realpath, or workspace-root constraint.

```
ipcMain.handle("claude-city:terminal-create", (_event, options: unknown) => {
  if (!window || typeof options !== "object" || !options) return;
  const config = options as TerminalCreateOptions;
  createTerminal(config, window);
});
```

**Missing cwd silently becomes homedir()** — `apps/desktop/src/terminal.ts:74-77`

The vet rejects home, but the terminal fallback launches there.

```
let cwd = options.cwd;
if (!cwd || !existsSync(cwd)) {
  cwd = homedir() || process.cwd();
}
```

**Shell is spawned with the unchecked cwd** — `apps/desktop/src/terminal.ts:86-93`

Any existing directory becomes the shell's working directory.

```
const ptyProcess = pty.spawn(shell, args, {
  name: "xterm-256color",
  cols: Math.max(10, cols),
  rows: Math.max(5, rows),
  cwd,
  env,
});
```

#### Validation

Handler and fallback are visible directly at main.ts:124-128 and terminal.ts:74-93; no cwd allowlist exists in this path. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/desktop/src/main.ts:124, apps/desktop/src/terminal.ts:74, apps/desktop/src/terminal.ts:86, but no expanded source-to-sink narrative was recorded.

#### Reachability

No authorization check beyond the bridge; cwd is uncontrolled.

- **Attacker:** Renderer script with the preload bridge.

- **Entry point:** apps/desktop/src/main.ts:124.

- **Outcome:** Interactive shell outside the vetted folder-open boundary, including home.

#### Severity

**Low** — The user already has a shell and an interactive terminal in the app, so this does not grant OS privilege beyond the user's own. It does let the renderer place a shell in home or another sensitive directory without the folder-open vet, which is a defense-in-depth failure with limited incremental harm.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Validate cwd in the main process with the same realpath/denylist used for folder opens, or require it to lie inside the active workspace root. Reject missing or forbidden cwd rather than defaulting to homedir().

<a id="finding-18"></a>

### [18] PR diff is embedded in a markdown code fence without escaping, letting PR content render as markdown links/images

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | Source-verified end to end (git diff stdout -\> diff message -\> fenced Markdown). The fence breakout only needs a diff context line whose file content begins with \`\`\` (git prefixes unchanged lines with a single space, which CommonMark allows as up to 3 spaces of fence indentation), a pattern common in Markdown files. Visual convincingness in the retro HUD and any deployment CSP that blocks remote images were not tested. |
| Category | injection |
| CWE | CWE-116 |
| Affected lines | apps/web/src/components/hud/AppHudInspector.tsx:106, apps/server/src/index.ts:879, packages/cities/src/index.ts:697, apps/web/src/components/markdown.tsx:36 |

#### Summary

The inspector renders `diff.patch` (git diff output for a file in an attacker's pull request) by interpolating it into a \`\`\`diff fenced block and passing the result to react-markdown. A diff line containing a fence delimiter closes the block, so the remainder of the patch is parsed as Markdown and rendered as clickable links and remote images inside the app's trusted HUD. This does not execute script (react-markdown is used without rehype-raw, so raw HTML is not rendered), but it lets any GitHub user who can open a PR in the victim's repository place a phishing link or a tracking image inside the review UI.

#### Root Cause

Untrusted file content is concatenated into a delimiter-based markup construct (a fenced code block) without escaping occurrences of the delimiter, so the content can terminate the block.

**Diff patch interpolated into a fenced markdown block** — `apps/web/src/components/hud/AppHudInspector.tsx:106-108`

diff.patch is placed verbatim between a \`\`\`diff opener and a closing fence. Git prefixes unchanged/context lines with one space, so a file line consisting of \`\`\` (the closing fence of a Markdown code block) arrives as ' \`\`\`' — a valid CommonMark closing fence indented by one space. Everything after it in the patch is then parsed as Markdown, where added lines such as '+\[click\](https://evil)' render as live links and '+!\[\](https://evil/p)' as remote images.

```
              <Markdown className="retro text-[9px]">
                {`\`\`\`diff\n${diff.patch}\n\`\`\``}
              </Markdown>
```

**Patch is raw git diff stdout of PR-controlled files** — `packages/cities/src/index.ts:697-701`

File contents from the pull request's head commit appear in the diff body, so the PR author controls the bytes that reach the Markdown component.

```
  const { stdout } = await execFileAsync(
    "git",
    ["diff", "--no-color", "--no-renames", `${baseRef}...${headSha}`, "--", path],
    { cwd: repoPath, maxBuffer: 16 * 1024 * 1024 },
  );
  return stdout;
```

#### Validation

Source-verified end to end (git diff stdout -\> diff message -\> fenced Markdown). The fence breakout only needs a diff context line whose file content begins with \`\`\` (git prefixes unchanged lines with a single space, which CommonMark allows as up to 3 spaces of fence indentation), a pattern common in Markdown files. Visual convincingness in the retro HUD and any deployment CSP that blocks remote images were not tested. Validation details were not recorded separately.

#### Dataflow

The canonical finding records the affected path at apps/web/src/components/hud/AppHudInspector.tsx:106, apps/server/src/index.ts:879, packages/cities/src/index.ts:697, apps/web/src/components/markdown.tsx:36, but no expanded source-to-sink narrative was recorded.

#### Reachability

Source-verified path from PR file bytes to rendered markdown in AppHudInspector; no script execution.

- **Attacker:** Any GitHub user able to open a pull request in the victim's repository (any user, for public repositories)

- **Entry point:** diff.request over the workspace WebSocket, triggered by selecting a changed file in a PR city

- **Outcome:** Attacker-controlled markdown links/images rendered in the app UI (phishing, view/IP disclosure via image fetch)

#### Severity

**Low** — Impact is bounded to injecting rendered markdown (links, remote images) into the augmented app UI; no HTML/script execution because raw HTML is not rendered. Exploitation requires the victim to open a PR city and select a changed file, and the attacker only controls PR file content, so harm is phishing/tracking rather than code execution or data access.

Additional runtime or deployment evidence could raise or lower this severity.

#### Remediation

Render the patch as plain text: wrap it in a \<pre\> element (as ToolCallCard already does for tool input) instead of Markdown, or escape backtick sequences before embedding, or use a syntax highlighter that builds text nodes rather than re-parsing Markdown. If Markdown is retained, strip links/images from untrusted diff content.
