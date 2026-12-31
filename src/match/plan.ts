// Turns the page's field list plus your profile into a fill plan.
// Runs in the popup, so the full profile never goes near the page: only
// plan.fills (one value per field being filled) is sent there.

import { FILLABLE_KINDS, type FieldInfo, type FillItem } from '../fields';
import type { Profile } from '../profile/schema';
import { describeMatch, matchField, valueFor } from './matcher';
import { neverFillReason } from './never-fill';

export interface PlannedFill extends FillItem {
  source: string; // e.g. "first name", "saved answer #2", for the report
}

export interface PlannedSkip {
  ref: string;
  label: string;
  reason: string;
}

export interface FillPlan {
  fills: PlannedFill[];
  skips: PlannedSkip[];
}

function kindReason(field: FieldInfo): string {
  switch (field.kind) {
    case 'combobox':
    case 'select':
      return 'Dropdown: choose it yourself';
    case 'checkbox':
    case 'radio':
      return 'Checkbox or option: choose it yourself';
    default:
      return 'Field type not supported';
  }
}

/** Returns a skip reason, or a value to fill. */
function decide(field: FieldInfo, profile: Profile): { skip: string } | { value: string; source: string } {
  const never = neverFillReason(field);
  if (never) return { skip: `Never filled: ${never}` };
  if (!FILLABLE_KINDS.has(field.kind)) return { skip: kindReason(field) };
  if (field.hasText) return { skip: 'Already has text' };
  if (field.label === '') return { skip: 'No label, so it is unclear what it asks' };

  const match = matchField(field, profile);
  if (match.kind === 'none') return { skip: 'No matching profile field or saved answer' };
  if (match.kind === 'ambiguous') return { skip: `Uncertain: could be ${match.candidates.join(' or ')}` };

  const source = describeMatch(match);
  const value = valueFor(match, profile);
  if (value === '') return { skip: `Your profile has no ${source}` };
  if (field.maxLength >= 0 && value.length > field.maxLength) {
    return { skip: `Your ${source} is longer than this field allows` };
  }
  if (value.includes('\n') && field.kind !== 'textarea') {
    return { skip: `Your ${source} has line breaks but this field is a single line` };
  }
  return { value, source };
}

export function planFill(fields: FieldInfo[], profile: Profile): FillPlan {
  const plan: FillPlan = { fills: [], skips: [] };
  for (const field of fields) {
    const d = decide(field, profile);
    if ('skip' in d) {
      plan.skips.push({ ref: field.ref, label: field.label, reason: d.skip });
    } else {
      plan.fills.push({ ref: field.ref, label: field.label, value: d.value, source: d.source });
    }
  }
  return plan;
}
