import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  /** Right-aligned actions (buttons, filters, etc.). */
  actions?: ReactNode;
  /** Optional badges/tags to show under the title. */
  meta?: ReactNode;
  /** Optional secondary row (tabs, filters, etc.). */
  children?: ReactNode;
}

/**
 * Consistent page heading used by every route. Provides:
 *   - title + optional icon
 *   - description muted line under title
 *   - right-aligned actions slot
 *   - optional meta line (badges/tags)
 *   - optional secondary content row (tabs, filters)
 *
 * Sits at the top of every page so the user always knows where they are and
 * what they can do, even on an empty page.
 */
export function PageHeader({ title, description, icon, actions, meta, children }: PageHeaderProps) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                {icon}
              </div>
            )}
            <h1 className="truncate text-2xl font-semibold text-[var(--text)]">{title}</h1>
          </div>
          {description && (
            <p className="mt-1.5 max-w-3xl text-sm text-[var(--text-muted)]">{description}</p>
          )}
          {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
