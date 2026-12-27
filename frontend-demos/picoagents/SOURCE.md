# picoagents: upstream source and demo changes

- Upstream repository: https://github.com/victordibia/designing-multiagent-systems
- Exact source commit: `67314785850ce8e7a6b02c9bdc760852fb8c679e`
- Frontend directory: `picoagents/src/picoagents/webui/frontend`
- Existing Sandbox-2 baseline: `codex/native-landings-20261023` at `5b4f67da0bfc1f6918ddc04cd04e6c9ce79cce49`.
- Upstream attribution and license retained in `LICENSE-upstream`.

The original React interface, styles, navigation, assets, and components are retained. This is a copied source tree, not a screenshot or an iframe.

## Adapter changes

- Injected `public/demo-adapter.js` before the React entry point in `index.html`.
- Intercepted same-origin API requests and replaced SSE with a local event source. No agent, model, tool, registry, webhook, or backend is contacted.
- Added three explicitly named Demo cases and a persistent Demo notice/details dialog. Authored results are deterministic simulations, not generated inference.
- Supported local interactions use browser storage. Unknown backend routes return a clearly labelled HTTP 501 response, rather than a false success.
- Added a narrow-screen CSS adjustment in the demo adapter: existing sidebar becomes an overlay and the desktop debug dock is hidden below 768px. Desktop styles are unchanged.
- Set Vite output to `dist` and removed an unused, uninstalled React Flow prebundle entry.
- Set root API environment for the browser-local adapter.

## Running

From this directory: `npm ci`, then `npm run dev -- --host 127.0.0.1`. For a production build use `npm run build`; serve `dist` with SPA fallback. No API keys or backend are needed. Existing repository launchers remain separate and unchanged.

## Limitations

Live execution, installation/restarts, remote discovery, credentials, model evaluation, monitoring, provenance verification, and infrastructure need the real upstream backend. Do not enter secrets or private documents into this demo. Backend-only controls may display a Demo unavailable message. Some native screens deliberately show disconnected or disabled state.
