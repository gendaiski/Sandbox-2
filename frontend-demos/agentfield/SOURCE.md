# agentfield: upstream source and demo changes

- Upstream repository: https://github.com/Agent-Field/agentfield
- Exact source commit: `3e7bf93e083f6e776d6622fea1ba68c92b68efd5`
- Frontend directory: `control-plane/web/client`
- Existing Sandbox-2 baseline: `codex/native-landings-20261023` at `5b4f67da0bfc1f6918ddc04cd04e6c9ce79cce49`.
- Upstream attribution and license retained in `LICENSE-upstream`.

The original React interface, styles, navigation, assets, and components are retained. This is a copied source tree, not a screenshot or an iframe.

## Adapter changes

- Injected `public/demo-adapter.js` before the React entry point in `index.html`.
- Intercepted same-origin API requests and replaced SSE with a local event source. No agent, model, tool, registry, webhook, or backend is contacted.
- Added three explicitly named Demo cases and a persistent Demo notice/details dialog. Authored results are deterministic simulations, not generated inference.
- Supported local interactions use browser storage. Unknown backend routes return a clearly labelled HTTP 501 response, rather than a false success.
- Changed Vite production asset base from the backend-specific `/ui/` prefix to `/` for independent root hosting. The original config reads process environment before `.env.production` is loaded, so the default itself is corrected.
- Set root base/API environment for the browser-local adapter.
- Corrected an upstream nested-button row in `src/pages/AgentsPage.tsx`: a keyboard-accessible disclosure container preserves the original appearance and inner action buttons.
- This source is catalog-pinned v0.1.143-rc.4; the earlier native binary launcher used v0.1.142. No binary launcher was changed.

## Running

From this directory: `npm ci`, then `npm run dev -- --host 127.0.0.1`. For a production build use `npm run build`; serve `dist` with SPA fallback. No API keys or backend are needed. Existing repository launchers remain separate and unchanged.

## Limitations

Live execution, installation/restarts, remote discovery, credentials, model evaluation, monitoring, provenance verification, and infrastructure need the real upstream backend. Do not enter secrets or private documents into this demo. Backend-only controls may display a Demo unavailable message. Some native screens deliberately show disconnected or disabled state.
