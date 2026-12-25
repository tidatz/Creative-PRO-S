# Digital Elites by Creative PRO’S

Web 5.0-rc4 · https://digital-elites.vercel.app/ · Android Digital Elites Live 5.0-rc5 (17). Uanachama ni TSh 2,000 kwa mwezi wa kalenda. Kila malipo huanzishwa na mwanachama. Hakuna makato ya moja kwa moja.

## Kuanza kwenye Android

Digital Elites Live (tz.digitalelites.live) inasakinishwa kando ya Digital Elites ya zamani (tz.digitalelites.community). Ingia kwa akaunti yako. Usifute app ya zamani kabla ya kuhakiki akaunti kwenye app mpya. Ikiwa Android inakuuliza uchague app ya kufungua kiungo cha Google, chagua Digital Elites Live.

Toleo 17 hufungua https://digital-elites.vercel.app/ ndani ya WebView na linahitaji intaneti. Gusa alama ya refresh juu ili kukagua release.json na kupakia toleo jipya la web. Maliza kupiga simu, kurekodi au kupakia faili kwanza. Ukighairi sasisho, rasimu inabaki. Mabadiliko ya ruhusa za Android, WebView, au msimbo wa Java yatahitaji APK nyingine.

Saini ya toleo 17 (cheti SHA-256) ni 4C:F0:D1:1E:69:1B:5E:AD:FD:BC:FD:E5:52:83:F0:7A:09:AB:28:7A:C1:30:6B:C5:BC:D0:8C:77:1B:50:92:3D. Sasisho lijalo la Android linahitaji kitambulisho hiki cha Live, versionCode kubwa kuliko 17 na ufunguo uleule wa Live. Faili la ufunguo na nenosiri hayahifadhiwi katika GitHub. GitHub Actions hujenga APK isiyo na saini kwa ukaguzi pekee.

Jaribu kwenye simu mbili za majaribio. Sakinisha Digital Elites Live kando ya app ya awali, ingia, thibitisha kufuli, kamera na ruhusa ya sauti, kisha chapisha build nyingine kwenye mazingira ya majaribio yanayolingana na anwani ya build ya majaribio. Gusa refresh ukiwa kwenye chat, hakikisha chat inafunguka tena na toleo jipya linaonekana. Zima intaneti, jaribu tena na hakikisha toleo lililofunguliwa halifungwi. Washa intaneti ili kujaribu tena.

## Muundo wa mradi

- client.js ina skrini, usajili, vipindi, ujumbe, uanachama na dashibodi za usimamizi.
- public ina nembo, picha, fonti ya ikoni, HTML na CSS. app.js hujengwa na esbuild.
- android ina AndroidManifest.xml, MainActivity.java, nembo na build.sh. WebView inapakia tovuti ya Digital Elites na kuwasiliana na Supabase na Vercel kwa HTTPS.
- schema.sql inaunda hifadhidata ya Supabase, sera za RLS, Supabase Realtime na kazi za cp_app, cp_active na cp_gateway.
- api/payment.js ni huduma ya Vercel ya kuanzisha na kuhakiki malipo pamoja na kupokea webhook ya Snippe.
- test.mjs na payment.test.cjs hujaribu hifadhidata ya ndani na majibu ya Snippe ya mfano. Hazitumi pesa.
- vercel.json ina mipangilio ya kuchapisha na vichwa vya HTTP.

## Mradi uliopo

TIDA TZ tayari ina schema ya mfumo huu. Usiendeshe schema.sql tena kwenye mradi huo. Usibadilishe funguo au usanidi wa huduma nyingine zinazotumia Supabase hiyo. Hakuna rekodi za wateja, nenosiri, taarifa za siri za biashara au ufunguo wa kusaini Android katika ZIP.

## Ufungaji mpya

1. Tumia Node.js 22 au 24. Endesha npm ci, npm test na node payment.test.cjs.
2. Kwenye mradi mpya wa Supabase wenye Auth, washa uthibitisho wa email na endesha schema.sql mara moja. Hakikisha publication ya supabase_realtime ipo. Weka anwani ya HTTPS ya app katika Auth Redirect URLs. Hakikisha pia mipangilio ya utumaji wa barua pepe inaruhusu wanachama kupokea ujumbe. Kwa uzalishaji tumia SMTP ya biashara.
3. Kwenye database, ongeza barua pepe ndogo ya mmiliki unayemwamini katika cp_private.owners(email). Akaunti lazima ithibitishe email yake ili kupata usimamizi. Usitumie metadata ya usajili kuweka ruhusa.
4. Tengeneza CP_GATEWAY_TOKEN yenye baiti 32 za nasibu au zaidi kwa kutumia kidhibiti cha siri. Weka token hii kwenye Vercel pekee. Kwa muunganisho wa database wenye ruhusa ya mmiliki tumia hoja hii yenye parameter iliyofungwa na driver. Badala ya kuandika token kwenye msimbo au historia ya SQL, ipitishe kama thamani ya parameter.

    INSERT INTO cp_private.gateway(digest) VALUES (sha256(convert_to($1, 'UTF8')));

