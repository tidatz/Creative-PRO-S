# Digital Elites RC9 · 26 Desemba 2026 · QA pekee

Mabadiliko yapo kwenye branch ya majaribio. Production ya mwisho iliyohakikiwa ni dpl_94v7XfyP3khq2M5JuVLr7F97QBWu. Usitumie script ya kusambaza CSS ya RC8 kusambaza mabadiliko haya. Hakuna migration ya production, APK mpya, wala uhamisho wa pesa katika hatua hii.

## Matumizi na uthibitishaji

| Mtumiaji | Njia ya kutumia | Ushahidi wa ndani |
|---|---|---|
| Mgeni | Fungua katalogi, picha, maelezo na bei. Chagua kozi au Omba kufundisha kabla ya login. | catalog.py, market_ui.py |
| Mwanafunzi | Fungua kozi, hifadhi au jiandikishe bure. Kwa kozi ya kulipia subiri uthibitisho. Rudi Kozi zangu. | buy_course.py kwa majibu ya mfano, market.test.mjs kwa SQL, market_ui.py kwa bure |
| Community | Jiunge kwa TSh 2,000 kwa mwezi wa kalenda. Tumia dashboard, mafunzo yaliyoteuliwa, chat na simu wakati uanachama ni hai. | SQL ya ufikiaji, UI ya chat ya majaribio |
| Creator | Omba kwa wasifu, subiri idhini, fungua Studio, weka taarifa, cover na video 1–30 hadi 50 MiB kila faili. Tuma kwa ukaguzi. Angalia mauzo, salio na omba kutoa fedha. | market_ui.py na market.test.mjs |
| Moderator | Kagua ujumbe 50 wa mwisho na ondoa ulio kinyume na kanuni. Haki ya kusimamia haitoi haki ya kushiriki bila uanachama. | SQL ya uteuzi na orodha, ukaguzi halisi wa maudhui bado |
| Admin | Kagua waandishi, masomo na bei, idhinisha au rudisha sababu. Simamia ratiba na yaliyomo. Teua kozi ya jukwaa isiyo na bei kwa Community. | SQL na ukaguzi wa Creator na kozi kupitia Chromium |
| Owner | Fungua Soko la kozi. Kwa AAL2 weka commission kwa oda zijazo, kiwango cha chini na Moderators. Kagua maombi ya fedha. | SQL ya majaribio, hakuna malipo halisi |

Akaunti moja inaweza kubadilisha maeneo. Usimamizi unatumia ruhusa zilizokaguliwa na server. Creator hawezi kujikubalia. Idhini ya kutoa fedha hutenga salio pekee. Mgawanyo wa awali ni 80% kwa Creator na 20% kwa jukwaa. Kiwango cha chini kikikosekana ombi linazuiwa. VIBE CODING ni TSh 25,000, malipo ya mara moja. Haki iliyolipiwa zamani inaisha kwa tarehe ya awali.

## Utekelezaji na majaribio

Browser → Supabase Auth → cp_app kwa dashboard, de_market kwa ukaguzi na maombi, de_file kwa Storage, de_catalog kwa orodha. Tables mpya za cp_private zina RLS na haziruhusu anon/authenticated kusoma moja kwa moja. Oda huhifadhi mgawanyo zinapowekwa. Salio hutumia oda zilizothibitishwa tu na kutoa kiasi cha maombi yanayosubiri au yaliyoidhinishwa.

Matokeo ya ndani ya 26 Desemba, takriban 19:11 EAT. Tumia Node, dependencies za lockfile, Python Playwright na DE_CHROMIUM. Tumia usanidi wa majaribio pekee kwa build.

- PASS npm run build, npm test, node chat.test.mjs, node turn.test.cjs.
- PASS DE_MARKET=1 DE_REHEARSE=1 node courses.test.mjs kwenye PGlite. Ilirudiwa kwa definitions za DE baada ya chat.sql. Oda tatu zilithibitishwa, ya nne ikabaki pending. Uanachama ulipoanza na kuisha, tatu zilibaki wazi na ya nne ilifungwa. Jaribio la uthibitisho mara mbili, kuzuia matumizi bila ruhusa, video iliyorudiwa, account block, kiwango cha chini na MFA lilipita.
- PASS python tests/market_ui.py. Chromium 360 px ilitumia cp_app na de_market za SQL ndani ya PGlite kupitia stdin. Creator aliomba, Owner akaidhinisha, Creator akatuma kozi ya bure, Owner akaikubali, mwanafunzi akajiandikisha na player ikaonekana. Auth na Storage ni fixtures. Jaribio halithibitishi uchezaji wa video halisi.
- PASS python tests/catalog.py, python tests/buy_course.py, python tests/responsive_ui.py, python tests/security_ui.py na python tests/chat_ui.py kwa fixtures. Ukubwa 320–1280 kwa dashboard zilizokuwepo. Voice, display capture na vitufe vya simu ni vya majaribio.

