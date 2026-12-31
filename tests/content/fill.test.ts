// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { fillFields, setNativeValue } from '../../src/content/fill';
import { labelOf } from '../../src/content/labels';
import type { FormControl } from '../../src/content/scan';

/**
 * Mimics what React does to a controlled input: it redefines `value` on the
 * element to remember the last value it saw, and on each input event only
 * counts a change if the real value differs from that. Returns a counter.
 */
function reactLikeTracker(el: HTMLInputElement | HTMLTextAreaElement): () => number {
  const native = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!;
  let lastKnown = native.get!.call(el) as string;
  Object.defineProperty(el, 'value', {
    configurable: true,
    get() {
      return native.get!.call(this);
    },
    set(v: string) {
      lastKnown = v; // React's setter records the value...
      native.set!.call(this, v);
    },
  });
  let changes = 0;
  el.addEventListener('input', () => {
    const now = native.get!.call(el) as string;
    if (now !== lastKnown) {
      lastKnown = now; // ...so an assignment through it looks like "no change".
      changes++;
    }
  });
  return () => changes;
}

describe('setNativeValue (React-safe)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<input id="i" /><textarea id="t"></textarea>';
  });

  it.each(['i', 't'])('makes a React-like listener see the change (#%s)', (id) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
    const changes = reactLikeTracker(el);
    setNativeValue(el, 'hello');
    expect(el.value).toBe('hello');
    expect(changes()).toBe(1);
  });

  it.each(['i', 't'])('shows why plain assignment is not enough (#%s)', (id) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
    const changes = reactLikeTracker(el);
    el.value = 'hello';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    expect(changes()).toBe(0); // React would keep its old, empty state
  });

  it('uses the textarea setter for textareas: the input setter would throw', () => {
    const textarea = document.getElementById('t') as HTMLTextAreaElement;
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    // jsdom's error comes from its own JS realm, so check the message, not instanceof.
    expect(() => inputSetter.call(textarea, 'x')).toThrow(/HTMLInputElement/);
    expect(() => setNativeValue(textarea, 'x')).not.toThrow();
  });

  it('fires bubbling input and change events', () => {
    const seen: string[] = [];
    document.body.addEventListener('input', () => seen.push('input'));
    document.body.addEventListener('change', () => seen.push('change'));
    setNativeValue(document.getElementById('i') as HTMLInputElement, 'x');
    expect(seen).toEqual(['input', 'change']);
  });
});

describe('labelOf', () => {
  it('drops aria-hidden required markers and prefers aria-labelledby', () => {
    document.body.innerHTML = `
      <label for="a">First Name<span aria-hidden="true">*</span></label><input id="a" />
      <span id="lb">Country</span><label for="b">Ignored</label><input id="b" aria-labelledby="lb" />
      <label>Wrapped <input id="c" /></label>
      <input id="d" aria-label="  Only aria  " />
      <input id="e" />
      <div role="group" aria-labelledby="g"><div id="g">Resume/CV<span class="required">*</span></div>
        <label for="f">Attach</label><input id="f" type="file" />
        <label for="g2">Notes</label><input id="g2" /></div>`;
    const label = (id: string) => labelOf(document.getElementById(id) as HTMLInputElement);
    expect(label('a')).toBe('First Name');
    expect(label('b')).toBe('Country');
    expect(label('c')).toBe('Wrapped');
    expect(label('d')).toBe('Only aria');
    expect(label('e')).toBe('');
    expect(label('f')).toBe('Resume/CV: Attach'); // file input: group name added
    expect(label('g2')).toBe('Notes'); // text input: own label only
  });
});

describe('fillFields re-checks each field right before filling', () => {
  let refs: Map<string, FormControl>;
  const item = { ref: 'f0', label: 'Email', value: 'fake@example.com' };

  beforeEach(() => {
    document.body.innerHTML = '<form><label for="e">Email</label><input id="e" /></form>';
    refs = new Map([['f0', document.getElementById('e') as HTMLInputElement]]);
  });

  const input = () => document.getElementById('e') as HTMLInputElement;

  it('fills and highlights an unchanged empty field', () => {
    expect(fillFields([item], refs)).toEqual([{ ref: 'f0', filled: true }]);
    expect(input().value).toBe('fake@example.com');
    expect(input().dataset.jobAutofill).toBe('filled');
    expect(input().style.outline).toContain('solid');
  });

  it('skips a field the page replaced after the scan (re-render)', () => {
    const fresh = input().cloneNode() as HTMLInputElement;
    input().replaceWith(fresh);
    expect(fillFields([item], refs)).toEqual([
      { ref: 'f0', filled: false, reason: 'Field disappeared after the scan' },
    ]);
    expect(fresh.value).toBe('');
  });

  it('skips a field whose label changed after the scan', () => {
    document.querySelector('label')!.textContent = 'Referrer email';
    expect(fillFields([item], refs)[0]).toMatchObject({ filled: false, reason: 'Field label changed after the scan' });
    expect(input().value).toBe('');
  });

  it('skips a field that got text after the scan, and keeps that text', () => {
    input().value = 'typed by you';
    expect(fillFields([item], refs)[0]).toMatchObject({ filled: false, reason: 'Field got text after the scan' });
    expect(input().value).toBe('typed by you');
  });

  it('skips a field that turned into a dropdown after the scan', () => {
    input().setAttribute('role', 'combobox');
    expect(fillFields([item], refs)[0]).toMatchObject({ filled: false, reason: 'Field changed type after the scan' });
  });

  it('skips an unknown ref', () => {
    expect(fillFields([{ ...item, ref: 'f9' }], refs)[0]).toMatchObject({ filled: false });
  });

  it('reports a value the page refused to keep', () => {
    // A page script that clears the field on every input event.
    input().addEventListener('input', (e) => {
      (e.target as HTMLInputElement).value = '';
    });
    expect(fillFields([item], refs)[0]).toMatchObject({ filled: false, reason: 'The page did not accept the value' });
  });

  it('reports nothing but refs, flags and reasons: no values', () => {
    expect(JSON.stringify(fillFields([item], refs))).not.toContain('fake@example.com');
  });
});
