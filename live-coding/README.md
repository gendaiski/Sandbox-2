# Local live coding: Powered by Codex

The original PicoAgents and AgentField frontends run locally with real SDK execution and an existing signed-in official Codex CLI. The earlier hosted static demos are preserved separately.

## Open

- PicoAgents chat: http://127.0.0.1:18861/#/agents/codex-front-end
- AgentField Playground: http://127.0.0.1:18862/playground/codex-coder.build_page

Start `Start-Live-Coding.ps1` from this directory. It reuses the project-local isolated Python environment and existing Codex sign-in. There is no additional web sign-in, API-key field or credential export. If the official client is signed out in future, sign in using its normal supported flow; this integration cannot create a subscription session.

## Workflow

1. In PicoAgents, send a frontend page brief to **Codex front-end coder**. This is the real PicoAgents Agent execution loop with a custom `BaseChatCompletionClient` backed by official `codex exec`.
2. In AgentField, select **Codex frontend builder**, enter `{ "brief": "Describe the page" }` and Execute. The real registered AgentField `build_page` reasoner calls a child `generate_frontend` reasoner. SDK workflow events feed the local run adapter.
3. The actual connected model generates HTML. The page is validated and saved, not substituted with a fixture or canned response.
4. Use **Open page** for the rendered document, **HTML source** for the generated code, or **Download HTML** for the standalone file. Generated pages run on a separate local origin; the original applications are not iframed.
5. Send a follow-up brief to revise that system's most recent page. Previous artifacts are retained in the page selector.

## Boundaries

This uses the real SDKs and a custom Codex model bridge. AgentField's UI API is a minimal local coding adapter, not the full Go production control plane. Unimplemented controls return HTTP 501. The native LLM health monitor is unconfigured; the Powered by Codex bar reports the actual coding connection/run state. No remote agents, registry, cryptographic identity or webhook infrastructure is implied.

The official client handles authentication. Tokens are never read, copied to HTML or served by the bridge. Model-generated shell execution is not needed; Codex runs read-only and is asked to return page JSON without tools. Only final output and numeric usage are consumed; reasoning events and raw CLI diagnostics are discarded. The model's normal subscription limits apply.

Listeners bind to loopback. Cross-origin write requests are rejected, and generated document previews cannot connect to the application APIs. Runtime data, generated HTML and SDK run records live outside Git under the canonical project's Live Coding folder. Do not expose the local service publicly.

## Design and attribution

Original frontend sources and upstream licenses remain in `frontend-demos`. The live UI enhancement only adds the Powered by Codex artifact controls. The SaaS landing-page coding brief follows a conversion-page structure reviewed against the local Architect Studio X workflow; generated output is model-authored and is not claimed to be an exact library template.

Official connection references:
- https://developers.openai.com/codex/auth/
- https://developers.openai.com/codex/noninteractive/
- https://developers.openai.com/codex/sdk/

Native PicoAgents History indexes verified model outputs with an `artifact-index` tag; generated versions and the completed chat persist locally. AgentField run graphs use captured SDK events. The original Stop button closes a chat stream, but an already started CLI generation may continue until completion or timeout.

## Portable front-end walkthroughs

Run demo opens a guided reconstruction using the earlier Codex outputs. The wireframe and intermediate component styling are illustrative. The two Orbit versions are the actual original and revised designs. Flowboard uses one actual output with progressive styling. Offline demos cannot launch Codex. The preview runs in a sandbox restricted to scripts. Changes are temporary until saved as HTML.

Build from the repository root with the original PicoAgents dist, installed AgentField dependencies and the three local fictional artifact folders identified in portable.py under ../Live Coding/artifacts. Generated files and runtime data stay outside Git. Create ../Deliveries if needed.

    Push-Location frontend-demos/agentfield
    Get-Content ../../live-coding/portable-field.txt -Raw | node --input-type=module
    Pop-Location
    python live-coding/portable.py
    node --experimental-vm-modules live-coding/verify-portable.cjs

The Node check uses stub controls and syntax checks. It does not verify browser rendering.
