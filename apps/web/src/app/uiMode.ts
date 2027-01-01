import { useSyncExternalStore } from 'react';

// The app uses a single modern layout (`data-ui="vyapar"`). The classic layout has been retired; this module stays
// as the single place that sets `data-ui` and manages the brand accent (`ledgora` green vs `vyapar` red).

const UI_KEY = 'ledgora_ui';
const BRAND_KEY = 'ledgora_brand';

export type UiMode = 'vyapar';
export type Brand = 'ledgora' | 'vyapar';

// Holds a choice made in a private window, where localStorage throws.
const memory = new Map<string, string>();

const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
};

export function getUiMode(): UiMode {
  return 'vyapar';
}

export const isVyaparUi = () => true;

export function getBrand(): Brand {
  return read(BRAND_KEY) === 'vyapar' ? 'vyapar' : 'ledgora';
}

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Puts the current layout and brand on <html>, where the token files look for them. */
export function applyUiAttributes() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-ui', 'vyapar');
  root.setAttribute('data-brand', getBrand());
  try {
    localStorage.removeItem(UI_KEY);
  } catch {
    /* private window */
  }
}

function write(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private window: the choice lasts until reload */
  }
  applyUiAttributes();
  listeners.forEach((fn) => fn());
}

export const setUiMode = (_mode?: string) => {
  applyUiAttributes();
};
export const setBrand = (brand: Brand) => write(BRAND_KEY, brand);

/** Always returns `'vyapar'` (the only supported layout). */
export const useUiMode = (): UiMode => 'vyapar';
export const useBrand = () => useSyncExternalStore(subscribe, getBrand, () => 'ledgora' as Brand);
