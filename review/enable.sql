-- Isolated rehearsal only. Requires the verified RC7 baseline and owner review.
begin;
alter table cp_private.owners enable row level security;
alter table cp_private.members enable row level security;
alter table cp_private.payments enable row level security;
alter table cp_private.sessions enable row level security;
alter table cp_private.gateway enable row level security;
alter table cp_private.terms_log enable row level security;
alter table cp_private.delegates enable row level security;
alter table cp_private.role_events enable row level security;
alter table cp_private.viewing enable row level security;
alter table cp_private.submissions enable row level security;
alter table cp_private.access_log enable row level security;
commit;
