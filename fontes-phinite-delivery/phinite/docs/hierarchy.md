# Phinite hierarchy video — visual evidence and implementation requirements

Source: `Phinite Orgs, Workspaces & Agent Graphs Explained_720p.mp4`, sediment `file_0000000085d48210a39cebf9a3f568cf`. Download: `/workspace/attachments/48c7aced-1c59-4d60-92b5-ec63164f6b54/Phinite Orgs, Workspaces & Agent Graphs Explained_720p.mp4`.

Video metadata: 1280 × 720, 30 fps, 172.66 seconds. Reviewed overview contact sheets at 5-second spacing, precise full-resolution frames at 47/52/55/58/60/62/65/70/78/84/99/106/111/118/123/128/133 seconds, and a dense half-second crop sequence of the workspace picker from 55–65 seconds. Captions OCR sampled every two seconds is saved separately (`hierarchy-caption-ocr.txt`); OCR is imperfect and is not a verbatim transcript. This is systematic visual sampling plus transition inspection, not a claim to manually inspect all 5,180 frames.

## Verified hierarchy

| Timestamp | Evidence | Requirement |
|---|---|---|
| 00:04–00:14 | Organization contains multiple workspaces, each containing multiple Agent graph cards | Preserve three data scopes. |
| 00:16–00:22 | Caption says organization chosen at sign-in, separate teams or organization per client | Organizations are top-level grouping; native demo should allow selection without creating a sign-in gate. |
| 00:24–00:34 | Workspace is separate working area for team/product/brand; graph is one agent built in workspace | Workspace changes must scope graph lists, not just change header text. |
| 00:36–00:44 | Workspace shared: tools, environment values, RAG, users; other things graph-specific | Shared resources belong to workspace; independent versions/builds/session history per graph. |
| 00:48–01:02 | Header, searchable workspace dropdown, add workspace + | Breadcrumb and picker described below. |
| 01:04–01:14 | Sidebar shared at workspace scope; Tools custom tools; Packages Python libraries | Sidebar must switch between workspace and graph modes. |
| 01:16–01:22 | Environment values separate Dev, UAT and Prod and shared by every graph | Workspace environment model should have three values per key. |
| 01:24–01:28 | RAG collections with workspace access attachable to graphs | Explicit collection scope; attachment is graph-specific. |
| 01:30–01:36 | Integrations, MCP Server, Observability, Governance and Keys workspace pages | Native navigation should route these pages. |
| 01:38–01:42 | Agent Registry publishes to organization; visible in all workspaces | Registry differs from workspace graph list. |
| 01:44–01:58 | Users table and New User; workspace users see their workspace; SuperAdmin sees all | Demonstrate roles accurately without claiming real security enforcement. |
| 02:00–02:14 | Graph Studio sidebar contains graph-scoped assets | Separate graph navigation detailed below. |
| 02:16–02:28 | New workspace for separate brand/data/users; another graph for same team/data | Creation UI should explain difference plainly. |

## Exact visible workspace UI

At `t055.png` and `t065.png`:

- White application canvas; compact dark gray type, lavender accent; thin gray borders, no dark hero.
- Header: Phinite logo/name, `Aug Exp` workspace selector, slash, home icon and `Workspace Home` selector. Right: bell, Docs, Support, Feedback, moon, black `+ New Workspace`.
- Collapsed left rail with line icons; expanded width about 130px in the recorded 1068px-wide app viewport. Active home has a lavender-tinted strip.
- Sidebar order: Workspace Home; Tools; Packages; Env. variables; Agent Registry; Integrations (disclosure); MCP Server; RAG Data; Observability; Governance; Evaluations; Keys (disclosure). Bottom: Users, Billing & Usage, round profile avatar.
- Hero text: `What do you want to orchestrate today?`. Background very faint tall orbital circles. Prompt composer has about 10px radius, subtle lavender shadow; paperclip on bottom left, `Agent mode` dropdown, `0 / 10,000`, lavender arrow submit.
- Example chips: `Sales Demo Scheduler`, `Tech Support Troubleshooter`, `Job Interview Coordinator (HR)`.
- Agent Graphs header count; search input; `All types` filter; Active / Archive segmented switch; purple `+ New Agent Graph`.
- Four columns in the recorded layout; compact pale-blue graph cards. Speech-bubble icon at heading, large faint speech bubble watermark on right, description, `Last updated ...`, small `Conversational` badge.
- Visible card names: Order Status Agent, Acme IT Help Desk, TWT-tier-2, Wildfire Relief - Citizen Intake, Wildfire Relief - Case Review, IT Service Desk Agent, Acme IT Service Desk, IT Help Desk - v2.

