-- Flaro: выполните этот файл целиком в Supabase → SQL Editor.
-- Затем в Authentication → Providers оставьте Email включённым.
-- Галочку создателя выдаёт только правка строки в таблице profiles:
--   is_verified = true, badge_text = 'Создатель' (или любой другой текст плашки).

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null,
  phone text,
  bio text not null default '',
  avatar_url text,
  banner_url text,
  is_verified boolean not null default false,
  badge_text text,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 50),
  constraint profiles_bio_len check (char_length(bio) <= 160)
);

-- Для уже существующих баз: поле приватности профиля (закрытый аккаунт).
alter table public.profiles add column if not exists is_private boolean not null default false;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null default '',
  media_url text,
  media_type text,
  is_pinned boolean not null default false,
  views integer not null default 0,
  created_at timestamptz not null default now(),
  constraint posts_media_type check (media_type is null or media_type in ('image', 'video')),
  constraint posts_has_body check (char_length(btrim(content)) > 0 or media_url is not null),
  constraint posts_content_len check (char_length(content) <= 280)
);

-- Для уже существующих баз: добавляем поле закреплённого поста и счётчик просмотров.
alter table public.posts add column if not exists is_pinned boolean not null default false;
alter table public.posts add column if not exists views integer not null default 0;

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  constraint comments_content_len check (char_length(btrim(content)) between 1 and 280)
);

create table if not exists public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self check (follower_id <> following_id)
);

create table if not exists public.reposts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint messages_no_self check (sender_id <> receiver_id),
  constraint messages_content_len check (char_length(btrim(content)) between 1 and 2000)
);

-- Общий онлайн-холст «Пиксель-Батл»: одна строка = один закрашенный пиксель.
create table if not exists public.pixel_canvas (
  x integer not null,
  y integer not null,
  color text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (x, y),
  constraint pixel_canvas_bounds check (x between 0 and 63 and y between 0 and 63),
  constraint pixel_canvas_color check (color ~ '^#[0-9A-Fa-f]{6}$')
);

create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_user_id_idx on public.posts (user_id, created_at desc);
create index if not exists posts_pinned_idx on public.posts (user_id, is_pinned desc);
create index if not exists comments_post_id_idx on public.comments (post_id, created_at);
create index if not exists likes_post_id_idx on public.likes (post_id);
create index if not exists follows_following_idx on public.follows (following_id);
create index if not exists follows_follower_idx on public.follows (follower_id);
create index if not exists reposts_post_id_idx on public.reposts (post_id);
create index if not exists bookmarks_user_id_idx on public.bookmarks (user_id, created_at desc);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists messages_receiver_idx on public.messages (receiver_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.follows enable row level security;
alter table public.reposts enable row level security;
alter table public.bookmarks enable row level security;
alter table public.messages enable row level security;
alter table public.pixel_canvas enable row level security;

drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_insert" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
drop policy if exists "profiles_delete" on public.profiles;
create policy "profiles_select" on public.profiles for select using (true);
create policy "profiles_insert" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
-- Полное удаление аккаунта: пользователь может удалить только свой профиль.
create policy "profiles_delete" on public.profiles for delete to authenticated using (auth.uid() = id);

drop policy if exists "posts_select" on public.posts;
drop policy if exists "posts_insert" on public.posts;
drop policy if exists "posts_update" on public.posts;
drop policy if exists "posts_delete" on public.posts;
create policy "posts_select" on public.posts for select using (true);
create policy "posts_insert" on public.posts for insert to authenticated with check (auth.uid() = user_id);
create policy "posts_update" on public.posts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "posts_delete" on public.posts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "comments_select" on public.comments;
drop policy if exists "comments_insert" on public.comments;
drop policy if exists "comments_delete" on public.comments;
create policy "comments_select" on public.comments for select using (true);
create policy "comments_insert" on public.comments for insert to authenticated with check (auth.uid() = user_id);
create policy "comments_delete" on public.comments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "likes_select" on public.likes;
drop policy if exists "likes_insert" on public.likes;
drop policy if exists "likes_delete" on public.likes;
create policy "likes_select" on public.likes for select using (true);
create policy "likes_insert" on public.likes for insert to authenticated with check (auth.uid() = user_id);
create policy "likes_delete" on public.likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "follows_select" on public.follows;
drop policy if exists "follows_insert" on public.follows;
drop policy if exists "follows_delete" on public.follows;
create policy "follows_select" on public.follows for select using (true);
create policy "follows_insert" on public.follows for insert to authenticated with check (auth.uid() = follower_id);
create policy "follows_delete" on public.follows for delete to authenticated using (auth.uid() = follower_id);

drop policy if exists "reposts_select" on public.reposts;
drop policy if exists "reposts_insert" on public.reposts;
drop policy if exists "reposts_delete" on public.reposts;
create policy "reposts_select" on public.reposts for select using (true);
create policy "reposts_insert" on public.reposts for insert to authenticated with check (auth.uid() = user_id);
create policy "reposts_delete" on public.reposts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "bookmarks_select" on public.bookmarks;
drop policy if exists "bookmarks_insert" on public.bookmarks;
drop policy if exists "bookmarks_delete" on public.bookmarks;
create policy "bookmarks_select" on public.bookmarks for select using (auth.uid() = user_id);
create policy "bookmarks_insert" on public.bookmarks for insert to authenticated with check (auth.uid() = user_id);
create policy "bookmarks_delete" on public.bookmarks for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "messages_select" on public.messages;
drop policy if exists "messages_insert" on public.messages;
drop policy if exists "messages_update" on public.messages;
drop policy if exists "messages_delete" on public.messages;
create policy "messages_select" on public.messages for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);
create policy "messages_insert" on public.messages for insert to authenticated
  with check (auth.uid() = sender_id);
