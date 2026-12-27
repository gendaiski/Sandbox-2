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

## Final hosted verification

Both independent owner-private Sites deployments succeeded. The root PicoAgents link opens Overview, and the research detail link survives a full refresh. The corrected AgentField root opens Dashboard; `/runs/demo-run-2` opens the failed case directly, survives refresh, and renders the original native graph. Both final tabs were left open in Codex browser.

No application startup errors or missing assets were observed in these final hosted checks. Intentional HTTP 501 responses remain for unsupported backend controls (for example PicoAgents example import). Older corrected development errors and unrelated extension warnings were kept distinct from final application checks. The complete runtime feature set was not claimed as available.
