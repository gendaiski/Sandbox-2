/* AgentDeck Property Inspector. Global form -> setGlobalSettings; slot form -> setSettings (per key). */
const ACTION_UUID = 'com.ulanzi.ulanzistudio.agentdeck.slot';
const $global = document.getElementById('global-form');
const $slot = document.getElementById('slot-form');
const $result = document.getElementById('test-result');

$UD.connect(ACTION_UUID);

$UD.onConnected(() => {
  $UD.getGlobalSettings();
  $UD.getSettings();
});

function fill(form, values) {
  if (!values) return;
  for (const el of Array.from(form.elements)) {
    if (!el.name || !(el.name in values)) continue;
    if (el.type === 'checkbox') el.checked = values[el.name] === true || values[el.name] === 'true' || values[el.name] === 'on';
    else el.value = values[el.name] ?? '';
  }
}

function read(form) {
  const out = {};
  for (const el of Array.from(form.elements)) {
    if (!el.name) continue;
    out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return out;
}

$UD.onAdd((m) => fill($slot, m.param));
$UD.onDidReceiveSettings((m) => fill($slot, m.settings));
$UD.onDidReceiveGlobalSettings((m) => fill($global, m.settings));

$global.addEventListener('change', () => $UD.setGlobalSettings(read($global)));
$slot.addEventListener('change', () => $UD.setSettings(read($slot)));

document.getElementById('test').addEventListener('click', () => {
  $result.textContent = 'checking...';
  $UD.sendToPlugin({ cmd: 'status' });
});

$UD.onSendToPropertyInspector((m) => {
  const p = m.payload || {};
  if (p.cmd === 'status') $result.textContent = `hub ${p.hub} - ${p.target}`;
});
