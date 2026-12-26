# Digital Elites RC8 · 26 Desemba 2026 · HOLD

Kipindi cha QA 05:33–05:39 EAT. Hakuna deployment mpya ya production, mabadiliko ya data au signing. RC7 ndiyo toleo la live. GitHub tidatz/Creative-PRO-S, feature/community-rc2-20261224 @ aac82d97b42c45bdc71952e22df4661500cd4d5f. main si chanzo cha release hii. PR ya jamii bado ina kazi isiyounganishwa. Source 28/28 za Vercel zililingana kwa SHA-1 na workspace kabla ya mabadiliko. RC8 pia inahifadhi APK na headers zilizokosekana kwenye branch. Android hutumia build.sh na Android WebView workflow. CI ya calls na Android hutazama branch ya jamii, hazikuendeshwa upya na push hii.

- [Production](https://digital-elites.vercel.app) digitalelites · prj_YLaaltVfe9tJUh51MxAFyecvhLD9 · dpl_4MP32xpPDJKQqdjxDfs1769A6z7m READY. Hifadhi kama rollback. Legacy 307 kwenda domain sahihi.
- [Preview](https://digitalelites-grfjrivaq-tidatzsupport-5256s-projects.vercel.app) dpl_BukrWmFnHs5pDK915s3gcuSWUDUN READY 05:37:07 EAT. GET / 200, RC8 na onyo la QA. Vercel login inaweza kuhitajika. Preview hutumia review/preview.mjs, fixture keys, CSP connect-src 'none', bila api/ na bila production secrets. Usipromote. Hakuna backend ya staging. Tengeneza build tofauti baada ya gates.
- [APK ya sasa](https://digital-elites.vercel.app/download/DigitalElites.apk) tz.digitalelites.live 5.0-rc6 (18), SDK 26–35, cleartext na backup zimezimwa. HTTP 200 application/vnd.android.package-archive, cmp sawa. ApkVerifier 26–35 verified=true v2=true v3=true. SHA256 01a6912f050e9f7ee9f2c2d67b50d754bbc635f5608774360c0ee7344f06b75f. Hakuna ushahidi wa upgrade kwenye simu. MainActivity ya tz.digitalelites.community inakagua main frame na origin, Projection hutumia foreground service, callback na timeout. Inahitaji kifaa kwa consent, background, kill na stop.
- Production env names only SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CP_SITE, CP_GATEWAY_TOKEN, SNIPPE_API_KEY, SNIPPE_WEBHOOK_SECRET, TURN_KEY_ID, TURN_KEY_API_TOKEN. Lock PGlite 0.6.4, Supabase JS 2.121.0, tus 4.3.1, esbuild 0.25.12.

```mermaid
flowchart TD
 V[Visitor web au Android] --> A[Shared Auth TIDA TZ]
 A --> J[Verified + DE terms]
 J --> M[Member]
 M --> P[Vercel payment]
 P --> S[Snippe]
 S --> P
 P --> G[cp_gateway]
 G --> D[cp_private]
 M --> R[cp_app na de_access]
 R --> D
 R --> C[cp_active]
 O[Owner au delegate] --> R
 C --> L[Lessons na storage binafsi]
 C --> Q[de_chat na cp_messages]
 Q --> W[WebRTC peers hadi 6]
 C --> T[Vercel TURN]
 T --> W
```

## Usalama na uendeshaji

TIDA TZ zyybqocqndpqbqeqhnto. cp_private tables 14, RLS 3. Anon na authenticated hawana USAGE, CRUD au grants za columns tulizokagua. cp_messages ina realtime, authenticated hana INSERT. Buckets mbili private 50 MiB. RPC saba SECURITY DEFINER search_path tupu. cp_gateway na de_pending ni anon yenye token guard, cp_active, cp_app, de_access, de_file na de_chat ni authenticated. RPC baseline ina definitions tano bila data, si backup. Usitumie SQL ya review kwenye production. Vipimo vya PGlite havithibitishi ownership, default grants, exposed schemas, storage policies na data za platform. CORS ya creativepros.invalid ipo kwa client ya zamani. Same-origin web haihitaji CORS. Usiongeze wildcard. Hakuna mabadiliko ya Auth ya pamoja.

## Majaribio ya kurudia

Node 24, Python Playwright na Chromium. Tumia checkout mpya, hakuna credentials halisi. Tumia path ya Chromium kwenye DE_CHROMIUM. Matokeo ya PASS hapa ni sehemu zilizopimwa pekee. PARTIAL na BLOCKED hazikidhi release.

```sh
npm ci --no-audit --no-fund
npm audit
mkdir -p tmp
export SUPABASE_URL=https://fixture.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture CP_SITE=https://digital-elites.vercel.app
npm run build
npm test
node payment.test.cjs
node turn.test.cjs
node chat.test.mjs
sh review/rehearse.sh
python tests/security_ui.py
python tests/responsive38.py
python tests/responsive_ui.py
python tests/chat_ui.py
DE_REQUIRE_MEDIA=1 python tests/chat_ui.py
```

| IDs | Jaribio na matokeo | Gate |
|---|---|---|
| AUTH-01/02/03/04/05 | PGlite na security_ui, member login, resend/recover request, session storage, MFA gate na disconnect hupita. Email halisi, recovery callback na MFA provider hazijapimwa | PARTIAL |
| ENT-01/02/03 | PGlite deny expired, blocked, allow paid. Chromium member expiry, offline, cp_active false na admin downgrade zimerudisha home iliyofungwa. Signed URLs bado zinahitaji expiry test | PARTIAL |
| PAY-01/04/07 | Hakuna Snippe sandbox, bind interruption, pending na delayed success hazijathibitishwa | BLOCKED |
| PAY-02/03/05/06 | Mock handler imekataa invalid HMAC, amount, currency, order mismatch, wrong owner na array ref. DB reserve mara mbili sawa, settle mara mbili bila kuongeza muda, Jan 31 2096 hadi Feb 29 EAT. Hakuna parallel provider test | PARTIAL |
| LEARN-01/02/03/04/05 | Fixture WebM playback, next, speed na invalid upload, SQL progress na batch retry zimepita. TUS halisi, URLs, pause/resume vifaa viwili na cleanup bado | PARTIAL |
| CHAT-01/02/03/04 | Local replies, swipe, poll change, private path rejection, playback, synthetic mic na blocked denial zimepita. Realtime reconnect, moderation, file scanning bado | PARTIAL |
| CALL-01 | Strict Chromium expected Live pande mbili. Timeout 30s, SDP candidate counts 0/0, fixture iceServers tupu. Hili halipimi Cloudflare production | FAIL local, BLOCKED physical |
| CALL-02 | DB join 6, reject 7, replace peer, expire 41s PASS. Media ya watu sita bado | PARTIAL |
| CALL-03/04/05 | Mute, camera toggle, synthetic display na leave PASS. Android consent, permission denial, screen receiver, teardown na cross-network bado | PARTIAL |
| ADMIN-01/02/03, PRIV-01 | DB delegation, protected targets, block, own history, delete confirmation na removal zimepita. Audit na pending retention full E2E bado | PARTIAL |
| SEC-01/02 | Read-only grants na isolated RLS rehearsal enable 11, disable 11, enable 11, replay RPC kisha suites mbili PASS. Hakuna live policy change. Deep links na file safety bado | PARTIAL |
| WEB-01 | Layout 320/390/600/768/960/1280 member na admin, EN/SW, card overflow na lock tests PASS. Low bandwidth bado | PARTIAL |
| APK-01/02 | Existing signature PASS. Hakuna fresh install, upgrade au physical QA | BLOCKED |
| OPS-01/02/03 | npm ci 33 packages, audit 0 reported, build PASS, preview GET 200. Hakuna staging backend, rollback drill au TIDA regression | PARTIAL |

## Backlog na maamuzi

1. P0 malipo na uanachama. Owner atoe sandbox kwa secure integration, database tofauti ya QA na callback pekee. Thibitisha contract ya Snippe, merchant/order binding, duplicate simultaneous reserve, stale unbound reservation, delayed success baada ya rejection, expiry EAT na disconnection. Lengo hakuna double charge wala access isiyolipiwa. Metadata ikikosekana handler bado hutegemea ref iliyofungwa na server. Usifanye retry kipofu baada ya timeout.
2. P0 identity na data. Test users mbili tofauti, admin na revoked device kwenye staging. Thibitisha OAuth/reset, MFA, role downgrade, signed file expiry na TIDA regression. Hakiki backup na jaribio la restore lenye mipaka kabla ya hatua yoyote ya DB. RLS ni pendekezo la review tu.
3. P1 media na Android. Tumia runner yenye ICE, Wi-Fi na cellular, simu Android 14+, consent na two-way audio/video/screen. Test existing RC6, signing continuity na install kabla ya kubadilisha binary. Usitumie akaunti za wateja.
4. P1 learning/chat. Jaribu interrupted uploads, orphan cleanup, malicious files kwenye staging salama, paging, expiry na realtime reconnect. P2 accessibility, low bandwidth na monitoring ya errors bila PII. Owner aamue gharama na mabadiliko ya delegation kabla ya kubadili roles au storage.

## Mwongozo mfupi

Mwanachama afungue app, ajisajili, athibitishe email, akubali masharti na achague Malipo. TSh 2,000 kwa mwezi wa kalenda, hakuna makato ya kiotomatiki. Inasubiri ikikaa muda mrefu, kagua hali kabla ya jaribio jingine. Usitoe PIN. Tumia Mafunzo, Gumzo na Usalama kusimamia vifaa. Refresh baada ya kuhifadhi draft na kuondoka kwenye simu. Kufuta DE hakuondoi Auth ya pamoja.

Admin ahakiki malipo kwa reference kupitia provider bila kuweka status kwa mkono. Publish baada ya kuthibitisha video, ruhusa, tarehe EAT na mpangilio. Hakiki kabla ya kufuta message au somo. Linda owner na delegates. Kwa dharura block akaunti inayostahili, hakiki audit na kata access ya DE pekee. Usibadili Auth ya TIDA.

Release engineer ahakiki diff dhidi ya RC7, backup, staging matrix na idhini ya mabadiliko hatari. Baada ya gates jenga production upya, hakiki aliases, /api/payment, /api/turn, /release.json na checksum ya APK. Fuatilia 5xx, pending, revoked access na call failures bila tokens. Tatizo likitokea rudisha alias kwa deployment ya RC7 iliyo juu, hakiki tena endpoints, usirestore database nzima. Hakuna ratiba mpya iliyoanzishwa.
