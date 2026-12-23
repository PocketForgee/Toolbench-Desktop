// @vitest-environment happy-dom
// What the kit does only in the Windows app: arrow keys, the whole drop area as a target, and dialogs and toasts
// that keep their words while they fade.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/core/catalog", async (real) => ({ ...(await real<object>()), PLATFORM: "windows" }));

import { marks } from "../src/shell/desktop";
import { toast, ToastHost, toastIcon } from "../src/ui/feedback";
import { BottomSheet, Button, DropArea, Segmented } from "../src/ui/kit";

beforeAll(() => {
  window.matchMedia ??= (() => ({ matches: true })) as unknown as typeof matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the kit in the Windows app", () => {
  it("moves a choice with the arrow keys, round the ends, and leaves Alt+Left to Back", () => {
    const on = vi.fn();
    const choices: ["a" | "b" | "c", string][] = [
      ["a", "One"],
      ["b", "Two"],
      ["c", "Three"],
    ];
    render(<Segmented label="Size" value="a" choices={choices} onChange={on} />);
    const first = screen.getByRole("radio", { name: "One" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowLeft", altKey: true });
    expect(on).not.toHaveBeenCalled();
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(on).toHaveBeenLastCalledWith("c");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Three" }));
  });

  it("opens the picker once from anywhere in a drop area", () => {
    const pick = vi.fn();
    render(
      <DropArea title="Choose photos" text="JPG or PNG">
        <Button onClick={pick}>Choose</Button>
      </DropArea>,
    );
    fireEvent.click(screen.getByText("JPG or PNG"));
    expect(pick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Choose" }));
    expect(pick).toHaveBeenCalledTimes(2);
  });

  it("keeps a dialog's contents until it has faded", () => {
    vi.useFakeTimers();
    const sheet = (open: boolean) => (
      <BottomSheet open={open} onClose={() => {}} title={open ? "Edit" : ""}>
        {open && <p>Contents</p>}
      </BottomSheet>
    );
    const { rerender } = render(sheet(true));
    rerender(sheet(false));
    expect(screen.queryByText("Contents")).toBeTruthy();
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByText("Contents")).toBeNull();
  });

  it("keeps a toast under the mouse, then lets it go", () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    act(() => toast("Saved", "a.png"));
    const box = screen.getByRole("status");
    fireEvent.mouseEnter(box);
    act(() => vi.advanceTimersByTime(10_000));
    expect(box.className).toContain("show");
    fireEvent.mouseLeave(box);
    act(() => vi.advanceTimersByTime(3000));
    expect(box.className).not.toContain("show");
    expect(box.textContent).toContain("a.png");
    act(() => vi.advanceTimersByTime(300));
    expect(box.textContent).toBe("");
  });
});

describe("a toast's icon", () => {
  it("follows what the words say", () => {
    expect(
      ["Saved", "Couldn't save", "Can't read that file", "Cancelled", "Still working", "Keep this as a pipeline?"].map(
        toastIcon,
      ),
    ).toEqual(["check", "alert", "alert", "x", "clock", "flow"]);
  });
});

describe("the words marked in a search result", () => {
  it("splits a name into what was typed and the rest", () => {
    expect(marks("Merge PDF", ["pdf"])).toEqual([
      ["Merge ", false],
      ["PDF", true],
    ]);
    expect(marks("PDF to JPG", ["pdf", "jp"])).toEqual([
      ["PDF", true],
      [" to ", false],
      ["JP", true],
      ["G", false],
    ]);
    expect(marks("Merge PDF", [])).toEqual([["Merge PDF", false]]);
  });
});
