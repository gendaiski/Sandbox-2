# AgentDeck: plan

## Context
Build a read-only Ulanzi Studio plugin (D200H) that shows live status of Claude Code, Codex CLI and Cursor sessions on LCD keys, mirroring subhanmahmood/t3code-mx-keypad (Logitech). Step 0 research is finished; this plan is built on it. Answers received: **OS = both (Windows + macOS)**, **license = AGPL-3.0** (plus a NOTICE crediting bundled Apache-2.0 SDK files).

Location: the working repo (`Sandbox-2`, branch `claude/sharp-wright-ash78g`) is an unrelated project that already has `docs/`, `scripts/`, `README.md` at its root. Everything goes in a new top-level `agentdeck/` folder (npm workspaces) so nothing existing is touched. `PLAN.md` is copied to `agentdeck/PLAN.md` on execution.

## What research found (details go to agentdeck/docs/REFERENCE.md and SDK_NOTES.md)

**Reference plugin.** One `PluginDynamicCommand` with N parameters ("Thread 1..27"); a monitor polls T3 every 2 s, sorts (needs-you first, then active, failed, done, rest, then newest) and publishes; a 15 fps animation loop redraws only keys whose content hash changed or that are animating, capped by a global frame budget; the plugin draws the whole key itself (`IsWidget`) as PNG via SkiaSharp on a 116-unit grid; press opens the thread, and if it has PRs the same keys switch to a PR screen with "Back" as the top-left key of the page; read-only OAuth scope (`orchestration:read`). It has **no** elapsed time and **no** source icon, so those two are my additions.

**Ulanzi SDK (verified from source, not just README).**
- Manifest: `UUID` (4 segments), `CodePath` (`.js` = Node v20.12.2 bundled in Studio), `Actions[]` (`UUID` 5+ segments, `States[]` required, `Controllers:["Keypad"]`, `Devices:[]`=all, `PropertyInspectorPath`), `OS`, `Software.MinVersion`.
- WebSocket: Studio launches the Node service with argv `address port language` (defaults 127.0.0.1:3906); service sends `{cmd:"connected",uuid}`, then replies to every host request. Events: `add`, `run`, `keydown`, `keyup`, `setactive`, `clear`, `paramfromapp`, `didReceiveSettings`, `sendToPlugin`. `context = uuid___key___actionid`; `key` looks like `col_row` (simulator uses `0_0`..`2_2`).
- Icons: `cmd:"state"` with `statelist[{type:1,data:<base64>,textData,showtext}]` (via `setBaseDataIcon`); I will always send empty text so Studio draws nothing over my image. Default canvas in SDK helpers is **196x196** (marketing page says D200 keys are 196x196; no formal Studio spec exists).
- Press: `run` = confirmed single click; `keydown`/`keyup` available, so long press = my own timer. `--doubleClick` host flag exists (may delay `run`).
- Debug flags: `--log`, `--logLevel`, `--webRemoteDebug` (:9292), `--nodeRemoteDebug` (+ `"Inspect"` in manifest), `--webRemotePort`, `--doubleClick`. Plugin log: `~/AppData/Roaming/Ulanzi/UlanziStudio/logs/{mainUUID}.log` (Windows path as documented).
- Simulator: Express+ws on :39069, 3x3 grid, main service must be started by hand, no page switching, supports `state`/`run`/`keydown`/`keyup`/`add`/`clear`/`setactive`.

**Discrepancies I must record, not hide**
1. SDK license is **Apache-2.0**, not AGPL (all three repos). AGPL for AgentDeck is still allowed.
2. `common-html`/`common-node` are git submodules (`plugin-common-*`); node lib says protocol **V3.1.0** (`setImage`/`setTitle` need Studio >= 3.3.0) while top README says V2.1.2 / Studio 3.0.11. I'll use only the legacy `state` command so it works on both.
3. D200H key count: Ulanzi's own pages say **13 LCD keys + 1 info window**; you said 15; a review says 14. So the plugin must not hard-code N: slot order comes from whichever Agent Slot keys Studio reports.

