-- ============================================================
--  Ma3ak — Supabase schema
--  مطابق لـ remix-ma3ak/src/types.ts + PersistedState (App.tsx)
--  نفّذ الملف كامل مرة واحدة في: Supabase → SQL Editor → New query
--  الملف idempotent: يمكن تشغيله أكثر من مرة بدون أخطاء
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- 0) Helper: updated_at
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- 1) profiles  (userFirstName/LastName/Avatar/ProfileText/lang/theme/guideSeen)
-- ============================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text,
  first_name    varchar(60)  not null default '',
  last_name     varchar(60)  not null default '',
  avatar_url    text,
  profile_text  text         not null default '',
  lang          varchar(2)   not null default 'ar'    check (lang in ('ar','en')),
  theme         varchar(5)   not null default 'light' check (theme in ('light','dark')),
  guide_seen    boolean      not null default false,
  created_at    timestamptz  not null default now(),
  updated_at    timestamptz  not null default now()
);

-- ============================================================
-- 2) notification_settings
-- ============================================================
create table if not exists public.notification_settings (
  user_id               uuid primary key references auth.users(id) on delete cascade,
  global_enabled        boolean     not null default true,
  browser_push_enabled  boolean     not null default false,
  sound_enabled         boolean     not null default true,
  updated_at            timestamptz not null default now()
);

-- ============================================================
-- 3) bedtime_settings
-- ============================================================
create table if not exists public.bedtime_settings (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  enabled             boolean     not null default true,
  start_time          time        not null default '22:30',
  end_time            time        not null default '06:30',
  mute_non_emergency  boolean     not null default false,
  warm_tint_enabled   boolean     not null default true,
  manual_override     varchar(10) not null default 'auto'
                      check (manual_override in ('auto','force_on','force_off')),
  updated_at          timestamptz not null default now()
);

-- ============================================================
-- 4) insights  (AIInsight — سجل واحد لكل مستخدم)
-- ============================================================
create table if not exists public.insights (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  risk_percent        smallint    not null default 22 check (risk_percent between 0 and 100),
  headline_ar         text        not null default '',
  headline_en         text        not null default '',
  recommendation_ar   text        not null default '',
  recommendation_en   text        not null default '',
  updated_at          timestamptz not null default now()
);

-- ============================================================
-- 5) challenges  (COMMUNITY_CHALLENGES — بيانات مرجعية عامة)
-- ============================================================
create table if not exists public.challenges (
  id                    varchar(30) primary key,
  title_ar              varchar(150) not null,
  title_en              varchar(150) not null,
  description_ar        text         not null default '',
  description_en        text         not null default '',
  type                  varchar(10)  not null check (type in ('quit','build')),
  linked_habit_key      varchar(30),
  individual_goal_days  integer      not null default 30 check (individual_goal_days > 0),
  shared_goal_days      integer      not null default 0  check (shared_goal_days >= 0),
  community_base_days   integer      not null default 0  check (community_base_days >= 0),
  is_active             boolean      not null default true,
  created_at            timestamptz  not null default now()
);

create table if not exists public.challenge_participants (
  user_id       uuid        not null references auth.users(id) on delete cascade,
  challenge_id  varchar(30) not null references public.challenges(id) on delete cascade,
  joined_at     timestamptz not null default now(),
  primary key (user_id, challenge_id)
);

-- ============================================================
-- 6) habits
-- ============================================================
create table if not exists public.habits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid         not null references auth.users(id) on delete cascade,
  name_ar         varchar(150) not null,
  name_en         varchar(150) not null,
  type            varchar(10)  not null check (type in ('quit','build')),
  category        varchar(15)  not null
                  check (category in ('health','productivity','mind','social')),
  streak_days     integer      not null default 0 check (streak_days >= 0),
  goal_days       integer      not null default 30 check (goal_days > 0),
  unit_ar         varchar(20)  not null default 'أيام',
  unit_en         varchar(20)  not null default 'days',
  motivation_why  text,
  archived        boolean      not null default false,
  archived_at     timestamptz,
  sort_order      integer      not null default 0,
  created_at      timestamptz  not null default now(),
  updated_at      timestamptz  not null default now()
);

create index if not exists habits_user_idx on public.habits (user_id, sort_order);