5. Kwenye Vercel weka SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY na CP_SITE katika mazingira ya build na server. CP_SITE ni anwani ya HTTPS bila alama / mwishoni. Weka CP_GATEWAY_TOKEN, SNIPPE_API_KEY na SNIPPE_WEBHOOK_SECRET kama Sensitive katika Production pekee. Faili env.example ina majina tu. Usiweke service_role kwenye frontend. Chapisha upya baada ya kubadilisha environment variables.
6. Weka URL ya webhook kuwa CP_SITE ikifuatiwa na /api/payment?hook=1. Huduma hutumia raw body, saini na timestamp, halafu huhakiki kiasi, sarafu, aina ya muamala na reference kwa Snippe. GET /api/payment huonyesha ready ikiwa mipangilio ipo. Hali hii haithibitishi kuwa funguo zinakubaliwa na Snippe. Ikiwa hali ni closed usikusanye malipo.
7. Tumia npm run build baada ya kupakia environment variables kwenye shell. Kwa ukaguzi wa kiolesura pekee unaweza kutumia npx serve public. API ya malipo inahitaji Vercel. Kwenye huduma ya Android badilisha host inayoruhusiwa ndani ya android/MainActivity.java ukihama domain. Ukibadili origin ya WebView ibadilishe pia kwenye CORS ya api/payment.js.
8. Kwa Android tumia Linux, JDK 17, zip, Android Build Tools 35 na android.jar API 35. Weka TOOLS kuwa njia kamili ya folda ya build tools, ANDROID_JAR kuwa njia ya android.jar, STORE kuwa njia ya keystore ya mmiliki na PASSFILE kuwa njia ya faili binafsi la nenosiri la keystore. Endesha bash android/build.sh. Kwa ukaguzi bila saini tumia bash android/build.sh --unsigned. DigitalElites-unsigned.apk haiwezi kusakinishwa kabla ya kusainiwa. Hakikisha cheti cha sasisho kinalingana na cheti cha APK ya awali kwa kutumia apksigner verify --print-certs kwenye kila APK. Matokeo yako ni out/DigitalElites.apk. Android inahitaji cheti kilekile kwa sasisho la app. Tunza nakala ya keystore na nenosiri lake nje ya GitHub.

## Usimamizi na vipindi

Baada ya kuingia chagua Admin, kisha Ongeza kipindi. Andika mada, tarehe na saa za Tanzania, kiungo cha HTTPS na aina ya kipindi. Tumia Hariri kubadilisha kiungo cha kipindi kuwa rekodi baada ya kumalizika. App hutumia huduma ya video ya nje. Weka ruhusa za watazamaji pia kwa mtoa huduma huyo. Rekodi zisizo na kiungo hazitacheza. Admin anaweza kuondoa ujumbe, kuangalia wanachama na kuchuja malipo. Mapato yanaonyesha kiasi kilichothibitishwa kabla ya ada. Grafu inaonyesha idadi ya malipo kwa miezi sita.

## Kukagua kabla ya kupokea malipo

Kwa akaunti za majaribio, hakiki uthibitisho wa email, kurejesha nenosiri, chat kwenye simu mbili na usiri wa viungo kwa mwanachama ambaye hajalipa. Hakiki webhook ya Snippe kwenye mazingira ya majaribio kabla ya kutumia pesa halisi. Angalia kuwa tukio lilelile likirudi haliongezi muda mara mbili. Usitume PIN, API key au nenosiri kwa chat.

Nembo na picha za chapa zimetolewa kwa mradi huu. Ikoni ni za Ionicons chini ya leseni ya MIT.

## 3.3
Existing installations apply terms.sql once. New databases use schema.sql only.
Google OAuth web client callback https://zyybqocqndpqbqeqhnto.supabase.co/auth/v1/callback
Enable Google in Supabase Auth with the client ID and secret. Set Site URL https://digital-elites.vercel.app and allow https://digital-elites.vercel.app/ and tz.digitalelites.community://auth/callback as redirect URLs. Do not put secrets in the app.
Onboarding photos from Pexels (3184291, 3184298, 5905709) for illustration.

## 3.4
English is the default. The language button switches to Kiswahili and stores the choice locally. Each password field has an independent reveal button. Admin accounts land on the community overview, members on their personal dashboard. No database changes from 3.3.

