-- Live cards extend the bundled courses. Imports use one row per written form.
create table public.vocabulary (
  hanzi text collate "C" primary key check (char_length(hanzi) between 1 and 80 and hanzi ~ '^[㐀-䶿一-鿿𠀀-𲎯⺀-⻿〇]+$'),
  pinyin text not null check (btrim(pinyin) <> ''),
  thai text not null check (btrim(thai) <> ''),
  example text,
  example_pinyin text,
  translation text,
  note text,
  kangxi smallint unique check (kangxi between 1 and 214),
  strokes smallint check (strokes between 1 and 64),
  check ((kangxi is null and strokes is null) or (kangxi is not null and strokes is not null and char_length(hanzi)=1)),
  components text check (components is null or (char_length(hanzi)=1 and char_length(components) between 1 and 6
    and components ~ '^[㐀-䶿一-鿿𠀀-𲎯⺀-⻿〇]+$' and strpos(components,hanzi)=0)),
  audio_url text check (audio_url is null or audio_url ~ '^https://[^[:space:]]+$'),
  check ((nullif(btrim(example),'') is null) = (nullif(btrim(translation),'') is null)),
  check (nullif(btrim(example_pinyin),'') is null or nullif(btrim(example),'') is not null)
);
-- A changed revision invalidates cached pages. The statement trigger fires once per bulk import.
create table public.vocabulary_revision (
  id boolean primary key default true check (id),
  revision bigint not null default 0
);
insert into public.vocabulary_revision default values;
create function public.bump_vocabulary_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.vocabulary_revision set revision = revision + 1 where id;
  return null;
end;
$$;
revoke all on function public.bump_vocabulary_revision() from public,anon,authenticated;
create trigger vocabulary_revision_changed after insert or update or delete or truncate on public.vocabulary
for each statement execute function public.bump_vocabulary_revision();
alter table public.vocabulary enable row level security;
alter table public.vocabulary_revision enable row level security;
revoke all on public.vocabulary, public.vocabulary_revision from public,anon,authenticated;
grant select on public.vocabulary, public.vocabulary_revision to anon,authenticated;
grant select,insert,update,delete on public.vocabulary to service_role;
create policy "Public vocabulary cards" on public.vocabulary for select to anon,authenticated using (true);
create policy "Public vocabulary revision" on public.vocabulary_revision for select to anon,authenticated using (true);