## Workspace picker

Dense sequence `hierarchy-frames/switch-transition.jpg` covers 00:55–01:05 at 0.5-second increments.

- Clicking current workspace opens a small white dropdown directly below its breadcrumb.
- Top line: `Search workspace...`, narrow `+` button on right.
- Typing `Aug` filters list to `Aug Exp`; row has subtle lavender fill.
- Narration states plus creates a new workspace. No creation form is actually shown; form field details must be treated as implementation choice, not verified source UI.

## Users page

`t106.png`: Heading `Users (3)`, Search user field, purple `+ New User`. Table columns Name / Email Address / Workspace Role / Actions. Initial avatars; example roles SuperAdmin and QA; actions pencil or ellipsis. No credentials or invites are actually submitted in this clip.

## Graph Studio context

`t123.png`, `t128.png`:

- Header brand becomes Graph Studio; workspace and graph breadcrumb `Aug Exp / IT Help Desk - v2`.
- Second toolbar graph title and outlined `Saved` badge at left; Save, Build, Deploy, black Test and kebab right.
- Sidebar: Agent Graphs back/link, `GRAPH ASSETS`, Graph Versions, Agent Builds, Agent Cards, Triggers, Integrations expanded to Channels / Integration Tools, Tools.
- Bottom: lavender Phinite Aura / Your Studio Assistant; Evaluations, Governance, Guardrails, Cost governance.
- White fine-dot grid. Color-coded square vector icons; white rounded rectangular nodes with header and stacked Prompt preview and resource rows. `Issue Intake` connects to child-software-access, child-hardware-ticket, child-account-access with thin gray orthogonal elbow connectors labeled Next. No tangled diagonal spaghetti.
- Six colored tool buttons in a small vertical floating strip near canvas upper-left.
- Bottom-left compact floating controls: With Prompt dropdown, lock, fullscreen/fit, layout, minus, 100%, plus, undo, redo.
- Bottom status strip Blocks: 7, Aura idle; right Logs, Last Saved, shortcut hint and globe.

## Implementation boundaries

Workspace and graph switching, creating, search, filters and archive should genuinely persist locally. Each graph must have its own deep-copied nodes/edges and editable state. Frontend must not claim organization permission enforcement, hosted execution, deployment, AI generation or integrations are live. Prompt composer can create a deterministic editable case and clearly identify it as a local blueprint.

## Delivered module and validation

Implemented `phinite/hierarchy.js` and `phinite/hierarchy.css` only. Added a source-style workspace composer and card grid; active/archive filtering, graph search, type selection, local graph creation from prompt or text brief, graph/workspace pickers, workspace and organization creation, and independent graph storage under `phinite-hierarchy-v2`.

Regression evidence: `hierarchy-ui-test.cjs`, `hierarchy-home.png`. Node VM test verifies independent graph nodes, per-workspace graph lists, prompt assignment, archival and saved edits. Headless Chromium test verifies real UI search, archive/restore, creation/open callback, picker search/switch, new workspace, organization creation, Workflow mode propagation and responsive width at 390px. No page errors. Tests use an isolated synthetic origin and do not modify production or the user's stored data.
