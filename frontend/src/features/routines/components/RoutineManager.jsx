import { Archive, PauseCircle, PlayCircle } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { Button } from "../../../components/primitives/Button.jsx";
import { StatusLabel } from "../../../components/primitives/StatusLabel.jsx";
import { Surface } from "../../../components/primitives/Surface.jsx";
import {
  get_category_templates,
  list_goal_categories,
  update_goal_category_state,
} from "../../catalog/catalog_client.js";
import {
  activate_routine,
  archive_routine,
  get_routine,
  list_routines,
  rest_routine,
  restore_routine,
  start_routine_execution,
  update_routine,
} from "../routine_client.js";
import { RoutineDetailForm } from "./RoutineDetailForm.jsx";
import {
  mark_routine_queries_stale,
  sync_category_query_cache,
  sync_routine_query_cache,
} from "./routine_manager_cache.js";
import manager_styles from "./routine_manager.module.css";

export function RoutineManager({
  client = {
    activate_routine,
    archive_routine,
    get_category_templates,
    get_routine,
    list_goal_categories,
    list_routines,
    rest_routine,
    restore_routine,
    start_routine_execution,
    update_goal_category_state,
    update_routine,
  },
  on_review_required,
}) {
  const query_client = useQueryClient();
  const [selected_routine_id, set_selected_routine_id] = useState(null);
  const categories_query = useQuery({ queryKey: ["goal_categories"], queryFn: client.list_goal_categories });
  const templates_query = useQuery({ queryKey: ["category_templates"], queryFn: client.get_category_templates });
  const routines_query = useQuery({ queryKey: ["routines"], queryFn: client.list_routines });
  const detail_query = useQuery({
    queryKey: ["routine", selected_routine_id],
    queryFn: () => client.get_routine(selected_routine_id),
    enabled: selected_routine_id !== null,
  });
  const routine = detail_query.data ?? null;
  const category_groups = useMemo(() => category_routine_groups(
    categories_query.data ?? [],
    routines_query.data ?? [],
    templates_query.data ?? [],
  ), [categories_query.data, routines_query.data, templates_query.data]);

  const save_mutation = useMutation({
    mutationFn: (payload) => client.update_routine(selected_routine_id, payload),
    onSuccess: (updated_routine) => sync_routine_query_cache(query_client, updated_routine),
    onError: (error, update_values) => {
      if (error?.error_code === "review_required" && routine !== null) {
        on_review_required?.({ routine, update_values });
      }
    },
  });
  const activate_mutation = useMutation({
    mutationFn: () => client.activate_routine(selected_routine_id),
    onSuccess: (updated_routine) => sync_routine_query_cache(query_client, updated_routine),
  });
  const archive_mutation = useMutation({
    mutationFn: () => client.archive_routine(selected_routine_id),
    onSuccess: (updated_routine) => sync_routine_query_cache(query_client, updated_routine),
  });
  const rest_mutation = useMutation({
    mutationFn: () => client.rest_routine(selected_routine_id),
    onSuccess: (updated_routine) => sync_routine_query_cache(query_client, updated_routine),
  });
  const restore_mutation = useMutation({
    mutationFn: () => client.restore_routine(selected_routine_id),
    onSuccess: (updated_routine) => sync_routine_query_cache(query_client, updated_routine),
  });
  const start_mutation = useMutation({
    mutationFn: () => client.start_routine_execution(selected_routine_id),
    onSuccess: () => mark_routine_queries_stale(query_client, selected_routine_id),
  });
  const category_mutation = useMutation({
    mutationFn: ({ category_id, state }) => client.update_goal_category_state(category_id, state),
    onSuccess: (updated_category) => sync_category_query_cache(query_client, updated_category),
  });

  return (
    <Surface class_name={manager_styles.panel} labelled_by="routine-manager-title">
      <p className={manager_styles.kicker}>Promises</p>
      <h2 className={manager_styles.title} id="routine-manager-title">Current promises by category</h2>
      {categories_query.isLoading || templates_query.isLoading ? <StatusLabel>Loading categories.</StatusLabel> : null}
      {categories_query.isError ? <RecoverableError label="Category list could not load." on_retry={() => categories_query.refetch()} /> : null}
      {templates_query.isError ? <RecoverableError label="Category names could not load." on_retry={() => templates_query.refetch()} /> : null}
      {routines_query.isLoading ? <StatusLabel>Loading routines.</StatusLabel> : null}
      {routines_query.isError ? <RecoverableError label="Routine list could not load." on_retry={() => routines_query.refetch()} /> : null}
      {routines_query.data?.length === 0 ? <StatusLabel>No routines yet.</StatusLabel> : null}
      {category_groups.length > 0 ? (
        <div className={manager_styles.category_list}>
          {category_groups.map((category_group) => (
            <CategoryRoutineGroup
              category_group={category_group}
              category_mutation={category_mutation}
              key={category_group.id}
              on_select_routine={set_selected_routine_id}
            />
          ))}
        </div>
      ) : null}
      {category_mutation.isError ? <StatusLabel tone="error">The category change did not save. Try again from the same category.</StatusLabel> : null}
      {detail_query.isError ? <RecoverableError label="Routine detail could not load." on_retry={() => detail_query.refetch()} /> : null}
      {routine !== null ? (
        <RoutineDetailForm
          activate_mutation={activate_mutation}
          archive_mutation={archive_mutation}
          key={routine.id}
          rest_mutation={rest_mutation}
          restore_mutation={restore_mutation}
          routine={routine}
          save_mutation={save_mutation}
          start_mutation={start_mutation}
        />
      ) : null}
    </Surface>
  );
}

