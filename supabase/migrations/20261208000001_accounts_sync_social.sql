-- Accounts, synced records, friends and the private progress-photo bucket.
-- Privacy: friends may read workout and exercise records and public_stats only. Everything else is owner-only.

-- Profiles: one per account, created at sign-up. Searchable by any signed-in user so friends can be found.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));
alter table public.profiles enable row level security;
create policy "signed-in users can find profiles" on public.profiles for select to authenticated using (true);
create policy "owners edit their profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- What friends see: worked out on the owner's phone, where the private bodyweight lives.
create table public.public_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  level integer not null default 1,
  xp integer not null default 0,
  ranks jsonb not null default '{}',
  prs jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.public_stats enable row level security;

-- Every synced item. updated_at is the time of the edit on the phone (decides conflicts);
-- synced_at is server time (the pull cursor), always set here.
create table public.records (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('exercise', 'workout', 'routine', 'plan', 'profile', 'photo')),
  id text not null check (char_length(id) between 1 and 100),
  data jsonb,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index records_pull on public.records (user_id, synced_at);
alter table public.records enable row level security;

create function public.set_synced_at() returns trigger language plpgsql as $$
begin
  -- an edit older than what's stored is dropped, so a late or replayed push can't undo a newer change
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then return null; end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;
create trigger records_synced_at before insert or update on public.records
  for each row execute function public.set_synced_at();

create table public.friendships (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;

create function public.are_friends(a uuid, b uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted' and ((requester = a and addressee = b) or (requester = b and addressee = a))
  )
$$;

create policy "owners and friends read stats" on public.public_stats for select to authenticated
  using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id));
create policy "owners write stats" on public.public_stats for insert to authenticated with check (user_id = auth.uid());
create policy "owners update stats" on public.public_stats for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "owners read records; friends read workouts and exercises" on public.records for select to authenticated
  using (user_id = auth.uid() or (kind in ('workout', 'exercise') and public.are_friends(auth.uid(), user_id)));
create policy "owners add records" on public.records for insert to authenticated with check (user_id = auth.uid());
create policy "owners change records" on public.records for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owners delete records" on public.records for delete to authenticated using (user_id = auth.uid());

create policy "both sides see the friendship" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));
create policy "requests are sent as yourself" on public.friendships for insert to authenticated
  with check (requester = auth.uid() and status = 'pending');
create policy "only the person asked can accept" on public.friendships for update to authenticated
  using (addressee = auth.uid()) with check (addressee = auth.uid() and status = 'accepted');
create policy "either side can end it" on public.friendships for delete to authenticated
  using (auth.uid() in (requester, addressee));
-- only the status may change, so an accept can't be turned into someone else's friendship
revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;

-- Sign-up: the profile is made from the username given at registration. A taken or badly formed
-- username fails the sign-up, so the app checks username_available first.
create function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  name text := lower(new.raw_user_meta_data ->> 'username');
begin
  insert into profiles (id, username, display_name)
    values (new.id, name, coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), name));
  insert into public_stats (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.username_available(name text) returns boolean
  language sql stable security definer set search_path = public as $$
  select lower(name) ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from profiles where lower(username) = lower(name))
$$;

-- Send a request by username. If they already asked you, this accepts theirs instead.
create function public.request_friend(username text) returns text
  language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them uuid;
  existing friendships%rowtype;
begin
  select id into them from profiles p where lower(p.username) = lower(request_friend.username);
  if me is null or them is null or them = me then return 'not_found'; end if;
  select * into existing from friendships f
    where (f.requester = me and f.addressee = them) or (f.requester = them and f.addressee = me);
  if found then
    if existing.status = 'accepted' then return 'accepted'; end if;
    if existing.requester = them then
      update friendships set status = 'accepted' where requester = them and addressee = me;
      return 'accepted';
    end if;
    return 'requested';
  end if;
  insert into friendships (requester, addressee) values (me, them);
  return 'requested';
end $$;

-- Everything else goes with the account through the cascades. Photo files are deleted by the app first.
create function public.delete_my_account() returns void
  language sql security definer set search_path = public, auth as $$
  delete from auth.users where id = auth.uid()
$$;

-- functions are executable by everyone by default; only signed-in users may call these
revoke execute on function public.request_friend(text) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.request_friend(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- Progress photos: private bucket, files at {user_id}/{photo_id}.jpg, owner only.
insert into storage.buckets (id, name, public) values ('progress-photos', 'progress-photos', false)
  on conflict (id) do nothing;
create policy "owners read their photos" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owners upload their photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owners replace their photos" on storage.objects for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owners delete their photos" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- the phone listens for its own records changing on another device
alter publication supabase_realtime add table public.records;