## Masharti kabla ya production

1. P0 · Supabase haikuonyesha branch ya staging. Hakiki backup ya data na Storage ya DE, restore iliyotengwa na ulinganifu wa grants na RPC. Snapshot ndani ya database pekee haitoshi. Hakuna mabadiliko ya TIDA au shared Auth.
2. P0 · Kwenye nakala tu, linganisha schema na historia. Rehearsal ilitumia cover.sql, courses.sql, cover-products.sql na market.sql. Payout ina njia tofauti ya majaribio, haitakiwi kuwashwa kwa ajili ya Studio. Ikiwa definitions au ID ya VIBE CODING zimetofautiana simama na uhakiki. Jaribu vifaa vya zamani, redirects, MFA, SQL concurrent, sera za storage halisi na browser ya staging. Linganisha access ya zamani na mpya kwa tarehe.
3. P0 · Thibitisha sandbox ya oda na reconciliation kupitia ushahidi ulioidhinishwa. Usibadilishe Snippe au kutumia fedha halisi. Pima simu mbili Android na desktop kwa Wi-Fi na data, TURN, kushiriki skrini, disconnect, refresh na kukoma kwa ruhusa. Uthibitisho wa QA wa vifaa 3–6 na kukataa cha saba bado unahitajika.
4. P1 · Kagua muda wa URLs za media zilizosainiwa, usafishaji wa uploads zilizokatika, types za faili halisi, matumizi ya storage, retries, pagination na kukoma kwa session. Creator mwenye assets anahitaji ukaguzi kabla ya deletion. Thibitisha retention, haki za wanafunzi, refunds na makato. Hakuna uhamisho wa fedha kutoka kwenye idhini ya Creator. Uzuiaji wa Community pekee tofauti na account block haujakamilika.
5. P0 · Baada ya QA, jaribu preview kwenye project digitalelites pekee. Usipromote preview ya fixtures. Jaribu rollback kwenye staging na client ya zamani bila kuondoa data. Hifadhi deployment ya mwisho na hakiki alias tena. Kwa hitilafu rudisha alias ya awali, zuia oda mpya kwenye njia iliyoathirika na tumia marekebisho ya SQL yanayohifadhi rekodi. Usifute schema wala kurejesha database ya pamoja bila utaratibu ulioidhinishwa.

## Uhakiki wa ziada · 26 Desemba 2026

Hali ya release bado ni HOLD. Uhakiki huu unasasisha jaribio la video lililoelezwa hapo juu.

- PASS `DE_BASELINE=1 node review/restore-check.mjs` kwa data ya majaribio pekee. PGlite ilirejesha nakala kabla na baada ya migration na kulinganisha data. Oda, haki za zamani, role checks, kujaribu kuwasilisha kozi ileile mara mbili na ruhusa za RLS zilijaribiwa. Uwasilishaji wenye ID ileile na taarifa tofauti unakataliwa.
- PASS `npm run build` kwa config ya majaribio, kisha `python tests/market_ui.py` kwa Chromium, Playwright na ffmpeg. Katika fomu ileile, upload ya video ilikatika baada ya cover kupakiwa. Jaribio la pili lilitumia cover iliyopo na kurudia video kwenye njia ileile. Hii ni retry kwa kila faili. Faili kubwa lililokatika litaanza upya. Hifadhi ya muda ya fomu huondoka ukifunga ukurasa.
- Student hakupewa faili kabla ya kujiandikisha kwenye kozi ya bure. Baada ya kujiandikisha, Chromium ilicheza WebM ya majaribio. Kusitisha kulihifadhi sekunde kwenye SQL. Baada ya Refresh, Studio na somo vilifunguka tena na video iliendelea kutoka muda uliohifadhiwa. Kiungo cha Yote cha Community hakikuonyesha kozi za soko. Auth, HTTP ya Storage na release.json zilitumia fixtures. Hakuna uthibitisho wa kifaa halisi katika jaribio hili.
- PASS `python tests/catalog.py`, `python tests/buy_course.py` na `python tests/security_ui.py`. Hakuna API ya malipo ya nje iliyoitwa.
- Staging na backup ya production bado hazijathibitishwa. Hifadhi faili za Storage za DE kando na nakala ya Postgres. Usitumie data ya TIDA kwenye staging. Usitumie matokeo ya PGlite kama ushahidi wa production.

## QA ya dashboard kulingana na ruhusa · 26 Desemba 2026

