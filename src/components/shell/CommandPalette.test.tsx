import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { MemoryRouter } from "react-router-dom";

describe("CommandPalette", () => {
  it("opens on Cmd+K and filters commands", () => {
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    // closed initially
    expect(screen.queryByPlaceholderText(/Type a command/i)).toBeNull();

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const input = screen.getByPlaceholderText(/Type a command/i);
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "module" } });
    expect(screen.getByText("Go to Modules")).toBeInTheDocument();
    expect(screen.queryByText("Open Settings")).toBeNull();
  });
});
