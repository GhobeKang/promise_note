import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "../../components/primitives/Button.jsx";
import { StatusLabel } from "../../components/primitives/StatusLabel.jsx";
import { Surface } from "../../components/primitives/Surface.jsx";
import { TextField } from "../../components/primitives/TextField.jsx";
import { query_client } from "../../lib/query_client.js";
import {
  create_goal_category,
  create_personal_action,
  get_category_templates,
  search_catalog_actions,
} from "./catalog_client.js";
import catalog_styles from "./catalog_flow.module.css";

const custom_category_schema = z.object({
  custom_name: z.string().trim().min(1, "Name your category.").max(120),
  custom_reason: z.string().trim().min(1, "Add a short reason.").max(500),
});

const personal_action_schema = z.object({
  name: z.string().trim().min(1, "Name the action.").max(160),
  minimum_text: z.string().trim().min(1, "Add the smallest version.").max(500),
  normal_text: z.string().trim().min(1, "Add the usual version.").max(500),
});

function form_error(result, set_error) {
  const issue = result.error.issues[0];
  set_error(issue.path[0] ?? "root", { message: issue.message });
}

export function CatalogFlow({
  client = { get_category_templates, search_catalog_actions, create_goal_category, create_personal_action },
  is_embedded = false,
  on_action_selected,
}) {
  const [selected_template_id, set_selected_template_id] = useState(null);
  const [category, set_category] = useState(null);
  const [search_text, set_search_text] = useState("");
  const category_form = useForm({ defaultValues: { custom_name: "", custom_reason: "" } });
  const action_form = useForm({ defaultValues: { name: "", minimum_text: "", normal_text: "" } });
  const templates_query = useQuery({ queryKey: ["category_templates"], queryFn: client.get_category_templates });
  const actions_query = useQuery({
    queryKey: ["catalog_actions", category?.id, search_text],
    queryFn: () => client.search_catalog_actions(category.id, search_text),
    enabled: category !== null,
  });
  const category_mutation = useMutation({
    mutationFn: client.create_goal_category,
    onSuccess: (created_category, requested_category) => {
      const selected_template = templates_query.data?.find((template) => template.id === requested_category.category_template_id);
      set_category({
        ...created_category,
        name: selected_template?.name ?? requested_category.custom_name ?? "",
        reason: selected_template?.reason ?? requested_category.custom_reason ?? "",
      });
      query_client.invalidateQueries({ queryKey: ["category_templates"] });
    },
  });
  const action_mutation = useMutation({
    mutationFn: client.create_personal_action,
    onSuccess: (created_action) => {
      action_form.reset();
      query_client.invalidateQueries({ queryKey: ["catalog_actions", category?.id] });
      if (created_action) {
        select_action({ ...created_action, source: "personal" });
      }
    },
  });

  function submit_template() {
    if (selected_template_id === null) {
      return;
    }
    category_mutation.mutate({ category_template_id: selected_template_id });
  }

  function submit_custom(values) {
    const result = custom_category_schema.safeParse(values);
    if (!result.success) {
      form_error(result, category_form.setError);
      return;
    }
    category_mutation.mutate(result.data);
  }

  function submit_personal_action(values) {
    const result = personal_action_schema.safeParse(values);
    if (!result.success) {
      form_error(result, action_form.setError);
      return;
    }
    action_mutation.mutate({
      category_id: category.id,
      ...result.data,
      modality: "simple_confirm",
    });
  }

  function select_action(action) {
    on_action_selected?.({
      goal_category_id: category.id,
      action_source: action.source,
      action_id: String(action.action_id ?? action.id),
      action_name: action.action_name ?? action.name,
      goal_category_name: category.name,
      goal_category_reason: category.reason,
      minimum_text: action.minimum_text,
      normal_text: action.normal_text,
      modality: action.modality,
    });
  }

  if (category !== null) {
    const actions = actions_query.data ?? [];
    return (
      <CatalogFrame is_embedded={is_embedded} labelled_by="action-search-title">
        <p className={catalog_styles.kicker}>Private to your archive</p>
        <h2 className={catalog_styles.title} id="action-search-title">Choose a small action</h2>
        <p className={catalog_styles.copy}>Only your own choices appear here.</p>
        <TextField id="action-search" label="Search actions" onChange={(event) => set_search_text(event.target.value)} placeholder="Try walking or reading" value={search_text} />
        {actions_query.isLoading ? <StatusLabel>Looking through your actions...</StatusLabel> : null}
        {actions_query.isError ? <StatusLabel tone="error">We could not load actions. Your words are still here; try again.</StatusLabel> : null}
        {actions.length > 0 ? <ul className={catalog_styles.action_list}>{actions.map((action) => {
          const action_key = `${action.source}-${action.action_id ?? action.id}`;
          const action_description_id = `catalog-action-${action_key}-description`;
          return (
            <li key={action_key}>
              <button aria-describedby={action_description_id} className={catalog_styles.action_button} onClick={() => select_action(action)} type="button">
                <strong>Use {action.action_name ?? action.name}</strong>
                <span id={action_description_id}>{action.minimum_text}</span>
              </button>
            </li>
          );
        })}</ul> : null}
        {!actions_query.isLoading && !actions_query.isError && actions.length === 0 ? (
          <form className={catalog_styles.form} onSubmit={action_form.handleSubmit(submit_personal_action)}>
            <StatusLabel>No close match. You can keep a private action instead.</StatusLabel>
            <TextField error_message={action_form.formState.errors.name?.message} id="personal-action-name" label="Action" {...action_form.register("name")} />
            <TextField error_message={action_form.formState.errors.minimum_text?.message} id="personal-action-minimum" label="Smallest version" {...action_form.register("minimum_text")} />
            <TextField error_message={action_form.formState.errors.normal_text?.message} id="personal-action-normal" label="Usual version" {...action_form.register("normal_text")} />
            {action_mutation.isError ? <StatusLabel tone="error">That private action could not be saved. Try again without changing your words.</StatusLabel> : null}
            <Button disabled={action_mutation.isPending} is_full_width type="submit">Save private action</Button>
          </form>
        ) : null}
      </CatalogFrame>
    );
  }

  return (
    <CatalogFrame is_embedded={is_embedded} labelled_by="category-selection-title">
      <p className={catalog_styles.kicker}>Begin with one area</p>
      <h2 className={catalog_styles.title} id="category-selection-title">What would you like to keep close?</h2>
      <p className={catalog_styles.copy}>Choose a suggested area or name one privately.</p>
      {templates_query.isLoading ? <StatusLabel>Preparing your archive...</StatusLabel> : null}
      {templates_query.isError ? <><StatusLabel tone="error">The suggested areas are unavailable right now.</StatusLabel><Button on_click={() => templates_query.refetch()} variant="secondary">Try again</Button></> : null}
      {templates_query.data ? <div className={catalog_styles.template_list}>{templates_query.data.map((template) => <button aria-pressed={selected_template_id === template.id} className={catalog_styles.template_button} key={template.id} onClick={() => set_selected_template_id(template.id)} type="button"><strong>{template.name}</strong><span>{template.reason}</span></button>)}</div> : null}
      {templates_query.data ? <Button disabled={selected_template_id === null || category_mutation.isPending} is_full_width on_click={submit_template}>Continue with this area</Button> : null}
      <form className={catalog_styles.form} onSubmit={category_form.handleSubmit(submit_custom)}>
        <h3 className={catalog_styles.subtitle}>Or make a private area</h3>
        <TextField error_message={category_form.formState.errors.custom_name?.message} id="custom-category-name" label="Area name" {...category_form.register("custom_name")} />
        <TextField error_message={category_form.formState.errors.custom_reason?.message} id="custom-category-reason" label="Why it matters" {...category_form.register("custom_reason")} />
        {category_mutation.isError ? <StatusLabel tone="error">This could not be saved. Try again; your words stay in place.</StatusLabel> : null}
        <Button is_full_width type="submit" variant="secondary">Use this private area</Button>
      </form>
    </CatalogFrame>
  );
}

function CatalogFrame({ children, is_embedded, labelled_by }) {
  if (is_embedded) {
    return <section aria-labelledby={labelled_by} className={catalog_styles.panel}>{children}</section>;
  }

  return <Surface class_name={catalog_styles.panel} labelled_by={labelled_by}>{children}</Surface>;
}
