import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { EditableCell } from "@/components/data/EditableCell";

describe("EditableCell", () => {
  it("shows the value and commits on Enter", () => {
    const onCommit = vi.fn();
    render(<EditableCell value="Ada" onCommit={onCommit} />);
    fireEvent.click(screen.getByText("Ada"));
    const input = screen.getByDisplayValue("Ada");
    fireEvent.change(input, { target: { value: "Grace" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("Grace");
  });

  it("cancels on Escape (does not commit)", () => {
    const onCommit = vi.fn();
    render(<EditableCell value="Ada" onCommit={onCommit} />);
    fireEvent.click(screen.getByText("Ada"));
    const input = screen.getByDisplayValue("Ada");
    fireEvent.change(input, { target: { value: "Changed" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByText("Ada")).toBeInTheDocument();
  });

  it("coerces number type on commit", () => {
    const onCommit = vi.fn();
    render(<EditableCell value={36} type="number" onCommit={onCommit} />);
    fireEvent.click(screen.getByText("36"));
    const input = screen.getByDisplayValue("36");
    fireEvent.change(input, { target: { value: "40" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith(40);
  });
});
