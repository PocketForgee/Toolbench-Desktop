// Router (hash history, so Android back walks the history) and the app frame.
import { Fragment, lazy, Suspense, useEffect } from "react";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useLocation,
} from "@tanstack/react-router";
import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { byId, PLATFORM } from "../core/catalog";
import { typed, type PickedFile } from "../core/files";
import { inTauri } from "../core/ipc";
import { useApp } from "../core/store";
import type { Category } from "../core/types";
import { TokenPage } from "../dev/TokenPage";
import { UiPage } from "../dev/UiPage";
import { ConfirmHost, ToastHost } from "../ui/feedback";
import { BottomNav } from "./frame";
import { OpenWithSheet, openWith } from "./openWith";
import { Browse, Group, Home, Library, Search, Settings } from "./screens";
import { ToolScreen } from "./ToolScreen";

// The Windows shell and its Home load only there, and the phone's bundle leaves them out.
const pc = __PC__ || import.meta.env.DEV;
const windows = pc && PLATFORM === "windows";
const Desktop = pc ? lazy(() => import("./desktop")) : Fragment;
const DesktopHome = pc ? lazy(() => import("./desktop").then((m) => ({ default: m.DesktopHome }))) : Home;

const HomeRoute = () => (windows ? <DesktopHome /> : <Home />);

function Root() {
  const path = useLocation({ select: (l) => l.pathname });
  const load = useApp((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);
  // Files shared to the app: waiting since a cold start, or arriving while it runs.
  useEffect(() => {
    if (!inTauri()) return;
    invoke<{ files: PickedFile[] }>("plugin:toolkit|take_shared").then(
      (r) => openWith(windows ? typed(r.files) : r.files),
      () => {},
    );
    if (windows) return; // Files that arrive later come as an event: src/shell/desktop.tsx.
    const l = addPluginListener<{ files: PickedFile[] }>("toolkit", "shared", (e) => openWith(e.files));
    return () =>
      void l.then(
        (x) => x.unregister(),
        () => {},
      );
  }, []);
  // A block body: newer Chromium returns a Promise from scrollTo, and React calls a returned value as cleanup.
  useEffect(() => {
    if (!windows) scrollTo(0, 0);
  }, [path]);
  const bare = path.startsWith("/tool/") || path.startsWith("/dev/");
  return (
    <>
      {windows ? (
        <Suspense>
          <Desktop>
            <Outlet />
          </Desktop>
        </Suspense>
      ) : (
        <Outlet />
      )}
      {!bare && !windows && <BottomNav />}
      {!windows && <OpenWithSheet />}
      <ToastHost />
      <ConfirmHost />
    </>
  );
}

const root = createRootRoute({ component: Root });
const routes = [
  createRoute({ getParentRoute: () => root, path: "/", component: HomeRoute }),
  createRoute({ getParentRoute: () => root, path: "/browse", component: Browse }),
  createRoute({
    getParentRoute: () => root,
    path: "/group/$name",
    component: function GroupRoute() {
      const { name } = groupRoute.useParams();
      return <Group name={name as Category} />;
    },
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/search",
    validateSearch: (s: Record<string, unknown>): { q?: string } => (typeof s.q === "string" ? { q: s.q } : {}),
    component: function SearchRoute() {
      return <Search q0={searchRoute.useSearch().q} />;
    },
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/library",
    validateSearch: (s: Record<string, unknown>): { tab?: "recent" | "pinned" | "pipelines" | "files" } =>
      s.tab === "pinned" || s.tab === "pipelines" || s.tab === "recent" || s.tab === "files" ? { tab: s.tab } : {},
    component: function LibraryRoute() {
      return <Library tab={libraryRoute.useSearch().tab} />;
    },
  }),
  createRoute({ getParentRoute: () => root, path: "/settings", component: Settings }),
  createRoute({
    getParentRoute: () => root,
    path: "/tool/$id",
    // A studio document to open (Library → Your files); the studio reads it from the address.
    validateSearch: (s: Record<string, unknown>): { doc?: string } => (typeof s.doc === "string" ? { doc: s.doc } : {}),
    component: function ToolRoute() {
      const { id } = toolRoute.useParams();
      return <ToolScreen key={id} id={id} />;
    },
  }),
  createRoute({ getParentRoute: () => root, path: "/dev/ui", component: UiPage }),
  createRoute({ getParentRoute: () => root, path: "/dev/tokens", component: TokenPage }),
] as const;
const [, , groupRoute, searchRoute, libraryRoute, , toolRoute] = routes;

const router = createRouter({
  routeTree: root.addChildren([...routes]),
  history: createHashHistory(),
  // Back returns to the same place in the long tool list; the phone always starts a screen at its top.
  scrollRestoration: windows,
  scrollToTopSelectors: windows ? [".dk-page"] : undefined,
  defaultNotFoundComponent: HomeRoute,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export const App = () => <RouterProvider router={router} />;

// Used by tests to check every catalog link target exists.
export const knownTool = (id: string) => byId.has(id);
