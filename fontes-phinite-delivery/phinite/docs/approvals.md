# Phinite human approval video — evidence and implementation requirements

Source: uploaded `YTDown.com_YouTube_Media_NMaRraUwIF0_Human-in-the-Loop-AI-Agents-Approve-Actions-Before-They-Run_001_1080p.mp4`, sediment `file_000000007e648210834e19a26bca32a4`. Duration 194.4 s; 1920×1080; 30 fps; 5,832 frames.

## Coverage
All 5,832 video frames were decoded and compared to their previous frame at 320×180 grayscale. `approvals/all-frame-differences.csv` records frame index, timestamp and mean pixel difference. Manually reviewed complete 4-second timeline contact sheets (`exact-sheet-0.jpg` through `exact-sheet-4.jpg`), full-resolution keyframes in `approvals/detail`, and 2-fps focused sequences at 75–83 s and 128–144 s in `approvals/dense`. Dense FPS-selected timestamps are approximate within 0.25 s; exact full-resolution stills use explicit seek positions. This is systematic full-frame analysis plus selected visual inspection, not a claim to have manually inspected every frame or transcribed the audio. Visible tutorial captions informed interpretations.

## Timestamped findings

| Time | Observed UI / behavior |
|---|---|
| 0–4 s | Intro: “Let a person decide before the agent acts.” |
| 4–48 s | Graph Studio, `IT Help Desk - v2`. Demonstrates a test without a governance policy. Canvas contains START → Issue Intake → four stacked child agents → END. |
| 14–26 s | Test drawer lets user choose Chat / Voice / Email, then DEV / UAT / PROD and Start. Running chat heading is Block Test, badge DRAFT, Run Time timer, red End Test. |
| 50–53 s | Governance side panel, empty library, New policy / Attach controls. |
| 54–59 s | Governance Studio opens a wide right drawer over dimmed graph. Step 1 Details, name `Approve employee lookup (Phinite Help Desk)`, Description. Continue to Tools. |
| 60–70 s | Step 2 Tools. Tabs All, Integrations, MCP, Code runner. Search typed `employee_lookup`; select `employee_lookup_tool_v2`. |
| 72–80 s | Step 3 **Actions & arguments**. Helper: “All actions default to deny. Switch to allow or human approval only where needed. Add argument rules to restrict values; everything else stays denied.” Tool card → Execute with Allow / Human approval / Deny segmented options. |
| 80.5–83 s | Selecting Human approval reveals Argument rules and + Add rule. Text explains multiple rules can match all (AND) or any (OR); no constraints means any argument value allowed for the action. |
| 84 s | Step 4 Sandbox config. Disable all code execution; Timeout (seconds) 300; Max output bytes 1048576; Max code size bytes 262144; Max input size bytes 1048576; environment filtering mode Deny selected (allow all others). |
| 88–92 s | Step 5 Review. Policy document, JSON / YAML toggle. JSON shows scope tool, tool_kind code_runner, target/targets, rules with effect human_approval. Save to library. |
| 94–104 s | Attach policy drawer, scope Entire flow / One agent. Policy list with HUMAN APPROVAL badges and rule counts, selectable rows; helper says click row to inspect rules and JSON. |
| 106–113 s | Approval delivery: Dashboard / Email; at least one channel required, email needs one or more recipients. Dashboard subtitle Human Approvals page in the workspace. Purple Attach to flow. |
| 114–120 s | Bound policy appears on every affected node as a shield row, truncated policy name and Flow badge. No code or prompt change needed. |
| 122–128 s | Test prompts employee ID; user enters EMP1001. Tool pauses with Approval required card, green Approve and red-outline Reject. |
| 128 s | Exact text: `'Issue Intake' requested approval to run 'employee_lookup_tool_v2'. Reply with 'approve' or 'reject'. Any other response will be treated as a rejection.` |
| 137–141.5 s | Approve click appends user bubble `approve`, removes action buttons, shows typing. Reply: `Thanks, Asha Patel from Engineering is verified. What can I help you with today?` |
| 149–164 s | Repeat test with Reject. Appends `reject`; tool does not run. Reply: `Employee lookup is temporarily unavailable. Please try again shortly.` |
| 170–177 s | Workspace Governance → Approvals audit table. Status filters Pending, Approved, Rejected, All; full-resolution table headers are ACTION, STATUS, POLICY, FLOW, VER, ENV, AGENT, CREATED, DECISION. Tool details appear inside the action description/detail rather than a separate column. Approved/rejected rows have tinted pills. |
| 178–190 s | Recap: A policy, not a prompt; Human approval set on the tool’s action; Attach it to the flow or one agent; A person decides approve or reject. |

