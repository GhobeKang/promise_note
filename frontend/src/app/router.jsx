/* eslint-disable react-refresh/only-export-components -- router export and local route components are intentionally co-located. */

import { createBrowserRouter } from "react-router";

function RouteShell() {
  return (
    <main>
      <h1>Promise Archive</h1>
      <p>Application routes will be added in subsequent tasks.</p>
    </main>
  );
}

function RouteErrorBoundary() {
  return (
    <main aria-labelledby="route-error-title" role="alert">
      <h1 id="route-error-title">The route could not be displayed.</h1>
      <p>Return to the archive and try again.</p>
    </main>
  );
}

export const app_router = createBrowserRouter([
  {
    path: "*",
    element: <RouteShell />,
    errorElement: <RouteErrorBoundary />,
  },
]);