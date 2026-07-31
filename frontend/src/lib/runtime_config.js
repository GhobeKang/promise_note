import { z } from "zod";

const runtime_config_schema = z.object({
  VITE_FASTAPI_BASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  VITE_SUPABASE_URL: z.url(),
});

const runtime_config_error_message = "Runtime configuration is incomplete or invalid.";

export function get_runtime_config(environment_values = import.meta.env) {
  const runtime_config_result = runtime_config_schema.safeParse({
    VITE_FASTAPI_BASE_URL: environment_values.VITE_FASTAPI_BASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: environment_values.VITE_SUPABASE_PUBLISHABLE_KEY,
    VITE_SUPABASE_URL: environment_values.VITE_SUPABASE_URL,
  });

  if (!runtime_config_result.success) {
    throw new Error(runtime_config_error_message);
  }

  return runtime_config_result.data;
}
