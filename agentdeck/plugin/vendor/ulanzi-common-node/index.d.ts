// Minimal typings for the parts of the Ulanzi Node SDK that AgentDeck uses.
export interface UlanziMessage {
  cmd: string;
  uuid: string;
  key: string;
  actionid: string;
  context: string;
  active?: boolean;
  param?: unknown;
  settings?: unknown;
  payload?: unknown;
}
export class UlanziApi {
  connect(uuid: string, port?: number, address?: string): void;
  decodeContext(context: string): { uuid: string; key: string; actionid: string };
  onConnected(fn: () => void): this;
  onClose(fn: () => void): this;
  onError(fn: (e: unknown) => void): this;
  onAdd(fn: (m: UlanziMessage) => void): this;
  onRun(fn: (m: UlanziMessage) => void): this;
  onKeyDown(fn: (m: UlanziMessage) => void): this;
  onKeyUp(fn: (m: UlanziMessage) => void): this;
  onSetActive(fn: (m: UlanziMessage) => void): this;
  onClear(fn: (m: UlanziMessage) => void): this;
  onParamFromApp(fn: (m: UlanziMessage) => void): this;
  onParamFromPlugin(fn: (m: UlanziMessage) => void): this;
  onDidReceiveSettings(fn: (m: UlanziMessage) => void): this;
  onDidReceiveGlobalSettings(fn: (m: UlanziMessage) => void): this;
  onSendToPlugin(fn: (m: UlanziMessage) => void): this;
  setBaseDataIcon(context: string, data: string, text?: string): void;
  openUrl(url: string, local?: boolean, param?: Record<string, string> | null): void;
  toast(msg: string): void;
  logMessage(msg: string, level?: 'info' | 'debug' | 'warn' | 'error'): void;
  showAlert(context?: string): void;
  getGlobalSettings(context?: string): void;
  setGlobalSettings(settings: unknown, context?: string): void;
  getSettings(context?: string): void;
  setSettings(settings: unknown, context?: string): void;
  sendToPropertyInspector(settings: unknown, context: string): void;
}
export const Utils: { getPluginPath(): string };
export default UlanziApi;
