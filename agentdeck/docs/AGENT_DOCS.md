# Agent integration facts

Rule: record only what the docs say. Where the docs were unreachable, say so and mark the source.

## Claude Code — OFFICIAL DOCS (https://code.claude.com/docs/en/hooks.md, fetched Dec 2026)
- Hooks are configured in `~/.claude/settings.json`, `.claude/settings.json`, `.claude/settings.local.json`, managed policy, plugins, skills.
  Structure: event -> matcher group -> handlers. Handler `type`: `command`, `http`, `mcp_tool`, `prompt`, `agent`.
  Common handler fields: `type`, `if`, `timeout` (seconds), `statusMessage`, `once`. Command hooks: `async: true` runs in background and
  "can't block or control Claude's behavior".
- Command hooks get event JSON on **stdin**. Common input: `session_id`, `prompt_id`, `transcript_path`, `cwd`, `permission_mode`,
  `hook_event_name`, `agent_id`/`agent_type` (inside subagents).
- Exit 0 + empty stdout = success, no decision. Exit 2 = blocking error on blockable events. Hook processes run without a controlling terminal.
- Events used by AgentDeck:
  | Event | Documented meaning / fields |
  | --- | --- |
  | `SessionStart` | session begins or resumes; matcher `startup|resume|clear|compact|fork`; input `source`, optional `model`, `agent_type`, `session_title` |
  | `UserPromptSubmit` | prompt submitted (also fires for scheduled tasks, subagent reports, messages from other sessions) |
  | `PermissionRequest` | "about to ask you for permission"; fires immediately; **can allow/deny via JSON output** (AgentDeck never returns output); input `tool_name`, `tool_input`, `permission_suggestions` |
  | `Notification` | matcher = `notification_type`: `permission_prompt` (after ~6 s), `idle_prompt` (~60 s after finishing), `elicitation_dialog`, `elicitation_url_dialog`, `agent_needs_input`, `agent_completed`, `auth_success`, quota_* ...; input `message`, `title`, `notification_type`; cannot block |
  | `PostToolUse` / `PostToolUseFailure` | after a tool call succeeds / fails |
  | `Stop` | main agent finished responding (not on user interrupt); input `last_assistant_message`, `stop_hook_active`, `background_tasks[]`, `session_crons[]` |
  | `StopFailure` | turn ended on API error; input `error` (`rate_limit`, `authentication_failed`, `billing_error`, `server_error`, ...), `last_assistant_message`; output ignored |
  | `Interrupt` | interrupt ended the turn (Esc); input `source` (`user|session|system`), `reason` (`stop|permission_denied|rewind|other`); needs v2.1.335+ |
  | `SessionEnd` | input `reason` (`clear|resume|logout|prompt_input_exit|other`); default timeout 1.5 s |
- `UserPromptSubmit` input has `prompt` (and `session_title` when set). `PostToolUse` input has `tool_response`, whose "exact schema ... depends on the tool" (a string for a failed call); the Bash result shape is **not** specified, so PR-URL scraping treats `tool_response` as opaque text (JSON-stringified).
- Not provided by any hook: PR URLs, a terminal/window id. AgentDeck derives PR URLs from `Stop.last_assistant_message` and tool output text, and captures `process.ppid` chain in the hook script.

## Codex CLI — OFFICIAL DOCS NOT REACHABLE
`https://developers.openai.com/codex/{config-basic,config-advanced,config-reference,hooks,noninteractive}` all returned HTTP 403 (bot challenge)
to curl and to the fetch tool. Therefore **nothing below is "from the docs"**.
- Readable and official-in-repo: `openai/codex` `docs/config.md` only says there are "Lifecycle hooks" configurable in "user, project, and session hook configs",
  managed hooks, and `allow_managed_hooks_only = true` in `requirements.toml`. It points to the blocked pages.
- **Source-derived (open-source `codex-rs/hooks`, main @ 109340d, Dec 2026) — not documentation, may change:**
  - Hook files: `hooks.json` in a Codex config folder (user: Codex home, e.g. `~/.codex`; project layers also); hooks also definable under `[hooks]` in `config.toml`.
  - Events: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`, `SubagentStart`,
    `SubagentStop`, `Stop`, `Interrupt`, `SessionEnd`.
  - Input JSON (generated schemas): `session_id`, `cwd`, `hook_event_name`, `model`, `permission_mode`, `transcript_path` (nullable), `turn_id` (turn events),
    `prompt` (UserPromptSubmit), `tool_name`/`tool_input` (tool events), `last_assistant_message`/`stop_hook_active` (Stop), `source` (SessionStart), `reason` (SessionEnd).
  - Hooks carry trust/enable state (hash-based trust): a new hook probably must be approved/trusted inside Codex before it runs. **OPEN.**
  - Legacy `notify = ["program", "args"]`: the program is run with one JSON argument appended as the last argv; only payload type
    `agent-turn-complete` {`thread_id`,`turn_id`,`cwd`,`client`,`input_messages`,`last_assistant_message`}. No approval event.
- **OPEN:** official hooks file location/syntax, minimum Codex version, whether `PermissionRequest` hooks fire for TUI approval prompts.

## Cursor — OFFICIAL DOCS NOT CONFIRMED
`cursor.com/docs/*` returned 403 (bot challenge) to curl; the fetch tool was redirected (308) from `cursor.com/docs/hooks` and
`cursor.com/docs/agent/hooks` to `docs.grok.com/build/agents-window/hooks`, a page that says "Grok Build" while using `.cursor/` paths, with a
"Cursor is now Grok Build" banner on cursor.com. Not confirmed as Cursor-owned. **Treat as unverified.** Reported by the fetch tool
(partially truncated, partly model-summarised):
- `~/.cursor/hooks.json` (user), `<project>/.cursor/hooks.json`; `{ "version": 1, "hooks": { "<event>": [ { "command": "...", "timeout", "matcher", "failClosed" } ] } }`; JSON on stdin, JSON on stdout; exit 2 blocks.
- Events: `sessionStart`, `sessionEnd`, `preToolUse`, `postToolUse`, `postToolUseFailure`, `subagentStart`, `subagentStop`, `beforeShellExecution`,
  `afterShellExecution`, `beforeMCPExecution`, `afterMCPExecution`, `beforeReadFile`, `afterFileEdit`, `beforeSubmitPrompt`, `preCompact`, `stop` (`status`: completed|aborted|error),
  `afterAgentResponse`, `afterAgentThought`. Common input: `conversation_id`, `generation_id`, `workspace_roots`, `transcript_path`, `hook_event_name`.
- **No documented "waiting for approval" event.** `"ask"` exists only as a decision value for `beforeShellExecution`/`beforeMCPExecution`.
- Whether the `cursor-agent` CLI honours `hooks.json`: not documented. Extension API for observing agent state: not documented.
**Consequence:** Cursor needs-you cannot be detected from documented capabilities. AgentDeck ships a best-effort hooks.json (working/done/failed/stopped only) and a manual CLI.
