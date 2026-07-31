import { describe, expect, it, vi } from "vitest";

import { setup_native_app } from "./native_app.js";

describe("native app lifecycle", () => {
  it("registers app-state and Android back listeners once and cleans them up", async () => {
    const add_listener = vi.fn();
    const remove_listener = vi.fn();
    add_listener.mockReturnValue({ remove: remove_listener });
    const native_bridge = { platform: "android", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    const cleanup_again = setup_native_app(native_bridge);
    expect(cleanup_again).toBe(cleanup);
    await cleanup();

    expect(add_listener).toHaveBeenCalledTimes(2);
    expect(remove_listener).toHaveBeenCalledTimes(2);
  });

  it("uses a web fallback without touching native listeners", async () => {
    const add_listener = vi.fn();
    const native_bridge = { platform: "web", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    await cleanup();

    expect(add_listener).not.toHaveBeenCalled();
  });

  it("resets the singleton after cleanup so a later mount can register listeners", async () => {
    const add_listener = vi.fn(() => ({ remove: vi.fn() }));
    const native_bridge = { platform: "ios", add_listener, exit_app: vi.fn() };

    const first_cleanup = setup_native_app(native_bridge);
    await first_cleanup();
    const second_cleanup = setup_native_app(native_bridge);
    await second_cleanup();

    expect(add_listener).toHaveBeenCalledTimes(2);
  });

  it("does not register Android back handling on iOS", async () => {
    const add_listener = vi.fn(() => ({ remove: vi.fn() }));
    const native_bridge = { platform: "ios", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    await cleanup();

    expect(add_listener).toHaveBeenCalledTimes(1);
    expect(add_listener).toHaveBeenCalledWith("appStateChange", expect.any(Function));
  });

  it("exits the Android shell when the native back button fires", async () => {
    const add_listener = vi.fn(() => ({ remove: vi.fn() }));
    const native_bridge = { platform: "android", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    const back_button_listener = add_listener.mock.calls.find(([event_name]) => event_name === "backButton")[1];
    back_button_listener();
    await cleanup();

    expect(native_bridge.exit_app).toHaveBeenCalledTimes(1);
  });

  it("cleans registered listeners when a later native listener registration fails", async () => {
    const app_state_remove = vi.fn();
    const add_listener = vi.fn((event_name) => {
      if (event_name === "backButton") {
        throw new Error("back listener unavailable");
      }
      return { remove: app_state_remove };
    });
    const native_bridge = { platform: "android", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    await expect(cleanup()).resolves.toBeUndefined();

    expect(add_listener).toHaveBeenCalledTimes(2);
    expect(app_state_remove).toHaveBeenCalledTimes(1);
  });

  it("settles rejected native listener registrations during cleanup", async () => {
    const app_state_remove = vi.fn();
    const add_listener = vi.fn((event_name) => {
      if (event_name === "backButton") {
        return Promise.reject(new Error("back listener rejected"));
      }
      return Promise.resolve({ remove: app_state_remove });
    });
    const native_bridge = { platform: "android", add_listener, exit_app: vi.fn() };

    const cleanup = setup_native_app(native_bridge);
    await expect(cleanup()).resolves.toBeUndefined();

    expect(add_listener).toHaveBeenCalledTimes(2);
    expect(app_state_remove).toHaveBeenCalledTimes(1);
  });

});
