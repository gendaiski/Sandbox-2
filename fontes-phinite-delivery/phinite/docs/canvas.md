# Phinite canvas reference analysis

Source: `Phinite Workspace Tour_ Every Sidebar Item Explained_720p.mp4`, uploaded sediment `file_000000000cd4821091edb40f0eb96b82`. Duration 305.57 seconds, 1280×720, 30 fps, 9,167 video frames. The browser inside the recording is inset; dimensions below are estimates from that inset, not claims of original CSS measurements.

## Coverage and limits

Decoded **every video frame** to a 160×90 grayscale stream and compared successive frames to locate transitions. Report: `canvas-frames/sequence-diff.json`. Human visual inspection covered contact sheets across the entire sequence at 5-second intervals and original-resolution frames at 227, 230, 240, 245, 249, 254, 257, 260, 266, 270, 275 and 279 seconds. This is full-sequence computational frame analysis plus selected-frame visual review, **not a claim that every one of 9,167 frames was individually read**. Contact sheets are `canvas-frames/contact-0.jpg` through `contact-7.jpg`; full-resolution extracted frames are `canvas-frames/exact-*.png`.

There is an AAC audio track and no subtitle stream. This analysis read the visible burned-in narration captions; it did not independently transcribe audio. Tutorial callouts, dark outer backdrop, glowing highlights, browser chrome and lower-third captions are video presentation overlays, **not application UI to clone**.

## Timeline

| Time | Visible evidence | Implementation consequence |
|---|---|---|
| 00:05–00:42 | Workspace Home: Aura prompt area, Agent Graph search/filter/cards, Active/Archive, New Agent Graph | Opening a graph transitions to a separate Graph Studio shell; workspace home is not the canvas itself. |
| 00:43–03:43 | Workspace sidebar tour: Tools, Packages, environment variables, Registry, Integrations, MCP, RAG, Observability, Governance, Evaluation, Keys and Users | These are workspace resources, distinct from per-graph assets. |
| 03:45–03:50 | IT Help Desk - v2 card opens; graph studio comes into view during transition | Graph title is a persisted resource name, with a small Saved badge. |
| 03:50–04:12 | Dedicated Studio sidebar plus graph canvas | White/light gray dotted canvas, small prompt cards, muted gray orthogonal edges, tiny Next labels. |
| 04:00 / 04:05 | Particularly clear full-resolution canvas frames | Main Issue Intake card branches to child-software-access, child-hardware-ticket and child-account-access. Branch cards align vertically in a separate column. Ports are small hollow circles at card edges; arrowheads point into targets. |
| 04:07–04:12 | Save, Build, Deploy, Test are shown in the top right | Preserve four distinct actions. In our frontend Build must snapshot configuration; Deploy must explicitly say local simulation. |
| 04:12.50 transition, 04:14–04:24 | Agent Builds opens a left dock immediately right of Studio sidebar | Canvas narrows, it is not replaced. DEV/UAT/PROD assignment chips at top; Build 2 and Build 1 cards below, with graph/tools/RAG/version metadata. |
| 04:26–04:29 | Guardrails selected | A graph-specific right-hand panel opens. |
| 04:29.90–04:30.17 | New guardrail profile drawer transition | Existing canvas is dimmed behind an additional drawer. Provider and Configure steps. |
| 04:30–04:36 | Provider selection | Phinite, Azure AI Content Safety, AWS Bedrock Guardrails, GCP Model Armor / Vertex safety. These are provider choices, not actual connected services in our local preview. |
| 04:37.30–04:37.43 transition, 04:39–04:42 | Guardrails library visible at right | In use / Library tabs, Attach and New profile, empty saved-profile state. Canvas remains visible to the left. |
| 04:43–05:05 | Recap and end card | Recap distinguishes Tools, Integration Tools, Governance and a Build. End link reads docs.phinite.ai. |

## Graph visual specification

- **Overall:** app is pale gray/white with very thin neutral borders; purple accents confined primarily to agent icons, active navigation and primary actions. Nodes are not saturated colored cards.
- **Canvas:** small evenly spaced gray dots. No heavy graph-paper grid, no decorative gradient, no giant labels.
- **Cards:** compact white rectangles, approximately 154×141 pixels in the inset recording for a prompt plus one attachment. Corners roughly 11–12 pixels. Thin light-gray border with little or no visible shadow. Header: colored square rounded type icon and one-line bold title. Prompt is a nested pale-gray rounded box, with small bold `Prompt` label, three or four clipped text lines. Bottom attachment appears as a separate narrow white outlined row with a tool/code or folder glyph and short label.
- **Master agent:** purple brain-type icon; observed label `Issue Intake`.
- **Children:** green hierarchy-style icons, labels `child-software-access`, `child-hardware-ticket`, `child-account-access`.
- **RAG/tool example:** `IT Policies` folder attachment on children; `employee_lookup_tool_v2` code/tool row on Issue Intake.
- **Connections:** thin medium-gray rectilinear paths, rounded 90-degree elbows, small arrowheads, ample whitespace around cards. `Next` text is about 8–10px with a tiny white background. No large outlined edge badges. No broad Bézier curves. The displayed route shares a vertical visual trunk; connections remain separate directed routes.
- **Ports:** small hollow neutral circles just outside node boundaries. Maintain visible endpoints and generous hit areas without making circles visually large.
- **Selection:** the video does not show a node selection operation or full node inspector. Do not claim exact inspector behavior from this video. Colored tutorial spotlight outlines are overlays; they are not selected-node borders.

