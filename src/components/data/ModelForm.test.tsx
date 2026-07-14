import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ModelForm } from "@/components/data/ModelForm";
import type { ModelDef } from "@/bindings/internal";

const model: ModelDef = {
  id: "contact",
  label: "Contact",
  description: "",
  fields: [
    { name: "full_name", type: "text", label: "Full name", nullable: false, unique: false, references: null, placeholder: null },
    { name: "age", type: "integer", label: "Age", nullable: true, unique: false, references: null, placeholder: null },
    { name: "active", type: "boolean", label: "Active", nullable: false, unique: false, references: null, placeholder: null },
  ],
  permissions: { read_capability: null, write_capability: null, entitlement: null },
  suite: "business",
};

describe("ModelForm", () => {
  it("blocks submit when a required field is empty", () => {
    const onSubmit = vi.fn();
    render(<ModelForm model={model} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByText("Save"));
    expect(screen.getByText(/Full name is required/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("coerces integer fields and submits values", () => {
    const onSubmit = vi.fn();
    render(<ModelForm model={model} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText(/Age/i), { target: { value: "36" } });
    fireEvent.click(screen.getByText("Save"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const out = onSubmit.mock.calls[0][0];
    expect(out.full_name).toBe("Ada");
    expect(out.age).toBe(36);
    expect(out.active).toBe(false);
  });

  it("shows initial values for editing", () => {
    render(<ModelForm model={model} initial={{ full_name: "Grace", age: 40, active: true }} onSubmit={vi.fn()} />);
    expect(screen.getByDisplayValue("Grace")).toBeInTheDocument();
    expect(screen.getByDisplayValue("40")).toBeInTheDocument();
  });
});
