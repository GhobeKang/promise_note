import { useEffect } from "react";
import { RouterProvider } from "react-router/dom";

import { AppProviders } from "./AppProviders.jsx";
import { app_router } from "./router.jsx";
import { setup_native_app } from "../lib/native_app.js";

export function App() {
  useEffect(() => setup_native_app(), []);
  return <AppProviders><RouterProvider router={app_router} /></AppProviders>;
}
