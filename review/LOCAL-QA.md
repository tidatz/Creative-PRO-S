# Local Digital Elites integration QA — zero cloud spend

Do not run these commands against a linked or production project. Do not use
real members, owner allowlists, gateway credentials, or uploaded media. This
runbook describes the next full-stack QA step; Docker, Supabase CLI and psql
were not available in the current execution environment.

## First gate (already supported by candidate)
```sh
npm ci
npm run test:all
node review/local-config.test.mjs
```
PGlite creates a DE-shaped baseline with synthetic auth/session/storage tables
and data; the test restores a data-directory archive, validates function
fingerprints, rehearses the migration, exercises role and ledger permissions
and confirms rollback. This is not a managed Supabase backup.

## Full local stack
Use a machine that already has Docker and a compatible Supabase CLI. Install
via official instructions (no new paid services). In a separate clean QA
directory initialize and start a **local**-only stack. Check CLI version and
addresses. Never use `supabase link`, `--linked`, a cloud DB URL, or
`supabase db push`.

```sh
mkdir -p de-local-stack
cd de-local-stack
supabase init
supabase start
supabase status
```

Set local Auth site URL and redirect allowlist in supabase/config.toml to
http://127.0.0.1:4173. Restart this local instance if configuration changed.
Use the DB URL printed by local status, explicitly verify host/port are
127.0.0.1 and 54322 (or chosen local port); use no production key.
Apply the following SQL in order only to a fresh disposable local instance
with built-in Supabase schemas, roles and publication. Never edit real
auth.users manually; create synthetic users through local Auth admin API,
sign in via browser and verify emails in the local mail catcher. Create local
DE fixtures using RPCs and SQL as needed: owner/delegate, creator, paid member,
expired member, registered learner, unverified learner; use reserved
example.org addresses, fake gateway digest, VIBE CODING replay id 2 with
synthetic media and planned price 25000. Confirm baseline nine hashes match.
Do not force the migration past a failed preflight.

```sh
cd /path/to/candidate
# DB must be the local instance. Example only.
export QA_DB='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
psql "$QA_DB" -v ON_ERROR_STOP=1 -f schema.sql
psql "$QA_DB" -v ON_ERROR_STOP=1 -f security38-hardening.sql
psql "$QA_DB" -v ON_ERROR_STOP=1 -f chat.sql
psql "$QA_DB" -v ON_ERROR_STOP=1 -f review/de-functions.txt
psql "$QA_DB" -v ON_ERROR_STOP=1 -f review/cover.sql
# Seed local synthetic fixture, verify schema and media, then:
node review/rc9-release.mjs --print > rc10-local.sql
```

Before execution inventory schema, permissions, policies, table counts and
fingerprints. Dump the local DE data and public.cp_messages, plus schema-only
metadata for DE public functions, relevant Auth/Storage contracts and grants.
For the disposable local full stack only, a complete DB dump is allowed
because it has synthetic data exclusively; record PostgreSQL version and
container image and verify archive contents. Example:

```sh
umask 077
mkdir -p qa-backup
pg_dump --format=custom --no-owner --file=qa-backup/local.dump "$QA_DB"
pg_restore --list qa-backup/local.dump > qa-backup/archive-list.txt
sha256sum qa-backup/local.dump > qa-backup/checksum.sha256
sha256sum -c qa-backup/checksum.sha256
```

Export actual synthetic objects in de-recordings and de-chat separately
with local authenticated Storage API, preserving bucket/path/content type
and SHA256, not just the database metadata. Restore into a **second isolated
local stack**, separate project ID/ports/volumes, not an existing shared
database. Because Supabase Auth/Storage extension-managed schemas may already
exist, rehearse a compatible complete local restore or data-only restore onto
matching initialized schema, explicitly review any errors and preserve
service-managed ownership/grants. Never use --clean on a shared target.
Confirm counts, hashes, permissions, private storage read/write and auth
sessions, and object checksums before applying transaction to a restored
local instance. Verify migration and forced failure rollback in separately
restored copies; test concurrent checkout, expiry, revocation and old client.

Run real local app against the **local** API and its local publishable/anon
key (never use service_role in the browser):

```sh
export DE_LOCAL_QA=1
export SUPABASE_URL=http://127.0.0.1:54321
export CP_SITE=http://127.0.0.1:4173
# Set SUPABASE_PUBLISHABLE_KEY to the local public anon/publishable key.
npm run build
npm run qa:local
```

Browse http://127.0.0.1:4173, not the deployed website. The local server
deliberately returns 503 for all payment/payout/TURN APIs; use the existing
handler tests and synthetic settlement separately. Confirm catalog, Auth,
roles, creator Studio, real file upload, private playback and Realtime chat.
For browser calls use a local TURN-only relay and synthetic media; actual
cross-network/device tests require the owner's isolated test arrangement.
Keep rollback archive away from source and do not commit credentials or data.
Stop local stack when done. Free cloud alternatives remain only optional if
already authorized, unused and demonstrably zero cost; do not provision them.
