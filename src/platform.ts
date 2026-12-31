// The only file that knows which browser we are in.
//
// Firefox exposes the WebExtension API as `browser` and Chrome as `chrome`.
// In Manifest V3 both return promises, so one small interface covers both.
//
// The interface lists only what this extension uses. If code needs a new API,
// it has to be added here first, which keeps the API surface (and the
// permissions it needs) easy to review. Note there is no `storage.sync`:
// the profile must never leave this machine.

export interface StorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface Tab {
  id?: number;
  url?: string; // readable for the active tab once you click the toolbar button (activeTab)
}

export interface InjectionResult<R> {
  result?: R;
}

export interface ScriptingApi {
  /** Load a bundled script file into the tab. */
  executeScript(injection: { target: { tabId: number }; files: string[] }): Promise<InjectionResult<unknown>[]>;
  /**
   * Run one function in the tab. The browser sends the function's source
   * text, so it can't use variables from this file: only its args, which are
   * copied as JSON-like data.
   */
  executeScript<A extends unknown[], R>(injection: {
    target: { tabId: number };
    func: (...args: A) => R;
    args: A;
  }): Promise<InjectionResult<R>[]>;
}

export interface ExtensionApi {
  storage: { local: StorageArea };
  tabs: { query(query: { active: true; currentWindow: true }): Promise<Tab[]> };
  scripting: ScriptingApi;
  runtime: { openOptionsPage(): Promise<void> };
}

type Globals = { browser?: ExtensionApi; chrome?: ExtensionApi };

/** Looked up when called, not at import time, so tests can import modules without a browser. */
export function ext(): ExtensionApi {
  const g = globalThis as unknown as Globals;
  const api = g.browser ?? g.chrome;
  if (!api) throw new Error('Not running inside a browser extension');
  return api;
}
