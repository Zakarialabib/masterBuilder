import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DataList } from "@/components/ui/DataList";

interface Item {
  id: string;
  name: string;
}

const items: Item[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
];

describe("DataList", () => {
  it("renders items", () => {
    render(
      <DataList
        items={items}
        keyOf={(i) => i.id}
        renderItem={(i) => <span>{i.name}</span>}
      />
    );
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("calls onSelect on click", () => {
    const onSelect = vi.fn();
    render(
      <DataList
        items={items}
        keyOf={(i) => i.id}
        renderItem={(i) => <span>{i.name}</span>}
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getByText("Beta"));
    expect(onSelect).toHaveBeenCalledWith(items[1]);
  });

  it("highlights selectedId", () => {
    render(
      <DataList
        items={items}
        keyOf={(i) => i.id}
        renderItem={(i) => <span>{i.name}</span>}
        selectedId="a"
      />
    );
    const alphaRow = screen.getByText("Alpha").closest('[role="listitem"]');
    expect(alphaRow?.className).toContain("bg-[var(--accent-soft)]");
  });

  it("shows empty message", () => {
    render(
      <DataList
        items={[]}
        keyOf={(i: Item) => i.id}
        renderItem={(i) => <span>{i.name}</span>}
        emptyMessage="Nothing here"
      />
    );
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });
});
