import { createContext, useContext } from "react";

export const AuthContext = createContext(null);

export function useAuth() {
  const auth_context = useContext(AuthContext);
  if (auth_context === null) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return auth_context;
}
