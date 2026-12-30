"use client";

import React from "react";
import Link from "next/link";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "outline" | "neumorphic" | "dark";
  size?: "sm" | "md" | "lg";
  icon?: React.ReactNode;
  href?: string;
  isLoading?: boolean;
  children?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  icon,
  href,
  isLoading = false,
  children,
  className = "",
  disabled,
  ...props
}) => {
  const sizeStyles = {
    sm: "min-h-[44px] px-3.5 py-2.5 text-sm gap-2 rounded-[var(--control-radius)]",
    md: "min-h-[44px] px-[18px] py-2.5 text-sm gap-2 rounded-[var(--control-radius)]",
    lg: "min-h-[48px] px-[22px] py-3 text-base gap-2.5 rounded-[var(--control-radius)]",
  }[size];

  // Shared button variants
  const variantStyles = {
    primary:
      "bg-sky-300 hover:bg-sky-400 text-slate-950 border border-sky-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black",
    secondary:
      "bg-white text-black border border-neutral-200 hover:border-black hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black",
    ghost:
      "bg-transparent text-black hover:bg-neutral-100 border border-transparent focus-visible:ring-2 focus-visible:ring-black",
    outline:
      "bg-white text-black border border-neutral-300 hover:border-black hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-black",
    neumorphic:
      "bg-sky-300 hover:bg-sky-400 text-slate-950 border border-sky-400",
    dark:
      "bg-sky-300 hover:bg-sky-400 text-slate-950 border border-sky-400",
  }[variant];

  const baseClasses = `
    edworld-button inline-flex items-center justify-center font-semibold tracking-normal leading-snug
    transition-colors duration-150 ease-out outline-none select-none aria-disabled:opacity-50
    disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:translate-y-0 disabled:shadow-none
    ${sizeStyles}
    ${variantStyles}
    ${className}
  `.trim();

  const loadingSpinner = (
    <svg
      className="animate-spin -ml-0.5 h-4 w-4 text-current"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );

  if (href) {
    if (disabled || isLoading) return <span role="link" aria-disabled="true" aria-busy={isLoading} className={baseClasses}>{isLoading ? loadingSpinner : icon && <span className="shrink-0">{icon}</span>}{children}</span>;
    return (
      <Link href={href} className={baseClasses}>
        {isLoading ? loadingSpinner : icon && <span className="shrink-0">{icon}</span>}
        {children}
      </Link>
    );
  }

  return (
    <button className={baseClasses} disabled={disabled || isLoading} aria-busy={isLoading} {...props}>
      {isLoading ? loadingSpinner : icon && <span className="shrink-0">{icon}</span>}
      {children}
    </button>
  );
};

export default Button;
