// src/components/data/ModuleRecordForm.tsx
//
// Drop-in "add / edit a record" modal for module pages. Wraps ValidatedForm in
// the app Modal chrome so every module (Contacts, Tasks, Displays, Playlists,
// Invoices, …) shares one validated, try/catch'd form surface — "all modules
// nearly the same".

import { Modal } from "@/components/ui/Modal";
import { ValidatedForm } from "./ValidatedForm";
import type { FieldSchema } from "./validation";

interface ModuleRecordFormProps {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: FieldSchema[];
  initial?: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  submitLabel?: string;
  isPending?: boolean;
}

export function ModuleRecordForm({
  open,
  onClose,
  title,
  fields,
  initial,
  onSubmit,
  submitLabel,
  isPending,
}: ModuleRecordFormProps) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <ValidatedForm
        fields={fields}
        initial={initial}
        onSubmit={onSubmit}
        onCancel={onClose}
        submitLabel={submitLabel}
        isPending={isPending}
      />
    </Modal>
  );
}
