# Digital Elites Marketplace — staged candidate

This branch adds a standalone `/marketplace.html` candidate to RC7, with the
existing community at `/`. Do not change the Android WebView start URL or
production routing until authentication callbacks, existing memberships and
physical-device regression tests pass.

## Implemented
- Public catalog, searchable categories, approved reviews and community banner.
- Same Supabase identity and token storage as RC7; Learner can become Creator
  without losing their purchases. Community membership remains separate.
- Creator creates draft courses and text lessons, submits for administrator
  review; administrators review actual lessons, publish or return to draft.
- Server-only entitlement, course completion, certificate ID and moderated
  testimonial; previously purchased lessons remain immutable.
- Creator sales, buyer progress and earnings; admin course sales and commission
  separate from existing confirmed community subscription revenue.
- Privileged settlement RPC is not client-callable, checks amount and unique
  reference, and is idempotent. The platform commission is unset by default.

## Not yet enabled
- No real course checkout, payment webhook, creator/admin withdrawals, or video
  file uploads in this candidate. No funds are collected. Verify Snippe
  documentation and merchant configuration, configure the commission and build
  separate order/reservation, provider verification and payout reconciliation
  with refunds before enabling paid course purchases. Never use the fixed-price
  community payment endpoint to sell courses. The trusted settlement RPC alone
  is NOT a payment provider integration.
- Certificates certify self-reported lesson completion, not accreditation or
  an examination. Publishing is immutable to preserve purchases and certificates.
- Existing learner accounts need to choose a marketplace role on first visit.
  Review privacy/erasure policy for the new schema and withdrawal accounting,
  media upload security and storage quotas before production.
- Existing app login/OAuth/2FA callbacks are unchanged. Validate marketplace
  sign-up, confirmation, MFA and sign-out on two devices before making it home.

## Verification
```sh
npm ci
npm test
node chat.test.mjs
node payment.test.cjs
node turn.test.cjs
node marketplace.test.mjs
SUPABASE_URL=https://fixture.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture npm run build
```
Tests use a disposable PGlite database and simulated payments only. No migration
applied to TIDA TZ production. Before production, create a verified backup,
test the new migration in isolation and validate the above flows on a preview.
The current APK delivery, community subscriptions and calls remain unchanged.
