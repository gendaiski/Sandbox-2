# Phinite Workspace Tour — sidebar, shell and navigation evidence

Source: uploaded `YTDown.com_YouTube_Media_RShrWTMyZMI_Phinite-Workspace-Tour-Every-Sidebar-Item-Explained_001_1080p.mp4` (Sediment `file_000000003d288210992876dbf8c28171`). Video: 1920×1080, 30 fps, 305.62 seconds, 9167 video frames. No subtitle stream. Captions are visually embedded in the tutorial. Analysis date: 4 December 2026.

## Method and limitations

Inspected 5-second contact sheets throughout the substantive tutorial (0–295 seconds), then full-resolution exact seeks at important screens. Extracted detailed evidence at 8, 28, 47, 56, 66, 78, 92, 102, 113, 131, 141, 161, 189, 196, 214, 232, 256, and 271 seconds. An all-frame low-resolution scene-change scan identifies transitions; it is not equivalent to manually reviewing all 9167 frames. Contact sheet timestamps are nominal five-second sampling intervals; exact-seek detail filenames give precise evidence times. Some tutorial narration labels the next section while the previous page is still visible. Distinguish actual rendered content from overlay labels. The dark outer frame, subtitles and floating black explanatory labels belong to the tutorial video, NOT the application.

Evidence files: `/workspace/phinite-evidence/sidebar/sheet-0.jpg` through `sheet-5.jpg`; full-resolution `detail-NNN.jpg`; automated scene scan `scene-transitions.txt`.

## Main visual structure

Two genuinely distinct application shells exist: **Workspace** and **Graph Studio**. Do not preserve workspace navigation when entering a graph. The original shown is a white interface with black text, light gray separators/cards, a fine dotted graph canvas, purple primary actions and pale lavender selected rows. No dark navy hero, oversized marketing cards, or arbitrary card dashboard in the graph editor. App icons are compact outline vectors; node type icons are colored filled squares with white glyphs.

At 00:28 the application frame occupies x160–1760, y76–977 in the 1920×1080 tutorial. Excluding the browser decoration, header is about 58 px; workspace sidebar about 198 px in this capture (12.4% of app width), main occupies remainder. Sidebar collapse handle is halfway down the boundary. Main area scrolls independently, with a thin light-gray scrollbar at far right. Bottom sidebar items stay near the bottom. These are screenshot measurements, not recovered CSS.

### Workspace header (00:08–00:28)

Left: compact organization icon, organization name **Acme**, workspace selector **Aug Exp**, slash separator, current-page icon and title with small selector chevrons. Right: bell, **Docs**, **Support**, **Feedback**, moon theme icon, black **+ New Workspace** button. Narrated roles: notifications; documentation; support; bug/feature feedback. Theme toggle exists, but this video does not demonstrate dark theme rendering. Header must remain consistent across workspace routes, updating current location.

### Workspace sidebar — exact order

1. Workspace Home (home icon)
2. Tools (wrench)
3. Packages (cube)
4. Env. variables (globe)
5. Agent Registry (crown)
6. Integrations (puzzle, expandable)
   - Channels
   - Integration Tools
   - Triggers
7. MCP Server (cube)
8. RAG Data (book)
9. Observability (bar chart)
10. Outcomes (bar chart)
11. Governance (shield)
12. Evaluations (flask)
13. Keys (key, expandable)
   - API Keys
   - Model Keys
   - Custom Models

Pinned bottom: Users, Billing & Usage. Selected leaf and parent use pale lavender background and purple icon/text, not a heavy pill. Child items indent with a subtle vertical guide. Collapse chevron at sidebar edge.

## Timestamped route inventory and real interactions

