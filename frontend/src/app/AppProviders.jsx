import { QueryClientProvider } from "@tanstack/react-query";

import { query_client } from "../lib/query_client.js";

export function AppProviders({ children }) {
  return <QueryClientProvider client={query_client}>{children}</QueryClientProvider>;
}
