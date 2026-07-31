const routine_list_query_key = ["routines"];

function routine_detail_query_key(routine_id) {
  return ["routine", routine_id];
}

export function mark_routine_queries_stale(query_client, routine_id) {
  query_client.invalidateQueries({ queryKey: routine_list_query_key, refetchType: "none" });

  if (routine_id !== null) {
    query_client.invalidateQueries({ queryKey: routine_detail_query_key(routine_id), refetchType: "none" });
  }
}

export function sync_routine_query_cache(query_client, updated_routine) {
  query_client.setQueryData(routine_detail_query_key(updated_routine.id), updated_routine);
  query_client.setQueryData(routine_list_query_key, (current_routines = []) => current_routines.map((routine) => (
    routine.id === updated_routine.id ? updated_routine : routine
  )));
  mark_routine_queries_stale(query_client, updated_routine.id);
}

export function sync_category_query_cache(query_client, updated_category) {
  query_client.setQueryData(["goal_categories"], (current_categories = []) => {
    if (current_categories.some((category) => category.id === updated_category.id)) {
      return current_categories.map((category) => (category.id === updated_category.id ? updated_category : category));
    }
    return [...current_categories, updated_category];
  });
}