- Frontend, market.sql na tests zimeboreshwa. Hakuna kubadilisha Snippe, Auth ya pamoja, tables za TIDA au production. User wa kawaida ana katalogi na kozi pekee, bila navigation ya chini. Member hai ana Community, Chat, Ratiba ikiwa ipo, na Membership. Creator ana Studio, upload, mauzo, salio na withdrawal. Admin ana menu ya kutoa Creator access kwa mtumiaji mwenye email iliyothibitishwa, bila kujali membership. Haki zinazokutana zinachaguliwa kwa akaunti ileile.
- PASS `DE_BASELINE=1 node review/restore-check.mjs` dhidi ya database yenye fixture. Backup, restore, migration, data fingerprint na rollback. Server hairejeshi ratiba binafsi wala kozi za Community kwa user asiye na haki. Direct Creator grant, kujizuia, privilege denial na fee quotation zimetestwa. Admin ambaye ni delegate alikataliwa kwenye AAL1, aliweza kubadili mipangilio kwa AAL2, na alikataliwa kubadili commission ya mauzo au kuidhinisha withdrawal. Ombi la TSh 10,000 kwa fee 5% lilibaki fee 500 na net 9,500 baada ya settings kubadilika hadi 10%. Takwimu za majaribio si gharama halisi wala sera ya production.
- PASS `DE_VISUAL_QA=1 python tests/market_ui.py`. Chromium + PGlite na Storage/Auth/provider fixtures. User 2 alichagua VIBE CODING bila membership, akapitia checkout na pending, akafungua video baada ya simulated settlement iliyoingia kwenye RPC halisi ya majaribio. Hakuna Snippe API iliyoitwa. Member 3 aliona navigation tofauti; Owner akaweka mipangilio kwenye UI na kumpa Member Creator access kutoka directory. Creator alipata Studio bila navigation ya Community, alipakia kozi, na mwanafunzi alisoma. UI mpya ilikaguliwa 320, 360, 768 na 1280.
- Supabase list na get_cost zilionyesha projects mbili zilizopo na bei ya project mpya USD 0. Majaribio mawili ya kuunda project mpya ya QA yalikataliwa kwa INVALID_ARGUMENT. Hakuna project mpya iliyopatikana na hakuna staging ya kulipia iliyoanzishwa. Akaunti iliyounganishwa ina organization moja. Owner amekataa paid staging. Usiongeze gharama au kutumia project nyingine yenye data halisi. Free isolated project nyingine ikipatikana tumia synthetic fixtures. Backup ya production na restore ya DE bado zinahitaji njia salama iliyothibitishwa; automated review ilikataa SQL ya kunakili production hapo awali. Vercel production ya mwisho iliyoonekana bado dpl_94v7XfyP3khq2M5JuVLr7F97QBWu. Hakuna promotion ya RC9 wala madai kwamba RC21 imekamilika.

### Ukaguzi wa picha kupitia Vercel

[Digital Elites QA UI](https://digitalelites-3q87z8whs-tidatzsupport-5256s-projects.vercel.app/) · dpl_4gddkzhgEUqm2ASiH2DriLSfo3pa · READY (preview). GET ya index na picha zote tano 200 kupitia Vercel connector. Ni picha zilizopigwa kutoka kwenye majaribio yaliyopita, hakuna backend, login, payment au secrets kwenye preview hii. Domain ya production digital-elites.vercel.app bado iliresolve dpl_94v7XfyP3khq2M5JuVLr7F97QBWu. Usipromote preview ya picha.

## Production release preflight – 26 Desemba 2026 (hakuna production mutation)

- Read-only Supabase: marketplace, withdrawals, de_catalog na de_market bado hazipo. DE ina tables 14. Cover RPC na policy zipo tayari na VIBE CODING bado ina ID 2. Hivyo usirudie cover.sql kwenye RC8 production.
- Fingerprints za routines tisa za production zinalingana na rehearsal iliyotumia definitions za RC8. `review/rc9-release.mjs` huunganisha enable, courses, cover-products na market kuwa transaction moja yenye preflight, lock/statement timeouts na preconditions za RC8. `node review/rc9-release.mjs --print` huandika SQL tu; haifanyi connection wala migration. SHA-256: 8ee8625f02df50fa3deda5aed3ebb4ad1ac43371adb593dea9b9bf55fb16dfd8.
- PASS `DE_BASELINE=1 node review/restore-check.mjs`: restore ya synthetic backup, atomic commit ya release SQL, forced-failure rollback (fingerprint ileile kabla/baada), legacy rights, marketplace, role/MFA na RLS. PASS npm run build (fixture only), npm test, chat.test.mjs, turn.test.cjs, payment.test.cjs na course-payment.test.cjs. Snippe ni mock pekee; hakuna pesa halisi.
- Bado HOLD: backup salama ya data ya production/DE Storage na restore halisi hazijathibitishwa; staging ya bure haijaundwa. Usitumie SQL ya release kwa kutegemea matokeo ya data za majaribio pekee. Release ya zamani inaendelea na alias ileile. RC9 HTML sasa ina meta-version sahihi 5.0-rc9.