## Visual requirements
Actual app is light white/gray, thin neutral borders, very compact typography, purple accent reserved for selected steps and primary actions. Tutorial’s dark purple surround is **not app chrome**. Graph is an enormous light dotted canvas with white rounded cards, purple primary-agent icon, green child-agent icons. Connectors are thin neutral orthogonal elbows sharing straight aligned trunks, small arrowheads and Next labels. Bottom canvas controls: With Prompt, lock, fit, arrangement, minus, percentage, plus, undo, redo. Left palette has vertically stacked colored square tool buttons. Top Save/Build/Deploy/Test controls. Do not implement tutorial spotlight/dim overlays as app interactions.

## Native implementation acceptance criteria
1. Local-only policy CRUD, five-step wizard, searchable tool selection, deny/allow/human-approval setting, validated limits, JSON/YAML review/export.
2. Attach saved policy to whole flow or one agent, select delivery channels and validate email recipients. Clearly label email as configured only in frontend, not sent.
3. A deterministic employee lookup test pauses **before** action execution. Approve resumes stored pending action exactly once; reject or other reply never runs it. End Test cancels pending action. Page reload preserves pending audit record and can resume it.
4. Audit list filters and details show status, tool, agent, policy and decision time; export JSON. Must not confuse approve/reject with actual backend authorization.
5. Keep existing legal case intact; independent store `phinite-governance-v2`.

## Limits / not demonstrated
Email sending, voice calls and live AI execution are not demonstrated end-to-end in this clip. Argument-rule operator choices and detailed existing policy subpanels are not shown. Do not fabricate these as verified identical behavior. Frontend sample can configure them but should state they are local simulation.

## Delivered module and verification
`phinite/approvals.js` and `phinite/approvals.css` implement the isolated native flow. Parent includes both and routes Governance with `PhGovernance.render('#main')`.

Public APIs:
- `render(containerOrSelector)` renders policy library / audit.
- `renderTest()` opens the IT help desk sample test drawer.
- `openPolicy()` opens a new five-step wizard.
- `getData()` returns a structured clone of local governance data.
- `requestApproval({tool, agent, employee, policyId})` creates pending audit request and returns ID. An unmatched tool receives a corresponding local demo policy, rather than mislabeling it with the employee lookup policy.
- `decide(id, approvedBoolean, reason?)` resolves Pending only, stores decision, dispatches `phinite:approval-decided` with audit record in `event.detail`. Repeated decisions are ignored.

Automated Playwright verification in `test-approvals.cjs` passed against headless Chromium: policy attachment, all five wizard steps, argument rules, YAML review, approve resumes sample lookup, reject never executes it, audit filter and search, zero JavaScript page errors. Screenshot: `approvals/module-tested.png`. Runtime/storage/remote email are explicitly local simulation; no backend action is implied. Host sandbox needed network permission to allow Chromium's local sockets, not to contact external services.

### Scope hardening
Policies now belong to a workspace; bindings require an exact workspace + graph + applicable agent/tool match. Legacy bindings without graph identity are quarantined as `__legacy_unscoped__`, not applied to whichever graph happens to be active. Audit requests preserve graphId, workspaceId, sessionId and flowName; audit list shows current workspace only. `requestApproval` fails closed by default: no matching configuration → Rejected; allow → Approved; deny/kill/rule mismatch → Rejected; human approval → Pending. Seeded scenario callers can explicitly pass `createDemoPolicy:true` to install a matching local sample policy where no binding exists. Approval rechecks current permissions, so detaching or changing to deny while pending prevents execution. `renderApprovals(container)` and `render(container,{tab:'Approvals'})` are supported. `body.ph-dark` styles implemented. Additional Chromium test `test-approval-scope.cjs` passed graph/workspace isolation, metadata, allow/deny enforcement, exactly-once event, detached-policy rejection, route alias and dark styles.
