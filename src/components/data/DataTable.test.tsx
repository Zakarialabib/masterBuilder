import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";

interface Person {
  id: number;
  name: string;
  age: number;
}

const columns: ColumnDef<Person>[] = [
  { key: "name", header: "Name", editable: true, edit: (_r, commit) => (
    <input autoFocus defaultValue={_r.name} onBlur={(e) => commit(e.target.value)} />
  ) },
  { key: "age", header: "Age", editable: false },
];

const rows: Person[] = [
  { id: 1, name: "Ada", age: 36 },
  { id: 2, name: "Grace", age: 40 },
];

describe("DataTable", () => {
  it("renders rows and headers", () => {
    render(<DataTable columns={columns} rows={rows} onRowDelete={() => {}} />);
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Grace")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
  });

  it("sorts by header click", () => {
    render(<DataTable columns={columns} rows={rows} />);
    fireEvent.click(screen.getByText("Age"));
    const cells = screen.getAllByText(/Ada|Grace/);
    // ascending by age -> Ada(36) before Grace(40)
    expect(cells[0].textContent).toBe("Ada");
    expect(cells[1].textContent).toBe("Grace");
  });

  it("commits an edited cell", () => {
    const onCellCommit = vi.fn();
    render(<DataTable columns={columns} rows={rows} onCellCommit={onCellCommit} />);
    fireEvent.click(screen.getByText("Ada")); // opens edit (name is editable)
    const input = screen.getByDisplayValue("Ada") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Ada L." } });
    fireEvent.blur(input);
    expect(onCellCommit).toHaveBeenCalledWith(rows[0], "name", "Ada L.");
  });

  it("calls onRowDelete", () => {
    const onRowDelete = vi.fn();
    render(<DataTable columns={columns} rows={rows} onRowDelete={onRowDelete} />);
    const delButtons = screen.getAllByTitle("Delete row");
    fireEvent.click(delButtons[0]);
    expect(onRowDelete).toHaveBeenCalledWith(rows[0]);
  });

  it("shows empty message", () => {
    render(<DataTable columns={columns} rows={[]} emptyMessage="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });
});
