// The Fill button's three steps, in order:
//   1. inject content.js into the tab
//   2. scan: the page describes its fields (no profile data goes in)
//   3. fill: the page gets only the planned values, then reports back
// Matching happens between 2 and 3, here in the popup.

import type { SiteAdapter } from '../adapters/types';
import type { FillItem, FillOutcome, ScanResult } from '../fields';
import { planFill } from '../match/plan';
import type { ScriptingApi } from '../platform';
import type { Profile } from '../profile/schema';

export interface ReportRow {
  label: string;
  filled: boolean;
  detail: string; // where the value came from, or why it was skipped
}

export type RunResult = { ok: true; rows: ReportRow[] } | { ok: false; message: string };

export async function runFill(
  scripting: ScriptingApi,
  tabId: number,
  adapter: SiteAdapter,
  profile: Profile,
): Promise<RunResult> {
  const target = { tabId };

  await scripting.executeScript({ target, files: ['content.js'] });

  // These two functions run inside the page, so they may only use their args.
  const [scanned] = await scripting.executeScript({
    target,
    func: (adapterId: string): ScanResult =>
      globalThis.__jobAutofill?.scan(adapterId) ?? { ok: false, error: 'Content script not loaded' },
    args: [adapter.id],
  });
  const scan = scanned?.result;
  if (!scan) return { ok: false, message: 'The page did not respond.' };
  if (!scan.ok) return { ok: false, message: scan.error };

  const plan = planFill(scan.fields, profile);

  // Strip the plan down to exactly what the page needs: no "source" names.
  const items: FillItem[] = plan.fills.map(({ ref, label, value }) => ({ ref, label, value }));
  const [filled] = await scripting.executeScript({
    target,
    func: (toFill: FillItem[]): FillOutcome[] => globalThis.__jobAutofill?.fill(toFill) ?? [],
    args: [items],
  });
  const outcomes = new Map((filled?.result ?? []).map((o) => [o.ref, o]));

  // One row per field, in page order.
  const rows: ReportRow[] = scan.fields.map((field) => {
    const planned = plan.fills.find((f) => f.ref === field.ref);
    if (!planned) {
      const skip = plan.skips.find((s) => s.ref === field.ref);
      return { label: field.label, filled: false, detail: skip?.reason ?? 'Skipped' };
    }
    const outcome = outcomes.get(field.ref);
    if (outcome?.filled) return { label: field.label, filled: true, detail: planned.source };
    return { label: field.label, filled: false, detail: outcome?.reason ?? 'The page did not report back' };
  });

  return { ok: true, rows };
}
