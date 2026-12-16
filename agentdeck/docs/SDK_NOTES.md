# Ulanzi SDK notes

Sources (all cloned Dec 2026, shallow): `UlanziTechnology/UlanziDeckPlugin-SDK` (README, manifest.md, simulator, demos),
and its two git submodules `plugin-common-node` (README + `libs/ulanziApi.js`, `constants.js`) and `plugin-common-html`
(README). Everything below is what those files say or what their source code does. Items marked **OPEN** are undocumented.

## Licensing and versions
- All three repos are **Apache-2.0** (LICENSE files + README). The task brief said AGPL-3.0; that is not what the SDK uses.
- Top README: "Ulanzi JS Plugin Development Protocol V2.1.2, compatible with Ulanzi Studio 3.0.11".
  `plugin-common-node` README: "Protocol **V3.1.0**"; `setState/setImage/setTitle` "require UlanziStudio **3.3.0 or later**".
  AgentDeck therefore uses only the legacy `state` command. **OPEN:** which Studio version is installed.
- Supported devices (README + manifest.md): `D200`, `D200H`, `Dial`, `D200X`. Key count per device is **not** in the SDK.
  Ulanzi product pages: D200H = 13 LCD keys + 1 info window (task brief says 15; one review says 14). **OPEN.**

## Plugin layout
```
com.ulanzi.{name}.ulanziPlugin/      folder name convention
  manifest.json
  plugin/app.js | app.html           CodePath: .js = Node.js v20.12.2 (bundled with Studio), .html = QWebEngineView
  property-inspector/*.html          always HTML, uses common-html
  libs/ , resources/ , en.json ...   localisation files: zh_CN zh_HK en ja_JP de_DE ko_KR pt_PT es_ES
```
Main service UUID: `com.ulanzi.ulanzistudio.{name}` (exactly 4 segments). Action UUID: same + `.{action}` (5+ segments).

