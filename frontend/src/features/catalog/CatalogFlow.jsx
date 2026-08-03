import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "../../components/primitives/Button.jsx";
import { ChoiceCardGroup } from "../../components/primitives/ChoiceCardGroup.jsx";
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
  custom_name: z.string().trim().min(1, "분류 이름을 입력하세요.").max(120),
  custom_reason: z.string().trim().min(1, "짧은 이유를 입력하세요.").max(500),
});

const personal_action_schema = z.object({
  name: z.string().trim().min(1, "행동 이름을 입력하세요.").max(160),
  minimum_text: z.string().trim().min(1, "가장 작은 실행을 적어 주세요.").max(500),
  normal_text: z.string().trim().min(1, "평소 실행을 적어 주세요.").max(500),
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
        <p className={catalog_styles.kicker}>내 기록에만 저장</p>
        <h2 className={catalog_styles.title} id="action-search-title">작은 행동을 고르세요</h2>
        <p className={catalog_styles.copy}>내가 만든 행동만 여기에서 확인합니다.</p>
        <TextField id="action-search" label="행동 검색" onChange={(event) => set_search_text(event.target.value)} placeholder="걷기나 읽기처럼 입력해 보세요" value={search_text} />
        {actions_query.isLoading ? <StatusLabel>행동을 찾고 있습니다.</StatusLabel> : null}
        {actions_query.isError ? (
          <div className={catalog_styles.recovery}>
            <StatusLabel tone="error">행동을 불러오지 못했습니다. 입력한 검색어는 그대로 남아 있습니다.</StatusLabel>
            <Button disabled={actions_query.isFetching} on_click={() => actions_query.refetch()} variant="secondary">다시 시도</Button>
          </div>
        ) : null}
        {actions.length > 0 ? <ul className={catalog_styles.action_list}>{actions.map((action) => {
          const action_key = `${action.source}-${action.action_id ?? action.id}`;
          const action_description_id = `catalog-action-${action_key}-description`;
          const action_name = action.action_name ?? action.name;
          return (
            <li key={action_key}>
              <button aria-describedby={action_description_id} aria-label={`${action_name} 선택`} className={catalog_styles.action_button} onClick={() => select_action(action)} type="button">
                <strong>{action_name}</strong>
                <span id={action_description_id}>{action.minimum_text}</span>
                {action.normal_text ? <span className={catalog_styles.action_meta}>{action.normal_text}</span> : null}
              </button>
            </li>
          );
        })}</ul> : null}
        {!actions_query.isLoading && !actions_query.isError && actions.length === 0 ? (
          <form className={catalog_styles.form} onSubmit={action_form.handleSubmit(submit_personal_action)}>
            <StatusLabel>가까운 행동이 없습니다. 나만의 행동을 저장할 수 있습니다.</StatusLabel>
            <TextField error_message={action_form.formState.errors.name?.message} id="personal-action-name" label="행동 이름" {...action_form.register("name")} />
            <TextField error_message={action_form.formState.errors.minimum_text?.message} id="personal-action-minimum" label="가장 작은 실행" {...action_form.register("minimum_text")} />
            <TextField error_message={action_form.formState.errors.normal_text?.message} id="personal-action-normal" label="평소 실행" {...action_form.register("normal_text")} />
            {action_mutation.isError ? <StatusLabel tone="error">나만의 행동을 저장하지 못했습니다. 입력한 내용은 그대로 남아 있습니다.</StatusLabel> : null}
            <Button disabled={action_mutation.isPending} is_full_width type="submit">나만의 행동 저장</Button>
          </form>
        ) : null}
      </CatalogFrame>
    );
  }

  const template_options = templates_query.data?.map((template) => ({
    description: template.reason,
    label: template.name,
    value: String(template.id),
  }));

  return (
    <CatalogFrame is_embedded={is_embedded} labelled_by="category-selection-title">
      <p className={catalog_styles.kicker}>내 기록에만 저장</p>
      <h2 className={catalog_styles.title} id="category-selection-title">가까이 둘 약속 분류를 고르세요</h2>
      <p className={catalog_styles.copy}>추천 분류를 고르거나 나만의 분류를 만들 수 있습니다.</p>
      {templates_query.isLoading ? <StatusLabel>추천 분류를 준비하고 있습니다.</StatusLabel> : null}
      {templates_query.isError ? (
        <div className={catalog_styles.recovery}>
          <StatusLabel tone="error">추천 분류를 불러오지 못했습니다.</StatusLabel>
          <Button disabled={templates_query.isFetching} on_click={() => templates_query.refetch()} variant="secondary">다시 시도</Button>
        </div>
      ) : null}
      {template_options ? (
        <ChoiceCardGroup
          disabled={category_mutation.isPending}
          helper_text="지금 마음에 가까운 분류 하나를 선택하세요."
          id="catalog-template-choice"
          legend="추천 분류"
          name="catalog_template"
          on_change={(value) => set_selected_template_id(Number(value))}
          options={template_options}
          selected={selected_template_id === null ? undefined : String(selected_template_id)}
        />
      ) : null}
      {templates_query.data ? <Button disabled={selected_template_id === null || category_mutation.isPending} is_full_width on_click={submit_template}>이 분류로 계속</Button> : null}
      <form className={catalog_styles.form} onSubmit={category_form.handleSubmit(submit_custom)}>
        <h3 className={catalog_styles.subtitle}>나만의 분류 만들기</h3>
        <TextField error_message={category_form.formState.errors.custom_name?.message} id="custom-category-name" label="분류 이름" {...category_form.register("custom_name")} />
        <TextField error_message={category_form.formState.errors.custom_reason?.message} id="custom-category-reason" label="분류를 가까이 두는 이유" {...category_form.register("custom_reason")} />
        {category_mutation.isError ? <StatusLabel tone="error">저장하지 못했습니다. 입력한 내용은 그대로 남아 있습니다.</StatusLabel> : null}
        <Button disabled={category_mutation.isPending} is_full_width type="submit" variant="secondary">이 분류 사용</Button>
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
