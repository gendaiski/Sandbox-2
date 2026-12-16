# Reference design: t3code-mx-keypad (Logitech)

Source read: https://github.com/subhanmahmood/t3code-mx-keypad (MIT, shallow clone, Dec 2026).
Files read: `README.md`, `src/T3CodePlugin.cs`, `src/Actions/ThreadKeyCommand.cs`, `src/Render/KeyRenderer.cs`,
`src/Render/FrameSchedule.cs`, `src/T3/{ThreadMonitor,ThreadModel,PullRequests,McpClient,SignIn,ThreadOpener}.cs`,
`package/metadata/LoupedeckPackage.yaml`, `design/thread-states.png`.

## What it is
A Logi Options+ plugin. Each key is one T3 Code thread: title, project, state, PR-count badge. The key
turns orange when the agent needs the user. Key 1 always shows the thread that most needs attention.
Read-only: it signs in with a read-only OAuth scope (`orchestration:read`) and cannot send, approve or edit.

## Structure
| Concern | Reference file | Notes |
| --- | --- | --- |
| Plugin entry, sign-in, token in encrypted plugin settings | `T3CodePlugin.cs` | `PluginPreferenceAccount` gives Sign in / Sign out |
| One action class, 27 parameters "Thread 1..27" | `Actions/ThreadKeyCommand.cs` | `IsWidget = true`: the plugin draws the whole key, the host adds no label |
| Data source | `T3/ThreadMonitor.cs`, `McpClient.cs` | polls every 2 s over a stateless MCP/JSON-RPC HTTP endpoint with a bearer token; drains `thread.needs_input` / `thread.input_resolved` event streams to know which threads wait on the user |
| Sorting | `ThreadModel.Sort` | rank: NeedsYou 0, running/starting/waiting 1, failed 2, done 3, rest 4; then `UpdatedAt` desc; then id (stable) |
| Rendering | `Render/KeyRenderer.cs` | SkiaSharp, 116-unit square scaled to the key pixel size, PNG output; typeface SF Compact |
| Redraw policy | `FrameSchedule.cs`, `Refresh()` | only keys whose content string changed or which animate are redrawn; global budget (20 redraws/s) shared by all moving keys |
| Sign-in | `T3/SignIn.cs` | OAuth code + PKCE against the local server; browser opened; token stored in plugin settings |
| Open thread / PR | `T3/ThreadOpener.cs` | deep link `t3code://threads/...`; PR opens in browser |

## Behaviour to mirror
- State vocabulary: NEEDS YOU (orange fill, dark ink), WORKING (blue, comet runs around the ring), STARTING (dashed sky ring),
  WAITING (indigo, breathing ring), DONE (green, ring closes once), FAILED (red, shake once), STOPPED (grey), IDLE (grey, dim).
- "Waiting" means waiting on background work, not on the user. Only a pending request is NEEDS YOU.
- Key content: label + glyph top, wrapped title (3 size steps, up to 3 lines, ellipsis), project bottom-left, PR icon + count bottom-right.
- Title heuristics: conventional-commit prefixes are stripped on PR keys (`feat(x): y` -> `y`).
- Press: opens the thread. If it has pull requests the **same physical keys** switch to a PR screen: the pressed page's first key
  becomes **Back**, the other keys list PRs (open first, then newest). Press a PR to open it in the browser; press Back to return.
  The PR list refreshes every 10 s while open; the screen closes if the connection drops or the PR list is empty.
- A short flash confirms a press. State changes get one-shot wash/ring animations; first-seen sessions get none.
- Connection pseudo-states shown on key 1 when there is no thread: signed out, offline, connecting, all clear.
- Strictly read-only.

## What the reference does NOT have (AgentDeck additions)
Source icon (Claude / Codex / Cursor), elapsed time in state, multi-source ingestion, hook-based push (the reference polls),
long-press detection, token scopes, OS window focusing.

## Mapping to Ulanzi
| Logitech | AgentDeck |
| --- | --- |
| `PluginDynamicCommand` with parameters 1..N | one action "Agent Slot"; slot index derived from the keys that carry the action |
| `ActionImageChanged(key)` + `GetCommandImage` | plugin pushes `state` command with base64 PNG per context |
| page-aware Back key (`key-1)/9*9+1`) | Ulanzi SDK cannot read pages: slot 1 is Back in PR view |
| polling T3 MCP | hub with hook-pushed events + WebSocket stream |
| plugin settings token | `~/.agentdeck/tokens.json` (read token for the plugin) |
