import { setupServer } from "msw/node";

import { base_handlers } from "./handlers.js";

export const test_server = setupServer(...base_handlers);
