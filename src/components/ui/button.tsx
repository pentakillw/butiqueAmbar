import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly isLoading?: boolean;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#FF2E5B] text-white hover:bg-[#E11D48] active:bg-[#BE123C] shadow-sm shadow-[#FF2E5B]/20",
  secondary:
    "bg-[#18181B] text-white hover:bg-[#27272A] active:bg-[#09090B]",
  outline:
    "border border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#FF2E5B] hover:text-[#FF2E5B]",
  ghost:
    "bg-transparent text-[#52525B] hover:bg-[#FFF0F4] hover:text-[#E11D62]",
  danger:
    "bg-[#DC2626] text-white hover:bg-[#B91C1C] active:bg-[#991B1B]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3.5 py-2 text-xs tracking-wide",
  md: "px-5 py-2.5 text-sm",
  lg: "px-7 py-3.5 text-xs tracking-wider uppercase font-bold",
};

export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#FF2E5B]/35 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {isLoading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
}
