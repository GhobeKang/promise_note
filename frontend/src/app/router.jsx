import { createBrowserRouter } from "react-router";

import { ArchiveRoute } from "./ArchiveRoute.jsx";
import { LoginRoute } from "./LoginRoute.jsx";
import { RouteErrorBoundary } from "./RouteErrorBoundary.jsx";

export const app_router = createBrowserRouter([
  { path: "/", element: <LoginRoute />, errorElement: <RouteErrorBoundary /> },
  { path: "/archive", element: <ArchiveRoute />, errorElement: <RouteErrorBoundary /> },
  { path: "/summary", element: <ArchiveRoute />, errorElement: <RouteErrorBoundary /> },
  { path: "/promises", element: <ArchiveRoute />, errorElement: <RouteErrorBoundary /> },
  { path: "/create", element: <ArchiveRoute />, errorElement: <RouteErrorBoundary /> },
  { path: "*", element: <LoginRoute />, errorElement: <RouteErrorBoundary /> },
]);
