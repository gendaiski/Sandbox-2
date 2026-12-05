# Phinite — nodes, branching, routing and memory

## Source and coverage

Source: uploaded `How AI Agents Think_ Multi-Agent Graphs, Routing & Memory_720p.mp4`, Sediment `file_000000004db08210af51370926b22e0e`.

Local source: `/workspace/attachments/5c6cf03e-d821-4375-96f7-04691f9ee87c/How AI Agents Think_ Multi-Agent Graphs, Routing & Memory_720p.mp4`.

371.566 seconds; 1280×720; 30 fps; 11,146 video frames. No embedded subtitle stream. Review used the complete timeline at five-second intervals (75 extracted frames), five contact sheets, then 18 full-resolution detail frames with OCR. This is systematic whole-video coverage and detailed transition review, **not a claim that every one of the 11,146 frames was manually viewed**, and not a complete audio transcription. On-screen captions are visible in the video. Some small text is not legible and is not invented below.

Evidence images and OCR: `/workspace/phinite-evidence/routing-memory/`. Contact sheets `sheet-0.jpg` through `sheet-4.jpg`; details named by elapsed seconds, for example `detail-132.png`.

## Timestamped findings

| Time | Visible interface / behavior | Implementation implication |
|---|---|---|
| 00:02 | “How an agent thinks: nodes, branches, memory.” | Tutorial is specifically about graph semantics, not just appearance. |
| 00:07–01:02 | Graph Studio → workspace → IT Help Desk - v2. White dotted canvas. Seven blocks: START, Issue Intake master, four child agents, END. | Recreate real specialist topology rather than the previous legal-only chain. |
| 00:22 | Master node spotlight. | Master collects employee issue and delegates. |
| 00:55 | Full graph clearly visible. Left start at about (455,309), master at (575,354), four children vertically at x≈785. Gray orthogonal edges split into a vertical branch rail. Labels “Next”. | Blueprint routing with elbow lines, no tangled bezier fan. |
| 01:07–01:42 | Palette/tooltips introduce master/child/agent/tool/end blocks. A tool node runs Python; END marks completion. | Keep node roles distinct. A frontend demo must not pretend to execute Python. |
| 01:47–01:57 | Explanatory “THE INVISIBLE ROUTER”: Master agent → Router agent → Child leave/software/hardware/account or End. | Router is conceptual orchestration; do not invent a visible required router card in the exact sample graph. |
| 02:02–02:07 | Clicking `child-leave-request` opens right inspector; selected card has green border/shadow and “Child Agent” label above. Inspector header has colored role icon, name, trash, close. Tabs Details / RAG / Tools / Variables. | Node click changes inspector and selected state. |
| 02:07 | Details panel: ORCHESTRATION MODEL, visible model `gpt-5.4`, status Ready, tune icon. PURPOSE OF THIS CHILD AGENT textarea with character counter. AGENT TASK PROMPT with Edit/Preview, magic-wand and expand controls. | This is richer than just a generic name/prompt form. Model shown is reference evidence, not proof any model is connected to our demo. |
| 02:12 | Variables tab: Input Variables / Capture Variables; Capture selected with purple underline. Description “Structured values extracted during this step. Reuse them later, store in memory, or pass downstream.” Create a variable button. | Both tabs and variable actions must work, persist per node. |
| 02:12–02:17 | Capture variables: `leave_start_date`, `leave_end_date`, `leave_reason`, `leave_request_status`, each with orange `{}` and small `ai` marker. | Use exact names and show session capture. |
| 02:22–02:37 | Test setup transitions into Block Test right chat. Employee ID prompt, typed EMP1001, reply “Thanks, Asha Patel from Engineering. What can I help you with today?” | Include identity collection, valid/invalid IDs, lookup trace and conversational state. |
| 02:42–02:52 | Bottom Logs tray opens below graph while chat remains visible. Leave request “2 days from tomorrow” produces start/end dates and follow-up “Is there anything else I can help with?” Caption says child fills variables, saved to session, master reads them. | Memory persists across child returns and can be inspected in trace. |
| 03:02–03:22 | New hardware request within same chat. Assistant asks what exactly is wrong; after answer, raises a ticket. | Multi-turn follow-up, not one-click canned completion; keep employee identity and prior memory. |
| 03:27–03:47 | Master prompt expanded and spotlighted. See transcription below. | Loop to issue routing until user is done; finish through FlowEndTool. |
| 03:52–04:37 | Human approval example: production access requested, chat shows approval, workspace Approvals table receives pending request, manager reviews/accepts/rejects. | Action pauses before approval; visible request list and resumable session. |
| 04:42–05:07 | Workspace New Agent Graph modal: Agent Graph Name*, Description, “Choose how this agent graph will interact”, Conversational / Autonomous cards. | Graph type is first-class. Preserve separately from sample scenario selection. |
| 05:12–05:22 | One-Click Integrations page. Narration captions refer to WhatsApp/Twilio conversational graphs and voice. | Integrations have real configuration concepts; frontend only must show configuration without claiming live delivery. |
| 05:27 | Left Agent Cards drawer; caption says description lets other agents find it. | Agent registry discovery is different from canvas nodes. |
| 05:32–05:42 | “BRANCH OR PROMPT?” Add a branch when next step is a different job with its own prompt, tools or knowledge; write a better prompt when difference is only wording. | Specialist routing should be purposeful, not decorative graph proliferation. |
| 05:47–06:02 | Recap: Nodes (master, child, agent, tool, end); Branches and loops (routers pick the next node); Human approval (a policy pauses the flow); Memory (session variables); Open a node's inspector. | Coverage acceptance checklist. |

