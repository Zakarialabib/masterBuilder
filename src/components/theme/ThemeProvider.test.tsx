import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ThemeProvider, useTheme } from "@/components/theme/ThemeProvider";

function Probe() {
  const { mode, accent, setMode, setAccent } = useTheme();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="accent">{accent}</span>
      <button onClick={() => setMode("light")}>toLight</button>
      <button onClick={() => setAccent("blue")}>toBlue</button>
    </div>
  );
}

describe("ThemeProvider", () => {
  afterEach(() => localStorage.clear());

  it("applies data-theme + data-accent to <html>", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it("toggles mode and persists to localStorage", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    act(() => {
      fireEvent.click(screen.getByText("toLight"));
    });
    expect(screen.getByTestId("mode").textContent).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(JSON.parse(localStorage.getItem("master-theme")!).mode).toBe("light");
  });

  it("switches accent", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    act(() => {
      fireEvent.click(screen.getByText("toBlue"));
    });
    expect(screen.getByTestId("accent").textContent).toBe("blue");
    expect(document.documentElement.getAttribute("data-accent")).toBe("blue");
  });
});
