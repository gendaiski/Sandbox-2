# Device checklist: what only you can verify

AgentDeck was built and tested without a D200H and without Ulanzi Studio. The simulator and the tests cover the plugin logic, rendering, the hub, the hook scripts and the
Property Inspector, but the simulator is not Studio ("Please use the desktop software behavior as the final source of truth", its own README). Work through this list in order;
each step says what to look at and what to tell me (or record) if it goes differently.

Prerequisites: Node 20.12+, Windows 10+ or macOS 12+, Ulanzi Studio with your D200H connected, this repo on that machine.

## A. Before touching Studio (2 minutes)
1. `npm install && npm run dev -- --mock` and leave it running. Expected: `[agentdeck-hub] listening on http://127.0.0.1:39270`.
2. `curl http://127.0.0.1:39270/healthz` returns `{"ok":true}`.

## B. Install the plugin
3. `npm run pack` (current OS). **Windows/macOS only: this is the first time the native renderer binary for that OS runs.**
4. Find the folder where Studio keeps installed plugins (look for existing `*.ulanziPlugin` folders). Record the path: it is undocumented, so please send it back.
5. `npm run install:plugin -- plugin --dest "<that folder>"` (dry run), then add `--apply`. Restart Ulanzi Studio.
6. Expected: a category **AgentDeck** with an action **Agent Slot**. If it is missing, open the Studio log (start Studio with `--log`; Windows log folder per the SDK:
   `%APPDATA%\Ulanzi\UlanziStudio\logs`) and send me the lines mentioning `agentdeck`.
7. Record the **Studio version** (Help/About). The SDK docs disagree (V2.1.2 vs 3.0.11 vs ≥ 3.3.0).

## C. Keys and images
8. Drag **Agent Slot** onto several keys (all 13 if you like). Expected within a second: key 1 shows a card, the others show sessions or blank cards. **Count how many LCD keys Studio really offers** and which ids it
   reports (turn on *Debug log* in the Property Inspector; lines `add <context> key=<id>`).
9. **Icon format check** (open question): the plugin sends `data:image/png;base64,…` like the SDK demos. If keys stay on the default image, this is the first suspect: tell me and I switch to bare base64.
10. Look at the keys for the states: needs-you (**orange**), working (blue), starting, waiting, done (green), failed (red), stopped, idle. `npm run mock` cycles them; the key design is in `docs/key-states.png`.
    Check legibility at arm's length; send a photo if anything is cut off or unreadable on the real panel (the image is 196x196, taken from Ulanzi's marketing material, there is no official spec).
11. Order check: key 1 must always be the session that needs you. In the mock, session "Polish inline resume editing UX" is needs-you.

## D. Presses
12. **Short press** a key: expect a flash on the key and, for a real agent session, its terminal/editor window comes to the front. (Mock sessions have no window: you get a toast "could not focus".)
13. **Long press** a key whose card shows a PR badge (hold ~0.5 s): expect the same keys to become **Back** + one key per PR. Press a PR key: your browser opens it. Press **Back**: the list returns. It also returns by itself after 30 s.
14. **If long press does nothing**: set *Short press, session has PRs* to *Open the PR view* in the Property Inspector (this is the designed fallback) and tell me. To help me fix it, enable *Debug log*, long-press once, and send the log lines
    `keydown …`, `keyup …`, `run …` and `press …`: they show the real event order (does `run` also fire after a long press? is it delayed when Studio's `--doubleClick` is on?).
15. Press a key twice quickly: nothing should happen twice (one flash per press).

## E. Real agents
16. `npm run build && npm run install:plugin -- claude-hooks` → read the diff → add `--apply` if you agree. Start a new `claude` session in a project, send a prompt, trigger a permission prompt:
    the key goes blue (working), then **orange** (needs-you) with Claude's permission dialog, then blue again after you answer, then green when it stops.
17. Same for `codex-hooks` (approve the hook in Codex when it asks) and, if you use it, `cursor-hooks`. Tell me what Codex/Cursor actually do: both adapters rest on unverified documentation.
18. Press the key of a running Claude session: its terminal window should come to the front. **macOS**: the first time, allow *Ulanzi Studio* to control *System Events* (System Settings → Privacy & Security → Automation).
    **Windows**: if the taskbar icon only flashes, that is the OS foreground lock; tell me which terminal you use.

## F. Robustness
19. Stop the hub: key 1 should say **Hub offline** within a few seconds and recover on its own when you start it again.
20. Switch the Studio page/profile away and back: keys should repaint (the plugin repaints on `setactive`). Report if some keys stay stale.
21. Leave it running for an hour with a real session; check CPU use of the plugin process and that updates stay at most about 2 per second per key.

## What to send back
Studio version and OS; plugin folder path; number of keys and key ids; whether step 9 worked; the long-press log lines (step 14); any photo of a key that looks wrong; and the Studio log if something did not load.