## Exact node content read at full resolution

### Graph

- `Issue Intake` — purple master icon, Prompt / `## Steps` snippet, attached `employee_lookup_tool_v2` pill.
- `child-leave-request` — green child icon, Prompt snippet, `IT Policies` knowledge pill.
- `child-software-access` — green child icon, Prompt snippet, `IT Policies` pill.
- `child-hardware-ticket` — green child icon, Prompt snippet, `IT Policies` pill.
- `child-account-access` — green child icon, Prompt snippet, `IT Policies` pill.
- START green flag, END black flag.

Card values and arrows are neutral gray in the unselected view. Selected card gets its role color border; related path appears dotted purple. Canvas bottom-left toolbar is a small white rounded strip: With Prompt selector, lock, fit, layout, minus, 64%, plus, undo, redo. Bottom status: Blocks: 7 / Aura idle / Logs / Last Saved / keyboard shortcut hint.

### Child leave purpose (02:07)

“Submits a leave-of-absence request (vacation, sick leave, personal time, etc.) directly — no manager approval required. Use for any request to take time off or report planned absence.”

### Child leave prompt (02:07)

“If the employee asks about company policy, answer from your knowledge and name the document. If you cannot find it, say so and say who to ask.”

Steps: ask start/end/optional reason; once both dates exist write the four named leave variables using the LLM; store using `StoreVariableTool`; tell the employee their leave request has been raised.

### Master prompt (03:30)

1. If the employee's ID has not been given yet, ask for it before anything else.
2. Call `employee_lookup_tool`.
3. If the lookup came back not found, tell the employee their ID wasn't recognized, ask them to re-enter it, and repeat from step 2.
4. If the lookup failed (service error), tell the employee the lookup is temporarily unavailable and to try again shortly.
5. Once the employee is verified, read what they're asking for and delegate to exactly one of `child-leave-request`, `child-software-access`, `child-hardware-ticket`, `child-account-access`. Send one plain sentence asking the child to handle it — never resolve the request yourself.
6. Once the specialist finishes, ask the employee if there's anything else you can help with.
7. If yes, go back to step 5.
8. If no, call `FlowEndTool`.

## Delivered module and limits

Files: `phinite/routing-memory.js` and `phinite/routing-memory.css` under `/workspace/phinite-revision/fontes-phinite-delivery/`.

Public API:

- `window.PhRouting.makeSeed('it-help-desk'|'software-approval'|'legal-intake')` — full existing state shape. IT Help Desk exactly follows demonstrated seven-node topology. Production Access is an evidence-inspired variant, not claimed as another exact original. Legal Intake preserves earlier local seed.
- `renderTest(container?)` — local chat, quick replies, shared session memory, routing trace, new test, clear memory, JSON session export.
- `respond(text)` — deterministic local execution; no LLM, Python, real retrieval, or external actions.
- `renderInspectorControls(container,node)` — persistent child purpose/model label/routing intent/approval choice and Input/Capture variable editors.
- `resumeApproval(approved)` — resumes a paused software request.

Implemented simulation covers invalid/valid employee lookup, four child branches, missing-details prompt, strict leave-date validation, state capture, parent loop, END and disconnected graph-route blocking. Dates use explicit ISO input in the local demo rather than claiming natural-language LLM date extraction. Clear memory requires identity again. Node prompts remain editable design data; local execution semantics are intentionally fixed and disclosed.

Regression script `/workspace/phinite-evidence/routing-memory/test-routing.cjs` passes identity validation, invalid date rejection, all four branches, approval pause/resume, memory persistence across branches, loop/end, session trace, and disconnected branch safety. Browser integration and visual comparison are performed by the parent/canvas agents.

### Integration hardening

Approval requests carry active graph ID and session ID. Resume checks audit ID, graph and session, consumes authoritative Approved/Rejected status, and cannot convert a rejection into approval through replay/reopen. Serialized pending state resumes against the persisted governance audit. An explicitly named demo policy may be created only for the seeded software simulation when no policy is bound; existing deny rules are preserved by Governance. Added regression checks pass pending reload recovery, attempted bypass of Pending, replayed rejection, and cross-graph isolation. IT seed carries `blueprintVersion:1` to preserve the authored branch layout; edge label keys use `::` matching the canvas contract.
