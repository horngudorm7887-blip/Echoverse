begin;

-- Only an administrator can provision a profile. Its presence is the account allowlist.
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 64)
);
create table public.artists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 240),
  unique(user_id,id), unique(user_id,name)
);
create table public.genres (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 240),
  unique(user_id,id), unique(user_id,name)
);
create table public.albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  artist_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 240),
  unique(user_id,id), unique(user_id,artist_id,name),
  foreign key(user_id,artist_id) references public.artists(user_id,id)
);
create table public.tracks (
  id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 240),
  artist_id uuid not null, album_id uuid not null, genre_id uuid not null,
  duration double precision not null check(duration > 0 and duration < 86400),
  bytes bigint not null check(bytes between 1 and 95000000),
  file_hash text not null check(file_hash ~ '^[a-f0-9]{64}$'),
  art_key text not null default '' check(art_key='' or art_key ~ '^[0-9a-f-]{36}/cover$'),
  lyrics text not null default '' check(char_length(lyrics)<=80000),
  unique(user_id,id), unique(user_id,file_hash),
  foreign key(user_id,artist_id) references public.artists(user_id,id),
  foreign key(user_id,album_id) references public.albums(user_id,id),
  foreign key(user_id,genre_id) references public.genres(user_id,id)
);
create table public.playlists (
  id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  name text not null check(char_length(btrim(name)) between 1 and 120),
  art_key text not null default '' check(art_key='' or art_key ~ '^[0-9a-f-]{36}/cover$'),
  unique(user_id,id)
);
create table public.playlist_tracks (
  user_id uuid not null references public.profiles on delete cascade,
  playlist_id uuid not null, track_id uuid not null,
  position integer not null check(position>=0),
  primary key(user_id,playlist_id,track_id), unique(user_id,playlist_id,position),
  foreign key(user_id,playlist_id) references public.playlists(user_id,id) on delete cascade,
  foreign key(user_id,track_id) references public.tracks(user_id,id) on delete cascade
);
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  track_id uuid not null, unique(user_id,track_id),
  foreign key(user_id,track_id) references public.tracks(user_id,id) on delete cascade
);
create table public.listening_history (
  id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  track_id uuid not null,
  played_at timestamptz not null default now(),
  seconds double precision not null check(seconds>=0 and seconds<31536000),
  foreign key(user_id,track_id) references public.tracks(user_id,id) on delete cascade
);
create table public.playback_state (
  user_id uuid primary key references public.profiles on delete cascade,
  state jsonb not null check(jsonb_typeof(state)='object')
);
create table public.user_settings (
  user_id uuid primary key references public.profiles on delete cascade,
  preferences jsonb not null check(jsonb_typeof(preferences)='object')
);

create function public.touch_music_row() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.updated_at = now();
 return new;
end $$;
revoke execute on function public.touch_music_row() from public, anon, authenticated;

do $$
declare tbl text;
begin
 foreach tbl in array array['profiles','artists','albums','genres','tracks','playlists','playlist_tracks','favorites','listening_history','playback_state','user_settings']
 loop
  execute format('alter table public.%I add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()',tbl);
  execute format('create trigger touch before update on public.%I for each row execute function public.touch_music_row()',tbl);
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public,anon,authenticated',tbl);
  if tbl='profiles' then
    grant select,update(display_name) on public.profiles to authenticated;
  else
    execute format('grant select,insert,update,delete on public.%I to authenticated',tbl);
  end if;
  execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',tbl);
 end loop;
end $$;
create index tracks_added on public.tracks(user_id,created_at desc);
create index tracks_artist on public.tracks(user_id,artist_id);
create index tracks_album on public.tracks(user_id,album_id);
create index tracks_genre on public.tracks(user_id,genre_id);
create index playlist_items_song on public.playlist_tracks(user_id,track_id);
create index history_song on public.listening_history(user_id,track_id);
create index history_recent on public.listening_history(user_id,played_at desc);

create function public.save_song(song jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := auth.uid(); artist uuid; album uuid; genre uuid;
begin
 insert into public.artists(user_id,name) values(uid,song->>'artist')
 on conflict(user_id,name) do update set name=excluded.name returning id into artist;
 insert into public.genres(user_id,name) values(uid,song->>'genre')
 on conflict(user_id,name) do update set name=excluded.name returning id into genre;
 insert into public.albums(user_id,artist_id,name) values(uid,artist,song->>'album')
 on conflict(user_id,artist_id,name) do update set name=excluded.name returning id into album;
 insert into public.tracks(id,user_id,title,artist_id,album_id,genre_id,duration,bytes,file_hash,lyrics,art_key)
 values((song->>'id')::uuid,uid,song->>'title',artist,album,genre,(song->>'duration')::float8,
        (song->>'bytes')::bigint,song->>'file_hash',song->>'lyrics',song->>'art_key')
 on conflict(id) do update set title=excluded.title,artist_id=excluded.artist_id,album_id=excluded.album_id,
 genre_id=excluded.genre_id,lyrics=excluded.lyrics,art_key=excluded.art_key;
end $$;

create function public.save_playlist(list_id uuid,list_name text,art text,songs uuid[]) returns void
 language plpgsql security invoker set search_path='' as $$
declare uid uuid := auth.uid();
begin
 insert into public.playlists(id,user_id,name,art_key) values(list_id,uid,list_name,art)
 on conflict(id) do update set name=excluded.name,art_key=excluded.art_key;
 delete from public.playlist_tracks where user_id=uid and playlist_id=list_id;
 insert into public.playlist_tracks(user_id,playlist_id,track_id,position)
 select uid,list_id,item,idx-1 from unnest(songs) with ordinality as s(item,idx);
end $$;
revoke execute on function public.save_song(jsonb),public.save_playlist(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.save_song(jsonb),public.save_playlist(uuid,text,text,uuid[]) to authenticated;
commit;
