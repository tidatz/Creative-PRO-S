# Digital Elites 3.8 maintenance — release candidate

Base: 3.8.2 (c194ef7d15276a1ceaaed52bf924cdc7770fb768). No 3.9 learning features, storage limits, subscriptions or billing rules changed.

## Changes
- Responsive layout on existing member/admin, course, checkout, security and studio screens. Admin edit/remove actions share a compact row, with a distinct destructive action; the bottom nav marks the current page for assistive technology.
- Foreground access checks every 30 seconds when idle, and when the tab becomes visible. On a server denial, discard protected UI, dialogs, player, pending upload and local session. Ignore RPC results initiated before a session transition. This is not an instantaneous remote logout while offline, and already issued signed URLs are valid until expiry.
- Distinguish unconfirmed email from revoked session. The staged SQL migration only replaces the private helper and removes client EXECUTE on the private helper. Its public wrappers remain unchanged. No schema data deletion.
- Google callback inputs and missing redirect URLs are checked. Google provider and deliverability still need real-account acceptance tests. Existing TIDA identity is shared: do not globally change Auth without reviewing the impact.

## Test commands (local fixtures, no actual charge or account)
```sh
SUPABASE_URL=https://fixture.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture CP_SITE=https://digital-elites.vercel.app npm run build
npm test
node payment.test.cjs
DE_CHROMIUM=/path/to/chromium python tests/security_ui.py
DE_CHROMIUM=/path/to/chromium python tests/responsive38.py
```

## Required before production
1. Confirm the existing Vercel project linked to digital-elites.vercel.app and its GitHub deployment settings. Do not create a second project.
2. Obtain a verified database backup and explicit approval before applying security38-hardening.sql to the actual Supabase project; compare the deployed helper definition, test in staging, and retain its previous definition for rollback. The fresh-install schema already contains the fix.
3. Review shared Auth email confirmation and leaked password protection settings; assess other TIDA applications before configuring. No paid plan upgrade without approval.
4. Test Google sign-in and redirect on web and Android, sign-up verification and password reset with real inbox access, biometric lock on a physical supported device, blocked/unblocked and disconnected sessions using two real test sessions, MFA recovery, expired membership media access. Use authorized disposable test accounts.
5. Review private schema grants/RLS and public SECURITY DEFINER RPCs before additional database changes. Do not revoke intentional RPC grants indiscriminately.
6. Confirm production smoke tests, deployment rollback and Android build/signing before marking 3.8 complete. Do not proceed to 3.9 without owner approval.
