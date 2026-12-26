export let en = localStorage.getItem("de:lang") !== "sw";
export function change() {
  en = !en;
  localStorage.setItem("de:lang", en ? "en" : "sw");
}
const copy = new Map(
  `Ingia|Log in
Jisajili|Sign up
Mwanzo|Home
Vipindi|Sessions
Malipo|Payments
Wasifu|Profile
Karibu tena|Welcome back
Fungua akaunti|Create an account
Endelea kwa Google|Continue with Google
au kwa barua pepe|or use your email
Jina kamili|Full name
Jina lako|Your name
Barua pepe|Email
Nenosiri|Password
Thibitisha nenosiri|Confirm password
Rudia nenosiri|Repeat password
Angalau herufi 8|At least 8 characters
Umesahau nenosiri?|Forgot password?
Weka nenosiri jipya|Set a new password
Nenosiri jipya|New password
Hifadhi nenosiri|Save password
Una akaunti?|Already a member?
Huna akaunti?|New here?
Nimesoma na kukubali|I have read and agree to the
masharti ya uanachama|membership terms
Masharti ya uanachama|Membership terms
Tumia barua pepe uliyosajilia akaunti yako. Utapokea kiungo cha kuweka nenosiri jipya.|Enter the email you signed up with. We'll send you a password reset link.
Tuma kiungo|Send reset link
Rudi kuingia|Back to login
Endelea|Continue
Funga|Close
Jina la kuonyesha kwenye chat|Your display name
Kama huna akaunti, Google itaanza usajili wako.|If you're new here, Google will start your registration.
Taarifa|Notifications
Sasisha|Refresh
Taarifa zako|Notifications
Vipindi vinavyokuja|Upcoming sessions
Hakuna kipindi kipya kilichopangwa.|No upcoming sessions yet.
Malipo ya karibuni|Recent payments
Hakuna malipo bado.|No payments yet.
Orodha ya wanachama|Member directory
Tafuta kwa jina au ID|Search by name or ID
Tafuta kozi|Search courses
Tafuta kipindi kwa mada|Search sessions by topic
Hakuna matokeo.|No results.
Wote|All
Zote|All
Hai|Active
Inasubiri|Pending
Imethibitishwa|Confirmed
Imekataliwa|Declined
Imeisha|Expired
Mpya|New
Msimamizi|Admin
Bado hajalipa|Unpaid
Idadi ya malipo kwa mwezi|Monthly payments
Muhtasari wa jamii|Community overview
Wanachama|Members
Mapato ya mwezi|Monthly revenue
Malipo yaliyothibitishwa|Confirmed payments
Tafuta kwa jina au mwanzo wa ID|Search by name or ID
Haijalipiwa|Unpaid
Tazama rekodi|Watch recordings
Fungua kiungo cha kipindi|Join session
Lipia ili ufungue|Pay to unlock
Hariri|Edit
Ondoa|Remove
TSh 2,000 kwa mwezi|TSh 2,000 a month
Uanachama hai|Active membership
Malipo yanahakikiwa|Payment pending
Muda wako umeisha|Membership expired
Lipia uanachama|Pay for membership
Uanachama wako|Your membership
Haujaanza|Not started
Angalia malipo|View payments
Kipindi kijacho|Next session
Ratiba mpya itaonekana hapa|No sessions scheduled
Unaweza kutafuta rekodi za awali.|Catch up on past meetings in the meantime.
Angalia ratiba|View schedule
Masomo ya karibuni|Latest recordings
Yote →|See all →
Hakuna rekodi bado.|Recordings will appear here after a session.
Gumzo la jamii|Community chat
Uliza swali au shiriki kazi yako|Ask a question or share your work
Ratiba ya vipindi|Session schedule
Vipindi vilivyopita|Past sessions
Saa za Tanzania|Tanzania time
Ratiba|Schedule
Rekodi|Recordings
Hakuna vipindi kwenye sehemu hii bado.|No sessions here yet.
TSh 2,000 / mwezi|TSh 2,000 / month
Una ruhusa za msimamizi.|You have admin access.
Thibitisha kwenye simu. Kama umeshalipa, usilipe tena.|Confirm on your phone. If you already paid, do not pay again.
Inakagua huduma ya malipo…|Checking payment service…
Malipo bado hayajafunguliwa. Tafadhali usitume pesa.|Payments are unavailable. Please do not send money.
Lipa kwa simu|Pay by mobile money
Tutatumia jina, barua pepe na namba yako kuomba malipo kupitia Snippe. Weka PIN kwenye ujumbe wa mtandao wako pekee.|We send your name, email and phone number to Snippe to request payment. Only enter your PIN in your network's payment prompt.
Jina la kwanza|First name
Jina la mwisho|Last name
Namba ya simu · 07 au 06|Phone number · 07 or 06
Mwezi mmoja utaongezwa baada ya malipo. Hakuna makato ya moja kwa moja.|Payment adds one month. No automatic renewals.
Endelea na ombi|Continue payment
Lipa TSh 2,000|Pay TSh 2,000
Historia ya malipo|Payment history
Hujalipa bado.|No payments yet.
Inatafuta ujumbe…|Loading messages…
Ujumbe|Message
Andika ujumbe…|Write a message…
Tuma|Send
Ukishalipia utaweza kuzungumza na wanachama.|Activate your membership to join the discussion.
Usimamizi|Administration
Malipo, wanachama na vipindi|Payments, members and sessions
Jina lako kwenye chat|Your chat name
Hifadhi jina|Save name
Toka|Log out
Malipo yanayosubiri|Pending payments
Snippe ikithibitisha malipo, muda utaongezeka moja kwa moja.|Membership extends automatically once Snippe confirms payment.
Hakuna ombi jipya.|No pending payments.
Historia ya maombi|Payment history
Ongeza kipindi|Add session
Kipindi|Session
Mada|Topic
Tarehe na saa za Tanzania|Date and time in Tanzania
Kiungo cha HTTPS|HTTPS link
Aina|Type
Moja kwa moja|Live
Chapisha|Publish
Ghairi|Cancel
Imeshindikana kupata ujumbe.|Could not load messages.
Anzisha mazungumzo kwa kuuliza swali.|Ask a question to start the conversation.
Hatukupata taarifa zako.|We couldn't load your account.
Jaribu tena|Try again
Kumbukumbu imetumika au una ombi linalosubiri uhakiki.|Reference already used or another request is pending.
Thibitisha barua pepe yako, kisha ingia tena.|Verify your email, then log in again.
Barua pepe au nenosiri si sahihi.|Incorrect email or password.
Subiri sekunde moja.|Wait a moment.
Muda wako umeisha. Fungua Malipo.|Membership expired. Open Payments.
Subiri kidogo kabla ya kujaribu tena.|Please wait before trying again.
Imeshindikana. Kagua taarifa na mtandao, kisha jaribu tena.|Check your details and connection, then try again.
Soma na ukubali masharti kabla ya kujisajili.|Read and accept the terms before signing up.
Google bado haijawashwa. Tumia barua pepe kwa sasa.|Google sign-in isn't enabled yet. Please use email.
Kubali masharti ya uanachama kwanza.|Please accept the membership terms first.
Kama akaunti ipo, angalia barua pepe yako.|If you have an account, check your email.
Manenosiri hayafanani.|Passwords do not match.
Nenosiri limebadilishwa.|Password changed.
Andika jina lako kamili.|Enter your full name.
Manenosiri hayafanani. Rudia tena.|Passwords do not match. Try again.
Angalia barua pepe yako. Baada ya kuthibitisha, rudi hapa uingie.|Check your email. Once verified, return here to log in.
Kagua namba yako ya simu.|Check your phone number.
Hatukuweza kuthibitisha. Kagua historia kabla ya kurudia.|We couldn't verify payment. Check your history before retrying.
Malipo yamethibitishwa.|Payment confirmed.
Malipo hayajakamilika.|Payment incomplete.
Angalia ombi kwenye simu yako.|Check your phone for the payment prompt.
Kiungo kianze na https://|The link must start with https://
Ombi limepokelewa.|Request received.
Taarifa zimehifadhiwa.|Changes saved.
Ondoa taarifa hii?|Remove this item?
Hali ya malipo imesasishwa.|Payment status updated.`
    .split("\n")
    .map((row) => row.split("|")),
);
export const t = (x) => (en ? (copy.get(x) ?? x) : x);
export function localize(root) {
  if (!en) return;
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const n = nodes.currentNode;
    if (
      n.parentElement.closest(
        "[translate=no],.course h2,.member b,.bubble b,.bubble,.lang",
      )
    )
      continue;
    const v = n.data.trim();
    if (copy.has(v)) n.data = n.data.replace(v, copy.get(v));
  }
  for (const key of ["placeholder", "aria-label"])
    root
      .querySelectorAll("[" + key + "]")
      .forEach((x) => x.setAttribute(key, t(x.getAttribute(key))));
}
