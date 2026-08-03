import { Navigate } from "react-router";

import { useAuth } from "./auth_context.js";

export function RequireAuth({
  children,
  loading_fallback = <main aria-live="polite">기록실을 불러오고 있습니다.</main>,
}) {
  const { is_loading, session } = useAuth();
  if (is_loading) {
    return loading_fallback;
  }
  if (session === null) {
    return <Navigate replace to="/" />;
  }
  return children;
}
