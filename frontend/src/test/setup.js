import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";

import { test_server } from "./server.js";

beforeAll(() => test_server.listen({ onUnhandledRequest: "error" }));
afterEach(() => test_server.resetHandlers());
afterAll(() => test_server.close());