import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App.jsx";
import "./styles/global.css";

if (import.meta.env.DEV && import.meta.env.VITE_DISABLE_REACT_DEVTOOLS !== "1") {
  void import("react-grab");
  void import("react-scan");
}

const root_element = document.getElementById("root");

if (root_element === null) {
  throw new Error("The application root element is missing.");
}

createRoot(root_element).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
