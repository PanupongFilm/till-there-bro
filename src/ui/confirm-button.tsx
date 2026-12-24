"use client";

import { type ReactNode, useEffect, useState } from "react";

/** Needs a second tap within 3 seconds. */
export function ConfirmButton({
  label,
  confirmLabel,
  icon,
  onConfirm,
}: {
  label: string;
  confirmLabel: string;
  icon?: ReactNode;
  onConfirm: () => void;
}) {
  const [isArmed, setArmed] = useState(false);
  useEffect(() => {
    if (!isArmed) return;
    const timer = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(timer);
  }, [isArmed]);
  return (
    <button
      type="button"
      aria-label={isArmed ? confirmLabel : label}
      onClick={() => {
        setArmed(!isArmed);
        if (isArmed) onConfirm();
      }}
      className={`min-h-11 min-w-11 rounded-md px-2.5 ${isArmed ? "bg-blood font-semibold text-pitch" : "text-mist"}`}
    >
      {isArmed ? confirmLabel : (icon ?? label)}
    </button>
  );
}
