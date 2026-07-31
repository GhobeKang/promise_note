import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";

import { is_valid_builder_action_id } from "../routine_builder_schema.js";

export const routine_builder_draft_key = "routine_builder_draft_v1";
const native_preferences_marker = "__capacitor_preferences__";
const stale_routine_builder_draft_keys = ["routine_builder_draft_v0"];

function is_object(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalize_selected_action(value) {
  if (!is_object(value)) {
    return null;
  }

  const action_source = value.action_source ?? value.source;
  if (
    typeof value.goal_category_id !== "string"
    || !["template", "personal"].includes(action_source)
    || (typeof value.action_id !== "string" && typeof value.action_id !== "number")
    || !is_valid_builder_action_id(action_source, value.action_id)
    || typeof value.action_name !== "string"
  ) {
    return null;
  }

  return {
    ...value,
    action_source,
  };
}

function normalize_values(values) {
  if (!is_object(values)) {
    return null;
  }
  if (values.selected_action === undefined || values.selected_action === null) {
    return values;
  }
  const selected_action = normalize_selected_action(values.selected_action);
  if (selected_action === null) {
    return null;
  }
  return { ...values, selected_action };
}

function clear_stale_routine_builder_drafts(storage) {
  stale_routine_builder_draft_keys.forEach((storage_key) => storage.removeItem(storage_key));
}

function native_preferences() {
  const preferences = Capacitor.Plugins.Preferences;
  if (
    !Capacitor.isNativePlatform?.()
    || !Capacitor.isPluginAvailable?.("Preferences")
    || typeof preferences?.get !== "function"
    || typeof preferences?.set !== "function"
    || typeof preferences?.remove !== "function"
  ) {
    return null;
  }
  return preferences;
}

function values_from_raw_draft(raw_draft) {
  if (raw_draft === null) {
    return null;
  }

  try {
    const parsed_draft = JSON.parse(raw_draft);
    if (is_object(parsed_draft) && parsed_draft.version === 1) {
      const normalized_values = normalize_values(parsed_draft.values);
      if (normalized_values !== null) {
        return normalized_values;
      }
    }
  } catch {
    return null;
  }

  return null;
}

async function clear_stale_native_drafts(preferences) {
  await Promise.all(stale_routine_builder_draft_keys.map((storage_key) => preferences.remove({ key: storage_key })));
}

async function read_routine_builder_draft(storage = window.localStorage) {
  const preferences = native_preferences();
  clear_stale_routine_builder_drafts(storage);
  if (preferences !== null) {
    await clear_stale_native_drafts(preferences);
    const native_draft = await preferences.get({ key: routine_builder_draft_key });
    const native_values = values_from_raw_draft(native_draft.value);
    if (native_values !== null) {
      storage.setItem(routine_builder_draft_key, native_preferences_marker);
      return native_values;
    }
    if (native_draft.value !== null || storage.getItem(routine_builder_draft_key) === native_preferences_marker) {
      await preferences.remove({ key: routine_builder_draft_key });
      storage.removeItem(routine_builder_draft_key);
      return null;
    }
  }

  const raw_draft = storage.getItem(routine_builder_draft_key);
  const local_values = values_from_raw_draft(raw_draft);
  if (local_values !== null) {
    return local_values;
  }
  storage.removeItem(routine_builder_draft_key);
  return null;
}

function clearRoutineBuilderDraft(storage = window.localStorage) {
  const preferences = native_preferences();
  clear_stale_routine_builder_drafts(storage);
  storage.removeItem(routine_builder_draft_key);
  if (preferences !== null) {
    void clear_stale_native_drafts(preferences);
    void preferences.remove({ key: routine_builder_draft_key });
  }
}

function persistRoutineBuilderDraft(serialized_draft, storage = window.localStorage) {
  const preferences = native_preferences();
  if (preferences !== null) {
    storage.setItem(routine_builder_draft_key, native_preferences_marker);
    void preferences.set({ key: routine_builder_draft_key, value: serialized_draft });
    return;
  }
  storage.setItem(routine_builder_draft_key, serialized_draft);
}

export function useRoutineBuilderDraft() {
  const [restored_values, set_restored_values] = useState(null);
  const [is_restoring, set_is_restoring] = useState(true);

  useEffect(() => {
    let is_active = true;

    async function restore_draft() {
      if (!is_active) {
        return;
      }
      const draft_values = await read_routine_builder_draft();
      if (is_active) {
        set_restored_values(draft_values);
        set_is_restoring(false);
      }
    }

    void restore_draft();
    return () => {
      is_active = false;
    };
  }, []);

  return {
    clear_draft: clearRoutineBuilderDraft,
    is_restoring,
    persist_draft: persistRoutineBuilderDraft,
    restored_values,
  };
}
