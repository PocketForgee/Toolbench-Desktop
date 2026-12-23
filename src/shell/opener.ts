// Files that arrive without a file dialog on Windows: dropped on the window, opened with Toolbench from Explorer, or
// passed on by "Open with". The open tool says how it opens files with useOpener; the files then answer its next
// pickFiles, so every tool takes them through the code it already has.
import { useEffect, useRef } from "react";
import { PLATFORM } from "../core/catalog";
import { offerFiles, type PickedFile } from "../core/files";
import { useHandoff } from "../core/pipeline";

type Open = (files?: PickedFile[]) => unknown;
const openers: Open[] = [];

function hand(open: Open, files?: PickedFile[]) {
  offerFiles(files ?? null);
  // Every opener asks for files before it waits for anything; what it didn't take isn't kept for a later dialog.
  open(files);
  offerFiles(null);
}

/** The open tool's own "choose files" action; false when it has none. With files, they are taken as the choice. */
export function openHere(files?: PickedFile[]): boolean {
  const open = openers.at(-1);
  if (!open) return false;
  hand(open, files);
  return true;
}

export function useOpener(open: Open) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (PLATFORM !== "windows") return;
    const mine: Open = (files) => latest.current(files);
    openers.push(mine);
    // "Open with" chose this tool. The file and text templates take their handoff themselves, before this runs.
    const h = useHandoff.getState().pending;
    if (h && Array.isArray(h.value) && location.hash.startsWith(`#/tool/${h.to}`)) {
      useHandoff.setState({ pending: null });
      hand(mine, h.value as PickedFile[]);
    }
    return () => {
      openers.splice(openers.indexOf(mine), 1);
    };
  }, []);
}
