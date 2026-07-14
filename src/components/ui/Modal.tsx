import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, type ReactNode } from "react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Reusable modal dialog. Renders a fixed dimmed overlay (`bg-black/50`) whose
 * outside click closes the modal, plus a centered surface panel. The panel
 * slides + fades in via framer-motion, and pressing ESC closes it.
 *
 * Accessibility: the dialog is `role="dialog"` + `aria-modal` and is labelled
 * by its title (`aria-labelledby`). On open, focus moves into the dialog and is
 * trapped (Tab/Shift+Tab cycle within); focus is restored to the trigger on
 * close. Theme tokens are applied through CSS variables so glass mode
 * (data-surface) is picked up automatically.
 */
export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const reduce = useReducedMotion();
  // glass-surface is opt-in: only paint the refraction when data-surface="glass"
  // (--glass-* tokens live inside that selector; under flat it stays solid).
  // Read the attribute directly so Modal works without a ThemeProvider context.
  const glassCls =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-surface") === "glass"
      ? " glass-surface"
      : "";

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Move focus into the dialog (first focusable, else the panel itself).
    const focusables = () =>
      panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      );
    requestAnimationFrame(() => {
      const f = focusables();
      (f && f.length ? f[0] : panelRef.current)?.focus();
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const f = focusables();
        if (!f || f.length === 0) {
          e.preventDefault();
          return;
        }
        const first = f[0];
        const last = f[f.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={`max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)]${glassCls} p-5 shadow-xl outline-none`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: reduce ? 0.12 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
                {title && (
                  <h2 id={titleId} className="text-lg font-semibold text-[var(--text)]">
                    {title}
                  </h2>
                )}
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="-mr-1 rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

            <div className="text-[var(--text)]">{children}</div>

            {footer && (
              <div className="mt-4 flex justify-end gap-2">{footer}</div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
