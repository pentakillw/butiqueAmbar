"use client";

import { LayoutGrid, List } from "lucide-react";

export type AdminViewMode = "cards" | "list";

interface ViewModeToggleProps {
  readonly mode: AdminViewMode;
  readonly onChange: (mode: AdminViewMode) => void;
}

export function ViewModeToggle({ mode, onChange }: ViewModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Cambiar vista"
      className="inline-flex shrink-0 items-center rounded-lg border border-[#E4E4E7] bg-white p-1"
    >
      <button
        type="button"
        onClick={() => onChange("cards")}
        aria-label="Vista en tarjetas"
        title="Vista en tarjetas"
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors sm:px-3 ${
          mode === "cards"
            ? "bg-[#E11D62] text-white"
            : "text-[#52525B] hover:text-[#18181B]"
        }`}
      >
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden sm:inline">Tarjetas</span>
      </button>

      <button
        type="button"
        onClick={() => onChange("list")}
        aria-label="Vista en lista"
        title="Vista en lista"
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors sm:px-3 ${
          mode === "list"
            ? "bg-[#18181B] text-white"
            : "text-[#52525B] hover:text-[#18181B]"
        }`}
      >
        <List className="h-4 w-4" />
        <span className="hidden sm:inline">Lista</span>
      </button>
    </div>
  );
}