| Video interval / evidence | Rendered page and components | Required frontend behavior |
|---|---|---|
| 00:05–00:42; detail-028 | Workspace Home: large centered heading “What do you want to orchestrate today?” over faint concentric circles. White Aura prompt with attachment icon, **Agent mode** dropdown, character counter **0 / 10,000**, purple send button. Prompt example dental appointment assistant. Suggestion chips: Sales Demo Scheduler, Tech Support Troubleshooter, Job Interview Coordinator (HR). Below: **Agent Graphs (18)**, search, All types filter, Active/Archive tabs, **+ New Agent Graph**. Four-column cards with icon, title, truncated description, relative updated time, Conversational type badge and subtle watermark. | Input and suggestions populate prompt; graph cards open studio; graph search, type and Active/Archive filters act on same graph data; New Agent Graph starts manually. In frontend demo, Aura may create a deterministic local graph and clearly label simulation. |
| 00:43–00:50; detail-047 | **Workspace Tools (67)**. Search, Active/Archive, **Open Dev Studio**, **+ New Tool**. Dense table: checkbox, Tool Name, Version, Updated, Actions. Visible tool examples order_lookup_tool, employee_lookup_tool_v2, send_notification, record_decision, get_application, get_program_rules. | Search/filter; tool detail/edit panel; create local tool; archive and restore; distinguish user-authored tools from integration catalog. |
| 00:51–00:58; detail-056 | **Packages (10)**, search, **+ Add Package**. Columns Package, Version, Summary, License, Python, Installed, Status, action. Visible rows include chainbreak, getparry-py, hatchlings, numpy, pyrailworks, read-mcpack-cli, scanpy-py, scikit-learn, sqlalchemy-search, unifiedlicensing. | Add/remove package metadata locally; show Installed badges and versions. Do not imply a frontend installs Python packages. |
| 00:59–01:10; detail-066 | **Environments (19)** table, search, **+ New Environment**. Rows are variable names such as DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_SCHEMA, DB_SSLMODE, DB_USER, EMPLOYEE_ROSTER_CSV_URL, EXA_API_KEY, ORDER_API_KEY. Three column groups **DEV / UAT / PROD**, masked values, visibility/copy controls, row actions. | Local demo values masked by default, individually revealable/copyable; editable across environments. Never ask for or persist real secrets as needed for demo. |
| 01:11–01:27; detail-078 | Agent Registry: lavender hero **Find the Perfect AI Agent**, subtitle “Search through thousands of AI agents to find the one that fits your needs.” Search; filter rail Visibility Public/Team, Teams checkboxes, Deployed Live/Test, Input Mode; **13 agents** count; grid/list switch. Cards such as Palindrome Possibility Checkers, Input Formatter with Styling and Logos, Simple Workflow, a2a test; status badges. | Catalog search and real filtering, card details, import/use in local workspace. Public/team and live/test filtering should be distinct controls. |
| 01:28–01:33; detail-092 | Integrations **Channels (10)**. Shared integration hero with puzzle icon, “One-Click Integrations”, “Connect powerful tools and automate your workflows seamlessly.” Subtle orbital rings and Slack/WhatsApp/Teams logos. Search, **New Integration Request**, refresh, grid/list, tabs Channels / Integration Tools / Triggers. Cards: Halo, Voice, Chat, Jira, Email, Microsoft Teams, Slack, Twilio, Whatsapp, Chat API. | Same route selection reflected by sidebar child and page tab; search/list switch; card config panel; New Integration Request local form. Provider cards must not claim connected without a connection. |
| 01:34–01:47; detail-102 | Integration Tools catalog in same shell. Visible cards: Notion, Google Bigquery, Google Calendar, Google Drive, Google Sheets, Activecampaign, Agentic Commerce, Amplitude, Apollo Io, Arxiv, Auth0, Azure. | Ready-made integration catalog distinct from custom Tools. Local configuration and status; no fabricated remote connectivity. |
| 01:48–02:05; detail-113 | Triggers (2), same integration tabs. Cards **Conversational Trigger** and **Autonomous Trigger**. Conversational: specific graph/API user input and response. Autonomous: run independently in background, schedule/API, agent initiates actions. | Select trigger type; modal configuration; show saved trigger on graph. A demo run can represent both modes without backend scheduling claims. |
| ~02:06–02:12; detail-131 | MCP Server: **MCP Server** hero, subtitle “Manage your Model Context Protocol servers and capabilities.” Server List search; **+ Add MCP Server**; Microsoft Learn card with ACTIVE badge, endpoint, transport, auth type, masked token, timeout, added date, edit/delete. | Create/edit/delete mock server configurations; reveal/copy sample values. Validate endpoint and timeout fields; clarify demo connection status. |
| ~02:13–02:16 | RAG Data: Collections table, search, **+ New Collection**. Headers Collection Name, Created By, Updated At, Files, Access. Video briefly shows loading. | Add collection, view files/access locally. Do not reproduce endless spinner as final content. |
| 02:17–02:33; detail-141 | Observability: tabs **Insights / Sessions (70) / Audit**. Header “Session volume and distribution for this workspace”; Last 7 days dropdown, refresh. Filters **Any channel / Any source / Any env / Any scope / Any agent graph**. Eight cards in 4×2 grid: Sessions in range 70, Success rate 96%, Total failures/errors 16, Policy blocks 9, Total tokens 938.2k, Cost (Phinite), Open incidents 3, Active alerts 2. Purple sessions/red failed sessions trend. | Filters must change displayed local data; switching tabs exposes sessions and audit; accessible chart; sessions lead to run timeline. Match compact original density. |
| ~02:25–02:34 | Outcomes is narrated as business processes and what each agent did. The displayed page remains Observability during much of the narration. | Outcome route is evidenced by navigation/description, but detailed Outcome page UI is not established by this clip. Avoid claiming exact reconstruction of an unseen page. |
| 02:35–03:11; detail-161, detail-189 | Governance tabs **Policies / Guardrails / Budget / Cost / Approvals / Configurations**. Policies shows cards for Policy decisions, Approvals resolved, Policy sessions, Policies configured, risk mix, rule execution, Policy activity, Quick links. Guardrails analogous metrics, empty state zeros. Approvals states Pending / Approved / Rejected / All. Configurations table lists policy/guardrail/budget/cost configurations, search and kind tabs, attached graph, relative update, stages. | Each tab has distinct content. Approvals connect to paused runs and approve/reject. Configuration list is searchable/filterable. Tutorial says policies govern what tools may do, including human approval. Guardrails show blocked/logged actions; budget/cost track spending. |
| 03:12–03:21; detail-196 | Evaluations: **Analytics / History / Sessions / Signals / Configurations** (History / Sessions appears as combined label in video), Last 7 days, Refresh. KPI cards Runs in range, Completed, Pass rate, Failed runs; Volume by day; By dataset/environment/mode/flow; Recent runs + View history. | Evaluation runs, results and filtering can be local fixtures; no dead tab buttons. |
| 03:22–03:33 | Keys expanded. API Keys screen includes **+ New Key**, notice API keys grant workspace access and should be secret. Model Keys next screen loads. | API Keys serve external code calling agent; Model Keys serve model-provider credentials. Keep separate. Video does not demonstrate real-key generation nor completed Model Keys details. |
| 03:34–03:38; detail-214 | Custom Models (0), search, **+ New Model**, empty-state repeated New Model action and description use in Graph Studio under Bring your own Models. | Local custom-model registration form and saved rows; avoid claiming hosted model connectivity. |
| 03:39–03:43 | Users table: Name, Email Address, Workspace Role, Actions; search, **+ New User**. Billing & Usage narrated for usage and invoices, not fully rendered. | User invitation/role demo and billing sample view. Mark fixture data; billing page exact details not established. |
| 03:44–03:48 | Home then selected **IT Help Desk - v2** card opens Graph Studio. | Click graph should change application shell and retain workspace breadcrumb for return. |
| 03:49–04:24; detail-232 | Graph Studio shell/canvas, see below. Agent Builds drawer opens. | Distinct graph assets sidebar, persistent toolbar and status bar; drawers leave canvas visible. |
| 04:25–04:38; detail-271 | Guardrails library right panel and **New guardrail profile** side sheet. Step 1 Provider, Step 2 Configure. Four provider choice cards: **Phinite**, **Azure AI Content Safety**, **AWS Bedrock Guardrails**, **GCP Model Armor / Vertex safety**. Phinite selected lavender. Back, Continue, top-right Close. Underlying studio dimmed/blurred. | Provider radio selection, next/back, configuration state, save profile into library and attach to graph. Exact configure screen not shown. |
| 04:39–04:43 | Header **Aug Exp** home control highlighted; tutorial says return to workspace home from here. | Workspace breadcrumb must be a functioning return control, not mere decorative text. |