**Agent hook docs**
- **Claude Code** (official, fetched): hooks in `~/.claude/settings.json` / `.claude/settings.json`; handler types command/http/mcp_tool/prompt/agent; `async:true` on command hooks. Events I will use: `SessionStart`, `UserPromptSubmit`, `PermissionRequest` (fires immediately; `Notification:permission_prompt` only after ~6 s), `Notification` (`permission_prompt`, `elicitation_dialog`, `elicitation_url_dialog`, `agent_needs_input`, `idle_prompt`), `PostToolUse`, `PostToolUseFailure`, `Stop` (has `last_assistant_message`, `background_tasks`), `StopFailure`, `Interrupt` (v2.1.335+), `SessionEnd`. Common fields: `session_id`, `cwd`, `transcript_path`, `hook_event_name`. **PermissionRequest can allow/deny**: my script prints nothing and exits 0 (and runs async), and a test asserts empty stdout for every event.
- **Codex CLI**: official docs site (`developers.openai.com/codex/*`) returns 403 to every fetch method. Only `docs/config.md` in the repo is readable and says only that "lifecycle hooks" exist. Fallback, **labelled source-derived, not docs**: open-source `codex-rs/hooks` shows `hooks.json` in the Codex config folder, events SessionStart/UserPromptSubmit/PermissionRequest/PreToolUse/PostToolUse/Stop/Interrupt/SessionEnd with Claude-like JSON fields (+`turn_id`), hook trust/enable state, and legacy `notify` (JSON appended as last argv, only `agent-turn-complete`). Hook trust approval inside Codex is a likely first-run hurdle.
- **Cursor**: `cursor.com/docs/*` returns 403 to curl and 308-redirects to `docs.grok.com` (page banner "Cursor is now Grok Build"). The fetch agent read hooks details there (`~/.cursor/hooks.json`, `version:1`, events incl. `sessionStart`, `beforeSubmitPrompt`, `stop{status: completed|aborted|error}`, `sessionEnd`; no documented "waiting for approval" event; CLI hook support not documented). I will treat all of it as **unverified** until you confirm on your own Cursor install.

## Architecture (npm workspaces under agentdeck/)
```
agentdeck/
  shared/    types, zod event schema, state ranking/sorter (single source of truth)
  hub/       Node+TS daemon, 127.0.0.1 only
  adapters/  claude-code/  codex/  cursor/  (hook scripts, snippets, cli)
  plugin/    com.ulanzi.agentdeck.ulanziPlugin/ (manifest, app.js bundle, PI, libs/, resources/)
  scripts/   dev, mock, pack, install
  docs/ PLAN.md README.md LICENSE NOTICE .env.example
```
- **hub**: http+`ws`, no framework. `POST /event` (scope `ingest`), `GET /sessions`, `WS /stream` (scope `read`). Two random tokens in `~/.agentdeck/tokens.json` (0600), `Authorization: Bearer`; reject non-loopback `Host` and foreign `Origin`. Atomic JSON persistence; per-session `stateSince` for elapsed time; TTL (finished sessions drop after 12 h; "working/needs-you" with no event for 20 min degrade to idle). Event = your fields plus optional `pid`, `startedAt`, `model`. Sessions keyed `source:sessionId`.
- **State model**: needs-you, working, starting, waiting, done, failed, stopped, idle. Sort rank: needs-you 0, failed 1, working 2 (starting right after), waiting 3, done 4, stopped/idle 5, then `updatedAt` desc, then id. Key 1 = rank-0 item.
- **Claude Code mapping**: SessionStart->starting; UserPromptSubmit/PostToolUse/PostToolUseFailure->working (PostToolUse clears needs-you after approval); PermissionRequest and Notification(permission_prompt|elicitation_*|agent_needs_input)->needs-you; Stop->done (waiting if `background_tasks` non-empty); idle_prompt->idle; StopFailure->failed; Interrupt->stopped; SessionEnd->remove. Title from `session_title` or first prompt; PR URLs scraped from `gh pr create` tool output / `last_assistant_message` (github.com/.../pull/N) because no hook supplies them. Hook = tiny Node script, always exit 0, async, ~1 s timeout; pid/parent chain captured for focus.
- **Codex**: hooks.json snippet using the same mapping (source-derived) plus `notify` fallback (done only). **Cursor**: best-effort hooks.json snippet (no needs-you ever claimed) plus `agentdeck report` manual CLI; README says plainly that Cursor needs-you is not detectable from documented capabilities.
- **plugin**: Node main service bundled with esbuild, SDK common-node vendored in `libs/` (Apache-2.0 header kept). One action "Agent Slot". Slot index = position among active Agent Slot contexts sorted by (row, col) from `key` (`setactive` filters inactive pages); optional PI "Slot #" override. Renderer `@napi-rs/canvas` (prebuilt, no node-gyp, Win/mac x64+arm64) at 196x196, bundled OFL font for deterministic text, drawn per reference visual language (state label+glyph, 2-line title with ellipsis, project, elapsed time `3m`, PR badge, source glyph; orange needs-you fill). Throttle: per-key content-hash dedupe + coalescing 500 ms minimum interval; optional 2 Hz pulse for needs-you only. Plugin only holds the **read** token (cannot ingest). Token autodiscovered from `~/.agentdeck/tokens.json`; PI can override hub URL/token, source filters, sounds, press behaviour.
- **Press**: short press = focus window (`os/windows.ts`: PowerShell `AppActivate`/Win32 on ancestor window; `os/macos.ts`: `osascript` System Events by pid) or, in PR view, `$UD.openUrl`. Long press (keydown/keyup timer 500 ms) = PR view when session has PRs; PI option "short press with PRs opens PR view" is the fallback if long press proves unusable. PR view re-renders the same slots: slot 1 = Back, slots 2.. = PRs; auto-returns after 30 s.
- **scripts**: `dev` (hub+watch), `mock` (fake sessions in every state, long/unicode titles, PR counts, transitions), `pack` (per-OS zip; includes the matching `@napi-rs/canvas-*` binary), `install` (prints target dir; copies only on `--apply`; `claude-hooks` prints a unified diff and writes only with `--apply` after backup).

