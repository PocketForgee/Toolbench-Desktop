// @vitest-environment happy-dom
// Render tests for the UI kit (PHASE-02 step 4): roles, names and state reach the DOM.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Button, Chips, Empty, Progress, ResultBars, Segmented, Slider } from "../src/ui/kit";
import { ToastHost, toast } from "../src/ui/feedback";
import { fmtBytes } from "../src/core/format";

afterEach(cleanup);

describe("ui kit", () => {
  it("Button carries its variant and stays a real button", () => {
    render(<Button variant="primary">Compress</Button>);
    const b = screen.getByRole("button", { name: "Compress" });
    expect(b.className).toBe("ink primary");
    expect(b.getAttribute("type")).toBe("button");
  });

  it("Segmented is a radio group that reports the choice", () => {
    const on = vi.fn();
    render(
      <Segmented
        label="Format"
        value="jpg"
        choices={[
          ["jpg", "JPG"],
          ["png", "PNG"],
        ]}
        onChange={on}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Format" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "JPG" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "PNG" }));
    expect(on).toHaveBeenCalledWith("png");
  });

  it("Chips disable together", () => {
    render(
      <Chips
        value={0}
        choices={[
          [0, "Original"],
          [1920, "1920"],
        ]}
        onChange={() => {}}
        disabled
      />,
    );
    for (const r of screen.getAllByRole("radio")) expect((r as HTMLButtonElement).disabled).toBe(true);
  });

  it("Slider has a label and shows its value", () => {
    render(<Slider label="Quality" value={75} min={30} max={95} onChange={() => {}} />);
    expect((screen.getByLabelText("Quality") as HTMLInputElement).value).toBe("75");
  });

  it("Progress and ResultBars expose numbers to screen readers", () => {
    render(
      <>
        <Progress value={0.4} label="Compressing" />
        <ResultBars before={4_800_000} after={1_100_000} format={fmtBytes} />
      </>,
    );
    expect(screen.getByRole("progressbar", { name: "Compressing" }).getAttribute("aria-valuenow")).toBe("40");
    expect(screen.getByRole("img", { name: "Before 4.6 MB, after 1.0 MB" })).toBeTruthy();
  });

  it("Empty is a status message", () => {
    render(<Empty title="Nothing opened yet">Tools you open show up here</Empty>);
    expect(screen.getByRole("status").textContent).toContain("Nothing opened yet");
  });

  it("toast shows, then leaves", () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    act(() => toast("Saved 6 photos", "In your Downloads folder"));
    expect(screen.getByRole("status").textContent).toContain("Saved 6 photos");
    act(() => vi.advanceTimersByTime(3100));
    expect(screen.getByRole("status").textContent).toBe("");
    vi.useRealTimers();
  });
});
