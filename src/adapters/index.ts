// Registry of supported sites. Anything not matched here is refused, which
// is what limits the extension to these sites (activeTab alone would allow
// any tab you click it on).

import { ashby } from './ashby';
import { greenhouse } from './greenhouse';
import type { SiteAdapter } from './types';

const ADAPTERS: readonly SiteAdapter[] = [greenhouse, ashby];

export function adapterForUrl(url: string): SiteAdapter | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  return ADAPTERS.find((a) => a.matchesUrl(parsed));
}

export function adapterById(id: string): SiteAdapter | undefined {
  return ADAPTERS.find((a) => a.id === id);
}

/** "Greenhouse or Ashby", for the popup. */
export function supportedSiteNames(): string {
  const names = ADAPTERS.map((a) => a.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : (names[0] ?? '');
}
