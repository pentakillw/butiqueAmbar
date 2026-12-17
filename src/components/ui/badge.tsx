import type { ReactNode } from "react";

type BadgeVariant =
  | "amber"
  | "champagne"
  | "charcoal"
  | "success"
  | "warning"
  | "danger"
  | "neutral";

interface BadgeProps {
  readonly variant?: BadgeVariant;
  readonly className?: string;
  readonly children: ReactNode;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  amber: "bg-[#FF2E5B] text-white",
  champagne: "bg-[#FFF0F4] text-[#E11D62] border border-[#FECDD8]",
  charcoal: "bg-[#18181B] text-white",
  success: "bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]",
  warning: "bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]",
  danger: "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]",
  neutral: "bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]",
};

export function Badge({
  variant = "champagne",
  className = "",
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
