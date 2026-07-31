import { QueryClientProvider } from "@tanstack/react-query";

import { query_client } from "../lib/query_client.js";
import { AuthProvider } from "../features/auth/AuthProvider.jsx";

export function AppProviders({ children }) {
  return <QueryClientProvider client={query_client}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;
}
