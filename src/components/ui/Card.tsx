import { type ReactNode } from "react";

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padding?: "sm" | "md" | "lg";
}

const PADDING: Record<NonNullable<CardProps["padding"]>, string> = {
  sm: "p-3",
  md: "p-5",
  lg: "p-8",
};

/**
 * Flexible themed surface. Renders an optional header row (title/subtitle on
 * the left, actions right-aligned) above the body. Uses CSS-variable theme
 * tokens so it adapts to the active accent/mode automatically.
 */
export function Card({
  title,
  subtitle,
  actions,
  children,
  className = "",
  padding = "md",
}: CardProps) {
  const hasHeader = title || subtitle || actions;
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] ${className}`}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-0">
            {title && (
              <h3 className="text-base font-semibold text-[var(--text)]">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      )}
      <div className={PADDING[padding]}>{children}</div>
    </div>
  );
}

export default Card;