## Graph Studio shell details

At exact 03:52 (detail-232): header says **Graph Studio / Aug Exp / IT Help Desk - v2**. Left sidebar width ~220 px, next row across main contains graph icon/title and a green outlined **Saved** badge. Upper-right actions **Save**, **Build**, **Deploy**, black **Test**, vertical overflow. Opening assets drawer creates a second column between sidebar and canvas; does not replace whole canvas.

Graph sidebar: **Agent Graphs** back/selector at top, small uppercase **GRAPH ASSETS** section label, then Graph Versions, Agent Builds, Agent Cards, Triggers, Integrations expanded into Channels and Integration Tools, Tools. Bottom group: lavender **Phinite Aura — Your Studio Assistant** card with arrow, Evaluations, Governance, Guardrails, Cost governance, then circular initial avatar + name + SuperAdmin role.

Canvas: extremely pale dot grid; light gray orthogonal connectors with rounded corners and arrowheads. Edge text **Next**. Small circular source/target handles. White rounded nodes with faint gray border, 1 colored icon tile + bold name; nested Prompt preview block; optional bottom tool/code pill or folder/knowledge pill. Example central **Issue Intake** purple agent node, downstream green subgraphs **child-software-access**, **child-hardware-ticket**, **child-account-access**, connected by orthogonal trunk and branch routing. Node content truncates gracefully; avoid uncontrolled heights causing crossing edges.

