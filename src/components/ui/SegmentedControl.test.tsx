import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

const options = [
  { value: "list", label: "List" },
  { value: "grid", label: "Grid" },
];

describe("SegmentedControl", () => {
  it("renders options", () => {
    render(<SegmentedControl options={options} value="list" onChange={() => {}} />);
    expect(screen.getByText("List")).toBeInTheDocument();
    expect(screen.getByText("Grid")).toBeInTheDocument();
  });

  it("calls onChange with the clicked value", () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={options} value="list" onChange={onChange} />);
    fireEvent.click(screen.getByText("Grid"));
    expect(onChange).toHaveBeenCalledWith("grid");
  });

  it("marks the active option", () => {
    render(<SegmentedControl options={options} value="grid" onChange={() => {}} />);
    const gridTab = screen.getByText("Grid").closest('[role="tab"]');
    expect(gridTab?.getAttribute("aria-selected")).toBe("true");
  });
});
