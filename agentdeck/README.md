# AgentDeck

Live, **read-only** status of your AI coding agents (Claude Code, Codex CLI, Cursor) on the LCD keys of an **Ulanzi D200H**
(Deck Dock, driven by Ulanzi Studio). One key = one agent session, in the spirit of
[`subhanmahmood/t3code-mx-keypad`](https://github.com/subhanmahmood/t3code-mx-keypad) for Logitech.

![keys in the simulator](docs/sim-seeded.png)

> **Status: developed and tested against the Ulanzi simulator and unit/integration tests. Not yet run on a real D200H or in Ulanzi
> Studio** (the author had no device). Everything that still needs your hands on the device is listed in
> [docs/DEVICE_CHECKLIST.md](docs/DEVICE_CHECKLIST.md). Please read it before trusting any claim about the real hardware.

## What a key shows

| State | Meaning | Look |
| --- | --- | --- |
| **needs-you** | the agent is waiting for you (permission / question) | **orange** fill, always sorted first |
| failed | the turn ended with an error | red |
| working | running | blue |
| starting | session just began | dashed blue |
| waiting | finished a turn but background tasks still run | amber |
| done | finished | green |
| stopped | interrupted / host window gone | grey |
| idle | quiet for a while | dim grey |

Each key: title (2 lines, truncated), project, state + elapsed time, PR-count badge, and a generic glyph for the source
(Claude / Codex / Cursor). **Key 1 is always the session that most needs you.** Order: needs-you, failed, working, starting, waiting, done,
stopped/idle, then most recent. All eight designs: [docs/key-states.png](docs/key-states.png).

* **Short press**: bring that session's terminal/editor window to the front (Windows and macOS).
* **Long press** (a session with PRs): the same keys turn into a PR view: key 1 = **Back**, the next keys = one PR each (press opens it in the browser).
  Returns by itself after 30 s. If long press does not reach the plugin on your Studio version, set *Short press, session has PRs → Open the PR view*
  in the Property Inspector.
* AgentDeck **never approves, denies, sends or edits anything in an agent.** Details in [Safety](#safety).

![PR view](docs/sim-pr-view.png)

## How it fits together

```
Claude Code / Codex / Cursor            hub (127.0.0.1 only)                 Ulanzi Studio
  hook script ──POST /event──►  sessions + JSON persistence  ◄──WS /stream── plugin (Node, renders 196x196 PNG keys)
  (ingest token)                (two scoped tokens)                         (read token)  ──► D200H
```

* `hub/` Node + TypeScript daemon. Loopback only, bearer tokens, `POST /event`, `GET /sessions`, `WS /stream`, `GET /healthz`.
* `adapters/` the hook script (one tiny process per agent event) + config helpers + a manual CLI.
* `plugin/` the Ulanzi plugin (`com.ulanzi.agentdeck.ulanziPlugin`): manifest, Node main service, Property Inspector, renderer (`@napi-rs/canvas`).
* `shared/` event schema (zod), state ranking/sorter, helpers.  `scripts/` dev, mock, build, pack, install, simulator check.

## Quick start (hub + mock, no agents needed)

Needs Node 20.12+.

```bash
npm install
npm run dev -- --mock        # hub on 127.0.0.1:39270 + fake sessions in every state
```

The hub writes two tokens to `~/.agentdeck/tokens.json` on first start. `npm run mock` can also be run on its own.
Settings via environment variables, see [.env.example](.env.example) (the hub does not read `.env` itself: export them or use your shell's `--env-file`).

### 1. Install the plugin into Ulanzi Studio

```bash
npm run pack                                  # builds dist/pack/<os>-<arch>/com.ulanzi.agentdeck.ulanziPlugin (+ .zip)
npm run pack -- --target win32-x64,darwin-arm64   # or other targets (downloads that OS's native canvas package)
npm run install:plugin -- plugin --dest "<Ulanzi Studio plugins folder>"            # dry run
npm run install:plugin -- plugin --dest "<Ulanzi Studio plugins folder>" --apply    # copy
```

**Where do plugins go?** The Ulanzi SDK does not say, so `--dest` is mandatory. Look for the folder that already contains other
`*.ulanziPlugin` folders (the SDK documents the log folder as `~/AppData/Roaming/Ulanzi/UlanziStudio/logs` on Windows, so the plugin folder is
probably next to it: **a guess, not documented**). Restart Ulanzi Studio, then drag **Agent Slot** (category *AgentDeck*) onto as many keys as
you want. Slot order is the key order (top row first, left to right); the Property Inspector can pin a key to a slot number.

The packed folder contains the native renderer binary for that OS because Studio runs the plugin with its own bundled Node (v20.12.2) and
will not see this repo's `node_modules`. Packs for Windows x64/arm64 and macOS x64/arm64 are produced from any machine, but **only the Linux x64 one was executed** by the author.

### 2. Start the hub

* `npm run dev` (development, auto-reload) or `npm run build && node dist/hub.mjs` (no tsx needed).
* Run it at login with your OS tool of choice (Task Scheduler / launchd / a shell profile). AgentDeck does not install services for you.
* The plugin finds the hub and its **read** token by itself (default `http://127.0.0.1:39270`, `~/.agentdeck/tokens.json`). The Property Inspector can override both.

### 3. Wire up your agents

Every installer is a **dry run that prints a unified diff**; it writes only with `--apply`, after making a timestamped `.agentdeck-backup-*` copy.
It never touches anything else in the file, is idempotent, and `--remove` takes AgentDeck out again.

```bash
npm run build
npm run install:plugin -- claude-hooks             # ~/.claude/settings.json (honours CLAUDE_CONFIG_DIR)
npm run install:plugin -- codex-hooks              # ~/.codex/hooks.json     (honours CODEX_HOME)
npm run install:plugin -- cursor-hooks             # ~/.cursor/hooks.json
# add --file <path> to target a project-level file instead, --apply to write
```

#### Claude Code (documented)
Hook events used, from the [official hooks docs](https://code.claude.com/docs/en/hooks): `SessionStart`, `UserPromptSubmit`, `PermissionRequest`,
`Notification`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `StopFailure`, `Interrupt`, `SessionEnd`. Handlers are `command` hooks with `"async": true`
and a 5 s timeout (`SessionEnd` is synchronous because Claude exits right after it; the script answers in well under a second).

| Event | State |
| --- | --- |
| `SessionStart` | starting |
| `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure` | working (a tool result also clears needs-you after you answered) |
| `PermissionRequest`, `Notification` of type `permission_prompt` / `elicitation_dialog` / `elicitation_url_dialog` / `agent_needs_input` | **needs-you** |
| `Stop` | done, or waiting if `background_tasks` is non-empty |
| `Notification` `idle_prompt` | idle |
| `StopFailure` | failed |
| `Interrupt` | stopped |
| `SessionEnd` | key removed |

Title = `session_title` if the session has one, otherwise the first line of the first prompt. **PR links are a heuristic**: no hook supplies them, so they are
taken from `Stop.last_assistant_message` and from the output of `gh pr …`, `glab mr …` or `git push` commands.
Restart running Claude Code sessions (or use `/hooks`) after installing so they pick the hooks up.

#### Codex CLI (source-derived, **unverified against docs**)
The official Codex docs (`developers.openai.com/codex`) were unreachable (HTTP 403 to every fetch method) when this was written. The hooks file shape
(`hooks.json` in the Codex home, `{"hooks": {"<Event>": [{"matcher"?, "hooks": [{"type":"command","command","timeout","async"}]}]}}`) and the payload field names come from
reading the open-source `openai/codex` crates, not from documentation, and may change. Events used: `SessionStart`, `UserPromptSubmit`, `PermissionRequest`,
`PostToolUse`, `Stop`, `Interrupt`, `SessionEnd` with the same state mapping as above. **Codex asks you to review/trust new hooks before they run** (a hook trust
hash); approve AgentDeck's in Codex the first time.
Fallback that needs no hooks: Codex's legacy `notify` program reports `agent-turn-complete` only (state *done*, never *needs-you*):
`notify = ["node", "/abs/path/to/dist/agentdeck-hook.mjs", "codex-notify"]` in `~/.codex/config.toml` (add this line yourself; the installer does not edit TOML).
Open questions: official file location/syntax, minimum Codex version, whether `PermissionRequest` fires for every TUI approval prompt.

#### Cursor (best effort, **cannot show needs-you**)
`cursor.com/docs` also returned 403, and its hooks pages redirected to a different host. The hook syntax used here (`~/.cursor/hooks.json`,
`{"version":1,"hooks":{"stop":[{"command":…}]}}`) therefore comes from an **unverified** summary. Cursor documents **no "waiting for approval" event**, so
a Cursor key never turns orange. Registered events are only the non-blocking observation ones: `sessionStart`, `postToolUse`, `postToolUseFailure`, `stop`, `sessionEnd`
(no `before*` hooks, which can veto actions). If hooks do nothing on your Cursor version, drive the key yourself:

```bash
node dist/agentdeck.mjs report --source cursor --session my-chat --state working --title "Fix login" --project web
node dist/agentdeck.mjs report --source cursor --session my-chat --state done --pr https://github.com/org/repo/pull/12
node dist/agentdeck.mjs report --source cursor --session my-chat --remove
```

### 4. Windows / macOS notes
* **Focus** targets the *window's process* (Windows Terminal, VS Code, iTerm2, Terminal.app, …), found once per session by walking the hook's parent processes
  (PowerShell + CIM on Windows, `ps` on macOS). It raises the window/app, **not a specific tab**. Windows may only flash the taskbar when another app holds the foreground
  (OS foreground lock). On macOS the app that runs the plugin (Ulanzi Studio) needs **Automation** permission for *System Events* the first time.
  If the host window cannot be found, the key shows a toast instead of failing silently.
* If the window closes, the session turns *stopped*.

## Property Inspector
Per key: slot number. Shared: hub URL, read token (blank = `~/.agentdeck/tokens.json`), a **Test connection** button, source filters, short/long-press behaviour, long-press time,
pulse animation for needs-you keys (about 2 updates/s on those keys), sound when an agent starts needing you, debug log.

![property inspector](docs/sim-property-inspector.png)

## Safety
* **Read-only by design.** Hook scripts print nothing to stdout/stderr and always exit 0, so an agent cannot read a decision from them (Claude's `PermissionRequest` hooks *can* allow/deny
  by printing JSON; AgentDeck's never does; a test runs every event and asserts empty output). Hooks run `async`, so they never delay the agent.
* The hub binds **127.0.0.1 only** (it refuses to start otherwise), rejects non-loopback `Host` headers and any browser `Origin`.
* Two tokens with different scopes: the hook token can only `POST /event`, the plugin token can only read. Both live in `~/.agentdeck/tokens.json` (mode 0600 on macOS/Linux; on
  Windows the file inherits your profile's permissions). No secrets are committed; `.env.example` has defaults only.
* Nothing edits an agent's or Studio's configuration unless you run an installer with `--apply`; Studio profiles are never touched.

## Troubleshooting
| Symptom | Likely cause / fix |
| --- | --- |
| Key 1 says **Hub offline** | the hub is not running: `npm run dev`. |
| **Check token** | the read token the plugin found does not match the hub's. Delete the token in the Property Inspector (use autodiscovery) or restart both after removing `~/.agentdeck/tokens.json`. |
| **All clear** | the hub has no sessions (for the enabled sources). Run `npm run mock` to see every state. |
| Keys are blank but the hub has sessions | more keys than sessions is normal (extra keys stay blank); check the source filters. |
| Nothing arrives from Claude Code | `claude` was started before the hooks were installed; run `/hooks` inside it; check `AGENTDECK_URL`/`AGENTDECK_PORT` if you changed the hub port. |
| Codex hooks do nothing | approve the new hook inside Codex (trust review); confirm the file location for your Codex version. |
| Short press does nothing / toast "could not focus" | the session reported no window (Linux, SSH, or process tree not found), or macOS Automation permission is missing. |
| Long press opens nothing | Studio may not deliver `keydown`/`keyup` with timing; switch the Property Inspector option to open the PR view on short press, and enable *Debug log* to see the raw event order. |
| Plugin does not appear in Studio | wrong plugins folder, or Studio not restarted; check the folder contains `manifest.json` directly. |
| Plugin loads but keys stay on the default image | start Studio with `--log` and read the plugin log (`…/UlanziStudio/logs/com.ulanzi.ulanzistudio.agentdeck.log` on Windows per the SDK docs). Set `AGENTDECK_DEBUG=1` in the environment for verbose output. |
| Native canvas fails to load | the pack was built for another OS/arch: `npm run pack -- --target <platform-arch>`. |

## Development
```bash
npm test            # 140 tests: sorter, schema, hub auth/persistence, renderer snapshots, plugin logic, hook script (real process + real hub)
npm run typecheck && npm run lint
npm run build       # plugin bundle, hub, hook script, CLI
UPDATE_GOLDEN=1 npm test -- render     # regenerate golden key images after a deliberate visual change
npx tsx scripts/preview.ts             # renders docs/key-states.png and out/keys/*.png
```
End-to-end against the Ulanzi simulator (13 checks, drives the real built plugin with Playwright; the simulator has upstream bugs, see
[docs/SDK_NOTES.md](docs/SDK_NOTES.md), which the script works around on a private copy):
```bash
git clone https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK    # the simulator is its UlanziDeckSimulator/ folder; run `npm install` there once
npm run build && npm run sim -- --sim /path/to/UlanziDeckPlugin-SDK/UlanziDeckSimulator [--plugin-node /path/to/node-20.12.2]
```
Debug flags of Studio (`--log`, `--nodeRemoteDebug`, …) are in [docs/SDK_NOTES.md](docs/SDK_NOTES.md).

## Known limitations
* Not tested on a real D200H / Ulanzi Studio. Key count (13 LCD keys per Ulanzi's pages; 14 and 15 are claimed elsewhere), key ids, icon `data` format, long-press event order and the plugin install path are **unverified**; the plugin adapts to however many Agent Slot keys Studio reports.
* The SDK cannot switch Studio pages/folders, so the PR view re-draws the same keys (Back on the first one).
* Studio ≥ 3.3.0 offers newer image APIs; AgentDeck deliberately uses only the older `state` command, which works on both.
* Window focus is per window, not per terminal tab. Remote (SSH) sessions have no local window.
* Claude Code: PR links are heuristic. Codex: source-derived hook format, unverified against docs. Cursor: no needs-you state, hook syntax unverified.
* Sessions that go silent while "working" turn *idle* after 20 min (*needs-you* after 4 h); finished ones are dropped after 12 h.

## License
AGPL-3.0-only, see [LICENSE](LICENSE). The vendored Ulanzi SDK files in `plugin/vendor/` are Apache-2.0 (see [NOTICE](NOTICE)); the SDK itself is **not** AGPL even though it was
described that way. The Inter font is SIL OFL 1.1.