## Studio chrome

- Dedicated left sidebar: Agent Graphs; section GRAPH ASSETS; Graph Versions, Agent Builds, Agent Cards, Triggers; expandable Integrations with Channels and Integration Tools; Tools. Bottom: Phinite Aura / Your Studio Assistant, Evaluations, Governance, Guardrails, Cost governance and user badge.
- Two small top rows: app breadcrumb, then graph title + Saved badge and Save / Build / Deploy / Test. Test is a dark button; the other three are small white outlined buttons.
- Left upper canvas: a narrow floating vertical palette of colored square icons in a white rounded container. The recording includes six icon slots; this tour does not open them or prove the tool behind every slot.
- Bottom-left floating toolbar: `With Prompt` dropdown, lock, fit icon, layout/graph icon, minus, `100%`, plus, undo and redo. Our interface keeps these controls functional.
- Bottom status bar: Blocks count, Aura idle, Logs, last saved date, shortcut hint.
- Canvas pan/zoom/drag/connect interactions are not exercised in this particular tour. Their availability is inferred from controls, but exact pointer behavior must be cross-checked with other attached videos. We retain existing working interactions, rather than inventing a new gesture model.

## Implemented in this branch

Files: `phinite/reference-canvas.js`, `phinite/reference-canvas.css`. No edits to existing app/studio/blueprint files.

- Compact neutral prompt cards, colored type icons, tool/variable/RAG attachment rows.
- Start/End controls with vector play/flag symbols. Terminal specifics are an implementation choice; no clear terminal example is shown in this video.
- Thin gray orthogonal edges and small `Next` labels; user-edited custom labels preserved.
- Existing obstacle-avoiding router, connection handles, dragging/snap, selection/editing, undo/redo, fit, pan and zoom retained.
- Save / Build / Deploy / Test actions. Build snapshots the graph and associated configuration. Local environment assignment dialog explicitly states it does not deploy agents externally.
- Agent Builds dock with environment assignment cards, immutable build snapshots and download; Graph Versions dock with restore.
- Integration API: `window.PhReferenceCanvas = {build, deploy, assign, renderBuilds, showBuilds, showVersions, closeDrawer}`.
- Data: `state.referenceBuilds`, `state.referenceAssignments` (`DEV`, `UAT`, `PROD`).

## Validation

`node --check reference-canvas.js`: pass.

Chromium regression script: `/workspace/phinite-evidence/test-canvas.cjs`. Test loaded the local frontend, injected the new module/styles, arranged cards, created Build 1, assigned DEV, edited the intake node, zoomed and saved. Results: no page errors; one persisted build; DEV assignment present; edited node name retained; zero blocked routes; all five default connections labeled Next. Screenshot: `canvas-current.png`.

Standalone Chromium required an escalated localhost test because the restricted execution sandbox blocks browser socket creation; this was an execution-environment restriction, not a product defect.

### Integrated regression and reference viewport

Integrated localhost4388 test passed for the authored seven-node IT Help Desk seed. Tested actual pointer drag, Save, Undo/Redo, locked drag prevention, keyboard node/edge selection, Connect/Delete, custom edge labels, zoom/Fit/Arrange, frozen build snapshot contents, UAT assignment and reload persistence. Zero page errors; no blocked routes. Script: `canvas-integrated-test.cjs`.

Graph now opens at **100%** on desktop, with inspector closed, matching the source's readable card density and partially offscreen lower branches. Fit remains explicit. Clicking a node or pressing Enter opens its inspector. Accessible Close button hides it and returns focus to that node. On narrow screens, initial fit remains. Legacy delayed auto-fit calls are suppressed during graph initialization, avoiding a fit-then-zoom viewport jump. Script: `canvas-firstview-test.cjs`; screenshot: `canvas-firstview.png`.

The purple connection in an earlier screenshot was hover styling, not a routing defect. Hover now stays neutral gray; only explicit edge selection receives purple feedback.
