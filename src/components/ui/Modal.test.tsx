import { describe, it, expect, vi } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import { Modal } from "@/components/ui/Modal";
import { renderWithProviders as render } from "@/test/render";

describe("Modal", () => {
  it("renders content when open is true", () => {
    render(
      <Modal open={true} onClose={() => {}} title="Hello" >
        <p>Modal body</p>
      </Modal>,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(screen.getByText("Modal body")).toBeInTheDocument();
  });

  it("renders nothing when open is false", () => {
    render(
      <Modal open={false} onClose={() => {}} title="Hello">
        <p>Modal body</p>
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("calls onClose when ESC is pressed", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Hello">
        <p>Modal body</p>
      </Modal>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when the overlay (outside) is clicked", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Hello">
        <p>Modal body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByRole("presentation"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when the X button is clicked", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Hello">
        <p>Modal body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when clicking inside the panel", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Hello">
        <p>Modal body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByText("Modal body"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
