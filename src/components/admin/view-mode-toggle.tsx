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
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
          mode === "cards"
            ? "bg-[#E11D62] text-white"
            : "text-[#52525B] hover:text-[#18181B]"
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span>Tarjetas</span>
      </button>

      <button
        type="button"
        onClick={() => onChange("list")}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
          mode === "list"
            ? "bg-[#18181B] text-white"
            : "text-[#52525B] hover:text-[#18181B]"
        }`}
      >
        <List className="h-3.5 w-3.5" />
        <span>Lista</span>
      </button>
    </div>
  );
}
