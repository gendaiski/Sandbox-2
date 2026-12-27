# Verification and limitations

## Preservation

Work is additive in `frontend-demos` on `codex/standalone-picoagents-agentfield-demo`, based on the earlier `codex/native-landings-20261023` branch. The default branch and newer available branches were inspected first; they did not contain a later replacement for these native applications. Existing launchers, showcase and deployment directories are unchanged. Exact upstream commits and alterations are in each SOURCE.md.

## Checks

- Both production build commands run TypeScript before Vite.
- `node --test frontend-demos/demo-contract.test.mjs` passes both adapter contract suites: original API shapes, three case states, SSE completion, history text, consistent run links, and HTTP 501 for unsupported mutations. These checks throw if a real network call is attempted.
- Browser checks at desktop width and 390 x 844 mobile viewport.
- PicoAgents: original Overview and entity navigation; seeded agent/orchestrator transcripts; send a message and inspect debug replay; execute workflow through 3/3 completion and result; history list/detail/messages; evaluation dataset; MCP empty-backend state; sidebar and theme controls.
- AgentField: original dashboard, three-run list, successful/failed/waiting detail headers, native trace/React Flow graph, step input/output, logs, node rows and disclosure, playground selection/execution, Discovery disabled state, Settings, Access management, mobile navigation and readable Demo notice.
- Browser issues found and corrected: PicoAgents history request text and workflow completion event shape; AgentField root execution status and Discovery response shape; upstream AgentRow nested button markup; mobile Demo notice wrapping; PicoAgents narrow-screen shell crowding.
- The first hosted AgentField version exposed the upstream production `/ui/` asset prefix; its standalone Vite default was corrected to `/` and the production bundle rebuilt.
- The native PicoAgents Examples gallery renders; importing its upstream examples is backend-only and shows HTTP 501. Dataset creation/evaluation execution and MCP connections are likewise unavailable.
- No missing assets observed on the inspected local screens. An unrelated browser extension emitted an asynchronous-message warning during local QA. Old console entries from corrected development errors are not final-build failures.

## Simulated and unavailable

All records and outcomes are fictional Demo fixtures. Chat, workflows and playground replay authored results without model/tool calls. Live agent processes, LLMs, MCP connections, evaluation execution, registry publishing, remote discovery, installation/restarts, triggers, monitoring and provenance verification need upstream backends. Unsupported actions return a Demo-labelled unavailable response instead of pretending to execute. Some original native health indicators intentionally remain disabled/disconnected. Public documentation links remain original external links.

Not every backend-dependent settings form is simulated or validated end to end. The original large bundles produce Vite chunk-size warnings; dependency versions were preserved rather than broadly upgraded. No production infrastructure, secrets or user files are deployed.
