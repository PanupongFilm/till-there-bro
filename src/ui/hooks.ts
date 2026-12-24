import { type KeyboardEvent, useEffect, useState } from "react";

/** Current time, refreshed a few times a second. */
export function useNow(everyMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** State that survives a refresh. Put the phase in the key so it resets by itself. */
export function useDraft<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const saved = window.sessionStorage.getItem(`draft:${key}`);
    return saved === null ? initial : (JSON.parse(saved) as T);
  });
  const update = (next: T) => {
    setValue(next);
    window.sessionStorage.setItem(`draft:${key}`, JSON.stringify(next));
  };
  return [value, update];
}

/** Shows something only while pressed. Lets go when the page is hidden. */
export function useHold() {
  const [isHeld, setHeld] = useState(false);
  useEffect(() => {
    if (!isHeld) return;
    const release = () => setHeld(false);
    const events = ["pointerup", "pointercancel", "blur"] as const;
    events.forEach((name) => window.addEventListener(name, release));
    document.addEventListener("visibilitychange", release);
    return () => {
      events.forEach((name) => window.removeEventListener(name, release));
      document.removeEventListener("visibilitychange", release);
    };
  }, [isHeld]);
  const isPressKey = (event: KeyboardEvent) => event.key === " " || event.key === "Enter";
  return {
    isHeld,
    holdProps: {
      onPointerDown: () => setHeld(true),
      onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
      onKeyDown: (event: KeyboardEvent) => {
        if (!isPressKey(event)) return;
        event.preventDefault();
        setHeld(true);
      },
      onKeyUp: (event: KeyboardEvent) => {
        if (isPressKey(event)) setHeld(false);
      },
    },
  };
}

/** Keeps the screen on. Browsers drop the lock when the tab is hidden. */
export function useWakeLock(isActive: boolean) {
  useEffect(() => {
    if (!isActive || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isDone = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (isDone) await lock.release();
      } catch {
        // Low battery or no permission yet. The next tap tries again.
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    document.addEventListener("pointerdown", acquire);
    return () => {
      isDone = true;
      document.removeEventListener("visibilitychange", acquire);
      document.removeEventListener("pointerdown", acquire);
      void lock?.release();
    };
  }, [isActive]);
}
