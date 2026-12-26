# RC8 · Payout · 26 Desemba 2026

Hali ya release ni HOLD. Preview dpl_5op4YXco7o9evg4U7jcnAoqVijef ilijengwa saa 08:14:40 EAT, READY, GET /?course=2 HTTP 200. Ni ya ukaguzi wa muonekano pekee. Usiipeleke production. Hakuna muamala wa Snippe uliotumwa kwenye majaribio haya.

## Utaratibu uliopendekezwa

Payout ni kutoka kwenye akaunti ya biashara kwenda kwa mpokeaji aliyeidhinishwa. Hainunui kozi wala kuongeza muda wa uanachama. Mmiliki athibitishe mpokeaji, njia na kikomo cha TZS cha saa 24 kabla ya kuwasha. Kikomo ni cha kiasi kinachotumwa. Ada zinaweza kuongezeka. Tumia namba moja ya simu na akaunti moja ya benki kwa jina lililosanidiwa. Usibadilishe mpokeaji wakati kuna ombi linalosubiri.

1. Thibitisha backup ya DE na jaribio la kurejesha kwenye staging. Kagua review/payout.sql na uitumie kwanza kwenye staging iliyotengwa. Inahitaji de_access, owners, gateway na Auth ya DE. Haina mabadiliko ya sera za TIDA.
2. Tumia mazingira ya QA yaliyotengwa kabisa. Usitumie funguo za production kwenye preview. Hakiki na Snippe kuwa kitambulisho cha QA cha payouts kinafanya kazi bila kutoa fedha kwenye endpoint ya api.snippe.sh kabla ya kukitumia. Kama sandbox inahitaji endpoint tofauti rekebisha integration na ujaribu kwanza.
3. Sanidi server pekee kupitia Vercel. CP_SITE iwe origin kamili bila slash ya mwisho. Tumia SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY na CP_GATEWAY_TOKEN za mazingira husika. SNIPPE_PAYOUT_API_KEY iwe tofauti na SNIPPE_API_KEY. Weka DE_PAYOUT_NAME, DE_PAYOUT_PHONE (255…) na DE_PAYOUT_BANK pamoja na DE_PAYOUT_ACCOUNT. Weka DE_PAYOUT_ENABLED=yes tu baada ya idhini kwenye mazingira husika. Ikiwa haipo huduma imefungwa. Usitume thamani kwa chat.
4. Owner aingie upya kwa 2FA na afungue Usimamizi → Snippe · Payout ndani ya dakika 10. Fungua Mipangilio ya Owner na Payout. Kikomo cha mwanzo ni sifuri. Chagua kikomo cha TSh kwa saa 24 zinazohesabiwa kuanzia sasa kurudi nyuma, kisha hifadhi. Simu na benki hutumia kikomo kimoja. Kila mabadiliko yanahifadhiwa na muda na Owner. Ikiwa mtu mwingine alibadilisha kikomo, pakia upya kabla ya kuhifadhi. Kuweka sifuri huzuia ombi jipya, hakubatilishi ombi lililotumwa. Angalia historia. Andika jina, namba na kiasi. Acha kodi ya benki wazi kwa simu. Kagua taarifa na ada za mtoa huduma kabla ya kuthibitisha. Kagua hali hadi matokeo ya mwisho. Historia ina maombi 20 ya mwisho ya Owner huyo.
5. Pending inahitaji ukaguzi wa hali kupitia Snippe. Review inasimamisha maombi mapya kwa wote. Usirudie ombi. Linganisha request_id na metadata, reference, mpokeaji, kiasi, ada na taarifa ya Snippe kupitia njia salama. Ikiwa hakuna reference au majibu hayalingani, wasiliana na Snippe. Inahitaji ukaguzi wa binadamu na marekebisho yenye ushahidi na idhini kabla ya kuondoa kizuizi. Hakuna njia ya kuidhinisha kwa mkono kwenye UI.
6. Kusimamisha huduma, zima DE_PAYOUT_ENABLED na redeploy. Thibitisha maombi yaliyokwisha kupelekwa na Snippe. Rudisha deployment ya awali ikiwa inahitajika, hifadhi ledger na usifute historia. Kuhamisha alias hakubatilishi fedha zilizotumwa.

## Ushahidi na kazi iliyobaki

- npm run build, node payment.test.cjs, node course-payment.test.cjs, DE_REHEARSE=1 node courses.test.mjs zimepita ndani. PGlite na majibu bandia ya provider zilikagua ruhusa, MFA, destination, kikomo, concurrency, tofauti ya kiasi, hali ya mwisho na timeout.
- python tests/buy_course.py na DE_AUTO_CHECK=1 python tests/buy_course.py zimepita. python tests/responsive_ui.py imepita kwa 320/390/600/768/960/1280 px pamoja na kufuta na kuthibitisha fomu kwenye Chromium kwa fixtures.
- Kabla ya production hakiki majibu halisi ya sandbox ya mobile na bank, fees, status GET, rejea iliyopotea, duplicate na recovery. Kagua shared Auth, akaunti zilizozuiwa, matumizi ya zamani, backup/restore na jaribio la Android kwenye mitandao tofauti. Hakuna uthibitisho wa vifaa halisi au sandbox katika ripoti hii.

## Ukaguzi wa mipangilio ya Owner · RC8

Supabase de_restore_rc8_payout ni nakala ndani ya project hiyo hiyo. Idadi za rekodi za tables 12 zililingana wakati wa uhakiki. Functions 12 na policies 8 zilihifadhiwa. RLS imewashwa kwa tables 14 za nakala na hakuna USAGE ya anon/authenticated. Hii haijumuishi mafaili ya Storage, shared Auth, gateway, signaling au nakala ya nje. Restore ya staging bado inahitajika.

DE_REHEARSE=1 node courses.test.mjs na jaribio la PGlite lenye definitions 11 za awali zimepita pamoja na mipaka ya kikomo, stale revision, majaribio ya kuongeza cap kupitia payload na maombi sambamba. Chromium ilihakiki fomu ya Owner kwenye upana 320 hadi 1280 px. Programu inahitaji disbursement:read na disbursement:create. Thibitisha ruhusa kwenye Snippe bila kunakili thamani za siri kwenye ripoti.
