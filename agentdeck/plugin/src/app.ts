import { UlanziApi, type UlanziMessage } from '../vendor/ulanzi-common-node/index.js';
import { Controller } from './controller.ts';
import { HubClient, resolveTarget } from './hub-client.ts';
import { focusWindow } from './os/focus.ts';
import { playNeedsYouSound } from './os/sound.ts';
import { PressTracker } from './press.ts';
import { renderKey } from './render/index.ts';
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from './settings.ts';

/** Main service UUID: exactly four segments, as the SDK requires. */
export const PLUGIN_UUID = 'com.ulanzi.ulanzistudio.agentdeck';

const $UD = new UlanziApi();
let settings: Settings = DEFAULT_SETTINGS;
const log = (msg: string, level: 'info' | 'debug' | 'warn' | 'error' = 'info') => {
  if (level === 'debug' && !settings.debug && process.env.AGENTDECK_DEBUG !== '1') return;
  try {
    $UD.logMessage(`[agentdeck] ${msg}`, level);
  } catch {
    /* logging must never throw */
  }
};

const controller = new Controller({
  setIcon: (context, view) => {
    try {
      // The SDK demos pass a full data URL; no text is sent, so Studio draws nothing on top of the image.
      $UD.setBaseDataIcon(context, `data:image/png;base64,${renderKey(view).toString('base64')}`);
    } catch (e) {
      log(`render failed: ${(e as Error).message}`, 'error');
    }
  },
  openUrl: (url) => {
    try {
      // The SDK wants the base path in `url` and the query string in `param`.
      const u = new URL(url);
      const param = Object.fromEntries(u.searchParams);
      $UD.openUrl(u.origin + u.pathname, false, Object.keys(param).length ? param : null);
    } catch {
      log(`ignored invalid PR url`, 'warn');
    }
  },
  toast: (m) => $UD.toast(m),
  focus: (s) => {
    void focusWindow(s.pid, (m) => log(m, 'warn')).then((ok) => {
      if (!ok) $UD.toast(`AgentDeck: could not focus the window for "${s.title.slice(0, 40)}"`);
    });
  },
  playSound: playNeedsYouSound,
  log: (m) => log(m, 'debug'),
  now: Date.now,
  timers: { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as NodeJS.Timeout) },
});

const hub = new HubClient(() => resolveTarget(settings));
hub.on('update', (status, sessions) => {
  controller.setHub(status, sessions);
});
let lastStatus = '';
hub.on('update', (status: string) => {
  if (status !== lastStatus) log(`hub ${status}`);
  lastStatus = status;
});

const presses = new PressTracker((context, kind) => {
  log(`press ${kind} ${context}`, 'debug');
  controller.press(context, kind);
}, () => settings.longPressMs);

const num = (v: unknown): number | undefined => {
  const n = Number((v as { slot?: unknown } | undefined)?.slot);
  return Number.isInteger(n) && n >= 1 && n <= 64 ? n : undefined;
};

function applyGlobal(raw: unknown): void {
  const next = normalizeSettings(raw);
  const changed = next.hubUrl !== settings.hubUrl || next.token !== settings.token;
  settings = next;
  controller.setSettings(next);
  if (changed) hub.restart();
}

$UD.connect(PLUGIN_UUID);

$UD.onConnected(() => {
  log('connected to Ulanzi Studio');
  $UD.getGlobalSettings();
  hub.start();
});
$UD.onClose(() => log('Studio connection closed', 'warn'));

$UD.onAdd((m: UlanziMessage) => {
  log(`add ${m.context} key=${m.key}`, 'debug');
  controller.add(m.context, m.key, num(m.param));
});
$UD.onSetActive((m: UlanziMessage) => {
  log(`setactive ${m.context} ${String(m.active)}`, 'debug');
  controller.setActive(m.context, String(m.active) !== 'false');
});
$UD.onClear((m: UlanziMessage) => {
  const items = Array.isArray(m.param) ? (m.param as Array<{ context?: string }>) : [];
  for (const item of items) {
    if (!item.context) continue;
    presses.forget(item.context);
    controller.clear(item.context);
  }
});
$UD.onParamFromApp((m: UlanziMessage) => controller.setOverride(m.context, num(m.param)));
$UD.onDidReceiveSettings((m: UlanziMessage) => controller.setOverride(m.context, num(m.settings)));
$UD.onDidReceiveGlobalSettings((m: UlanziMessage) => applyGlobal(m.settings));

// Raw event order is logged in debug mode: it answers "does `run` also fire after a long press?" on the real device.
$UD.onKeyDown((m: UlanziMessage) => {
  log(`keydown ${m.context}`, 'debug');
  presses.keyDown(m.context);
});
$UD.onKeyUp((m: UlanziMessage) => {
  log(`keyup ${m.context}`, 'debug');
  presses.keyUp(m.context);
});
$UD.onRun((m: UlanziMessage) => {
  log(`run ${m.context}`, 'debug');
  presses.run(m.context);
});

// Property Inspector "Test connection".
$UD.onSendToPlugin((m: UlanziMessage) => {
  const p = (m.payload ?? {}) as { cmd?: string };
  if (p.cmd !== 'status') return;
  const t = resolveTarget(settings);
  $UD.sendToPropertyInspector(
    { cmd: 'status', hub: hub.status, target: 'error' in t ? t.error : `${t.url.host} (token ${settings.token ? 'from settings' : 'from ~/.agentdeck/tokens.json'})`, version: '0.1.0' },
    m.context,
  );
});

setInterval(() => controller.tick(), 1000).unref();
process.on('uncaughtException', (e) => log(`uncaught: ${e.message}`, 'error'));
process.on('unhandledRejection', (e) => log(`unhandled: ${String(e)}`, 'error'));
