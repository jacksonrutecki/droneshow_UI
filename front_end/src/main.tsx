import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import CanvasGrid from "./CanvasGrid.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CanvasGrid width={800} height={800} gridSize={400} />
  </StrictMode>
);
