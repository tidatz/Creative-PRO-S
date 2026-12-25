# Marketplace candidate — staged update

RC7 Community remains intact, with its original route moved to /community.html in this candidate. Root is the marketplace. Auth callbacks route to Community preserving the hash/query. Existing shared authentication and original APK remain.

## Includes
- Course catalog, search, testimonials, single Supabase account; Learner/Creator, Creator can also purchase.
- Draft, text lessons, private PDF/video attachments (50 MB), course review/publish, learner progress and completion certificate.
- Server-derived prices, order snapshots, 20% platform commission / 80% creator gross earnings, idempotent payment and payout ledger, owner-only adjustable Community price starting at TZS 2,000. Existing pending membership payments keep their original amount.
- Course checkout and payout API flags are **OFF by default**. Never activate until provider integration and operational accounting are validated. Withdrawals require MFA and reserve available ledger balance. Community payment remains a separate endpoint.
- Admin views gross course sales, commission, membership revenue, course approval and testimonials; owner-only platform withdrawal and fee updates.

## Staging and production gates
1. Back up production outside the shared database (including auth/storage), record current deployment and verify backup recovery. Preserve RC7 APK/signature.
2. Run npm test, node chat.test.mjs, node payment.test.cjs, node turn.test.cjs, node marketplace.test.mjs, node market-api.test.cjs and npm run build in CI. Verify storage RLS with actual Supabase and auth callbacks in browser/Android.
3. Apply marketplace.sql then marketplace-commerce.sql to isolated Supabase; verify existing community flows. Review community-pricing.sql against live definitions before applying; default remains 2000 until new API is published and verified. Do not change fee while old deployment/clients can initiate old-price payments.
4. Verify Snippe merchant payment and payout capabilities in sandbox/test credentials, both signed webhook and server-side query; deliberately test negative paths and timeouts. Verify provider idempotency window and response metadata. Reconcile provider settlement fees, payout fees, refunds/reversals, disputes and merchant available balance before enabling automatic payouts. Ledger shows gross commission, not fees-adjusted cash. Real payout testing requires separate approval and documented accounting policy. Flags DE_MARKET_CHECKOUT=1 and DE_MARKET_PAYOUTS=1 only after respective gates. Never use production payment credentials in test.
5. Deploy preview, verify public/private routes, signup/login/MFA, community, unpaid/paid access, uploads, certificates, payout history, APK compatibility; preserve production until approved safety gates pass. Rollback Vercel to RC7 if necessary, retain all new data and disable marketplace charging before rollback. Never drop the marketplace schema after accepting funds.
6. Existing endpoint does not initiate a payout for community revenue. Platform withdrawal is derived only from course commission. Provider fees/refunds require accounting reconciliation; don't treat gross commission as cash available.
