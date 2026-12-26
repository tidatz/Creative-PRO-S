-- Isolated rehearsal only. Requires the verified RC7 baseline and owner review.
begin;
alter table cp_private.owners disable row level security;
alter table cp_private.members disable row level security;
alter table cp_private.payments disable row level security;
alter table cp_private.sessions disable row level security;
alter table cp_private.gateway disable row level security;
alter table cp_private.terms_log disable row level security;
alter table cp_private.delegates disable row level security;
alter table cp_private.role_events disable row level security;
alter table cp_private.viewing disable row level security;
alter table cp_private.submissions disable row level security;
alter table cp_private.access_log disable row level security;
commit;
