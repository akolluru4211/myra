alter table public.edthon_entries
  drop constraint if exists edthon_entries_deck_type_check,
  add constraint edthon_entries_deck_type_check check (deck_type in ('ppt','pptx','pdf'));