-- ============================================================
-- 7) habit_check_ins  (HabitCheckIn — أكثر من تسجيل في اليوم مسموح)
-- ============================================================
create table if not exists public.habit_check_ins (
  id             uuid primary key default gen_random_uuid(),
  habit_id       uuid        not null references public.habits(id) on delete cascade,
  user_id        uuid        not null references auth.users(id) on delete cascade,
  outcome        varchar(10) not null check (outcome in ('succeeded','overcame','relapsed')),
  mood           smallint    not null check (mood between 1 and 10),
  craving        smallint    not null check (craving between 1 and 10),
  note           text,
  logged_time    time,
  check_in_date  date        not null default current_date,
  logged_hour    smallint    check (logged_hour between 0 and 23),
  created_at     timestamptz not null default now()
);

create index if not exists check_ins_habit_date_idx on public.habit_check_ins (habit_id, check_in_date desc);
create index if not exists check_ins_user_date_idx  on public.habit_check_ins (user_id, check_in_date desc);

-- ============================================================
-- 8) habit_proofs  (سجل إثبات واحد لكل عادة)
-- ============================================================
create table if not exists public.habit_proofs (
  id             uuid primary key default gen_random_uuid(),
  habit_id       uuid        not null unique references public.habits(id) on delete cascade,
  user_id        uuid        not null references auth.users(id) on delete cascade,
  status         varchar(10) not null default 'pending'
                 check (status in ('pending','verified','rejected')),
  image_path     text,
  ai_confidence  numeric(4,3) check (ai_confidence between 0 and 1),
  ai_feedback    text,
  detected_items jsonb,
  verified_at    timestamptz,
  updated_at     timestamptz not null default now()
);

-- ============================================================
-- 9) tasks + task_sub_tasks
-- ============================================================
create table if not exists public.tasks (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid         not null references auth.users(id) on delete cascade,
  title_ar          varchar(200) not null,
  title_en          varchar(200) not null,
  duration_minutes  integer      not null default 25 check (duration_minutes > 0),
  scheduled_time    time,
  completed         boolean      not null default false,
  category          varchar(10)  not null check (category in ('health','work','mind')),
  sort_order        integer      not null default 0,
  created_at        timestamptz  not null default now(),
  updated_at        timestamptz  not null default now()
);

create index if not exists tasks_user_idx on public.tasks (user_id, completed, sort_order);

create table if not exists public.task_sub_tasks (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid         not null references public.tasks(id) on delete cascade,
  title       varchar(200) not null,
  completed   boolean      not null default false,
  sort_order  integer      not null default 0
);

create index if not exists sub_tasks_task_idx on public.task_sub_tasks (task_id, sort_order);

-- ============================================================
-- 10) focus_history  (FocusSessionRecord — مجمّع باليوم)
-- ============================================================
create table if not exists public.focus_history (
  user_id       uuid        not null references auth.users(id) on delete cascade,
  session_date  date        not null default current_date,
  minutes       integer     not null default 0 check (minutes >= 0),
  sessions      integer     not null default 0 check (sessions >= 0),
  updated_at    timestamptz not null default now(),
  primary key (user_id, session_date)
);

-- ============================================================
-- 11) reflections  (DailyReflection)
-- ============================================================
create table if not exists public.reflections (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid        not null references auth.users(id) on delete cascade,
  check_in_date    date        not null default current_date,
  content          text        not null,
  bedtime_mood     smallint    not null check (bedtime_mood between 1 and 10),
  sentiment_score  smallint    check (sentiment_score between 0 and 100),
  logged_at        timestamptz not null default now()
);

create index if not exists reflections_user_date_idx on public.reflections (user_id, check_in_date desc);

-- ============================================================
-- 12) habit_reminders  (HabitReminder + snoozedUntil[habitId])
-- ============================================================
create table if not exists public.habit_reminders (
  id              uuid primary key default gen_random_uuid(),
  habit_id        uuid        not null unique references public.habits(id) on delete cascade,
  user_id         uuid        not null references auth.users(id) on delete cascade,
  enabled         boolean     not null default true,
  peak_period     varchar(10) not null default 'evening'
                  check (peak_period in ('morning','afternoon','evening','night')),
  reminder_time   time        not null default '20:00',
  smart_adaptive  boolean     not null default false,
  snoozed_until   timestamptz,
  updated_at      timestamptz not null default now()
);

