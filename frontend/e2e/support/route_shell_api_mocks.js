const profile_response = {
  timezone: "Asia/Seoul",
  user_id: "00000000-0000-4000-8000-000000000001",
};

const category_templates = [
  { id: 1, name: "Health", reason: "Small body promises" },
  { id: 2, name: "Study", reason: "Quiet study reasons" },
];

const goal_categories = [
  {
    category_template_id: 1,
    custom_name: null,
    custom_reason: null,
    id: "11111111-1111-4111-8111-111111111111",
    state: "active",
  },
];

const routine = {
  direction: "Read one page",
  frequency_per_week: 3,
  goal_category_id: goal_categories[0].id,
  id: "22222222-2222-4222-8222-222222222222",
  minimum_text: "Open the book",
  normal_text: "Read two pages",
  recent_records: [
    {
      context: "Desk after breakfast",
      id: "33333333-3333-4333-8333-333333333333",
      minimum_completed_at: "2026-08-02T08:01:00Z",
      outcome: "completed",
      started_at: "2026-08-02T08:00:00Z",
    },
  ],
  state: "active",
};

const catalog_actions = [
  {
    action_id: 101,
    frequency_per_week: 3,
    minimum_text: "Take one sip",
    modality: "simple_confirm",
    name: "Drink water",
    normal_text: "Drink one glass",
    source: "template",
  },
];

async function json_response(route, payload, status = 200) {
  await route.fulfill({
    body: JSON.stringify(payload),
    contentType: "application/json",
    status,
  });
}

export async function setup_api_mocks(page, state = {}) {
  const {
    profile = "ready",
    routines = "populated",
  } = state;

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();

    if (pathname === "/api/v1/profile" && method === "GET") {
      if (profile === "loading") {
        await new Promise((resolve) => {
          setTimeout(resolve, 450);
        });
      }
      if (profile === "error") {
        await json_response(route, { error: { code: "profile_error" } }, 500);
        return;
      }
      await json_response(route, profile_response);
      return;
    }

    if (pathname === "/api/v1/category-templates" && method === "GET") {
      await json_response(route, category_templates);
      return;
    }

    if (pathname === "/api/v1/goal-categories" && method === "GET") {
      await json_response(route, goal_categories);
      return;
    }

    if (pathname === "/api/v1/goal-categories" && method === "POST") {
      const payload = await request.postDataJSON();
      await json_response(route, {
        category_template_id: payload.category_template_id ?? null,
        custom_name: payload.custom_name ?? null,
        custom_reason: payload.custom_reason ?? null,
        id: goal_categories[0].id,
        state: "active",
      }, 201);
      return;
    }

    if (pathname.startsWith("/api/v1/goal-categories/") && method === "PATCH") {
      const payload = await request.postDataJSON();
      await json_response(route, { ...goal_categories[0], state: payload.state });
      return;
    }

    if (pathname === "/api/v1/actions" && method === "GET") {
      await json_response(route, catalog_actions);
      return;
    }

    if (pathname === "/api/v1/personal-actions" && method === "POST") {
      const payload = await request.postDataJSON();
      await json_response(route, {
        action_id: "44444444-4444-4444-8444-444444444444",
        minimum_text: payload.minimum_text,
        modality: payload.modality,
        name: payload.name,
        normal_text: payload.normal_text,
        source: "personal",
      }, 201);
      return;
    }

    if (pathname === "/api/v1/routines" && method === "GET") {
      if (routines === "error") {
        await json_response(route, { error: { code: "routine_error" } }, 500);
        return;
      }
      await json_response(route, routines === "empty" ? [] : [routine]);
      return;
    }

    if (pathname === "/api/v1/routines" && method === "POST") {
      const payload = await request.postDataJSON();
      await json_response(route, {
        ...routine,
        ...payload,
        id: "55555555-5555-4555-8555-555555555555",
        recent_records: [],
        state: "active",
      }, 201);
      return;
    }

    if (pathname === `/api/v1/routines/${routine.id}` && method === "GET") {
      await json_response(route, routine);
      return;
    }

    if (pathname === `/api/v1/routines/${routine.id}` && method === "PATCH") {
      const payload = await request.postDataJSON();
      await json_response(route, { ...routine, ...payload });
      return;
    }

    if (pathname.startsWith(`/api/v1/routines/${routine.id}/`) && method === "POST") {
      await json_response(route, routine);
      return;
    }

    await json_response(route, { error: { code: "unhandled_e2e_route", pathname } }, 404);
  });
}
