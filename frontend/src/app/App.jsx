import { RouterProvider } from "react-router/dom";

import { AppProviders } from "./AppProviders.jsx";
import { app_router } from "./router.jsx";

export function App() {
  return (
    <AppProviders>
      <RouterProvider router={app_router} />
    </AppProviders>
  );
}