-- ============================================================
-- 13) notifications  (SmartNotification)
-- ============================================================
create table if not exists public.notifications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid         not null references auth.users(id) on delete cascade,
  habit_id          uuid         references public.habits(id) on delete set null,
  habit_name_ar     varchar(150) not null default '',
  habit_name_en     varchar(150) not null default '',
  habit_type        varchar(10)  not null default 'build' check (habit_type in ('quit','build')),
  peak_period       varchar(10)  not null default 'evening'
                    check (peak_period in ('morning','afternoon','evening','night')),
  scheduled_time    varchar(5)   not null default '20:00',
  title_ar          varchar(200) not null default '',
  title_en          varchar(200) not null default '',
  body_ar           text         not null default '',
  body_en           text         not null default '',
  triggered_at      timestamptz  not null default now(),
  read              boolean      not null default false,
  is_urgent         boolean      not null default false,
  muted_in_bedtime  boolean      not null default false
);

create index if not exists notifications_user_idx on public.notifications (user_id, read, triggered_at desc);

-- ============================================================
-- 14) notification_triggers  (triggeredKeys — آخر 50 لكل مستخدم)
-- ============================================================
create table if not exists public.notification_triggers (
  user_id       uuid        not null references auth.users(id) on delete cascade,
  trigger_key   text        not null,
  triggered_at  timestamptz not null default now(),
  primary key (user_id, trigger_key)
);

create index if not exists triggers_user_time_idx on public.notification_triggers (user_id, triggered_at desc);

-- ============================================================
-- 15) messages  (ChatMessage — شات مسطّح بدون conversations)
-- ============================================================
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users(id) on delete cascade,
  role        varchar(10) not null check (role in ('assistant','user')),
  content     text        not null,
  created_at  timestamptz not null default now()
);

create index if not exists messages_user_time_idx on public.messages (user_id, created_at);

-- ============================================================
-- 16) updated_at triggers
-- ============================================================
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_notif_settings_updated on public.notification_settings;
create trigger trg_notif_settings_updated before update on public.notification_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_bedtime_updated on public.bedtime_settings;
create trigger trg_bedtime_updated before update on public.bedtime_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_insights_updated on public.insights;
create trigger trg_insights_updated before update on public.insights
  for each row execute function public.set_updated_at();

drop trigger if exists trg_habits_updated on public.habits;
create trigger trg_habits_updated before update on public.habits
  for each row execute function public.set_updated_at();

drop trigger if exists trg_proofs_updated on public.habit_proofs;
create trigger trg_proofs_updated before update on public.habit_proofs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated on public.tasks;
create trigger trg_tasks_updated before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists trg_focus_updated on public.focus_history;
create trigger trg_focus_updated before update on public.focus_history
  for each row execute function public.set_updated_at();

drop trigger if exists trg_reminders_updated on public.habit_reminders;
create trigger trg_reminders_updated before update on public.habit_reminders
  for each row execute function public.set_updated_at();

-- ============================================================
-- 17) أول تسجيل: إنشاء profiles + الإعدادات + insight تلقائياً
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_full  text := coalesce(new.raw_user_meta_data->>'full_name',
                              new.raw_user_meta_data->>'name', '');
  meta_first text := coalesce(new.raw_user_meta_data->>'first_name',
                              split_part(meta_full, ' ', 1));
  meta_last  text := coalesce(new.raw_user_meta_data->>'last_name',
                              trim(substr(meta_full, length(split_part(meta_full, ' ', 1)) + 1)));