function CategoryRoutineGroup({ category_group, category_mutation, on_select_routine }) {
  const title_id = `routine-category-${category_group.id}`;

  return (
    <section aria-labelledby={title_id} className={manager_styles.category_group} role="group">
      <div className={manager_styles.category_header}>
        <div>
          <h3 className={manager_styles.category_title} id={title_id}>{category_group.name}</h3>
          <p className={manager_styles.category_meta}>{category_group.reason} / {category_group.state} / {category_group.routines.length} routines</p>
        </div>
        <CategoryStateActions category_group={category_group} category_mutation={category_mutation} />
      </div>
      {category_group.routines.length > 0 ? (
        <ul className={manager_styles.routine_list}>
          {category_group.routines.map((routine_item) => (
            <li key={routine_item.id}>
              <button className={manager_styles.routine_button} onClick={() => on_select_routine(routine_item.id)} type="button">
                <strong>{routine_item.direction}</strong>
                <span>{routine_item.state} / {routine_item.frequency_per_week} per week</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <StatusLabel>No routines in this category.</StatusLabel>}
    </section>
  );
}

function CategoryStateActions({ category_group, category_mutation }) {
  const is_pending = category_mutation.isPending;

  return (
    <div className={manager_styles.action_row}>
      {category_group.state !== "active" ? <Button disabled={is_pending} on_click={() => category_mutation.mutate({ category_id: category_group.id, state: "active" })} variant="secondary"><PlayCircle aria-hidden="true" weight="bold" /> Activate category</Button> : null}
      {category_group.state === "active" ? <Button disabled={is_pending} on_click={() => category_mutation.mutate({ category_id: category_group.id, state: "resting" })} variant="secondary"><PauseCircle aria-hidden="true" weight="bold" /> Rest category</Button> : null}
      {category_group.state !== "archived" ? <Button disabled={is_pending} on_click={() => category_mutation.mutate({ category_id: category_group.id, state: "archived" })} variant="secondary"><Archive aria-hidden="true" weight="bold" /> Archive category</Button> : null}
    </div>
  );
}

function category_routine_groups(categories, routines, templates) {
  const templates_by_id = new Map(templates.map((template) => [template.id, template]));
  const groups_by_id = new Map(categories.map((category) => {
    const template = category.category_template_id === null ? null : templates_by_id.get(category.category_template_id);
    return [category.id, {
      id: category.id,
      name: category.custom_name ?? template?.name ?? "Unknown category",
      reason: category.custom_reason ?? template?.reason ?? "No category details available",
      state: category.state,
      routines: [],
    }];
  }));

  routines.forEach((routine_item) => {
    if (!groups_by_id.has(routine_item.goal_category_id)) {
      groups_by_id.set(routine_item.goal_category_id, {
        id: routine_item.goal_category_id,
        name: "Unknown category",
        reason: "No category details available",
        state: "active",
        routines: [],
      });
    }
    groups_by_id.get(routine_item.goal_category_id).routines.push(routine_item);
  });

  return [...groups_by_id.values()];
}

function RecoverableError({ label, on_retry }) {
  return (
    <div className={manager_styles.error_row}>
      <StatusLabel tone="error">{label}</StatusLabel>
      <Button on_click={on_retry} variant="secondary">Try again</Button>
    </div>
  );
}
