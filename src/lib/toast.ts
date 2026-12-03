// One toast at a time: a new one replaces the current one (and its undo).

import { useSyncExternalStore } from 'react';

export type Toast = {
  id: number;
  title: string;
  detail?: string;
  /** foil-coloured accent */
  foil?: boolean;
  undo?: () => void;
};

const SHOW_MS = 5000;

let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  current = next;
  listeners.forEach((l) => l());
}

export function showToast(toast: Omit<Toast, 'id'>) {
  clearTimeout(timer);
  set({ ...toast, id: nextId++ });
  timer = setTimeout(() => set(null), SHOW_MS);
}

export function hideToast() {
  clearTimeout(timer);
  set(null);
}

/** Runs the current toast's undo and closes it. */
export function undoToast() {
  const undo = current?.undo;
  hideToast();
  undo?.();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current);
