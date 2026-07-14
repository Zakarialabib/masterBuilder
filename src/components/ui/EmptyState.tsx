import { type ReactNode } from "react";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

/**
 * Centered placeholder for empty views (no rows, no search results, etc.).
 * Muted text by default; optional icon and action button slot.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {icon && (
        <div className="mb-4 text-[var(--text-muted)]" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="text-base font-medium text-[var(--text)]">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export default EmptyState;
