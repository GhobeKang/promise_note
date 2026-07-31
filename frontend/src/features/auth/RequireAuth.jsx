import { Navigate } from "react-router";

import { useAuth } from "./auth_context.js";

export function RequireAuth({ children }) {
  const { is_loading, session } = useAuth();
  if (is_loading) {
    return <main aria-live="polite">Loading your archive…</main>;
  }
  if (session === null) {
    return <Navigate replace to="/" />;
  }
  return children;
}
