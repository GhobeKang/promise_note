import { App as capacitor_app } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

let active_cleanup = null;

const create_native_bridge = () => ({
  platform: Capacitor.getPlatform(),
  add_listener: (event_name, listener) => capacitor_app.addListener(event_name, listener),
  exit_app: () => capacitor_app.exitApp(),
});

const noop_cleanup = async () => {};

const settle_listener_error = () => null;

export const setup_native_app = (native_bridge = create_native_bridge(), lifecycle = {}) => {
  if (active_cleanup !== null) {
    return active_cleanup;
  }

  if (native_bridge.platform === "web") {
    return noop_cleanup;
  }

  const listener_removers = [];
  const add_listener = (event_name, listener) => {
    try {
      const listener_result = native_bridge.add_listener(event_name, listener);
      listener_removers.push(Promise.resolve(listener_result).catch(settle_listener_error));
    } catch {
      listener_removers.push(Promise.resolve(null));
    }
  };

  let has_cleaned_up = false;
  active_cleanup = async () => {
    if (has_cleaned_up) {
      return;
    }
    has_cleaned_up = true;

    const listener_handles = await Promise.all(listener_removers);
    const remove_tasks = listener_handles
      .filter((listener_handle) => listener_handle !== null)
      .map((listener_handle) => (
        Promise.resolve()
          .then(() => listener_handle.remove())
          .catch(settle_listener_error)
      ));
    await Promise.all(remove_tasks);
    await Promise.resolve()
      .then(() => lifecycle.remove_all?.())
      .catch(settle_listener_error);
    active_cleanup = null;
  };

  add_listener("appStateChange", lifecycle.on_app_state_change ?? (() => {}));
  if (native_bridge.platform === "android") {
    add_listener("backButton", () => {
      void Promise.resolve()
        .then(() => native_bridge.exit_app())
        .catch(settle_listener_error);
    });
  }

  return active_cleanup;
};
