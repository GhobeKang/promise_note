begin;

insert into app_private.category_templates (slug, sort_order, name, reason)
values
  ('body-health', 1, '몸과 건강', '몸과 에너지를 돌보는 약속'),
  ('learning-growth', 2, '배움과 성장', '작은 연습으로 이해를 넓히는 약속'),
  ('life-environment', 3, '생활과 환경', '주변 생활을 더 쉽게 만드는 약속'),
  ('mind-recovery', 4, '마음과 회복', '차분함과 회복을 위한 공간을 만드는 약속'),
  ('relationships-connection', 5, '관계와 연결', '소중한 관계를 따뜻하게 이어가는 약속')
on conflict (slug) do update
set
  sort_order = excluded.sort_order,
  name = excluded.name,
  reason = excluded.reason;

insert into app_private.action_templates (
  category_template_id,
  slug,
  sort_order,
  name,
  minimum_text,
  normal_text,
  unit,
  minimum_amount,
  normal_amount,
  target_seconds,
  modality,
  frequency_per_week,
  primary_opportunity_type,
  primary_opportunity_label
)
select
  category_template.id,
  action_template.slug,
  action_template.sort_order,
  action_template.name,
  action_template.minimum_text,
  action_template.normal_text,
  action_template.unit,
  action_template.minimum_amount,
  action_template.normal_amount,
  action_template.target_seconds,
  action_template.modality,
  action_template.frequency_per_week,
  action_template.primary_opportunity_type,
  action_template.primary_opportunity_label
from (
  values
    ('body-health', 'walking', 1, '걷기', '2분 걷기', '10분 걷기', null::text, null::numeric, null::numeric, 600, 'timer', 3, 'after_action', '저녁 식사를 마친 후'),
    ('body-health', 'stretching', 2, '스트레칭', '1분 스트레칭', '5분 스트레칭', null::text, null::numeric, null::numeric, 300, 'timer', 3, 'after_action', '잠자리에 들기 전'),
    ('body-health', 'strength-training', 3, '근력 운동', '3회', '10회', '회', 3, 10, null::integer, 'number', 2, 'after_action', '운동복으로 갈아입은 후'),
    ('body-health', 'drinking-water', 4, '물 마시기', '30ml', '250ml', 'ml', 30, 250, null::integer, 'number', 7, 'after_action', '아침에 일어난 후'),
    ('body-health', 'sleep-preparation', 5, '수면 준비', '화면 끄기', '씻고 조명 낮추기', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 7, 'after_action', '잠자리에 들기 30분 전'),
    ('learning-growth', 'reading', 1, '독서', '1쪽 읽기', '5쪽 읽기', '쪽', 1, 5, null::integer, 'number', 3, 'after_action', '저녁 양치를 마친 후'),
    ('learning-growth', 'language-learning', 2, '외국어 학습', '1분 학습', '10분 학습', null::text, null::numeric, null::numeric, 600, 'timer', 3, 'context', '이동 중 10분 여유가 생겼을 때'),
    ('learning-growth', 'problem-solving', 3, '문제 풀이', '1문제 풀기', '3문제 풀기', '문제', 1, 3, null::integer, 'number', 3, 'after_action', '저녁 식사를 마친 후'),
    ('learning-growth', 'listening-to-a-lecture', 4, '강의 듣기', '2분 듣기', '15분 듣기', null::text, null::numeric, null::numeric, 900, 'timer', 2, 'context', '이어폰을 사용할 수 있는 이동 시간'),
    ('learning-growth', 'review', 5, '복습', '1분 복습', '10분 복습', null::text, null::numeric, null::numeric, 600, 'timer', 3, 'after_action', '수업이나 업무를 마친 후'),
    ('life-environment', 'desk-tidy', 1, '책상 정리', '물건 1개 정리', '물건 5개 정리', '개', 1, 5, null::integer, 'number', 5, 'after_action', '하루 일을 마친 후'),
    ('life-environment', 'washing-dishes', 2, '설거지', '컵 1개 씻기', '남은 설거지', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 7, 'after_action', '식사를 마친 후'),
    ('life-environment', 'airing-out', 3, '환기', '1분 환기', '10분 환기', null::text, null::numeric, null::numeric, 600, 'timer', 7, 'after_action', '아침에 일어난 후'),
    ('life-environment', 'expense-recording', 4, '지출 기록', '1건 기록', '그날 전체 기록', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 7, 'after_action', '결제를 마친 후'),
    ('life-environment', 'next-day-preparation', 5, '다음 날 준비', '물건 1개 준비', '가방과 옷 준비', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 5, 'after_action', '잠자리에 들기 전'),
    ('mind-recovery', 'meditation', 1, '명상', '1분 명상', '3분 명상', null::text, null::numeric, null::numeric, 180, 'timer', 3, 'after_action', '자리에 앉은 후'),
    ('mind-recovery', 'emotion-recording', 2, '감정 기록', '단어 1개', '문장 1개', null::text, null::numeric, null::numeric, null::integer, 'one_line', 3, 'context', '감정이 복잡하다고 느낄 때'),
    ('mind-recovery', 'gratitude-recording', 3, '감사 기록', '1가지', '3가지', null::text, null::numeric, null::numeric, null::integer, 'one_line', 3, 'after_action', '잠자리에 들기 전'),
    ('mind-recovery', 'breathing', 4, '호흡', '3회', '10회', '회', 3, 10, null::integer, 'number', 3, 'context', '긴장이 올라온다고 느낄 때'),
    ('mind-recovery', 'screen-break', 5, '화면에서 떨어지기', '1분 떨어지기', '10분 떨어지기', null::text, null::numeric, null::numeric, 600, 'timer', 5, 'context', '화면을 오래 보고 있다고 느낄 때'),
    ('relationships-connection', 'check-in-with-family', 1, '가족에게 안부 묻기', '메시지 1개', '짧은 통화', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 2, 'after_action', '저녁 식사를 마친 후'),
    ('relationships-connection', 'contact-a-friend', 2, '친구에게 연락하기', '안부 1개', '대화', null::text, null::numeric, null::numeric, null::integer, 'simple_confirm', 1, 'context', '친구가 떠올랐을 때'),
    ('relationships-connection', 'express-gratitude', 3, '감사 표현하기', '감사한 마디', '이유 한 문장', null::text, null::numeric, null::numeric, null::integer, 'one_line', 2, 'after_action', '도움을 받은 후')
) as action_template(
  category_slug,
  slug,
  sort_order,
  name,
  minimum_text,
  normal_text,
  unit,
  minimum_amount,
  normal_amount,
  target_seconds,
  modality,
  frequency_per_week,
  primary_opportunity_type,
  primary_opportunity_label
)
join app_private.category_templates as category_template
  on category_template.slug = action_template.category_slug
on conflict (category_template_id, slug) do update
set
  sort_order = excluded.sort_order,
  name = excluded.name,
  minimum_text = excluded.minimum_text,
  normal_text = excluded.normal_text,
  unit = excluded.unit,
  minimum_amount = excluded.minimum_amount,
  normal_amount = excluded.normal_amount,
  target_seconds = excluded.target_seconds,
  modality = excluded.modality,
  frequency_per_week = excluded.frequency_per_week,
  primary_opportunity_type = excluded.primary_opportunity_type,
  primary_opportunity_label = excluded.primary_opportunity_label;

commit;
