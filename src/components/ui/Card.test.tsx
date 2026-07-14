import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Card } from "@/components/ui/Card";

describe("Card", () => {
  it("renders title and children", () => {
    render(
      <Card title="Settings">
        <p>Body content</p>
      </Card>
    );
    expect(screen.getByText("Settings")).toBeInTheDocument();
    expect(screen.getByText("Body content")).toBeInTheDocument();
  });

  it("renders actions when provided", () => {
    render(
      <Card title="Settings" actions={<button>Edit</button>}>
        <p>Body content</p>
      </Card>
    );
    expect(screen.getByText("Edit")).toBeInTheDocument();
  });
});
