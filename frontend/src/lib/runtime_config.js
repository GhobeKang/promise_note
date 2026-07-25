import { z } from "zod";

const runtime_config_schema = z.object({
  VITE_FASTAPI_BASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  VITE_SUPABASE_URL: z.url(),
});

const prohibited_environment_names = [
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "VITE_JWT_SECRET",
  "VITE_SERVICE_ROLE_KEY",
  "VITE_SUPABASE_SECRET_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
];

function hasProhibitedSetting(environment_values) {
  return prohibited_environment_names.some((environment_name) => {
    const environment_value = environment_values[environment_name];
    return typeof environment_value === "string" && environment_value.length > 0;
  });
}

export function getRuntimeConfig(environment_values = import.meta.env) {
  if (hasProhibitedSetting(environment_values)) {
    throw new Error("Runtime configuration must not include Supabase secret credentials.");
  }

  return runtime_config_schema.parse({
    VITE_FASTAPI_BASE_URL: environment_values.VITE_FASTAPI_BASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: environment_values.VITE_SUPABASE_PUBLISHABLE_KEY,
    VITE_SUPABASE_URL: environment_values.VITE_SUPABASE_URL,
  });
}