## 3.5
For an existing 3.4 database apply studio.sql once. Fresh installations use only schema.sql.
Admin > Members lets a full admin grant or revoke admin rights for a member. Check the member ID before confirming. Delegates can appoint others. Revocation does not revoke appointments they made. The owner is protected. Role events are recorded privately.
Admin > + Session accepts an HTTPS URL or an MP4/WebM recording up to 50 MiB, plus a JPG, PNG or WebP cover up to 5 MiB. Use compatible codecs. No transcoding. Keep the app open during upload. Use a link for larger recordings. Storage quotas apply. Files are private with temporary signed links (video 2 hours, covers 1 hour). Existing signed links may remain usable until expiration. Course name and part must be supplied together. Use the same name for each part. Replays are sorted by course and part.

## 3.6
For 3.5 databases apply course.sql once. Fresh installs use schema.sql. The new instructor field accepts up to 90 characters. Replays with the same course name are grouped by part. Each published replay counts equally. A video contributes its last position divided by duration until completion. Completion persists on rewatch. Playback position is saved to the signed-in member's account on pause, seek, page hide and about every ten seconds during playback. Network access is needed. Replacing a source resets that lesson's progress. External links use manual completion. The percentage is an indicator for learners, not proof of attendance.

## 3.7
Apply manage.sql once to a 3.6 database. New projects use schema.sql alone. Uploads use tus-js-client loaded on demand. The 50 MiB limit per video still applies. Keep the editor open for retries. Uploads that finished before an abandoned submission may leave unreferenced objects in the private bucket. Review before any cleanup. Publication is atomic across up to 30 lessons. Courses appear under Sessions > Recordings for members. Uploads do not make the storage bucket public.
The member name opens the management dialog. Demote delegated admins before blocking or deleting. Blocking denies Digital Elites access on subsequent server checks. Already issued signed URLs remain valid until expiry. Deletion removes the Digital Elites membership, messages, progress and terms acceptance. Payment and audit records remain. It does not delete shared Supabase identities or other TIDA services. Re-registration is possible. Use block to prevent rejoining.

## 3.8
For an existing 3.7 database run security.sql once before deploying this build. New installations use schema.sql. Update old clients before enabling 2FA. Profile > Account security lists the last 30 Digital Elites sign-ins recorded from this version. Disconnect revokes access to Digital Elites for that Supabase session. An online foreground client checks every 30 seconds when idle and when visible again. Already issued media URLs remain valid until they expire. Authenticator enrolment and password resets affect the shared Supabase identity. Keep a secure authenticator backup. Google sign-in requires the provider configuration described above. Android 11+ supports optional local app lock with strong biometrics or device credentials, independent of account authentication.
Self-deletion requires a non-admin membership, a login within ten minutes, no pending payment and DELETE confirmation. Payment and audit history remains. Session-only email login uses sessionStorage. Do not assume closing a tab destroys a browser session if the browser restores tabs.
Test with npm test, node payment.test.cjs and, after build, a local Playwright Chromium via DE_CHROMIUM in tests/security_ui.py. UI tests use mocked accounts.
 
## 3.8.1
Android na web hutumia digital-elites.vercel.app kwa malipo. Ombi linalosubiri linakaguliwa bila kuanzisha malipo mapya. Ongeza https://digital-elites.vercel.app/ na tz.digitalelites.community://auth/callback kwenye Supabase Redirect URLs.

## 5.0-rc1 · 24 December 2026

The public Vercel web build includes the 3.8 fixes and selected roadmap features. Digital Elites Live (versionCode 17) loads the production web release and installs separately from the legacy package. Android 11+ uses strong biometrics or the device credential as a local app lock. It does not replace Supabase authentication. Test enrollment, cancellation, backgrounding, relaunch and disabling on physical hardware before release.

- Private video playback speed, opt-in next lesson, PiP where supported, file validation and countdowns. Upload cap remains 50 MiB.
- Private profile metadata shared with the TIDA Auth identity, lesson progress and recently watched history, Google Calendar event drafts (one hour, editable), monthly confirmed revenue in TZS, filtering within the latest 100 chat messages.
- The 3.8 helper migration has been applied. A pre-change private in-project snapshot contains 12 application tables and routine definitions. It is not disaster recovery. Include the snapshot in retention and erasure reviews. No Auth accounts or storage objects were exported.
- Run the local tests described in RELEASE-3.8-MAINTENANCE.md plus tests/responsive_ui.py. Historical pre-release instructions there are superseded by this note.
- Pending verification: new Google sign-in and real email delivery, live Snippe webhook and reconciliation, physical Android fingerprint and signed upgrade. Deferred: large video processing, subscription changes, advanced profiles, messaging and moderation, Founders Hub, AI, XP, push, offline mode and store publication.
