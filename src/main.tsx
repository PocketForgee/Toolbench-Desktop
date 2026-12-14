import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./shell/App";

// A popped-out sticky note (Windows) opens this same page with __STICKY__ set: it shows only that note.
const sticky = (window as { __STICKY__?: number }).__STICKY__;
const StickyWindow = lazy(() => import("./studios/desk/StickyNotes").then((m) => ({ default: m.StickyWindow })));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {sticky ? (
      <Suspense>
        <StickyWindow id={sticky} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
