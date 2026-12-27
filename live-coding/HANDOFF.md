# Live coding handoff

## Implemented

- Actual PicoAgents 0.5.0 Agent and original WebUI server with custom Codex completion client.
- Actual AgentField 0.1.142 registered parent/child reasoners, local SDK event capture, native run list/detail/graph API adapter.
- Existing signed-in official Codex CLI; no browser authentication form, extracted tokens or API-key fields.
- Actual generated HTML saved in a separate local runtime directory and displayed as its own document.
- Original frontend bundles reused with the simulated transport removed for live serving.
- Powered by Codex controls: actual run phase, version selector, rendered page link, source view and HTML download.
- Official PicoAgents SQLite persistence and AgentField JSON run persistence outside Git.

## Principal files

- `codex_bridge.py`: Codex invocation, final-output allowlist, HTML artifact validation and PicoAgents model-client contract.
- `field_runtime.py`: registered SDK reasoners, actual workflow events and original UI API adapter.
- `server.py`: native PicoAgents registration, three loopback listeners and isolated document serving.
- `web.py`: original frontend serving and live artifact APIs.
- `live-client.js`: native artifact controls, without an embedded app or iframe.
- `Start-Live-Coding.ps1`: hidden local restart launcher.
- `verify_local.py`: no-model functional verification of a running instance.

## Deliberate scope

The coding model returns standalone frontend HTML with CSS and JavaScript. It is not granted an unrestricted shell or access to unrelated projects. This does not turn a subscription into an OpenAI API key. AgentField is SDK-backed with a local coding control-plane adapter; unsupported production-control-plane features remain unavailable. Only one model generation runs at a time. A follow-up prompt revises that system's most recent saved artifact. Keep the local service and computer running.

## Verification completed

- Existing Codex CLI reports ChatGPT sign-in; an actual model connection test returned the requested marker.
- PicoAgents generated the Orbit landing page through its real Agent model call (about 181 seconds, 29,887 bytes of HTML). Browser checks passed for pricing toggle, FAQ and mobile navigation.
- AgentField executed the registered parent and child coding reasoners and generated the Flowboard dashboard (about 159 seconds, 26,982 bytes of HTML). The native run list, persisted detail and parent-child graph show actual captured SDK execution IDs and timestamps.
- The generated Flowboard Add task dialog created a task, updated totals and switched theme in browser checks. Source viewing returned the actual generated HTML.
- `verify_local.py` passed: SDK health, original frontend entry points with fixture transport removed, official PicoAgents persistence, cross-origin write rejection and persisted SDK graph relationships.
- Startup needed the explicit SQLAlchemy async extra (`greenlet`); it is included in requirements and the resolved dependency lock.
- The original PicoAgents streaming client contract requires a content chunk before the completion chunk; the custom bridge now follows that contract.

Model generation is not instantaneous. The initial complete-page builds took roughly 2.5–3 minutes. Later calls request low reasoning effort and concise HTML. The applications run locally and require the server process to remain running. The old hosted previews remain static demos.

## Final follow-up and persistence

The real PicoAgents follow-up renamed Orbit to Orbit Studio and changed its accent to teal. The original native chat showed the actual completion text, usage and six SDK events. The revised standalone page rendered correctly; pricing and FAQ remained functional.

The original upstream streaming route does not automatically populate the run store. This integration indexes verified real generation artifacts into native PicoAgents history using the official store API, with an explicit `artifact-index` tag and the artifact ID as trace reference. These entries contain actual prompts, returned summaries, timing and usage; they are not claimed to contain a full saved SDK event trace. The completed chat is preserved using the upstream file session store with a timestamp compatibility layer. Native Stop closes the chat stream; an already started CLI generation can continue until completion or the four-minute runtime timeout.

Final restart verification passed. The completed real PicoAgents conversation restored, and the native History page displayed both verified coding outputs with their actual timings and usage. AgentField's stored run retained its actual two-node graph. The live interfaces and both generated pages were left open in Codex browser. Generated mobile layouts and the revised pricing/FAQ interactions were checked. No additional sign-in was required.
