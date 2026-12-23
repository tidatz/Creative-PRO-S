# Creative PRO'S
Jamii ya teknolojia kwa Kiswahili. Android WebView na Vercel zinatumia kiolesura kimoja. Uanachama ni TSh 2,000 kwa mwezi wa kalenda. Kila malipo huanzishwa na mwanachama.

## Ufungaji
Tumia Node 22 au 24, npm ci, npm test na node payment.test.cjs. Majaribio haya yanatumia PostgreSQL ya ndani na majibu ya mfano. Hayahamishi pesa.

Tumia schema.sql mara moja kupitia Supabase migrations. Inahitaji Supabase Auth yenye uthibitisho wa email na publication ya supabase_realtime. Kwenye mradi ulioshirikiwa kagua sera zote za authenticated kabla ya kuruhusu usajili. Weka URL ya Vercel katika Supabase Auth Redirect URLs. Msimamizi anapaswa kujiandikisha na kuthibitisha barua pepe. Mmiliki wa database athibitishe UUID yake kabla ya kumpa admin kwenye cp_private.members.

Weka SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY na CP_SITE (URL ya HTTPS bila / mwisho) katika mazingira ya build. CP_GATEWAY_TOKEN iwe token ya siri ya nasibu ya angalau baiti 32. Weka SHA256 ya UTF8 ya token hiyo katika cp_private.gateway.digest kwa njia salama. SNIPPE_API_KEY na SNIPPE_WEBHOOK_SECRET ni za Vercel Production pekee. Usiweke siri kwenye app au GitHub. Webhook inaenda /api/payment?hook=1. Mfumo huhakiki kumbukumbu na kiasi kutoka Snippe. Hali inaweza kukaguliwa tena kwa kitufe cha Malipo. Rejesho la pesa linahitaji ukaguzi wa msimamizi.

npm run build huunda public/app.js. Tumia android/build.sh kutoka mzizi wa repo baada ya build kwa TOOLS (Android Build Tools 35), ANDROID_JAR (API 35), STORE na PASSFILE za kusaini. Usiweke funguo kwenye repo.
Vipindi na rekodi ni viungo vya HTTPS vya mtoa video. Weka ruhusa za watazamaji pia kwa mtoa video.