begin
  insert into public.profiles (id, email, first_name, last_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(meta_first, ''),
    coalesce(meta_last, ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;

  insert into public.notification_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.bedtime_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.insights (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 18) RLS — كل مستخدم يشوف بياناته فقط
-- ============================================================
alter table public.profiles               enable row level security;
alter table public.notification_settings  enable row level security;
alter table public.bedtime_settings       enable row level security;
alter table public.insights               enable row level security;
alter table public.challenges             enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.habits                 enable row level security;
alter table public.habit_check_ins        enable row level security;
alter table public.habit_proofs           enable row level security;
alter table public.tasks                  enable row level security;
alter table public.task_sub_tasks         enable row level security;
alter table public.focus_history          enable row level security;
alter table public.reflections            enable row level security;
alter table public.habit_reminders        enable row level security;
alter table public.notifications          enable row level security;
alter table public.notification_triggers  enable row level security;
alter table public.messages               enable row level security;

-- profiles
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- جداول فيها user_id
drop policy if exists notification_settings_own on public.notification_settings;
create policy notification_settings_own on public.notification_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists bedtime_settings_own on public.bedtime_settings;
create policy bedtime_settings_own on public.bedtime_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists insights_own on public.insights;
create policy insights_own on public.insights
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists challenge_participants_own on public.challenge_participants;
create policy challenge_participants_own on public.challenge_participants
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists habits_own on public.habits;
create policy habits_own on public.habits
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists check_ins_own on public.habit_check_ins;
create policy check_ins_own on public.habit_check_ins
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists proofs_own on public.habit_proofs;
create policy proofs_own on public.habit_proofs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists tasks_own on public.tasks;
create policy tasks_own on public.tasks
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists focus_history_own on public.focus_history;
create policy focus_history_own on public.focus_history
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists reflections_own on public.reflections;
create policy reflections_own on public.reflections
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists habit_reminders_own on public.habit_reminders;
create policy habit_reminders_own on public.habit_reminders
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists notification_triggers_own on public.notification_triggers;
create policy notification_triggers_own on public.notification_triggers
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists messages_own on public.messages;
create policy messages_own on public.messages
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- task_sub_tasks: الملكية عبر tasks
drop policy if exists sub_tasks_own on public.task_sub_tasks;
create policy sub_tasks_own on public.task_sub_tasks
  for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()));

-- challenges: مرجعية — قراءة للجميع، كتابة للـ service_role فقط
drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges
  for select to authenticated using (true);

-- ============================================================
-- 19) Storage bucket «proofs» + سياسات الملفات
-- ============================================================
insert into storage.buckets (id, name, public)
values ('proofs', 'proofs', false)
on conflict (id) do nothing;

drop policy if exists proofs_files_select on storage.objects;
create policy proofs_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists proofs_files_insert on storage.objects;
create policy proofs_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists proofs_files_update on storage.objects;
create policy proofs_files_update on storage.objects
  for update to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists proofs_files_delete on storage.objects;
create policy proofs_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- 20) عرض مجمّع للتحديات (participantsCount المحسوب)
-- ============================================================
create or replace view public.challenge_overview
with (security_invoker = true) as
select
  c.*,
  (c.community_base_days + coalesce(p.cnt, 0))::int as participants_count
from public.challenges c
left join (
  select challenge_id, count(*)::int as cnt
  from public.challenge_participants
  group by challenge_id
) p on p.challenge_id = c.id;

-- ============================================================
-- 21) Seed: COMMUNITY_CHALLENGES
-- ============================================================
insert into public.challenges
  (id, title_ar, title_en, description_ar, description_en, type,
   linked_habit_key, individual_goal_days, shared_goal_days, community_base_days, is_active)
values
  ('ch-smoke-free',
   'تحدي 30 يوم بدون تدخين', '30-Day Smoke-Free Circle',
   'مجموعة دعم متبادلة لتجاوز رغبات المساء والوصول معاً إلى 1,200 يوم نظيف.',
   'Peer accountability circle overcoming evening cravings toward 1,200 collective smoke-free days.',
   'quit', 'smoking', 30, 1200, 942, true),
  ('ch-morning-move',
   'تحدي 21 يوم للنشاط البدني', '21-Day Movement Momentum',
   'التزام يومي بـ 20 دقيقة حركة لبناء روتين صباحي نشيط لهدف جماعي 900 يوم.',
   'Daily 20-minute movement commitment building toward 900 shared active days.',
   'build', 'exercise', 21, 900, 718, true),
  ('ch-no-sugar',
   'أسبوعان بدون سكر مضاف', '14-Day Clean Energy Reset',
   'تقليل السكر المضاف لتحسين التركيز والمزاج نحو هدف مشترك 500 يوم.',
   'Cut added sugar to stabilize daily energy and mood toward a 500-day group milestone.',
   'quit', 'sugar', 14, 500, 365, true),
  ('ch-evening-read',
   'نادي القراءة المسائية الهادئة', 'Quiet Evening Reading Club',
   'استبدال تصفح الشاشات قبل النوم بـ 15 دقيقة قراءة نحو 650 ليلة هادئة.',
   'Swap late-night scrolling for 15 minutes of reading toward 650 calm nights together.',
   'build', 'reading', 30, 650, 484, true)
on conflict (id) do nothing;

-- ============================================================
-- 22) تحقق سريع
-- ============================================================
select table_name, (select count(*) from information_schema.columns c
                    where c.table_schema = 'public' and c.table_name = t.table_name) as columns
from information_schema.tables t
where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
order by table_name;