create policy "messages_update" on public.messages for update to authenticated
  using (auth.uid() = receiver_id) with check (auth.uid() = receiver_id);
create policy "messages_delete" on public.messages for delete to authenticated
  using (auth.uid() = sender_id);

drop policy if exists "pixel_canvas_select" on public.pixel_canvas;
drop policy if exists "pixel_canvas_insert" on public.pixel_canvas;
drop policy if exists "pixel_canvas_update" on public.pixel_canvas;
create policy "pixel_canvas_select" on public.pixel_canvas for select using (true);
create policy "pixel_canvas_insert" on public.pixel_canvas for insert to authenticated
  with check (auth.uid() = user_id);
-- Перекрашивать клетку может любой, но записать себя автором — только себя.
create policy "pixel_canvas_update" on public.pixel_canvas for update to authenticated
  using (true) with check (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update, delete on public.profiles to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
grant select on public.likes to anon, authenticated;
grant insert, delete on public.likes to authenticated;
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;
grant select on public.reposts to anon, authenticated;
grant insert, delete on public.reposts to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select on public.pixel_canvas to anon, authenticated;
grant insert, update on public.pixel_canvas to authenticated;

-- Счётчик просмотров: инкремент доступен всем, но только через функцию (обход политики update).
create or replace function public.increment_post_views(p_post_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.posts set views = views + 1 where id = p_post_id;
$$;

grant execute on function public.increment_post_views(uuid) to anon, authenticated;

-- Realtime для сообщений (безопасно, если уже включён).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- Realtime для холста «Пиксель-Батл» (безопасно, если уже включён).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pixel_canvas'
  ) then
    alter publication supabase_realtime add table public.pixel_canvas;
  end if;
end $$;

-- Пользователь не может сам выдать себе галочку. Правка из Table Editor (без auth.uid) по-прежнему работает.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and auth.uid() = old.id then
    new.id := old.id;
    new.is_verified := old.is_verified;
    new.badge_text := old.badge_text;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_username text;
  new_name text;
begin
  new_username := lower(coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)));
  new_name := coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''), 'Пользователь');
  insert into public.profiles (id, username, display_name, phone)
  values (
    new.id,
    new_username,
    left(new_name, 50),
    nullif(btrim(coalesce(new.raw_user_meta_data->>'phone', '')), '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Бакет media: публичное чтение, размер до 25 МБ, только фото и видео.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
drop policy if exists "media_auth_insert" on storage.objects;
drop policy if exists "media_auth_update" on storage.objects;
drop policy if exists "media_auth_delete" on storage.objects;

create policy "media_public_read" on storage.objects
  for select using (bucket_id = 'media');

create policy "media_auth_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "media_auth_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "media_auth_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
