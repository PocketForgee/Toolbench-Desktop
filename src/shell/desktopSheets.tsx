// Two dialogs of the Windows app: the tools that open some files or a folder, and the keyboard shortcuts.
import { useNavigate } from "@tanstack/react-router";
import { create } from "zustand";
import { byId, hue } from "../core/catalog";
import type { PickedFile } from "../core/files";
import { fmtBytes, fmtInt } from "../core/format";
import { useHandoff } from "../core/pipeline";
import { Icon } from "../design/Icon";
import { lookOf } from "../design/toolIcon";
import { BottomSheet, Card, List, ListRow, Section } from "../ui/kit";
import { FindTool } from "./FindTool";
import { openFolderHere, openHere } from "./opener";
import { useOpenWith } from "./openWith";

/** The tools that work on a whole folder. Also in src-tauri/windows/hooks.nsh, for a folder's right-click menu. */
export const FOLDER_TOOLS = [
  "disk-space-analyzer",
  "large-file-finder",
  "bulk-file-organizer",
  "photo-organizer-by-date",
  "folder-compare",
  "empty-folder-finder",
];

/** Opens a tool with files or folders; the one already on screen takes them as if they were dropped on it. */
export function give(go: (id: string) => void, id: string, files: PickedFile[], folders?: string[]) {
  if (location.hash.split("?")[0] === `#/tool/${id}` && (folders ? openFolderHere(folders) : openHere(files))) return;
  useHandoff.setState({
    pending: folders ? { to: id, io: "none", value: { folders } } : { to: id, io: "file[]", value: files },
  });
  go(id);
}

const baseName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

export function OpenSheet() {
  const { files, folders = [] } = useOpenWith();
  const navigate = useNavigate();
  const close = () => useOpenWith.setState({ files: null, folders: undefined });
  const go = (id: string) => void navigate({ to: "/tool/$id", params: { id } });
  const f = files?.[0];
  const one = files?.length === 1 && !folders.length;
  return (
    <BottomSheet open={!!files} onClose={close} title="Open with">
      {files && (
        <div className="find">
          <p className="find-what">
            <Icon name={folders.length ? "folder" : "file"} />
            <b>{folders.length ? folders.map(baseName).join(", ") : f?.name}</b>
            <span className="num">
              {f && !folders.length && ` · ${fmtBytes(files.reduce((a, x) => a + x.size, 0))}`}
              {!one && files.length > 0 && ` · ${fmtInt(files.length)} files`}
            </span>
          </p>
          {folders.length > 0 && (
            <Section title={folders.length === 1 ? "The folder itself" : "The folders themselves"}>
              <Card>
                <List>
                  {FOLDER_TOOLS.flatMap((id) => byId.get(id) ?? []).map((t) => (
                    <li key={t.id}>
                      <ListRow
                        icon={lookOf(t).icon}
                        tint={hue(t.category)}
                        title={t.name}
                        onClick={() => {
                          close();
                          give(go, t.id, [], folders);
                        }}
                      />
                    </li>
                  ))}
                </List>
              </Card>
            </Section>
          )}
          {files.length > 0 && (
            <FindTool
              files={files}
              onPick={(id) => {
                close();
                give(go, id, files);
              }}
            />
          )}
        </div>
      )}
    </BottomSheet>
  );
}

export const useKeysSheet = create<{ open: boolean }>(() => ({ open: false }));

const KEYS: [string, [keys: string, what: string][]][] = [
  [
    "Anywhere",
    [
      ["Ctrl+K", "Search tools, pages and your saved work"],
      ["Ctrl+O", "Open files"],
      ["Ctrl+V", "Open copied files, or a copied picture"],
      ["Ctrl+B", "Sidebar names on or off"],
      ["Alt+Left", "Back"],
      ["Ctrl+,", "Settings"],
      ["F1", "This list"],
    ],
  ],
  [
    "In a tool",
    [
      ["Ctrl+Enter", "Run it"],
      ["Ctrl+S", "Save the result"],
    ],
  ],
  [
    "View",
    [
      ["Ctrl++", "Larger"],
      ["Ctrl+-", "Smaller"],
      ["Ctrl+0", "Normal size"],
      ["F11", "Full screen on or off"],
    ],
  ],
];

export function KeysSheet() {
  const open = useKeysSheet((s) => s.open);
  return (
    <BottomSheet open={open} onClose={() => useKeysSheet.setState({ open: false })} title="Keyboard shortcuts">
      {open &&
        KEYS.map(([group, list]) => (
          <div key={group} className="keys">
            <h3>{group}</h3>
            <dl>
              {list.map(([k, what]) => (
                <div key={k}>
                  <dt>{what}</dt>
                  <dd>
                    {/* "Ctrl++" is Ctrl and the plus key. */}
                    {k.split(/\+(?=.)/).map((x) => (
                      <kbd key={x}>{x}</kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
    </BottomSheet>
  );
}
