import { useSyncExternalStore } from "react";

/**
 * The token that lets this browser back into a room. Dev tools use
 * sessionStorage, so each tab can be a different player.
 */
const listeners = new Set<() => void>();

function storage(perTab: boolean) {
  return perTab ? window.sessionStorage : window.localStorage;
}

export function saveSession(code: string, token: string | null, perTab: boolean) {
  const key = `room:${code}`;
  if (token) storage(perTab).setItem(key, token);
  else storage(perTab).removeItem(key);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** `undefined` while rendering on the server, `null` when not in the room. */
export function useSession(code: string, perTab: boolean): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => storage(perTab).getItem(`room:${code}`),
    () => undefined,
  );
}

const NAME_KEY = "nickname";

export function rememberName(name: string) {
  window.localStorage.setItem(NAME_KEY, name);
}

export function useRememberedName(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(NAME_KEY) ?? "",
    () => "",
  );
}