## manifest.json
Top level: `Author`*, `Name`*, `Description`, `Icon`* (svg/png/jpg), `Version`*, `Category`, `CategoryIcon`, `CodePath`*,
`Type`* (fixed `"JavaScript"`), `Inspect` (e.g. `--inspect=127.0.0.1:9201`, needs `--nodeRemoteDebug`), `PrivateAPI`, `UUID`*,
`Actions`*, `OS` (`[{Platform: windows|mac, MinimumVersion}]`), `Software.MinVersion`, `ApplicationsToMonitor`, `Profiles`,
`InstallToDepsApp`. (* = required.)
Action: `Name`*, `Icon`*, `PropertyInspectorPath`, `state` (default index), `States`* (`[{Name, Image}]`), `Tooltip`, `UUID`*,
`SupportedInMultiActions`, `DisableAutomaticStates`, `Controllers` (`Keypad`/`Encoder`, default Keypad), `Devices`
(`[]` = all; `["D200X"]`; `["~Dial"]` = exclude), `Encoder.layout` (D200X dial only).
`Profiles` can ship profiles; AgentDeck does **not** use it (would alter the user's Studio profiles).

## How key images are set (Node SDK `ulanziApi.js`)
All go through one wire command, `cmd: "state"`, with `param.statelist = [{uuid, key, actionid, type, ..., textData, showtext}]`:
| type | helper | payload |
| --- | --- | --- |
| 0 | `setStateIcon(ctx, stateIdx, text)` | index into manifest `States` |
| 1 | `setBaseDataIcon(ctx, base64, text)` | `data`: base64 image ("PNG/JPG/SVG" per README) |
| 2 | `setPathIcon(ctx, path, text)` | `path` relative to plugin root |
| 3 / 4 | `setGifDataIcon` / `setGifPathIcon` | animated GIF |
`text` becomes `textData` + `showtext:true`: Studio overlays it. AgentDeck always passes none and draws text itself.
V3.1 (Studio >= 3.3.0): `setState`, `setImage({isDefault, icons})`, `setTitle`; not used.
**Size/format:** the HTML helper `Utils.drawImage/cropImage/drawText` default to **196 x 196** px, PNG base64. Ulanzi marketing says D200
keys are 196x196. There is no normative size statement. **Evidence for the prefix:** both SDK demos and the simulator's key renderer (`img.src = data`) use a full `data:image/png;base64,...` URL, so AgentDeck sends that form. **STILL OPEN on the real device:** whether `data` needs a `data:image/png;base64,` prefix
(README only says "base64"); the `setImage` variant explicitly shows a full data URL. Verify in simulator and on device.

## Events (Studio -> plugin), as emitted over WebSocket
`connected`(own), `add` (action put on a key; `param` = saved settings), `run` ("single click confirmed"), `keydown`, `keyup`,
`setactive` (`active: bool`), `clear` (`param` is an **array** of `{uuid,key,actionid}`), `paramfromapp`, `paramfromplugin`,
`didReceiveSettings`, `didReceiveGlobalSettings`, `sendToPlugin`, `sendToPropertyInspector`, `selectdialog`,
dial events (`dialdown`, `dialup`, `dialrotate{rotateEvent}`). Host flag `--doubleClick` enables double-click detection.
**OPEN:** whether `run` still fires after a long press; whether `run` is delayed when `--doubleClick` is on.
Every message carries `uuid`, `key`, `actionid`; the SDK builds `context = uuid + "___" + key + "___" + actionid`.
`key` format in the simulator is `col_row` (`0_0` .. `2_2`, a 3x3 grid). **OPEN:** D200H key ids and whether ids repeat across pages.

## Commands (plugin -> Studio)
`state` (icons), `toast{msg}`, `openurl{url, local, param}` (no query string in `url`; pass in `param`), `openview`, `hotkey{keylist}`,
`logMessage{message, level}`, `showAlert`, `getSettings/setSettings`, `getGlobalSettings/setGlobalSettings`,
`sendToPlugin`, `sendToPropertyInspector`, `paramfromplugin`, `selectdialog{type:file|folder}`.
Settings are **not saved while the action is inactive** (README); use `setactive`.

## WebSocket protocol
- Studio starts the Node service as `node app.js <address> <port> <language>` (defaults `127.0.0.1`, `3906`, `en`); the SDK reads
  them with `process.argv.splice(2)` (this mutates argv).
- Service opens `ws://addr:port`, sends `{code:0, cmd:"connected", uuid}`.
- Messages with a `code` field and `cmdType != "REQUEST"` are acknowledgements and ignored; for the main service the SDK replies to
  every request by echoing it with `code:0`.
- Outgoing frames: `{cmd, uuid, key, actionid, ...params}`. The SDK `console.warn`s every outgoing frame and logs every incoming one.
- A Property Inspector bypassing Studio can connect to a service the plugin hosts itself (`RandomPort` writes `ws-port.js`).
  AgentDeck does not need this.

## Debugging
Flags: `--log`, `--logLevel`, `--pluginLoad`, `--webRemoteDebug` (HTML plugins, `localhost:9292`), `--webRemotePort=<port>`,
`--nodeRemoteDebug` (needs `"Inspect"` in manifest; default `127.0.0.1:9229`; use `chrome://inspect`), `--doubleClick`.
Windows: append flags to the shortcut Target. macOS: `open /Applications/Ulanzi\ Studio.app --args ...` (README warns this can break
Accessibility permission for hotkeys; run the binary directly instead).
Plugin log: `~/AppData/Roaming/Ulanzi/UlanziStudio/logs/{mainServiceUUID}.log` (Node SDK README; Windows form). macOS path **OPEN**.

## Simulator (`UlanziDeckSimulator`)
`npm install && npm start` -> Express + ws, UI at `http://127.0.0.1:39069`. Put the plugin folder in `UlanziDeckSimulator/plugins/`,
"Refresh Plugin List", start the main service yourself (`node plugin/app.js`), drag an action onto a key. 3x3 key grid.
Limits: no page switching, does not send `setactive` on its own (right-click to send events), `openview/openurl/selectdialog` cannot
open local things, actions are not auto-loaded. README: "Please use the desktop software behavior as the final source of truth."

## Packaging / install
Installation = placing the `*.ulanziPlugin` folder where Studio looks for plugins; Studio parses `manifest.json` on detection
(manifest.md). The SDK has no pack tool and does not state the install directory. **OPEN:** exact plugins directory on Windows/macOS.
AgentDeck `pack` therefore produces a plain folder/zip and `install` requires `--dest`.

## Native modules
Studio's bundled Node is v20.12.2. Native addons must be shipped inside the plugin folder (`node_modules`). `@napi-rs/canvas`
uses N-API prebuilt binaries per OS/arch, so the pack step must bundle the matching `@napi-rs/canvas-<platform>` package.

## Findings from running AgentDeck against the simulator (`npm run sim`, 13 checks)
Verified in `UlanziDeckSimulator`, **not** in Ulanzi Studio.
- **Simulator bugs (upstream, `server/clients.js`).** The `getGlobalSettings` handler reads `uuid`, `actionid`, `key` and `context`
  without declaring them, and `setGlobalSettings` reads undeclared `context` and `oldParam`. Both are documented SDK calls; the first
  caller kills the simulator process with a ReferenceError (a plugin that calls `getGlobalSettings` on connect, or any Property
  Inspector that saves global settings). `scripts/sim-check.ts` runs against a patched temporary copy and never edits your checkout.
  To use the simulator by hand, add the missing `const` declarations in those two handlers.
- **Simulator `run`** = `keydown`, `run`, `keyup` back to back (so `run` always arrives with the key events). The context menu also has
  separate "key down" / "key up" items (that is how long press is tested); its "long press" item is commented out in the source.
- **Simulator root detection** needs a parent folder whose name ends in `UlanziDeckSimulator` (`utils.getRootPath`).
- **Main service UUID** must have exactly 4 segments (`connected` handling: `uuid.split('.').length == 4` means main service).
- **Property Inspector CSS:** `uspi.css` sets `input[type=checkbox]{display:none}` and draws the box on the following
  `<label for=...>`. Markup like `<label><input type=checkbox> text</label>` renders **no checkbox**; use `<input id=x><label for=x>`.
- **`state` frames** reach the simulator UI as `statelist[0]` with `type:1` and are used verbatim as `<img src>`.
- Plugin ran unchanged under Node v20.12.2 (Studio's bundled version) including `@napi-rs/canvas`.
