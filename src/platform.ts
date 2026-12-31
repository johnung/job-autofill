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

export interface ExtensionApi {
  storage: { local: StorageArea };
}

type Globals = { browser?: ExtensionApi; chrome?: ExtensionApi };

/** Looked up when called, not at import time, so tests can import modules without a browser. */
export function ext(): ExtensionApi {
  const g = globalThis as unknown as Globals;
  const api = g.browser ?? g.chrome;
  if (!api) throw new Error('Not running inside a browser extension');
  return api;
}
