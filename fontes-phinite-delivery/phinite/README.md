# Phinite — video-referenced native frontend

Public preview: https://phinite-experience.vercel.app/

Updated 5 December 2026 from five user-supplied Phinite tutorial recordings. This is an independent HTML/CSS/JavaScript frontend recreation, not Phinite's proprietary application or backend. No login, API key, external runtime dependency, or account is required. All editable data and test runs stay in this browser; export a backup using the header download button. Workspace settings provide import.

## Try the cases

1. **IT Help Desk - v2:** open its card, press **Test**, enter `EMP1001`, then request leave, software access, a hardware ticket or account assistance. Leave needs ordered ISO dates, e.g. `2026-12-10 to 2026-12-12`. Software access pauses for review; **Open Approvals** → Approve or Reject, then return to the graph and Test to resume. The employee identity and previous requests remain in session memory. `No, done` ends the conversation.
2. **Software approval agent:** a second, independent IT-support graph for testing approvals/rejection, graph-specific policy binding and recovery after reload.
3. **Legal intake assistant:** preserved notice-period case. Test the fictional 20-day request against a 30-day contract minimum, inspect the result, and approve or reject the draft. Nothing is emailed.
4. **Order Status Agent / custom graphs:** editable blueprint examples. These do not simulate arbitrary business logic. Their Test control explains this explicitly.

The employee identities and contract are fictional. Conversation execution is deterministic. Edited prompts are stored but do not call an LLM. Model labels, integrations, MCP, package entries and environment settings are configuration demonstrations; adding a record does not install or connect a service. No real API credentials are requested. Builds and DEV/UAT/PROD assignment are local immutable snapshots, not cloud agent deployments. This static application itself is hosted publicly on Vercel.

## Working interface

- Separate Workspace and Graph Studio navigation, matching the recordings' dense light interface; additional readable dark variation.
- Organizations → workspaces → independent agent graphs, searchable selectors, creation, archive/restore and type filters.
- Workspace home prompt composer, suggestion chips and file brief import. New graphs are local templates, not AI-generated code.
- Compact prompt cards, colored vector type icons, Start/End flags, orthogonal obstacle-avoiding labeled connectors and visible handles.
- Drag with snapping, connect/disconnect, edit connection labels, rename and edit prompts, attachments, input/capture variables, model/purpose/intent labels, position lock, zoom/fit, undo/redo and keyboard selection.
- Desktop starts at 100% with the inspector closed. Click a node to edit; drag blank canvas to pan; Ctrl/Cmd+wheel zooms around the pointer; Fit shows the whole graph. Mobile initially fits the graph.
- Graph versions, fixed build snapshots, local environment assignment, build download, agent cards, guided Aura templates, guardrail profiles and budget configuration.
- Tools and knowledge collections shared within a workspace; packages, environment sample values, integration catalogs, MCP configuration, local registry, custom model/key metadata, users and sample billing.
- Five-step governance wizard, tool permissions, argument checks, deny/allow/human approval, exact graph/agent bindings, audit filtering, approval/rejection and durable decision state. Pending decisions recheck policy; a rejected decision cannot be approved by replay.
- Sessions, session memory, routing traces and observability of actual local runs. Token/cost values are unmeasured rather than fabricated; evaluation/outcome fixtures are labeled.
- Full workspace JSON export/import, keyboard focus, responsive sidebar and browser-local persistence.

## Reference coverage and limits

Five agents divided the recordings into approvals, workspace navigation, hierarchy, canvas, and routing/memory. Full timelines were sampled into contact sheets, with detailed original-resolution frames around relevant interactions and readable prompts. The canvas recording also received an all-frame decode/difference scan. This is not a claim that a human or model individually inspected every frame. Exact evidence, timestamps, visible labels, review coverage and uncertainties are in `docs/`.

Videos show only some states. Unseen editor forms and local simulation details are our implementations. The dark theme is an enhancement; the supplied footage primarily shows the light theme. The workspace-tour 720p and 1080p files cover the same tutorial, reviewed for different details. Recordings and extracted frames are not redistributed in this repository.

## Run and distribute

Serve this folder with any static HTTP server, for example `python3 -m http.server 4388`. There is no application build step or package install. Keep all `.html`, `.js` and `.css` files together. The downloadable `Phinite-Experience.html` bundles the same runtime and styles into one file; it works without a network connection. Public documentation links naturally need internet.

Module order is specified in `index.html`: original studio and blueprint layers, original case application, approvals, routing/memory, hierarchy, workspace screens, reference canvas and final experience integration. CSS follows the corresponding reference layers. `vercel.json` sets static security headers. The application uses browser `localStorage`, `structuredClone`, SVG, native dialogs and pointer events; current Chrome/Edge/Safari/Firefox are recommended. Data storage in `file://` mode varies by browser; export is the portable backup.

## Validation

`tests/browser-regression.cjs` covers navigation, graph search, all seven IT nodes and routes, employee/date validation, four specialist branches, approval/rejection with reload, memory, graph edits, immutable builds, local assignment, preserved legal case, custom blueprint limitations, shared tools, all 29 routes, theme, workspace export, iPad/mobile width, and uncaught page errors. Last result: **16 integration test groups passed**. Separately tested canvas interactions, hierarchy switching, policy scope/enforcement and workspace CRUD.

To run the integration test, install Playwright in your test environment, start a static server, then run:

```sh
npm install --no-save playwright
TEST_URL=http://127.0.0.1:4388/ CHROMIUM_PATH=/usr/bin/chromium node tests/browser-regression.cjs
```

Set `PLAYWRIGHT_PATH` to an existing Playwright package if needed. `CHROMIUM_PATH` must point to an installed Chromium executable; `ARTIFACT_DIR` can redirect screenshots/results. The test uses a new isolated browser profile and only local sample data.

## Follow-up: graph consistency and complete build definitions

- Arrange uses directed columns so master agents remain left of their specialist branches. Cycles are grouped safely and disconnected nodes do not overlap; arrangement remains undoable.
- Node Tools now searches the active workspace catalog. Custom definitions can be attached/detached; missing or archived definitions are labeled. The legacy legal-only picker is replaced.
- Schema version 2 builds contain frozen tool definitions, collection text, attached governance policies and bindings, guardrail profiles and local budget configuration, in addition to nodes and connections. Use the inspection icon in Agent Builds or download the build JSON to inspect them. Later catalog edits do not change the saved build.
- Older builds remain readable and clearly identify their lack of dependency definitions. Unresolved attachments remain explicit rather than silently borrowing current data.
- The first node in an empty graph is placed at finite coordinates. Saved collection file counts now reflect whether text exists.

`tests/continuation-regression.cjs` adds 11 passing groups for branch layout, cycles, disconnected nodes, undo/redo, custom tool attachments, immutable dependency data, downloads, older builds, empty graph behavior and browser errors. The original 16-group suite also passes. Run it with the same environment options as the existing suite. These checks exercise the native frontend, not live provider integrations.
