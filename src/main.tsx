import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./shell/App";
import type { QuickJob } from "./shell/Quick";

// A popped-out sticky note (Windows) opens this same page with __STICKY__ set: it shows only that note.
const sticky = (window as { __STICKY__?: number }).__STICKY__;
const StickyWindow = lazy(() => import("./studios/desk/StickyNotes").then((m) => ({ default: m.StickyWindow })));

// A choice in Explorer's right-click menu: a small window that runs the one tool (src-tauri/src/quick.rs).
const quick = (window as { __QUICK__?: QuickJob }).__QUICK__;
const Quick = __PC__ ? lazy(() => import("./shell/Quick")) : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {quick && Quick ? (
      <Suspense>
        <Quick job={quick} />
      </Suspense>
    ) : sticky ? (
      <Suspense>
        <StickyWindow id={sticky} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