Floating left vertical node palette has six rounded tiles in purple, green, amber, blue, teal, almost-black; visible glyphs brain, linked nodes, bot, wrench, scales, flag. Do not infer exact type names from icons alone; other video evidence should resolve.

Bottom-left canvas controls on white floating rounded bar: **With Prompt** view-mode dropdown, lock, fit screen, graph/layout icon, minus, **100%**, plus, undo, redo. Bottom status row: **Blocks: 7**, **Aura idle**, then right **Logs**, **Last Saved: Oct 12, 2:40 PM**, rotating shortcut hint **Ctrl+Y Redo / Ctrl+Z Undo**, globe icon. All controls need working local semantics.

### Agent Builds drawer (exact 04:16, detail-256)

Header **Agent Builds (2)**, plus, **Assign**, close. **ENVIRONMENT ASSIGNMENTS** section has three horizontally arranged tiles: DEV blue, UAT amber, PROD green; each currently Build 1. Build cards show radio/select circle, build title, eye/view icon, summary, dependency counts, timestamp and status badges.

Build 2: “Opening greeting added to Issue Intake”; **1 tool · 1 RAG · 0 MCP · 0 policies · 0 guardrails · 0 budgets**; timestamp; UNASSIGNED. Build 1: “Ep12 baseline: original greeting”; same counts; DEV/UAT/PROD tags; “Running since 5d 10h”; play icon. Caption explicitly defines a build as the package deployed, with its tool and RAG versions. Implement snapshot semantics: saved graph changes should not silently mutate a previously created build.

## Implementation priorities

1. Implement two matching shells and complete original navigation, including nested Integrations and Keys and pinned utility routes.
2. Replace generic overview with original Aura prompt + searchable/filterable graph card grid.
3. Match graph node content hierarchy and orthogonal organized edges, with real view-mode/zoom/fit/lock/undo/redo controls.
4. Supply tools/packages/environments tables, integration catalogs, registry, and RAG/MCP local configuration flows with meaningful demo data and persistent local state.
5. Connect builds, environment assignment, policy/approval states, evaluation and observability to a shared local run model. Never claim real deployment/connection from a frontend simulation.
6. Preserve working paths through every visible button; provide purposeful forms/drawers instead of blank pages or alert-only interactions.
7. Verify navigation by keyboard, independent scrolling, no overflow at 1366×768 and iPad widths, selected route + breadcrumb consistency, and return from studio to workspace.
8. Retain source terminology **Phinite**, **Workspace Home**, **Graph Studio**, **Agent Graphs**, **Agent Builds**, **Phinite Aura**. Avoid “Finite” as a product label when reconstructing original UI.