## Quality bar
TS strict, ESLint (typescript-eslint strict), vitest: sorter, schema validation, token/host auth, hook-script-prints-nothing, state mappers, renderer (exact scene-model snapshot + pixelmatch-tolerant PNG goldens generated on Linux). Small commits: scaffold/license -> shared -> hub -> mock -> renderer -> plugin+simulator -> slots/PR view -> PI -> OS focus -> claude -> codex -> cursor -> pack/install -> README.

## Risks / open questions
1. Base64 icon format: prefix or not, PNG accepted, max size: **unspecified**; test in simulator, then device (**device step**).
2. Installed Studio version unknown (3.0.11 vs >=3.3.0); legacy `state` command used to stay compatible.
3. Long-press: unknown whether `run` also fires after a long press, and `--doubleClick` effect; plugin dedupes by timing and I'll log raw event order in debug mode (**device step**).
4. Key ids on D200H (are they `col_row` across 5x3? multi-page reuse?) undocumented; slot order derived dynamically.
5. Studio plugin install directory is not in the SDK docs I read; `install` needs `--dest` until confirmed (**device step**).
6. Native canvas must match the target OS; Studio's bundled Node is 20.12.2 (I will test under Node 20 here). If native loading fails in Studio, fallback is an SVG renderer behind the same interface.
7. Codex official docs unreachable; hooks/trust behaviour from source only. Cursor docs unverifiable (grok.com redirect). Both adapters are shipped as "best effort, unverified".
8. PR URLs are heuristic; a `gh`-based lookup is deliberately out of scope for v1.
9. Window focus is app/window level, not terminal-tab level; macOS needs Automation/Accessibility permission for Ulanzi Studio; Windows foreground-lock may only flash the taskbar.
10. I cannot run Studio or the device from this Linux sandbox. I will verify everything possible in the simulator (+ Playwright screenshots) and list exact device steps.
11. SDK `ulanziApi.js` logs every send via `console.warn` and mutates `process.argv`; wrapped/quieted in my vendored copy.

## Verification
- `npm test`, `npm run lint`, `npm run typecheck` green; run tests under Node 20.12.2 and 22.
- `npm run dev` + `npm run mock` + simulator (:39069) + plugin app.js: screenshot every state, key-1 ordering, PR view round trip, throttle counter (<=2 updates/s/key).
- Hub: unauthenticated / wrong-scope / non-loopback Host requests rejected.
- Hook scripts fed real sample payloads from the docs: correct POST, empty stdout, exit 0, <100 ms.
- Device checklist (explicit hand-off): install, drag slots, short press focus, long press PR view, Back key, per-state colours, Studio log review.
