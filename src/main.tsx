import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { TokenPage } from "./dev/TokenPage";

// Phase 1: the token preview is the whole app (also served at /dev/tokens). The shell arrives in phase 2.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TokenPage />
  </StrictMode>,
);
