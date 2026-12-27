import {initial,storefront} from "./catalog.js";
let catalog=initial;
let requested=Number(new URLSearchParams(location.search).get("course"))||0;
let communityPage=false;
function goPublic(id=0,community=false,push=true){
  communityPage=community;
  requested=id;
  sessionStorage.removeItem("de:courseIntent");
  if(push&&!native) history.pushState({}, "",id?"?course="+id:community?"?community=1":"/");
  screen="welcome"; render();
}
function intent(){
  try{return JSON.parse(sessionStorage.getItem("de:courseIntent")||"null")}catch{return null}
}
window.addEventListener("popstate",()=>{
  const q=new URLSearchParams(location.search);
  if(!user&&!recovering)goPublic(Number(q.get("course"))||0,q.has("community"),false);
});
import {community,shell} from "./community.js";
let groupChat;
import { en, t, change, localize } from "./language.js";
import { englishTerms } from "./terms.js";
import { version, terms } from "./terms.js";

let sdk;
import glyph from "./glyph.json";
const $ = (x) => document.querySelector(x),
  main = $("main"),
  toast = $("aside");
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const ic = (x) =>
  '<i aria-hidden="true">' +
  String.fromCodePoint(glyph[x] || glyph.star) +
  "</i>";
const btn = (a, t, c = "wide") =>
  '<button type="button" class="' +
  c +
  '" data-action="' +
  a +
  '">' +
  t +
  "</button>";
const input = (k, t, type = "text", v = "", rules = "required") =>
  "<label>" +
  t +
  '<input name="' +
  k +
  '" type="' +
  type +
  '" value="' +
  esc(v) +
  '" ' +
  rules +
  "></label>";
const form = (k, body, label, cls = "") =>
  '<form class="' +
  cls +
  '" data-op="' +
  k +
  '">' +
  body +
  '<button class="' +
  (cls ? "" : "wide") +
  '">' +
  label +
  "</button></form>";
const dt = (t) =>
  new Date(t).toLocaleString(en ? "en-GB" : "sw-TZ", {
    timeZone: "Africa/Dar_es_Salaam",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const tile = (a, i, t, d) =>
  btn(
    a,
    ic(i) + "<span>" + t + "<small>" + d + "</small></span>›",
    "wide tile",
  );
let db,
  state,
  user,
  screen = "welcome",
  stream,
  timer,
  epoch = 0,
  authEpoch = 0,
  busy = false,
  edit,
  filter = "replays",
  mode = "login";
const tabs = [
  ["home", "home", "Mwanzo"],
  ["sessions", "play-circle", "Vipindi"],
  ["chat", "chatbubbles", "Chat"],
  ["pay", "wallet", "Malipo"],
  ["me", "person", "Wasifu"],
];
const translateNotice = t;
function notice(t) {
  clearTimeout(timer);
  toast.hidden = false;
  toast.textContent = translateNotice(t);
  timer = setTimeout(() => (toast.hidden = true), 5500);
}
function fail(e) {
  let m = e.message || "";
  if (m === "session_changed") return;
  if (m.includes("session_revoked"))
    return notice(
      tr("Session ended. Log in again.", "Kipindi kimeisha. Ingia tena."),
    );
  if (m.includes("recent_login"))
    return notice(
      tr(
        "Log out and log back in before deleting.",
        "Toka kisha ingia tena kabla ya kufuta.",
      ),
    );
  if (m.includes("need_mfa")) return;
  if (m.includes("confirm_email")) return notice(tr("Verify your email before signing in.", "Thibitisha barua pepe yako kabla ya kuingia."));
  if (e.code?.startsWith("mfa_"))
    return notice(
      tr(
        "Authenticator setup unavailable. Check your account settings.",
        "Huduma ya authenticator haipatikani. Kagua mipangilio.",
      ),
    );
  if(m==="stale"||m.includes("stale"))return notice(tr("Settings changed. Refresh and review the current amounts.","Mipangilio imebadilika. Gusa Refresh kisha hakiki kiasi upya."));
  if(m.includes("creator_retention_review"))return notice(tr("Contact support to review course files and outstanding earnings before deletion.","Wasiliana na msaada ili kukagua faili za kozi na mapato kabla ya kufuta akaunti."));
  if (m.includes("pending_payment"))
    return notice(
      tr(
        "Resolve the pending payment before deletion.",
        "Kamilisha uhakiki wa malipo kwanza.",
      ),
    );
  if (m.includes("account_blocked"))
    return notice(
      tr(
        "Account blocked. Contact support.",
        "Akaunti imezuiwa. Wasiliana na msimamizi.",
      ),
    );
  notice(
    e.code === "23505"
      ? "Kumbukumbu imetumika au una ombi linalosubiri uhakiki."
      : /confirm/i.test(m)
        ? "Thibitisha barua pepe yako, kisha ingia tena."
        : /Invalid login/.test(m)
          ? "Barua pepe au nenosiri si sahihi."
          : /slow/.test(m)
            ? "Subiri sekunde moja."
            : /expired/.test(m)
              ? "Muda wako umeisha. Fungua Malipo."
              : /rate limit/.test(m)
                ? "Subiri kidogo kabla ya kujaribu tena."
                : "Imeshindikana. Kagua taarifa na mtandao, kisha jaribu tena.",
  );
}
// Discard protected UI and pending results immediately when access is lost.
function clearSession(destination = "login") {
  authEpoch++;
  state = user = null;
  setup = factor = null;
  devices = [];
  recovering = false;
  paymentDraft = null;
  draft = edit = chosen = undefined;
  activeTransfer?.();
  document.querySelectorAll("dialog").forEach((x) => x.close());
  localStorage.removeItem("de:oauth");
  screen = destination;
  render();
}
async function endSession(reason) {
  clearSession(reason === "confirm_email" ? "resend" : "login");
  try {
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch {
    sessionStore.removeItem("sb-" + new URL(PUBLIC_URL).hostname.split(".")[0] + "-auth-token");
  }
  // Sign-out is local: other TIDA devices are not signed out.
}
async function rpc(op = "read", data = {}) {
  const stamp = authEpoch;
  const r = await db.rpc("cp_app", { op, data });
  if (stamp !== authEpoch) throw Error("session_changed");
  if (r.data?.join && r.data?.returning && state?.me) {
    await endSession();
    throw Error("removed");
  }
  if (r.error?.message.includes("need_mfa")) {
    authEpoch++;
    state = null;
    setup = null;
    document.querySelectorAll("dialog").forEach((x) => x.close());
    screen = "verify2";
    render();
    await factors();
    if (screen === "verify2") render();
    throw r.error;
  }
  if (r.error && /account_blocked|session_revoked|confirm_email/.test(r.error.message)) {
    verifyEmail = user?.email || "";
    await endSession(r.error.message.includes("confirm_email") ? "confirm_email" : r.error.message);
  }
  if (r.error) throw r.error;
  return r.data;
}
const brand = `<button type="button" class="brand" data-action="start"><span class="mark"></span><span>Digital <em>Elites</em><small>BY CREATIVE PRO’S</small></span></button>`;
function cover() {
  return '<div class="poster artFallback">' + ic("play-circle") + "</div>";
}
const agreement = () =>
  `<div class="agreement"><label><input type="checkbox" required name="terms" value="${version}"> Nimesoma na kukubali</label> ${btn("terms", "masharti ya uanachama", "clear")}</div>`;
const googleButton = () =>
  btn("google", "<strong>G</strong> Endelea kwa Google", "wide google");
function showDialog(html) {
  const dialog = document.createElement("dialog");
  dialog.innerHTML = html + btn("close", "Funga", "wide soft");
  dialog.querySelector("[data-action=close]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  localize(dialog);
  document.body.append(dialog);
  dialog.showModal();
  dialog.scrollTop = 0;
  return dialog;
}
async function google() {
  if (screen === "register" && !$("input[name=terms]")?.checked)
    return notice("Soma na ukubali masharti kabla ya kujisajili.");
  const r = await fetch(PUBLIC_URL + "/auth/v1/settings", {
    headers: { apikey: PUBLIC_KEY },
  });
  if (!r.ok) throw Error("settings");
  if (!(await r.json()).external?.google)
    return notice("Google bado haijawashwa. Tumia barua pepe kwa sasa.");
  if (screen === "login") {
    const dialog = showDialog(
      "<h2>Endelea kwa Google</h2><p>Kama huna akaunti, Google itaanza usajili wako.</p>" +
        agreement() +
        btn("proceed", "Endelea kwa Google"),
    );
    dialog.querySelector("[data-action=proceed]").onclick = () => {
      if (!dialog.querySelector("input").reportValidity()) return;
      dialog.close();
      run("oauth");
    };
    dialog.querySelector("[data-action=terms]").onclick = () =>
      showDialog(en ? englishTerms : terms);
  } else await oauth();
}
const bundled = location.hostname === "creativepros.invalid";
const hostedAndroid = location.origin === "https://digital-elites.vercel.app" &&
  /\bDigitalElitesAndroid\/\d+\b/.test(navigator.userAgent);
const native = !DE_LOCAL && (bundled || hostedAndroid);
async function oauth() {
  await ensureClient();
  const pkce = window.DEClient(PUBLIC_URL, PUBLIC_KEY, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
  });
  const { data, error } = await pkce.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: native
        ? "tz.digitalelites.community://auth/callback"
        : (location.origin === "https://digital-elites.vercel.app"
            ? location.origin
            : SITE) + "/",
      skipBrowserRedirect: true,
    },
  });
  if (error) throw error;
  if (!data?.url) throw Error("oauth_unavailable");
  localStorage.setItem("de:oauth", version);
  location.assign(data.url);
}
window.receiveCode = async (code) => {
  if (!native || localStorage.getItem("de:oauth") !== version || typeof code !== "string" || !code.trim()) return;
  try {
    await ensureClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (error) throw error;
    await init();
  } catch (e) {
    fail(e);
  }
};
let devices = [],
  factor,
  setup,
  recovering = false,
  verifyEmail = "",
  checkingAccess = false;
window.guardUpdated = () => {
  if (screen === "security") render();
  checkAccess();
};
const sessionStore = {
  getItem: (k) => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  setItem(k, v) {
    const memory = sessionStorage.getItem("de:temp") === "1";
    (memory ? sessionStorage : localStorage).setItem(k, v);
    (memory ? localStorage : sessionStorage).removeItem(k);
  },
  removeItem(k) {
    sessionStorage.removeItem(k);
    localStorage.removeItem(k);
  },
};
function privacy() {
  return showDialog(
    en
      ? `<h2>Privacy policy</h2><p>Digital Elites by Creative PRO’S · 24 December 2026</p><h3>What we use</h3><p>We use your email, profile, consent, payment history, learning progress, session dates and device type to deliver membership, secure access and resolve support requests. This device stores language, preferences and login tokens. Choosing temporary access limits token storage to this browser session. Android checks your screen lock locally. We do not receive biometric data.</p><h3>Who can see it</h3><p>Members see your display name and chat messages. Administrators manage members, content and payment records. We use Supabase for accounts and storage, Vercel for hosting and Snippe for payment requests including name, email and phone. Google provides authorised details if enabled. Authentication is shared with TIDA services.</p><h3>Your choices</h3><p>Use Profile → Security to disconnect devices or delete a member profile. We remove messages, progress, profile, device and consent records on deletion. Payment and administration logs remain for accounting and dispute review. This does not delete other TIDA accounts. Contact tidatzsupport@gmail.com for access, corrections, retention or erasure requests.</p>`
      : `<h2>Sera ya faragha</h2><p>Digital Elites by Creative PRO’S · 24 Desemba 2026</p><h3>Matumizi</h3><p>Tunatumia barua pepe, wasifu, ridhaa, malipo, maendeleo ya masomo, tarehe za kuingia na aina ya kifaa kutoa na kulinda huduma. Kifaa huhifadhi lugha, mapendeleo na taarifa za kuingia. Ukiondoa chaguo la kukumbukwa, taarifa za kuingia huhifadhiwa kwa kipindi hiki cha kivinjari tu. Android hukagua kufuli kwenye simu. Hatupokei taarifa za kibayometriki.</p><h3>Wanaoziona</h3><p>Wanachama wanaona jina na ujumbe wa gumzo. Wasimamizi husimamia wanachama, maudhui na taarifa za malipo. Supabase huhifadhi taarifa na akaunti, Vercel huendesha huduma na Snippe hushughulikia malipo kwa jina, barua pepe na simu. Google ikiwashwa hutupatia taarifa ulizoruhusu. Akaunti ya kuingia hutumiwa pia na huduma za TIDA.</p><h3>Chaguo lako</h3><p>Wasifu → Usalama hukuwezesha kuondoa vifaa au kufuta uanachama. Ujumbe, maendeleo, wasifu, historia ya vifaa na ridhaa hufutwa. Kumbukumbu za malipo na usimamizi hubaki kwa hesabu na migogoro. Huduma nyingine za TIDA hazifutwi. Kwa maombi ya kuona, kusahihisha au kufuta taarifa wasiliana na tidatzsupport@gmail.com.</p>`,
  );
}
const codeInput = () =>
  input(
    "code",
    tr("6-digit code", "Msimbo wa tarakimu 6"),
    "text",
    "",
    "required pattern=[0-9]{6} inputmode=numeric autocomplete=one-time-code maxlength=6",
  );
const secTitle = () => tr("Account security", "Usalama wa akaunti");
function securityView() {
  const ours = factor?.friendly_name?.startsWith("Digital Elites ");
  return `<section class="security"><div class="eyebrow">Digital Elites</div><h1>${secTitle()}</h1>
 <article><h3>${ic("shield-checkmark")} ${tr("Two-step verification", "Uthibitisho wa hatua mbili")}</h3>
 <p>${factor ? tr("Authenticator enabled", "Authenticator imewashwa") : tr("Use a code from your authenticator app after your password.", "Baada ya nenosiri, tumia msimbo wa app ya uthibitisho.")}</p>
 ${factor ? (ours ? btn("disable2", tr("Turn off 2FA", "Zima 2FA"), "wide soft") : "") : btn("enable2", tr("Set up 2FA", "Weka 2FA"))}
 ${native && window.DeviceGuard ? btn("guard", window.DeviceGuard.enabled() ? tr("Turn off app lock", "Zima kufuli la app") : tr("Use fingerprint or screen lock", "Tumia alama ya kidole au kufuli la simu"), "wide soft") : ""}
 ${btn("resetLink", tr("Email password reset link", "Tuma kiungo cha kubadili nenosiri"), "wide clear")}</article>
 <article><h3>${tr("Devices & sign-in history", "Vifaa na historia ya kuingia")}</h3>
 <small>${tr("Last 30 Digital Elites sessions · EAT", "Vipindi 30 vya karibuni · EAT")}</small>
 ${devices.map((x) => `<div class="device"><div><strong>${esc(x.device)} · ${x.here ? tr("This device", "Kifaa hiki") : x.valid ? tr("Active", "Hai") : tr("Ended", "Imeisha")}</strong><small>${dt(x.started)}</small><small>${tr("Last seen", "Mwisho")} · ${dt(x.seen)}</small></div>${x.valid && !x.here ? btn("end:" + x.sid, tr("Disconnect", "Ondoa"), "soft") : ""}</div>`).join("")}</article>
 ${btn("privacy", tr("Privacy policy", "Sera ya faragha"), "wide soft")}
 ${!state.me.admin ? btn("removeSelf", tr("Delete my membership", "Futa uanachama wangu"), "wide clear danger") : ""}</section>`;
}
function challengeView() {
  return (
    '<section class="narrow security"><h1>' +
    tr("Two-step verification", "Uthibitisho wa hatua mbili") +
    "</h1>" +
    (setup
      ? "<p>" +
        tr(
          "Scan or enter this key in your authenticator. Keep it private and back up your authenticator before continuing.",
          "Changanua au ingiza ufunguo huu kwenye authenticator. Ufiche na uhifadhi nakala salama ya authenticator kabla ya kuendelea.",
        ) +
        '</p><img class="qr" src="' +
        esc(setup.qr_code) +
        '" alt="QR"><code>' +
        esc(setup.secret) +
        "</code>"
      : "<p>" +
        tr(
          "Enter the code from your authenticator.",
          "Ingiza msimbo kutoka kwenye authenticator.",
        ) +
        "</p>") +
    form("verify2", codeInput(), tr("Verify", "Thibitisha")) +
    btn(
      setup ? "cancel2" : "logout",
      setup ? tr("Cancel", "Ghairi") : "Toka",
      "wide soft",
    ) +
    "</section>"
  );
}
async function factors() {
  const r = await db.auth.mfa.listFactors();
  if (r.error) throw r.error;
  factor = r.data.totp.find((f) => f.status === "verified");
}
async function openSecurity() {
  await factors();
  devices = await rpc("security");
  screen = "security";
  render();
}
// Clear cached paid data, including dialogs and media, before any network retry.
function lockPaid() {
  if (!state?.me || (!state.market && !state.active && !state.me.admin && !state.sessions?.some(s=>s.course_access))) return;
  authEpoch++;
  activeTransfer?.();
  document.querySelectorAll("dialog").forEach(x => {x.close(); x.replaceChildren()});
  draft = edit = chosen = undefined;
  const scoped=!!state.market;
  state = {me:{...state.me, admin:false, owner:false}, active:false,
           sessions:[], payments:[], viewing:{}, members:[],...(scoped?{market:{}}:{})};
  screen = scoped?"sessions":"home";
  filter="replays";
  render();
  notice(tr("Access paused. Refresh to verify membership.", "Huduma zimesitishwa. Bonyeza Refresh kuhakiki uanachama."));
}
function expirePaid() {
  if(!state?.active||(!state.market&&state.me?.admin)||!(Date.parse(state.me?.expires)<=Date.now()))return;
  const scoped=!!state.market;
  const target=screen==="course"&&currentLesson()?.kind!=="community"?"entry":
    ["studio","student","saved","admin","me"].includes(screen)?"entry":"sessions";
  lockPaid();
  if(scoped&&user&&navigator.onLine){
    const stamp=authEpoch;
    queueMicrotask(()=>{if(stamp===authEpoch&&user)sync("read",{},target).catch(fail)});
  }
}
setInterval(expirePaid, 1000);
window.addEventListener("offline", lockPaid);
async function checkAccess() {
  expirePaid();
  if (document.hidden || !state?.me || !db || busy || checkingAccess) return;
  checkingAccess = true;
  try {
    const snapshot = state;
    if(snapshot.market && ["studio","moderation","admin"].includes(screen)){
      const fresh=await rpc();
      if(state===snapshot && (fresh.market?.moderator!==snapshot.market.moderator || fresh.market?.owner!==snapshot.market.owner ||
         fresh.me?.admin!==snapshot.me.admin || fresh.market?.creator?.status!==snapshot.market.creator?.status))lockPaid();
    }else if(screen==="course" && currentLesson()?.course_access){
      const current=currentLesson();
      const fresh=await rpc();
      if(state===snapshot && !fresh?.sessions?.some(s=>s.id===current.id && s.course_access && (s.video||s.url)===(current.video||current.url)))lockPaid();
    } else if (snapshot.me.admin) {
      const fresh = await rpc();
      if (state === snapshot && (!fresh?.me?.admin || (snapshot.active&&!fresh.active) || (snapshot.market?.owner&&!fresh.market?.owner))) lockPaid();
    } else {
      await rpc("check_access");
      if (state === snapshot && snapshot.active) {
        const result = await db.rpc("cp_active");
        if (state === snapshot && (result.error || result.data !== true)) lockPaid();
      }
    }
  } catch (e) {
    if (/account_blocked|session_revoked|confirm_email/.test(e.message || "")) fail(e);
    else if (e.message?.includes("need_mfa")) await init().catch(fail);
    else if (e.message !== "session_changed") lockPaid();
  } finally {
    checkingAccess = false;
  }
}
document.addEventListener("visibilitychange", checkAccess);
setInterval(checkAccess, 30000);

let resendAfter = 0;
function auth() {
  if (screen === "resend")
    return (
      '<section class="narrow"><h1>' +
      tr("Verify your email", "Thibitisha barua pepe") +
      "</h1>" +
      form(
        "resend",
        input("email", "Barua pepe", "email", verifyEmail),
        tr("Resend confirmation", "Tuma uthibitisho tena"),
      ) +
      btn("login", "Rudi kuingia", "wide clear") +
      "</section>"
    );
  if (screen === "forgot")
    return (
      '<section class="narrow"><h1>Umesahau nenosiri?</h1><p>Tumia barua pepe uliyosajilia akaunti yako. Utapokea kiungo cha kuweka nenosiri jipya.</p>' +
      form("forgot", input("email", "Barua pepe", "email"), "Tuma kiungo") +
      btn("login", "Rudi kuingia", "wide clear") +
      "</section>"
    );
  const reg = screen === "register";
  return `<section class="sign"><div class="photo ${reg ? "join" : "login"}"></div><div class="fields"><h1>${reg ? "Fungua akaunti" : tr("Sign in to your courses","Ingia kwenye kozi")}</h1>${reg ? "" : "<p>"+tr("TSh 2,000 per calendar month. No automatic charges.","TSh 2,000 kwa mwezi wa kalenda. Hakuna makato ya moja kwa moja.")+"</p>"}${googleButton()}<p class="divider">au kwa barua pepe</p>${form(screen, (reg ? input("name", "Jina kamili", "text", "", 'placeholder="Jina lako" required minlength=2 maxlength=60 autocomplete=name') : "") + input("email", "Barua pepe", "email", "", 'required placeholder="Barua pepe" autocomplete=email') + input("password", "Nenosiri", "password", "", 'required minlength=8 placeholder="Angalau herufi 8" autocomplete=' + (reg ? "new-password" : "current-password")) + (reg ? input("confirm", "Thibitisha nenosiri", "password", "", 'required placeholder="Rudia nenosiri" autocomplete=new-password') : "") + '<div class="line">' + "" + (reg ? "" : btn("forgot", "Umesahau nenosiri?", "clear eye")) + "</div>" + (reg ? agreement() : '<label class="remember"><input type="checkbox" name="remember" checked> ' + tr("Keep me signed in", "Nikumbuke kwenye kifaa hiki") + "</label>"), reg ? "Jisajili" : "Ingia")}<div class="switch">${reg ? "Una akaunti?" : "Huna akaunti?"} ${btn(reg ? "login" : "register", reg ? "Ingia" : "Jisajili", "clear")}</div>${reg ? "" : btn("emailCheck", tr("Resend confirmation", "Tuma uthibitisho tena"), "clear wide")}${btn("privacy", tr("Privacy policy", "Sera ya faragha"), "wide clear")}</div></section>`;
}
function filters(kind) {
  return (
    '<div class="search">' +
    ic("search-outline") +
    '<input type="search" placeholder="Tafuta ' +
    kind +
    '" aria-label="Tafuta ' +
    kind +
    '"></div><p id="nothing" hidden>Hakuna matokeo.</p>'
  );
}
const tr = (a, b) => (en ? a : b);
const storeMedia = () => db.storage.from("de-recordings");
function roleButton(m) {
  if (m.owner) return "<small>" + tr("Owner", "Mmiliki") + "</small>";
  if (m.id === user.id) return "";
  return btn(
    "role:" + m.id,
    m.admin
      ? tr("Remove admin", "Ondoa usimamizi")
      : tr("Make admin", "Mpe usimamizi"),
    "soft role",
  );
}
let chosen,
  originScreen = "sessions",
  detachPlayer,
  queue = Promise.resolve();
const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function playbackPreference(key, fallback) {
  try { return localStorage.getItem("de:" + key) ?? fallback; }
  catch { return fallback; }
}
function savePlaybackPreference(key, value) {
  try { localStorage.setItem("de:" + key, String(value)); } catch {}
}
let playbackRate = Number(playbackPreference("playbackRate", "1"));
if (!playbackRates.includes(playbackRate)) playbackRate = 1;
let playNext = playbackPreference("playNext", "0") === "1";
let autoStartLesson = null;
function playerTools(next) {
  const pipLabel = tr("Picture-in-picture", "Picha ndani ya picha");
  return `<div class="playerTools" aria-label="${tr("Playback settings", "Mipangilio ya video")}">
    <label>${tr("Speed", "Kasi")} <select id="playbackRate" aria-label="${tr("Playback speed", "Kasi ya video")}">${playbackRates.map(rate => `<option value="${rate}" ${rate === playbackRate ? "selected" : ""}>${rate}×</option>`).join("")}</select></label>
    ${next ? `<label><input type="checkbox" id="playNext" ${playNext ? "checked" : ""}> ${tr("Auto next", "Somo lifuatalo moja kwa moja")}</label>` : ""}
    <button type="button" class="soft" id="pipToggle" hidden>${pipLabel}</button>
  </div>`;
}
const record = (s) => state.viewing?.[s.id] || {};
const keyOf = (s) => (s.series ? "s:" + s.series.toLowerCase() : "id:" + s.id);
const partsOf = (s) =>
  state.sessions
    .filter((x) => x.replay && keyOf(x) === keyOf(s))
    .sort((a, b) => a.part - b.part);
const currentLesson = () =>
  state?.sessions?.find((x) => x.replay && x.id === chosen);
const clockTime = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function percent(list) {
  const score = list.reduce((sum, s) => {
    const p = record(s);
    return (
      sum +
      (p.done ? 1 : p.duration ? Math.min(0.99, p.seconds / p.duration) : 0)
    );
  }, 0);
  return score === list.length
    ? 100
    : Math.min(99, Math.round((score * 100) / list.length));
}
function resumable(list) {
  const left = list.filter((x) => !record(x).done);
  return (
    left
      .filter((x) => record(x).seconds > 0)
      .sort(
        (a, b) => Date.parse(record(b).touched) - Date.parse(record(a).touched),
      )[0] ||
    left[0] ||
    list[0]
  );
}
function continueTile(items) {
  for (const s of items
    .filter((x) => (x.course_access ?? state.active) && record(x).touched)
    .sort(
      (a, b) => Date.parse(record(b).touched) - Date.parse(record(a).touched),
    )) {
    const list = partsOf(s);
    if (percent(list) === 100) continue;
    const next = resumable(list);
    return tile(
      "lesson:" + next.id,
      "play-circle",
      tr("Continue watching", "Endelea kutazama"),
      esc(next.series || next.title) +
        " · " +
        percent(list) +
        "%" +
        (next.part ? " · " + unitLabel(next) + " " + next.part : ""),
    );
  }
  return "";
}
function library(items, limit = Infinity) {
  const courses = new Map();
  for (const x of items) if (!courses.has(keyOf(x))) courses.set(keyOf(x), x);
  return Array.from(courses.values())
    .slice(0, limit)
    .map((s) => {
      const list = partsOf(s),
        next = resumable(list),
        pct = percent(list),
        art = list.find((x) => x.course_cover) || list.find((x) => x.cover);
      const title = s.series || s.title,
        keywords = list
          .map((x) => x.title + " " + (x.instructor || ""))
          .join(" ");
      return `<article class="course openCourse" data-action="lesson:${next.id}" data-item="course" data-keywords="${esc(keywords)}">${art ? '<img alt="" class="poster" loading="lazy" data-cover="' + esc(art.course_cover || art.cover) + '">' : publicPoster(s)}
 <small>${list.length} ${tr(list.length === 1 ? "lesson" : "lessons", "masomo")}${!state.market||s.course_access?" · "+pct+"%":""}</small><h2 translate="no">${esc(title)}</h2>
 ${next.instructor ? '<p translate="no">' + esc(next.instructor) + "</p>" : ""}
 ${pricing(s)}${!state.market||s.course_access?'<progress value="'+pct+'" max="100"></progress>':""}${btn("lesson:" + next.id, state.market&&s.course_access?(pct===100?tr("Review course","Rudia kozi"):tr("Start learning","Soma kozi")):state.market&&s.price?tr("Buy course","Nunua kozi"):pct === 100 ? tr("Review course", "Rudia kozi") : pct ? tr("Continue watching", "Endelea kutazama") : tr("View course", "Fungua kozi"))}</article>`;
    })
    .join("");
}
const money=n=>"TSh "+Number(n).toLocaleString("en-US");
function pricing(s){
  if(!s?.product)return "";
  const own=state.orders?.find(o=>o.member===user.id&&o.product===s.product&&["Inasubiri","Imethibitishwa"].includes(o.status));
  const text=s.kind==="community"?"Digital Elites Community":s.kind==="free"?tr("Free","Bure"):own?.status==="Imethibitishwa"?tr("Purchased · lifetime access","Umenunua · bila kikomo"):s.price?money(s.price):tr("Price not set","Bei haijawekwa");
  return '<p class="deCost">'+esc(text)+'</p>';
}
let courseService=null,courseServiceBusy=false;
async function checkCourseService(){
 if(courseServiceBusy)return;
 courseServiceBusy=true;const stamp=authEpoch;let next=false;
 try{
  const r=await fetch(endpoint+"?course=1",{signal:AbortSignal.timeout(8000),cache:"no-store"});
  next=r.ok&&(await r.json()).status==="ready";
 }catch{}
 finally{courseServiceBusy=false;courseService=next;
  if(stamp===authEpoch&&screen==="course")render();
 }
}
function checkout(s){
  if(s.published===false)return "<p>"+tr("Unpublished","Haijachapishwa")+"</p>";
  if(s.course_access)return "<p>"+tr("Lesson unavailable.","Somo halipatikani.")+"</p>";
  if(s.kind==="free")return btn("market:enroll:"+s.product,tr("Enroll free","Jiandikishe bure"));
  if(!s.product||!s.price)return btn("pay",tr("Join the Community","Jiunge na Community"));
  const order=state.orders?.find(o=>o.member===user.id&&o.product===s.product);
  if(order?.status==="Inasubiri"&&order.ref)
    return '<article>'+tr("Payment pending","Malipo yanasubiri")+' · '+money(order.amount)+btn("courseCheck",tr("Check payment","Kagua malipo"))+'</article>';
  if(courseService!==true){
    if(courseService===null&&!courseServiceBusy)checkCourseService();
    return '<article class="deCheckoutStatus" role="status">'+(courseService===null?tr("Checking course checkout…","Inakagua malipo ya kozi…"):tr("Course checkout is not available right now. Previously purchased courses remain accessible.","Malipo ya kozi hayapatikani kwa sasa. Kozi ulizonunua bado zinapatikana.")+btn("retryCoursePayment",tr("Check again","Kagua tena"),"soft"))+'</article>';
  }
  return '<article class="deBuy"><h2>'+tr("Buy this course","Nunua kozi hii")+'</h2><p>'+tr("One payment for lifetime access. Community membership is separate.","Lipa mara moja, soma bila kikomo. Uanachama wa Community ni tofauti.")+'</p>'+
    (["Imekataliwa","Imerejeshwa"].includes(order?.status)?'<p>'+tr(order?.status==="Imerejeshwa"?"Previous payment was reversed.":"Previous payment failed.",order?.status==="Imerejeshwa"?"Malipo yaliyopita yalirejeshwa.":"Malipo yaliyopita hayakufaulu.")+'</p>':"")+
    (order?.status==="Inasubiri"?'<p>'+tr("Request pending. If charged, contact support before retrying.","Ombi linasubiri. Kama umekatwa pesa, wasiliana na msaada kabla ya kujaribu tena.")+'</p>':"")+
    form("courseBuy",input("first",tr("First name","Jina la kwanza"),"text","","required maxlength=59")+input("last",tr("Last name","Jina la mwisho"),"text","","required maxlength=59")+input("phone",tr("Mobile money number","Namba ya malipo"),"tel","","required autocomplete=tel placeholder=07XXXXXXXX"),
    tr("Pay with Snippe · ","Lipa kwa Snippe · ")+money(order?.status==="Inasubiri"?order.amount:s.price))+'</article>';
}
function courseHistory(admin=false){
 const list=(state.orders||[]).filter(o=>admin||o.member===user.id);
 if(!list.length)return "";
 return '<details class="receipts"><summary>'+tr("Course orders","Malipo ya kozi")+' ('+list.length+')</summary>'+list.map(o=>{
  const item=(state.sessions||[]).find(s=>s.product===o.product);
  return '<article><strong>'+esc(item?.series||item?.title||("#"+o.product))+'</strong><p>'+money(o.amount)+' · '+esc(o.status)+'</p><small>'+esc(dt(o.sent))+' · '+esc(o.ref||"—")+'</small></article>';
 }).join("")+'</details>';
}
function productSettings(){
 const unique=new Map((state.sessions||[]).filter(s=>s.replay&&s.product&&!s.creator_course).map(s=>[s.product,s]));
 if(!unique.size)return "";
 return '<details><summary>'+tr("Course prices and descriptions","Bei na maelezo ya kozi")+'</summary>'+Array.from(unique.values(),s=>
 '<article><h3>'+esc(s.series||s.title)+'</h3>'+(state.market&&!s.price?btn("market:community:"+s.product,tr("Publish to Tech Community","Chapisha kwa Community ya teknolojia"),"wide soft"):"")+form("priceSet",
 '<input type="hidden" name="pid" value="'+Number(s.product)+'">'+input("amount","TZS","number",s.price||"","required min=1 step=1 max=2147483647")+
 '<label>'+tr("Public description","Maelezo ya umma")+'<textarea name="details" maxlength="1500">'+esc(s.description)+'</textarea></label>',tr("Save and publish price","Hifadhi na chapisha bei"))+'</article>').join("")+'</details>';
}
async function coursePayment(d){
 const s=currentLesson(), stamp=authEpoch;
 if(!s?.price||!s.product||s.course_access)return;
 const pending=state.orders?.find(o=>o.member===user.id&&o.product===s.product&&o.status==="Inasubiri");
 const ref=pending?.ref, quote=pending?.amount??s.price;
 if(!ref&&courseService!==true)return notice(tr("Course checkout is closed.","Malipo ya kozi yamefungwa."));
 const body=ref?{ref}:{pid:s.product,quote,first:d.first.trim(),last:d.last.trim(),phone:d.phone.replace(/[ +()-]/g,"").replace(/^0/,"255")};
 if(!ref&&!/^255[67]\d{8}$/.test(body.phone))return notice(tr("Check phone number","Kagua namba ya simu"));
 if(!ref&&!confirm((s.series||s.title)+" · "+money(quote)+" · Snippe?"))return;
 const token=(await db.auth.getSession()).data.session?.access_token;
 if(!token||stamp!==authEpoch)return;
 let ok=false;
 try{
  const r=await fetch(endpoint+"?course=1",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(22000)});
  ok=r.ok;
 }finally{
  if(stamp===authEpoch){
   await sync("read",{},"course");
   if(!ok)notice(tr("Check payment status before retrying.","Kagua hali ya malipo kabla ya kujaribu tena."));
  }
 }
}

function details() {
  const s = currentLesson();
  if (!s) return btn("replays", tr("Back to recordings", "Rudi kwenye rekodi"));
  const list = partsOf(s),
    idx = list.indexOf(s),
    p = record(s),
    pct = percent(list),
    next = list[idx + 1];
  const name = s.instructor || list.find((x) => x.instructor)?.instructor;
  const label = unitLabel(s);
  const back = btn("courseBack", "‹ " + tr("Back", "Rudi"), "clear");
  const can = (s.course_access ?? state.active) && (s.video || s.url);
  const image = s.course_cover || s.cover
    ? '<img alt="" class="poster" data-cover="' + esc(s.course_cover || s.cover) + '">'
    : publicPoster(s);
  return `<section class="study"><div class="trail">${back}<span>${label} ${s.part || idx + 1} / ${list.length}</span></div>
 <div class="learn"><div class="lessonmain">
 <div class="screenbox${can && s.video ? "" : " fullPoster"}">${can && s.video ? '<video playsinline controls preload="metadata"></video>' : image}</div>
 <div id="mediaHint" role="status">${can && s.video && p.seconds && !p.done ? tr("Resume at ", "Endelea kuanzia ") + clockTime(p.seconds) : ""}</div>
 ${can && s.video ? playerTools(next) : ""}
 <div class="eyebrow" translate="no">${esc(s.series || tr("Recording", "Rekodi"))}</div>
 <h1 translate="no">${esc(s.title)}</h1>
 ${name ? `<div class="tutor"><b>${esc(Array.from(name)[0])}</b><div><small>${tr("Instructor", "Mkufunzi")}</small><strong translate="no">${esc(name)}</strong></div></div>` : ""}
 ${pricing(s)}${state.market&&s.product&&s.kind!=="community"?btn("market:save:"+s.product+":"+(state.market.saved?.includes(s.product)?"no":"yes"),state.market.saved?.includes(s.product)?tr("Remove bookmark","Ondoa kwenye nilizohifadhi"):tr("Save course","Hifadhi kozi"),"soft"):""}${s.description?"<p>"+esc(s.description)+"</p>":""}
 ${!can ? checkout(s) : s.video ? "" : '<a class="wide" target="_blank" rel="noopener noreferrer" href="' + esc(s.url) + '">' + tr("Open external video", "Fungua video ya nje") + "</a><small>" + tr("Mark the lesson complete when you return.", "Ukirudi, weka alama kuwa umemaliza.") + "</small>"}
 ${can ? `<div class="learnActions">${btn("complete", p.done ? tr("✓ Completed", "✓ Imekamilika") : tr("Mark complete", "Nimemaliza"), "soft")}${next ? btn("lesson:" + next.id, s.unit === "day" ? tr("Next day →", "Siku ijayo →") : tr("Next part →", "Inayofuata →")) : ""}</div>` : ""}
 </div><article class="chapters"><div class="line"><h2>${tr("Course progress", "Maendeleo ya kozi")}</h2><b id="pct">${pct}%</b></div><progress max="100" value="${pct}"></progress>
 ${list.map((x, i) => btn("lesson:" + x.id, `${x.cover ? '<img alt="" loading="lazy" data-cover="' + esc(x.cover) + '">' : ""}<b>${record(x).done ? "✓" : String(x.part || 1).padStart(2, "0")}</b><span translate="no">${esc(x.title)}<small>${record(x).done ? tr("Completed", "Imekamilika") : i === idx ? tr("Current lesson", "Somo la sasa") : record(x).seconds ? clockTime(record(x).seconds) : label + " " + (x.part || 1)}</small></span>${ic("play-circle")}`, "chapter clear " + (i === idx ? "selected" : ""))).join("")}
 </article></div></section>`;
}
function remember(s, seconds, duration, done) {
  const account = user.id,
    source = s.video || s.url;
  const data = {
    lesson: s.id,
    seconds: Math.floor(seconds),
    duration: Math.ceil(duration),
    done: !!(done || record(s).done),
    source,
  };
  state.viewing ??= {};
  state.viewing[s.id] = { ...data, touched: new Date().toISOString() };
  if ($("#pct")) {
    const pct = percent(partsOf(s));
    $("#pct").textContent = pct + "%";
    $(".chapters progress").value = pct;
  }
  queue = queue
    .then(async () => {
      if (user?.id !== account) return;
      await rpc("progress", data);
    })
    .catch(() => {
      if (user?.id === account)
        notice(
          tr(
            "Progress not synced. Check your connection.",
            "Maendeleo hayajahifadhiwa. Kagua mtandao.",
          ),
        );
    });
  return queue;
}
async function player() {
  const v = $(".screenbox video"),
    s = currentLesson();
  if (!v || !s) return;
  const hint = $("#mediaHint");
  const next = partsOf(s)[partsOf(s).indexOf(s) + 1];
  const startAutomatically = autoStartLesson === s.id;
  autoStartLesson = null;
  const speed = $("#playbackRate"),
    autoNext = $("#playNext"),
    pip = $("#pipToggle");
  v.defaultPlaybackRate = v.playbackRate = playbackRate;
  if (speed) speed.onchange = () => {
    const rate = Number(speed.value);
    if (!playbackRates.includes(rate)) return;
    playbackRate = rate;
    v.defaultPlaybackRate = v.playbackRate = rate;
    savePlaybackPreference("playbackRate", rate);
  };
  if (autoNext) autoNext.onchange = () => {
    playNext = autoNext.checked;
    savePlaybackPreference("playNext", playNext ? "1" : "0");
  };
  if (pip && document.pictureInPictureEnabled && typeof v.requestPictureInPicture === "function") {
    pip.hidden = false;
    pip.disabled = true;
    pip.onclick = async () => {
      try {
        if (document.pictureInPictureElement === v) await document.exitPictureInPicture();
        else await v.requestPictureInPicture();
      } catch { notice(tr("Picture-in-picture is unavailable on this device.", "Picha ndani ya picha haipatikani kwenye kifaa hiki.")); }
    };
  }
  let last = -1,
    ready = false;
  const save = (finish = false) => {
    if (
      !user ||
      !state ||
      !ready ||
      !Number.isFinite(v.duration) ||
      !v.duration ||
      (!finish && !v.currentTime)
    )
      return;
    const sec = Math.floor(v.currentTime);
    if (!finish && last === sec) return;
    last = sec;
    remember(s, v.currentTime, v.duration, finish);
  };
  const hide = () => {
    if (document.hidden) save();
  };
  document.addEventListener("visibilitychange", hide);
  detachPlayer = () => {
    document.removeEventListener("visibilitychange", hide);
    save();
    ready = false;
    v.pause();
    v.removeAttribute("src");
    v.load();
  };
  const problem = () => {
    if (v.isConnected && v.getAttribute("src"))
      hint.innerHTML = btn(
        "retryVideo",
        tr("Video unavailable · Retry", "Video haipatikani · Jaribu tena"),
        "clear",
      );
  };
  v.onloadedmetadata = () => {
    const p = record(s);
    if (p.seconds && !p.done && p.seconds < v.duration)
      v.currentTime = p.seconds;
    ready = true;
    v.playbackRate = playbackRate;
    if (pip && !pip.hidden) pip.disabled = false;
    if (startAutomatically) v.play().catch(() => {
      if (v.isConnected) hint.textContent = tr("Next lesson ready. Press play.", "Somo lifuatalo liko tayari. Bonyeza cheza.");
    });
  };
  v.onplay = () => (hint.textContent = "");
  v.ontimeupdate = () => {
    if (!v.paused && Math.abs(v.currentTime - last) >= 10) save();
  };
  v.onpause = () => save();
  v.onseeked = () => save();
  v.onended = () => {
    save(true);
    if (playNext && next && screen === "course" && v.isConnected) {
      autoStartLesson = next.video ? next.id : null;
      chosen = next.id;
      render();
      return;
    }
    render();
  };
  v.onerror = problem;
  try {
    const { data, error } = await storeMedia().createSignedUrl(s.video, 7200);
    if (error) throw error;
    if (!v.isConnected) return;
    v.src = data.signedUrl;
    if (s.cover || s.course_cover) {
      const art = await storeMedia().createSignedUrl(s.cover || s.course_cover, 3600);
      if (art.data && v.isConnected && v.paused) v.poster = art.data.signedUrl;
    }
  } catch {
    if (v.isConnected)
      hint.innerHTML = btn(
        "retryVideo",
        tr("Retry video", "Jaribu tena"),
        "clear",
      );
  }
}

function courseList(items, admin = false) {
  return [...items]
    .sort(
      (a, b) =>
        (a.series || "\uffff").localeCompare(b.series || "\uffff", undefined, {
          sensitivity: "base",
        }) || (a.part || 0) - (b.part || 0),
    )
    .map((x) => session(x, admin))
    .join("");
}
function publicPoster(s){
  return '<div class="deArtwork"><img class="deOriginal" data-public-art="'+Number(s.product||s.id)+'" alt="'+esc(s.series||s.title)+'" hidden>'+cover(s.title)+'</div>';
}
async function originalArt(img){
  const lesson=Number(img.dataset.publicArt);
  if(!Number.isSafeInteger(lesson)||lesson<1)return;
  let url;
  if(PUBLIC_URL==="https://fixture.supabase.co"){
    if(lesson!==2)return;
    url="/vibe-cover.jpg";
  }else{
    const post=async(path,payload)=>{
      const res=await fetch(PUBLIC_URL+path,{method:"POST",headers:{apikey:PUBLIC_KEY,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(9000),redirect:"error"});
      if(!res.ok)throw Error("cover");
      return res.json();
    };
    const file=await post("/rest/v1/rpc/de_cover",{lesson});
    if(!/^[a-f0-9-]{36}\.(jpg|jpeg|webp|png)$/.test(file||""))return;
    const {signedURL}=await post("/storage/v1/object/sign/de-recordings/"+file,{expiresIn:300});
    if(!signedURL?.startsWith("/object/sign/de-recordings/"+file+"?"))return;
    url=PUBLIC_URL+"/storage/v1"+signedURL;
  }
  if(!img.isConnected)return;
  img.onload=()=>{if(img.isConnected){img.hidden=false;img.nextElementSibling?.remove()}};
  img.src=url;
}
async function posters() {
  main.querySelectorAll("img[data-public-art]").forEach(img=>originalArt(img).catch(()=>{}));
  const imgs = Array.from(main.querySelectorAll("img[data-cover]"));
  if (!imgs.length) return;
  const { data } = await storeMedia().createSignedUrls(
    [...new Set(imgs.map((x) => x.dataset.cover))],
    3600,
  );
  for (const img of imgs) {
    const src = data?.find((x) => x.path === img.dataset.cover)?.signedUrl;
    if (src && img.isConnected && !img.dataset.preview) img.src = src;
  }
}
let draft, activeTransfer, uploadSdk;
const fileState = new WeakMap();
const unitLabel = (s) =>
  s.unit === "day" ? tr("Day", "Siku") : tr("Part", "Sehemu");
function fileBox(key, title, img = false, path = "") {
  return `<label class="uploadField">${title}<small>${img ? "JPG · PNG · WebP · 5 MiB" : "MP4 · WebM · 50 MiB"}</small>
 <input type="file" name="${key}" accept="${img ? "image/jpeg,image/png,image/webp" : "video/mp4,video/webm"}">
 <small class="fileStatus" aria-live="polite"></small>
 ${img ? '<img class="poster" alt="" ' + (path ? 'data-cover="' + esc(path) + '"' : "hidden") + ">" : ""}</label>`;
}
function partRow(i, n) {
  const base = i === 0 ? edit : null;
  return `<fieldset class="studio partRow"><legend>${unitLabel(draft)} ${n}</legend>
 ${i ? btn("dropPart", tr("Remove", "Ondoa"), "clear dropPart") : ""}
 ${input("title", tr("Lesson title", "Jina la somo"), "text", base?.title || "", "required minlength=3 maxlength=110")}
 ${input("part", tr("Sequence number", "Namba ya mpangilio"), "number", n, "required min=1 max=9999 step=1")}
 ${fileBox("movie", tr("Video file", "Faili la video"))}
 ${base?.video ? "<small>" + tr("Existing video retained unless replaced", "Video ya sasa itabaki usipoibadilisha") + "</small>" : ""}
 ${input("url", tr("Or HTTPS link", "Au kiungo cha HTTPS"), "url", base?.url || "", 'placeholder="https://…"')}
 ${fileBox("artwork", tr("Video cover", "Jalada la video"), true, base?.cover)}
 </fieldset>`;
}
function studioFields() {
  const names = [
    ...new Set(state.sessions?.map((x) => x.series).filter(Boolean)),
  ];
  const live = edit && !edit.replay;
  return `<div class="editorHead"><h1>${tr("Course studio", "Andaa kozi")}</h1></div><form data-op="publish" id="publish">
 <fieldset class="studio"><legend>${tr("Course details", "Taarifa za kozi")}</legend>
 <label>${tr("Publish as", "Chapisha kama")}<select name="replay"><option value="true">​${tr("Recording", "Rekodi")}</option><option value="false" ${live ? "selected" : ""}>${tr("Live meeting", "Mkutano wa moja kwa moja")}</option></select></label>
 ${input("series", tr("Course name", "Jina la kozi"), "text", draft.series || "", 'maxlength=90 list=seriesList placeholder="Founder Lab"')}
 <datalist id="seriesList">${names.map((x) => '<option value="' + esc(x) + '"></option>').join("")}</datalist>
 ${input("instructor", tr("Instructor name", "Jina la mkufunzi"), "text", draft.instructor || "", "maxlength=90")}
 ${input("starts", tr("Date & time · EAT", "Tarehe na saa · Tanzania"), "datetime-local", new Date((edit ? Date.parse(edit.starts) : Date.now()) + 10800000).toISOString().slice(0, 16))}
 <label>${tr("Numbering", "Mpangilio")}<select name="unit"><option value="part">${tr("Part 1, Part 2", "Sehemu 1, Sehemu 2")}</option><option value="day" ${draft.unit === "day" ? "selected" : ""}>${tr("Day 1, Day 2", "Siku 1, Siku 2")}</option></select></label>
 ${fileBox("courseArt", tr("Course cover", "Jalada la kozi"), true, draft.course_cover)}
 </fieldset>
 <div id="rows">${draft.numbers.map((n, i) => partRow(i, n)).join("")}</div>
 ${btn("addPart", "+ " + tr("Add another part", "Ongeza sehemu nyingine"), "wide soft")}
 <p class="help">${tr("Published lessons appear in Sessions → Recordings for members.", "Masomo yaliyochapishwa yataonekana kwenye Vipindi → Rekodi kwa wanachama.")}</p>
 <div id="transfer" hidden role="status"><strong></strong><progress max="100" value="0"></progress>${btn("cancelUpload", tr("Stop upload", "Sitisha upakiaji"), "soft")}</div>
 <button class="wide" type="submit">${tr("Publish", "Chapisha")}</button></form>${btn("admin", "Ghairi", "wide clear")}`;
}
function updateNumbers() {
  if (!$("#rows")) return;
  draft.numbers = Array.from(main.querySelectorAll(".partRow"), (row) => {
    const n = row.querySelector("[name=part]").value;
    row.querySelector("legend").textContent = unitLabel(draft) + " " + n;
    return n;
  });
  $("#publish [name=series]").required = draft.numbers.length > 1;
  $("[data-action=addPart]").textContent =
    "+ " +
    (draft.unit === "day"
      ? tr("Add another day", "Ongeza siku nyingine")
      : tr("Add another part", "Ongeza sehemu nyingine"));
}
main.addEventListener("input", (e) => {
  if (!$("#publish")) return;
  draft.batch = null;
  if (e.target.name === "unit") draft.unit = e.target.value;
  if (["unit", "part"].includes(e.target.name)) updateNumbers();
});
main.addEventListener("change", (e) => {
  if (!$("#publish")) return;
  const f = e.target.files?.[0];
  if (e.target.name === "series" && !edit) {
    const matches = (state.sessions || []).filter(
      (s) =>
        s.series &&
        s.series.toLowerCase() === e.target.value.trim().toLowerCase(),
    );
    const old = matches[0];
    if (old) {
      draft.unit = old.unit || "part";
      $("[name=unit]").value = draft.unit;
      if (draft.numbers.length === 1)
        $("[name=part]").value = Math.max(...matches.map((x) => x.part)) + 1;
      if (!$("[name=instructor]").value)
        $("[name=instructor]").value = old.instructor || "";
      updateNumbers();
    }
  }
  if (e.target.type !== "file") return;
  const status = e.target.parentElement.querySelector(".fileStatus");
  if (!f) {
    if (status) { status.textContent = ""; status.classList.remove("invalid"); }
    return;
  }
  const movie = e.target.name === "movie";
  const valid = f.size > 0 && f.size <= (movie ? 52428800 : 5242880) &&
    (movie ? /^video\/(mp4|webm)$/ : /^image\/(jpeg|png|webp)$/).test(f.type);
  if (status) {
    status.classList.toggle("invalid", !valid);
    status.textContent = valid
      ? `${f.name} · ${(f.size / 1048576).toFixed(1)} MiB · ${tr("Ready", "Tayari")}`
      : movie
        ? tr("Choose MP4 or WebM up to 50 MiB, or use a secure HTTPS link.", "Chagua MP4 au WebM hadi MiB 50, au tumia kiungo salama cha HTTPS.")
        : tr("Choose JPG, PNG or WebP up to 5 MiB.", "Chagua JPG, PNG au WebP hadi MiB 5.");
  }
  if (!valid) {
    e.target.value = "";
    return;
  }
  if (movie) {
    $("[name=replay]").value = "true";
    e.target.closest("fieldset").querySelector("[name=url]").value = "";
  }
  if (f.size <= 5242880 && /^image\/(jpeg|png|webp)$/.test(f.type)) {
    const img = e.target.parentElement.querySelector("img");
    if (!img) return;
    img.dataset.preview = "1";
    img.hidden = false;
    const reader = new FileReader();
    reader.onload = () => (img.src = reader.result);
    reader.readAsDataURL(f);
  }
});
function timed(p, ms = 25000) {
  let timer;
  return Promise.race([
    p,
    new Promise(
      (_, reject) => (timer = setTimeout(() => reject(Error("timeout")), ms)),
    ),
  ]).finally(() => clearTimeout(timer));
}
function transfer(file, path, token, tick) {
  return new Promise((resolve, reject) => {
    let timer,
      finished = false;
    const finish = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      activeTransfer = null;
      err ? reject(err) : resolve();
    };
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        upload.abort().catch(() => {});
        finish(Error("timeout"));
      }, 60000);
    };
    const prior = fileState.get(file);
    const upload = new window.DEUpload(file, {
      endpoint:
        PUBLIC_URL.replace(".supabase.co", ".storage.supabase.co") +
        "/storage/v1/upload/resumable",
      headers: { authorization: "Bearer " + token, apikey: PUBLIC_KEY },
      metadata: {
        bucketName: "de-recordings",
        objectName: path,
        contentType: file.type,
        cacheControl: "3600",
      },
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 1500, 4000],
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      uploadUrl: prior.url || null,
      onUploadUrlAvailable() {
        prior.url = upload.url;
      },
      onProgress(sent, total) {
        reset();
        tick(sent, total);
      },
      onError(err) {
        if ([404, 410].includes(err.originalResponse?.getStatus()))
          prior.url = null;
        finish(err);
      },
      onSuccess() {
        prior.done = true;
        finish();
      },
    });
    activeTransfer = () => {
      upload.abort().catch(() => {});
      finish(Error("cancel"));
    };
    reset();
    upload.start();
  });
}
async function saveSession() {
  const form = $("#publish"),
    rows = [...form.querySelectorAll(".partRow")],
    info = $("#transfer"),
    message = info.querySelector("strong"),
    bar = info.querySelector("progress");
  const get = (name, el = form) => el.querySelector('[name="' + name + '"]');
  const series = get("series").value.trim() || null,
    unit = get("unit").value;
  let existing = state.sessions?.find(
    (s) => series && s.series?.toLowerCase() === series.toLowerCase(),
  );
  let batch = (draft.batch ??= crypto.randomUUID()),
    request = { batch, lessons: [] },
    files = [];
  info.hidden = false;
  bar.value = 0;
  info.querySelector("button").hidden = true;
  function failWith(m) {
    message.textContent = m;
    info.scrollIntoView({ block: "center" });
    return null;
  }
  function attach(el, key, img, data, label) {
    const file = el.files[0];
    if (!file) return;
    if (
      !file.size ||
      file.size > (img ? 5242880 : 52428800) ||
      !(img ? /^image\/(png|jpeg|webp)$/ : /^video\/(webm|mp4)$/).test(
        file.type,
      )
    )
      throw Error("file");
    if (!fileState.has(file))
      fileState.set(file, {
        path:
          crypto.randomUUID() +
          "." +
          file.type.split("/")[1].replace("jpeg", "jpg"),
      });
    const cached = fileState.get(file);
    data[key] = cached.path;
    files.push({ file, cached, label });
  }
  const common = {
    series,
    unit,
    instructor: get("instructor").value.trim(),
    starts: new Date(get("starts").value + ":00+03:00").toISOString(),
    course_cover: existing?.course_cover || edit?.course_cover || null,
  };
  if (rows.length > 1 && !series)
    return failWith(tr("Name your course first.", "Weka jina la kozi kwanza."));
  const used = new Set();
  try {
    attach(
      get("courseArt"),
      "course_cover",
      true,
      common,
      tr("Course cover", "Jalada la kozi"),
    );
    for (const [i, row] of rows.entries()) {
      const prev = i === 0 ? edit : null;
      const part = series ? Number(get("part", row).value) : null;
      if (
        used.has(part) ||
        (series &&
          state.sessions?.some(
            (x) =>
              x.series?.toLowerCase() === series.toLowerCase() &&
              x.part === part &&
              x.id !== edit?.id,
          ))
      )
        return failWith(
          tr("Number already in use: ", "Namba imetumika: ") + part,
        );
      used.add(part);
      const label = unitLabel(draft) + " " + (part || 1);
      const d = {
        ...common,
        part,
        title: get("title", row).value.trim(),
        url: get("url", row).value.trim() || null,
        video: prev?.video || null,
        cover: prev?.cover || null,
        replay: get("replay").value === "true",
      };
      if (prev) d.id = prev.id;
      if (d.title.length < 3)
        return failWith(
          label + " · " + tr("Title too short", "Jina ni fupi mno"),
        );
      if (d.url) d.video = null;
      if (get("movie", row).files.length) {
        d.url = null;
        attach(get("movie", row), "video", false, d, label + " · Video");
      }
      if (d.video) d.replay = true;
      if ((!d.video && !d.url) || (d.url && !/^https:\/\//i.test(d.url)))
        return failWith(
          label +
            " · " +
            tr(
              "Choose a video or HTTPS link",
              "Chagua video au kiungo cha HTTPS",
            ),
        );
      attach(
        get("artwork", row),
        "cover",
        true,
        d,
        label + " · " + tr("Cover", "Jalada"),
      );
      request.lessons.push(d);
    }
  } catch {
    return failWith(
      tr(
        "Check file type and size. For videos over 50 MB use an HTTPS link.",
        "Kagua aina na ukubwa. Kwa video zaidi ya MB 50 tumia kiungo cha HTTPS.",
      ),
    );
  }
  info.scrollIntoView({ block: "center" });
  const fields = [
    ...form.querySelectorAll(
      "input,select,button:not([data-action=cancelUpload])",
    ),
  ];
  fields.forEach((x) => (x.disabled = true));
  let phase = "";
  try {
    message.textContent = tr("Preparing…", "Inaandaa…");
    if (files.length) {
      if (!window.DEUpload) {
        if (!uploadSdk)
          uploadSdk = new Promise((ok, bad) => {
            const s = document.createElement("script");
            s.src = "uploader.js";
            s.onload = ok;
            s.onerror = () => {
              uploadSdk = null;
              bad(Error("sdk"));
            };
            document.head.append(s);
          });
        await timed(uploadSdk);
      }
      const token = (await timed(db.auth.getSession())).data.session
        .access_token;
      const total = files.reduce((a, x) => a + x.file.size, 0);
      let sent = 0;
      info.querySelector("button").hidden = false;
      for (const { file, cached, label } of files) {
        phase = label;
        message.textContent = label + "…";
        if (!cached.done)
          await transfer(file, cached.path, token, (n) => {
            bar.value = Math.floor((100 * (sent + n)) / total);
            message.textContent = label + " · " + bar.value + "%";
          });
        sent += file.size;
      }
    }
    info.querySelector("button").hidden = true;
    bar.value = 100;
    phase = tr("Publishing", "Inachapisha");
    message.textContent = phase + "…";
    const response = await timed(rpc("publish_many", request));
    const previous = edit;
    if (!response?.me?.admin) throw Error("access");
    state = response;
    screen = "admin";
    render();
    notice(tr("Published to members.", "Imechapishwa kwa wanachama."));
    const stale = [
      previous?.cover,
      previous?.course_cover,
      previous?.video,
    ].filter(
      (x) =>
        x &&
        !state.sessions.some((s) =>
          [s.cover, s.course_cover, s.video].includes(x),
        ),
    );
    if (stale.length)
      storeMedia()
        .remove(stale)
        .catch(() => {});
  } catch (e) {
    const code = e.originalResponse?.getStatus() || e.code || e.message;
    failWith(
      phase +
        " · " +
        (code === "23505"
          ? tr("Part number taken.", "Namba imetumika.")
          : code === "cancel"
            ? tr("Stopped.", "Umesitisha.")
            : tr("Could not finish", "Haijakamilika") +
              " (" +
              String(code).slice(0, 40) +
              ")") +
        " " +
        tr(
          "Check your connection and retry here.",
          "Kagua mtandao na ujaribu tena hapa.",
        ),
    );
    form.querySelector("[type=submit]").textContent = tr(
      "Retry",
      "Jaribu tena",
    );
  } finally {
    activeTransfer = null;
    info.querySelector("button").hidden = true;
    fields.forEach((x) => (x.disabled = false));
  }
}

function memberActions(m) {
  const locked = m.owner || m.id === user.id;
  const dialog = showDialog(
    '<h2 translate="no">' +
      esc(m.name) +
      "</h2><small>ID · " +
      esc(m.id) +
      "</small><p>" +
      (m.blocked
        ? tr("Blocked", "Amezuiwa")
        : m.admin
          ? tr("Admin", "Msimamizi")
          : tr("Member", "Mwanachama")) +
      "</p>" +
      (locked
        ? tr("Protected account", "Akaunti iliyolindwa")
        : (m.blocked ? "" : roleButton(m)) +
          (state.market&&!m.blocked&&state.market.creator_directory?.[m.id]!=="approved"?btn("market:creator_grant:"+m.id,tr("Grant Creator access","Mpe ruhusa za Creator"),"wide soft"):"") +
          (m.admin
            ? ""
            : btn(
                "toggle",
                m.blocked
                  ? tr("Unblock", "Ruhusu tena")
                  : tr("Block account", "Zuia akaunti"),
                "wide soft",
              ) +
              btn(
                "erase",
                tr("Delete account", "Futa akaunti"),
                "wide clear danger",
              ))),
  );
  dialog.addEventListener("click", (e) => {
    const action = e.target.closest("button")?.dataset.action;
    if (!action || action === "close") return;
    dialog.close();
    if (action.startsWith("role:")||action.startsWith("market:creator_grant:")) return run(action);
    if (action === "toggle") {
      if (
        confirm(
          (m.blocked
            ? tr("Restore access for ", "Rudisha ruhusa kwa ")
            : tr("Block access for ", "Zuia akaunti ya ")) +
            m.name +
            "?",
        )
      )
        run((m.blocked ? "unblock_member:" : "block_member:") + m.id);
      return;
    }
    if (action === "erase") {
      const code = m.id.slice(0, 8);
      const d = showDialog(
        "<h2>" +
          tr("Delete from Digital Elites?", "Futa kwenye Digital Elites?") +
          '</h2><p translate="no">' +
          esc(m.name) +
          "</p><p>" +
          tr(
            "Permanently removes membership, messages and progress. Payment records and other TIDA services remain. Type ",
            "Uanachama, ujumbe na maendeleo vitafutwa kabisa. Kumbukumbu za malipo na huduma nyingine za TIDA zitabaki. Andika ",
          ) +
          code +
          '</p><input autocomplete="off" aria-label="ID">' +
          btn("final", tr("Delete permanently", "Futa kabisa"), "wide danger"),
      );
      const button = d.querySelector("[data-action=final]");
      button.disabled = true;
      d.querySelector("input").oninput = (e) =>
        (button.disabled = e.target.value.trim() !== code);
      button.onclick = () => {
        if (!button.disabled) {
          d.close();
          run("delete_member:" + m.id);
        }
      };
    }
  });
}
function members() {
  return (
    "<h1>Orodha ya wanachama</h1>" +
    filters("kwa jina au ID") +
    '<div class="tabs">' +
    ["Wote", "Hai", "Inasubiri", "Imeisha", "Mpya", "Msimamizi"]
      .map((t, i) => btn("find:" + t, t, i ? "soft" : "dark"))
      .join("") +
    "</div>" +
    state.members
      .map((m) => {
        const status = m.blocked
          ? tr("Blocked", "Amezuiwa")
          : m.admin
            ? "Msimamizi"
            : Date.parse(m.expires) > Date.now()
              ? "Hai"
              : state.payments?.some(
                    (p) => p.member === m.id && p.status === "Inasubiri",
                  )
                ? "Inasubiri"
                : m.expires
                  ? "Imeisha"
                  : "Mpya";
        return (
          '<article class="member line" data-item="' +
          status +
          '"><span class="avatar">' +
          esc(m.name.slice(0, 1)) +
          "</span><div>" +
          btn(
            "manage:" + m.id,
            "<b>" + esc(m.name) + " ›</b>",
            "clear memberName",
          ) +
          "<small>" +
          (state.market?.creator_directory?.[m.id]==="approved"?"Creator · ":"")+esc(m.id.slice(0, 8)) +
          " · " +
          (m.admin
            ? t("Msimamizi")
            : m.expires
              ? dt(m.expires)
              : t("Bado hajalipa")) +
          '</small></div><span class="badge ' +
          (status === "Hai" ? "yes" : "") +
          '">' +
          status +
          "</span>" +
          btn(
            "manage:" + m.id,
            tr("Manage account", "Simamia akaunti"),
            "soft role",
          ) +
          "</article>"
        );
      })
      .join("")
  );
}
function trend(points) {
  const high = Math.max(1, ...points.map((x) => x[1]));
  const line = points.map(([, v], i) => [16 + i * 64, 112 - (v / high) * 90]);
  const path = line.map((p) => p.join(",")).join(" ");
  return `<svg class="trend" viewBox="0 0 352 148" role="img" aria-label="Idadi ya malipo kwa mwezi"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#ff7100" stop-opacity=".45"/><stop offset="1" stop-color="#ff7100" stop-opacity=".04"/></linearGradient></defs>
 ${[22, 52, 82, 112].map((y) => '<path d="M12 ' + y + 'H340" stroke="#423832"/>').join("")}
 <polygon points="16,116 ${path} 336,116" fill="url(#shade)"/><polyline points="${path}" fill="none" stroke="#ff820d" stroke-width="3"/>
 ${line.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="#ffbe29"/><text x="${x}" y="${y - 9}">${points[i][1]}</text><text x="${x}" y="138">${esc(points[i][0])}</text>`).join("")}</svg>`;
}
function stats() {
  const paid =
      state.payments?.filter((p) => p.status === "Imethibitishwa") || [],
    m = state.members;
  const month = (d) => new Date(+d + 10800000).toISOString().slice(0, 7);
  const counts = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.now() + 10800000);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + i - 5);
    return [
      d.toLocaleDateString(en ? "en-GB" : "sw-TZ", { month: "short" }),
      paid.filter(
        (p) =>
          month(Date.parse(p.reviewed || p.sent)) ===
          d.toISOString().slice(0, 7),
      ).length,
    ];
  });

  return (
    "<h1>Muhtasari wa jamii</h1>" +
    '<section class="stats">' +
    [
      ["people-outline", "Wanachama", m.length],
      [
        "pulse-outline",
        "Hai",
        m.filter((x) => Date.parse(x.expires) > Date.now()).length,
      ],
      [
        "cash-outline",
        "Mapato ya mwezi",
        "TSh " + (counts[5][1] * 2000).toLocaleString("en-US"),
      ],
    ]
      .map(
        ([i, t, v]) =>
          "<article>" +
          ic(i) +
          "<small>" +
          t +
          "</small><strong>" +
          v +
          "</strong></article>",
      )
      .join("") +
    "</section><div class=shortcuts>" +
    btn("members", ic("people-outline") + "Wanachama", "soft") +
    btn("ledger", ic("wallet") + "Malipo", "soft") +
    btn("new", "+ " + (en ? "Session" : "Kipindi")) +
    "</div>" +
    (counts.some((x) => x[1])
      ? "<article><h3>Malipo yaliyothibitishwa</h3>" +
        trend(counts) +
        "</article>"
      : "")
  );
}
const badge = (x) =>
  '<span class="badge ' +
  (x ? "yes" : "") +
  '">' +
  (x ? "Hai" : "Haijalipiwa") +
  "</span>";
function session(s, admin = false) {
  const url = s.url && /^https:\/\//i.test(s.url) ? s.url : null;
  return `<article data-item="session" class="course">${s.cover ? '<img class="poster" loading="lazy" alt="" data-cover="' + esc(s.cover) + '">' : cover(s.title)}${s.series ? '<p class="sequence" translate="no">' + esc(s.series) + " · " + unitLabel(s) + " " + s.part + "</p>" : ""}<small>${s.replay ? (en ? "RECORDING" : "REKODI") : Date.parse(s.starts) > Date.now() ? (en ? "UPCOMING" : "KIPINDI KIJACHO") : en ? "SESSION" : "KIPINDI"} · ${dt(s.starts)} EAT</small><h2>${esc(s.title)}</h2>${s.video ? btn("watch:" + s.id, tr("Watch video", "Tazama video")) : url ? '<a class="wide" rel="noopener noreferrer" href="' + esc(url) + '">' + ic("play-circle") + (s.replay ? "Tazama rekodi" : "Fungua kiungo cha kipindi") + "</a>" : btn("pay", "Lipia ili ufungue", "wide soft")}${!admin ? calendarLink(s) : ""}${admin && !s.creator_course && s.series ? btn("append:" + s.id, "+ " + (s.unit === "day" ? tr("Add day", "Ongeza siku") : tr("Add part", "Ongeza sehemu")), "wide soft") : ""}${admin && !s.creator_course ? '<div class="cardActions">' + btn("edit:" + s.id, "Hariri", "clear") + btn("remove:" + s.id, "Ondoa", "clear dangerAction") + "</div>" : ""}</article>`;
}
function countdownLabel(target) {
  const remaining = Math.max(0, Math.ceil((target - Date.now()) / 60000));
  if (!remaining) return tr("Starting now", "Inaanza sasa");
  const days = Math.floor(remaining / 1440), hours = Math.floor(remaining % 1440 / 60), minutes = remaining % 60;
  return days ? tr(`${days}d ${hours}h left`, `Siku ${days}, saa ${hours} zimebaki`)
    : hours ? tr(`${hours}h ${minutes}m left`, `Saa ${hours}, dakika ${minutes} zimebaki`)
    : tr(`${minutes} min left`, `Dakika ${minutes} zimebaki`);
}
function refreshCountdowns() {
  for (const element of main.querySelectorAll("[data-countdown]")) {
    const due = Number(element.dataset.countdown);
    if (Number.isFinite(due)) element.textContent = due > Date.now()
      ? countdownLabel(due)
      : element.dataset.kind === "membership" ? tr("Expiry reached", "Muda umeisha") : tr("Starting now", "Inaanza sasa");
  }
}
setInterval(() => { if (!document.hidden) refreshCountdowns(); }, 30000);
function learningSummary(lessons) {
  const completed = lessons.filter(s => record(s).done).length;
  if (!lessons.length) return "";
  const started = lessons.filter(s => record(s).touched && !record(s).done)
    .sort((a,b)=>Date.parse(record(b).touched)-Date.parse(record(a).touched));
  return '<article class="learning"><div class="line"><strong>'+tr("Your progress","Maendeleo yako")+'</strong><span>'+completed+' / '+lessons.length+'</span></div><progress aria-label="'+tr("Lessons completed","Masomo yaliyokamilika")+'" value="'+completed+'" max="'+lessons.length+'"></progress><small>'+
    tr("Lessons completed","Masomo yaliyokamilika")+(completed ? ' · '+ (completed===lessons.length?tr("All done","Umekamilisha yote"):tr("First lesson completed ✓","Somo la kwanza limekamilika ✓")):"")+
    '</small>'+(started.length?'<details><summary>'+tr("Recently watched","Uliyotazama karibuni")+'</summary>'+started.slice(0,5).map(s=>btn('lesson:'+s.id,esc(s.title),'wide soft')).join('')+'</details>':'')+'</article>';
}
function personalProfile() {
  const info=user.user_metadata?.digital_elites || {};
  const fields=[["bio",tr("Short bio","Maelezo mafupi"),180],["skills",tr("Skills","Ujuzi"),100],["company",tr("Company or startup","Kampuni au startup"),90],["location",tr("City","Mji"),60]];
  const pct=25*fields.filter(([k])=>typeof info[k]==="string" && info[k].trim()).length;
  return '<details><summary>'+tr("Professional profile","Wasifu wa kitaaluma")+' · '+pct+'%</summary><p>'+tr("Private to your shared TIDA account.","Taarifa binafsi za akaunti yako ya TIDA.")+'</p>'+form("professional",fields.map(([key,label,max])=>input(key,label,"text",info[key],"maxlength="+max)).join(""),tr("Save profile","Hifadhi wasifu"))+'</details>';
}
function calendarLink(s) {
  if(s.replay || Date.parse(s.starts)<=Date.now() || !Number.isFinite(Date.parse(s.starts)))return "";
  const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
  const start=Date.parse(s.starts);
  const query=new URLSearchParams({action:"TEMPLATE",text:s.title,dates:stamp(start)+"/"+stamp(start+3600000),details:"Digital Elites · https://digital-elites.vercel.app/"});
  return '<a class="wide soft" rel="noopener noreferrer" target="_blank" href="https://calendar.google.com/calendar/render?'+esc(query.toString())+'">'+tr("Add to Google Calendar","Ongeza Google Calendar")+'</a>';
}
function paymentSummary(payments) {
  const paid=payments.filter(p=>p.status==="Imethibitishwa");
  const monthly=new Map();
  for(const p of paid){
    const key=new Date(Date.parse(p.reviewed||p.sent)+10800000).toISOString().slice(0,7);
    monthly.set(key,(monthly.get(key)||0)+Number(p.amount??2000));
  }
  return '<details><summary>'+tr("Monthly revenue · TZS","Mapato kwa mwezi · TZS")+'</summary>'+
    ([...monthly].sort().reverse().map(([period,value])=>'<p class="line"><span>'+period+'</span><b>'+value.toLocaleString("en-US")+'</b></p>').join("")||tr("No confirmed payments","Hakuna malipo yaliyothibitishwa"))+'</details>';
}
function searchMessages(){
  const term=$("#chatFilter")?.value.trim().toLowerCase()||"";
  const bubbles=[...main.querySelectorAll(".bubble")];
  for(const b of bubbles)b.hidden=!b.textContent.toLowerCase().includes(term);
  if($("#noChat"))$("#noChat").hidden=!term||bubbles.some(b=>!b.hidden);
}

function landingFor(snapshot=state){
  if(snapshot?.me?.admin)return "admin";
  if(snapshot?.market?.creator?.status==="approved")return "studio";
  return snapshot?.active?"home":"sessions";
}
function visibleScreen(dest,snapshot=state){
  if(!snapshot?.market||!snapshot?.me)return dest;
  if(["admin","members","editor"].includes(dest)&&!snapshot.me.admin)return landingFor(snapshot);
  if(dest==="moderation"&&!snapshot.me.admin&&!snapshot.market.moderator)return landingFor(snapshot);
  if(["home","chat","alerts"].includes(dest)&&!snapshot.active)return landingFor(snapshot);
  return dest;
}
function communityView(){
 return !!state?.active&&(["home","chat","alerts","pay"].includes(screen)||
  screen==="sessions"&&filter!=="replays"||screen==="course"&&currentLesson()?.kind==="community");
}
function dashboard() {
  const { me, active, recipient } = state,
    sessions = state.sessions || [],
    payments = state.payments || [],
    mine = payments.filter((p) => p.member === user.id),
    pending = mine.some((p) => p.status === "Inasubiri");
  const until = me.expires
    ? (en ? "Until " : "Hadi ") + dt(me.expires) + " EAT"
    : me.admin && !state.market
      ? "Msimamizi"
      : "TSh 2,000 kwa mwezi";
  const access = active
    ? "Uanachama hai"
    : pending
      ? "Malipo yanahakikiwa"
      : me.expires
        ? "Muda wako umeisha"
        : "Lipia uanachama";
  const up = sessions
      .filter((s) => !s.replay)
      .sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts)),
    old = sessions.filter((s) => s.replay && (!state.market || (screen==="home"||screen==="sessions"&&filter==="community"?s.kind==="community"&&s.published:screen==="sessions"?s.kind!=="community"&&s.published:true)));
  const now = Date.now();
  const next =
    up
      .filter(
        (s) =>
          Date.parse(s.starts) <= now && Date.parse(s.starts) > now - 7200000,
      )
      .pop() || up.find((s) => Date.parse(s.starts) > now);
  const list = (p) =>
    '<article><div class="line"><b translate="no">' +
    esc(p.name) +
    '</b><span class="badge">' +
    p.status +
    "</span></div><p>" +
    esc(p.ref) +
    " · TSh 2,000<br>" +
    dt(p.sent) +
    "</p>" +
    (screen === "admin" ? esc(p.method) : "") +
    "</article>";
  switch (screen) {
    case "joinCommunity":
      return '<section class="dePitch"><h1>Digital Elites Community</h1><p>'+tr("Learn with founders and tech professionals. Join live learning, group conversations and calls, plus selected technology courses.","Jifunze na waanzilishi na wataalamu wa teknolojia. Shiriki mafunzo mubashara, mijadala, simu za kundi na kozi teule za teknolojia.")+'</p><strong class="memberPrice">TSh 2,000</strong><p>'+tr("One calendar month. Renew whenever you choose. Purchased courses remain yours.","Mwezi mmoja wa kalenda. Ongeza muda ukiamua. Kozi ulizonunua zinabaki zako.")+'</p>'+btn("pay",tr("Join for TSh 2,000","Jiunge kwa TSh 2,000"))+btn("space:sessions",tr("Back to courses","Rudi kwenye kozi"),"wide soft")+'</section>';
    case "studio": if(state.market)return creatorStudio();break;
    case "moderation": return '<h1>'+tr("Chat moderation","Usimamizi wa chat")+'</h1><section id="reviewMessages" aria-live="polite">…</section>';
    case "student":
    case "saved":{
      const mine=old.filter(s=>screen==="saved"?state.market?.saved?.includes(s.product)&&s.published&&s.kind!=="community":s.course_access&&s.kind!=="community");
      return '<h1>'+ (screen==="saved"?tr("Saved courses","Kozi nilizohifadhi"):tr("My courses","Kozi zangu"))+'</h1>'+
       (screen==="student"?learningSummary(mine)+courseHistory():"")+
       '<section class="grid">'+(library(mine)||'<p>'+tr("No courses here yet.","Bado hakuna kozi hapa.")+'</p>')+'</section>'+btn("sessions",tr("Explore courses","Tafuta kozi"),"wide soft");
    }
    case "alerts":
      return (
        "<h1>Taarifa zako</h1>" +
        tile("pay", "ribbon", access, until) +
        "<h2>Vipindi vinavyokuja</h2>" +
        (up
          .filter((x) => Date.parse(x.starts) > Date.now())
          .slice(0, 4)
          .map((x) =>
            tile(
              "sessions",
              "calendar-outline",
              '<span translate="no">' + esc(x.title) + "</span>",
              dt(x.starts) + " EAT",
            ),
          )
          .join("") || "<p>Hakuna kipindi kipya kilichopangwa.</p>") +
        "<h2>Malipo ya karibuni</h2>" +
        (mine.slice(0, 3).map(list).join("") || "<p>Hakuna malipo bado.</p>")
      );
    case "course":
      return details();
    case "home":
      return (
        `<div class="eyebrow">${en ? "Member dashboard" : "Dashibodi ya mwanachama"}</div><h1>${en ? "Welcome" : "Karibu"}, ${esc(me.name.trim().split(" ")[0])}!</h1>
        ${continueTile(old)}<div class="panels"><article class="passcard ${active ? "valid" : "due"}">` +
        `<h3>${ic("checkmark-circle-outline")}Uanachama wako</h3><strong class="status">${active ? "Hai" : pending ? "Inasubiri" : me.expires ? "Imeisha" : "Haujaanza"}</strong><p>${until}</p>${active && !me.admin && Date.parse(me.expires) > now ? `<span class="countdown" data-kind="membership" data-countdown="${Date.parse(me.expires)}">${countdownLabel(Date.parse(me.expires))}</span>` : ""}${btn("pay", pending ? tr("Check payment", "Kagua malipo") : active ? "Angalia malipo" : tr("Pay TSh 2,000", "Lipa TSh 2,000"))}</article><article class="next livecard"><h3>${ic("videocam-outline")}${next && Date.parse(next.starts) <= Date.now() ? (en ? "Live session" : "Kipindi cha moja kwa moja") : "Kipindi kijacho"}</h3><h2 translate="${next ? "no" : "yes"}">${next ? esc(next.title) : "Ratiba mpya itaonekana hapa"}</h2><p>${next ? dt(next.starts) + " EAT" : "Unaweza kutafuta rekodi za awali."}</p>${next && Date.parse(next.starts) > now ? `<span class="countdown" data-countdown="${Date.parse(next.starts)}">${countdownLabel(Date.parse(next.starts))}</span>` : ""}${next?.url && /^https:\/\//i.test(next.url) && Date.parse(next.starts) <= Date.now() ? '<a class="wide" rel="noopener noreferrer" href="' + esc(next.url) + '">Fungua kiungo cha kipindi</a>' : btn(next ? "up" : state.market?"communityCourses":"replays", next ? "Angalia ratiba" : "Tazama rekodi")}</article></div>${tile("chat", "chatbubbles-outline", "Gumzo la jamii", "Uliza swali au shiriki kazi yako")}<div class="line"><h2>Masomo ya karibuni</h2>${btn(state.market?"communityCourses":"replays", "Yote →", "clear")}</div><section class="grid">${
          library(old, 3) || "<p>Hakuna rekodi bado.</p>"
        }</section>`
      );
    case "members":
      if (me.admin) return members();
      break;
    case "sessions":
      if(state.market&&(!active||filter==="replays")){
        const courses=sessions.filter(s=>s.replay&&s.kind!=="community"&&s.published);
        const owned=courses.filter(s=>s.course_access);
        return '<section class="learnerIntro"><h1>'+tr("Courses","Kozi")+'</h1><p>'+tr("Choose a course and learn at your own pace.","Chagua kozi na jifunze kwa muda wako.")+'</p></section>'+
          filters("kozi")+
          '<section class="grid learnerGrid">'+(library(courses)||'<p>'+tr("No published courses yet.","Bado hakuna kozi zilizochapishwa.")+'</p>')+'</section>'+
          (owned.length?'<section class="learnerContinue">'+continueTile(owned)+'</section>':"")+
          (!active?'<section class="deJoin learnerJoin"><div><h2>Digital Elites Community</h2><p>'+tr("Explore our tech community for TSh 2,000 per month.","Zifahamu huduma za jamii ya teknolojia kwa TSh 2,000 kila mwezi.")+'</p></div>'+btn("joinCommunityInfo",tr("Join Community","Jiunge na Community"),"soft")+'</section>':"")+
          (!state.market.creator?'<footer class="learnerFooter">'+btn("space:studio",tr("Teach on Digital Elites","Fundisha Digital Elites"),"soft")+'</footer>':"");
      }
      return (
        "<h1>" +
        (filter === "up" ? "Ratiba ya vipindi" : filter==="community"?tr("Community courses","Kozi za Community"):tr("Courses","Kozi")) +
        '</h1><p>Saa za Tanzania</p><div class="tabs">' +
        (up.length||!state.market?btn("up", "Ratiba", filter === "up" ? "dark" : "soft"):"") +
        btn("replays", tr("Courses","Kozi"), filter === "replays" ? "dark" : "soft") +
        (state.market?btn("communityCourses","Community",filter==="community"?"dark":"soft"):"") +
        "</div>" +
        filters("kipindi kwa mada") +
        '<section class="grid">' +
        ((filter === "up"
          ? up.map((s) => session(s)).join("")
          : library(old)) ||
          "<article>Hakuna vipindi kwenye sehemu hii bado.</article>") +
        "</section>" + (!active?btn("pay",tr("Join the Community","Jiunge na Community"),"wide soft"):"")
      );
    case "pay": {
      const order = mine.find((x) => x.status === "Inasubiri"),
        failed = mine[0]?.status === "Imekataliwa",
        draftPay = paymentDraft?.uid === user.id ? paymentDraft : null;
      const payer = draftPay?.payer || me.name.trim(),
        complete = payer.split(/\s+/).length > 1;
      const title = tr("Mobile money", "Lipa kwa simu");
      const checkout = form(
        "charge",
        `
<h3>${ic("wallet")}${title}</h3>
<label>${tr("Mobile number", "Namba ya simu")}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="0712 345 678" maxlength="23" value="${esc(draftPay?.phone || "")}"></label>
<details class="who" ${complete ? "" : "open"}><summary>${tr("Payer", "Mlipaji")} · <b translate="no">${esc(payer)}</b> <span>${tr("Edit", "Badili")}</span></summary>
${input("payer", tr("First and last name", "Jina la kwanza na la mwisho"), "text", payer, 'maxlength="119" autocomplete="name"')}</details>
<p class="payError" role="alert" hidden></p>
<small>${tr("Snippe receives your name, email and number. Enter your PIN only in the mobile money prompt.", "Snippe hupokea jina, barua pepe na namba yako. Weka PIN kwenye ombi la mtandao wako pekee.")}</small>`,
        order
          ? tr("Resume request", "Endelea na ombi")
          : failed
            ? tr("Retry payment · TSh 2,000", "Lipa tena · TSh 2,000")
            : tr("Pay TSh 2,000", "Lipa TSh 2,000"),
        "checkout",
      );
      const body = me.admin && !state.market
        ? "Una ruhusa za msimamizi."
        : order?.ref
          ? `<article class="pin"><h3>${tr("Check your phone", "Angalia simu yako")}</h3><p>${tr("Approve TSh 2,000 in your network’s PIN prompt. We’ll check automatically.", "Thibitisha TSh 2,000 kwenye ombi la PIN la mtandao wako. Tutakagua malipo kiotomatiki.")}</p><small>${tr("Missed the prompt? Wait for the result before retrying. If charged, do not pay again.", "Ombi limepita? Subiri majibu kabla ya kujaribu tena. Ukikatwa pesa, usilipe tena.")}</small>${btn("check", tr("Check payment status", "Kagua hali ya malipo"))}</article>`
          : !enabled
            ? checking
              ? "<article>Inakagua huduma ya malipo…</article>"
              : "<article>" +
                tr(
                  "Could not connect. Check your internet.",
                  "Hatukuweza kuunganisha huduma. Kagua intaneti yako.",
                ) +
                btn("service", tr("Reconnect", "Unganisha tena")) +
                "</article>"
            : (order
                ? '<p class="retry">' +
                  tr(
                    "Request incomplete. Use the same number. If charged, do not retry.",
                    "Ombi halijakamilika. Tumia namba ileile. Ukikatwa pesa, usirudie.",
                  ) +
                  "</p>"
                : failed
                  ? '<p class="retry">' +
                    tr(
                      "Last payment incomplete. Retry only if you weren’t charged.",
                      "Malipo hayakukamilika. Jaribu tena ikiwa tu hukukatwa pesa.",
                    ) +
                    "</p>"
                  : "") + checkout;
      return `<h1>${tr("Community membership", "Uanachama wa Community")}</h1><p>${tr("Join group calls, discussions and live sessions. Paid courses are sold separately.","Shiriki simu za kundi, mijadala na vipindi vya moja kwa moja. Kozi zenye bei zinauzwa kando.")}</p><div class="panels billing"><div><article class="price"><small>${tr("ONE MONTH", "MWEZI MMOJA")}</small><strong>TSh 2,000</strong><span>${tr("No automatic renewal", "Hakuna makato ya moja kwa moja")}</span></article>
${active && (!me.admin||state.market) ? '<article class="paid">' + tr("Active", "Uanachama hai") + " · " + until + "</article>" : ""}
${active && !order && (!me.admin||state.market) ? '<details class="renew"><summary>' + tr("Add another month", "Ongeza mwezi mwingine") + "</summary>" + body + "</details>" : body}</div>
<div>${courseHistory()}<details class="receipts"><summary>Historia ya malipo <span>(${mine.length})</span></summary>${mine.map(list).join("") || "Hujalipa bado."}</details></div></div>`;
    }
    case "chat":
      return active ? shell(tr) : "<p>Ukishalipia utaweza kuzungumza na wanachama.</p>" + btn("pay",access);
    case "security":
      return securityView();
    case "me":
      return (
        "<h1>Wasifu</h1>" + learningSummary(old) + personalProfile() +
        tile(
          "security",
          "shield-checkmark",
          secTitle(),
          tr("2FA, devices and privacy", "2FA, vifaa na faragha"),
        ) +
        btn("terms", "Masharti ya uanachama", "clear") +
        "<p>" +
        esc(user.email) +
        "</p>" +
        (!state.market||active?tile("pay", "wallet", access, until):"") +
        (me.admin
          ? tile(
              "admin",
              "shield-checkmark",
              "Usimamizi",
              "Malipo, wanachama na vipindi",
            )
          : "") +
        form(
          "rename",
          input(
            "name",
            "Jina lako kwenye chat",
            "text",
            me.name,
            "required minlength=2 maxlength=60",
          ),
          "Hifadhi jina",
        ) +
        btn("logout", "Toka", "wide soft")
      );
    case "admin":
      if (me.admin) {
        const waiting = payments.filter((p) => p.status === "Inasubiri");
        return (
          '<div class="eyebrow">' +
          (en ? "Admin dashboard" : "Dashibodi ya msimamizi") +
          "</div>" +
          stats() + marketAdmin() + payoutPanel() + productSettings() + courseHistory(true) + paymentSummary(payments) +
          '<h2 id="ledger">' +
          (en ? "Pending payments" : "Malipo yanayosubiri") +
          " (" +
          waiting.length +
          ")</h2>" +
          (waiting.map(list).join("") ||
            '<p class="clearledger">✓ ' +
              tr("No pending payments", "Hakuna malipo yanayosubiri") +
              "</p>") +
          "<details id=history><summary>Historia ya maombi</summary>" +
          payments
            .filter((p) => p.status !== "Inasubiri")
            .map(list)
            .join("") +
          "</details><h2>Vipindi</h2>" +
          btn("new", "Ongeza kipindi") +
          '<section class="grid">' +
          (courseList(sessions, true) ||
            "<p>Hakuna vipindi kwenye sehemu hii bado.</p>") +
          "</section>"
        );
      }
      break;
    case "editor":
      if (me.admin) return studioFields();
      break;
  }
  return "";
}
function stop() {
  groupChat?.dispose();groupChat=null;
  epoch++;
  if (stream) db.removeChannel(stream);
  stream = null;
}
async function messages(){await groupChat?.refresh()}
function search() {
  const q = main.querySelector("input[type=search]").value.trim().toLowerCase(),
    v = main.dataset.filter;
  const items = [...main.querySelectorAll("[data-item]")];
  for (const x of items)
    x.hidden = !(
      (x.textContent + " " + (x.dataset.keywords || ""))
        .toLowerCase()
        .includes(q) &&
      (!v || ["Zote", "Wote"].includes(v) || x.dataset.item === v)
    );
  $("#nothing").hidden = !items.length || items.some((x) => !x.hidden);
}
main.oninput = (e) => {
  if(e.target.closest('form[data-op="market:withdraw"]')&&e.target.name==="amount"){
    const n=Number(e.target.value),fee=Math.floor(n*(state.market.withdrawal_rate||0)/100);
    if($("#withdrawQuote"))$("#withdrawQuote").textContent=Number.isSafeInteger(n)&&n>0?tr("Fee","Makato")+" "+money(fee)+" · "+tr("Net payout","Utapokea")+" "+money(n-fee):"";
  }
  if (e.target.id === "chatFilter") return searchMessages();
  if (e.target.type === "search") search();
};
const languageButton = () =>
  btn("language", en ? "Kiswahili" : "English", "clear lang");
function render() {
  detachPlayer?.();
  detachPlayer = null;
  document.documentElement.lang = en ? "en" : "sw";
  $(".wait").setAttribute("aria-label", en ? "Loading" : "Inapakia");
  draw();
  const head = main.querySelector(".identity,header");
  if (head) head.insertAdjacentHTML("beforeend", languageButton());
  else main.insertAdjacentHTML("afterbegin", languageButton());
  main.querySelectorAll("input[type=password]").forEach((field) => {
    const box = document.createElement("div");
    box.className = "secret";
    field.replaceWith(box);
    box.append(field);
    box.insertAdjacentHTML(
      "beforeend",
      btn("peek", ic("eye-outline"), "clear peek"),
    );
    const eye = box.lastElementChild;
    function refresh() {
      const open = field.type === "text";
      eye.setAttribute("aria-pressed", open);
      eye.setAttribute(
        "aria-label",
        en
          ? open
            ? "Hide password"
            : "Show password"
          : open
            ? "Ficha nenosiri"
            : "Onyesha nenosiri",
      );
    }
    eye.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      field.type = field.type === "password" ? "text" : "password";
      refresh();
    };
    refresh();
  });
  localize(main);
  main.querySelector("nav button.on")?.setAttribute("aria-current", "page");
  if (screen === "editor") updateNumbers();
  if(screen==="moderation" && state?.market)loadModeration();
  if (screen === "course") player();
  posters().catch(() => {});
}
function switchLanguage() {
  const y = scrollY,
    page = main.querySelector(".story")?.dataset.page;
  const saved = Array.from(main.querySelectorAll("input,select"), (x) => [
    x.value,
    x.checked,
    x.files,
  ]);
  const current = main.dataset.filter;
  change();
  render();
  main.querySelectorAll("input,select").forEach((x, i) => {
    if (saved[i]) {
      if (x.type === "file") x.files = saved[i][2];
      else x.value = saved[i][0];
      if (x.type === "checkbox") x.checked = saved[i][1];
    }
  });
  if (page != null) main.querySelectorAll(".step")[Number(page)].click();
  if ($("input[type=search]")) {
    if (current) act("find:" + current);
    search();
  }
  scrollTo(0, y);
}
function draw() {
  if(screen==="welcome" && !user){
    stop();main.className="deStore";main.dataset.filter="";
    main.innerHTML=storefront({items:catalog,id:requested,community:communityPage,brand,btn,tr,esc,ic,filters});
    scrollTo(0,0);return;
  }
  if(state?.market&&state.me)screen=visibleScreen(screen);
  if(state?.market&&screen==="sessions"&&!state.active)filter="replays";
  if (screen === "pay") {
    checkService();
    setTimeout(reconcile, 500);
  }

  main.dataset.filter = "";
  stop();
  if (screen === "verify2") {
    main.className = "recovery";
    main.innerHTML = challengeView();
    return;
  }
  if (screen === "password") {
    main.className = "recovery";
    main.innerHTML =
      '<section class="narrow"><h1>Weka nenosiri jipya</h1>' +
      form(
        "password",
        input(
          "password",
          "Nenosiri jipya",
          "password",
          "",
          "required minlength=8",
        ) +
          input(
            "confirm",
            "Rudia nenosiri",
            "password",
            "",
            "required minlength=8",
          ),
        "Hifadhi nenosiri",
      ) +
      btn("logout", "Toka", "clear wide") +
      "</section>";
    return;
  }
  const ready = !!state?.me;
  main.className = ready ? "inside" : screen;
  const scoped=!!state?.market;
  const memberMenu=scoped&&communityView();
  const menu = scoped ? (memberMenu?[
    ["home","home","Community"],["communityCourses","play-circle",tr("Courses","Kozi")],
    ...(state.sessions?.some(s=>!s.replay)?[["up","calendar",tr("Schedule","Ratiba")]]:[]),
    ["chat","chatbubbles","Chat"],["pay","wallet",tr("Membership","Uanachama")]
  ]:[]) : [...tabs,...(state?.me?.admin ? [["admin","shield-checkmark","Admin"]] : [])];
  main.classList.toggle("scoped",scoped);
  main.classList.toggle("noBottom",scoped&&!menu.length);
  main.innerHTML =
    "<header>" +
    brand +
    (ready
      ? '<div class="row">' +
        (scoped&&!memberMenu?"":btn(
          "alerts",
          ic("notifications-outline") + '<span class="sr">Taarifa</span>',
          "clear icon",
        )) +
        (scoped?btn("me",ic("person-outline")+'<span class="sr">'+tr("Account","Akaunti")+'</span>',"clear icon"):"") +
        btn(
          "refresh",
          ic("refresh") + '<span class="sr">Sasisha</span>',
          "clear icon",
        ) +
        "</div>"
      : user
        ? btn("logout", "Toka", "clear")
        : screen === "login" ? '<a class="soft" download href="/download/DigitalElites.apk">'+tr("Android APK","Pakua APK")+'</a>' : btn("start", "Mwanzo", "soft")) +
    "</header>" +
    (ready
      ? workspaces()+dashboard() +
        (menu.length?"<nav>" +
        menu
          .map(([k, i, t]) =>
            btn(
              k,
              ic((k === "pay" ? "card" : i) + "-outline") + (k==="sessions"?tr("Courses","Kozi"):t),
              k === screen || (screen === "course" && k === "sessions") || (screen==="sessions"&&((k==="communityCourses"&&filter==="community")||(k==="up"&&filter==="up")))
                ? "on"
                : "",
            ),
          )
          .join("") +
        "</nav>":"")
      : user
        ? form(
            "join",
            input(
              "name",
              "Jina la kuonyesha kwenye chat",
              "text",
              user.user_metadata?.name,
              "required minlength=2 maxlength=60",
            ) + agreement(),
            "Endelea",
          )
        : auth());
  scrollTo(0, 0);
  if ($("#messages")) {
    groupChat=community({db,user,admin:state.me.admin,t:tr,esc,notice,fail,showDialog,dt,searchMessages});
    stream = db
      .channel("cp-" + epoch)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cp_messages" },
        messages,
      )
      .subscribe();
    messages();
  }
}
const refreshTabs=new Set([...tabs.map(([k])=>k),"studio","saved","student","admin","moderation","course","joinCommunity"]);
function dirtyForm(){
 return [...main.querySelectorAll("form input, form textarea, form select")].some(field=>{
  if(field.type==="hidden")return false;
  if(field.type==="file")return field.files.length>0;
  if(["radio","checkbox"].includes(field.type))return field.checked!==field.defaultChecked;
  if(field.tagName==="SELECT")return [...field.options].some(o=>o.defaultSelected)&&[...field.options].some(o=>o.selected!==o.defaultSelected);
  return field.value!==field.defaultValue;
 });
}
async function checkUpdate() {
  const stamp=authEpoch;
  if(!groupChat && dirtyForm())return notice(tr("Save or close your form before refreshing.","Hifadhi au funga fomu kabla ya kusasisha."));
  if (activeTransfer || screen === "editor" || groupChat?.busy())
    return notice(tr("Finish your current action before updating.", "Maliza unachofanya kabla ya kusasisha."));
  if (bundled) {
    if (groupChat) await groupChat.refresh();
    else await sync();
    return showDialog('<h2>'+tr("Web version","Toleo la web")+'</h2><p>'+tr("The installed APK updates separately.","APK iliyosakinishwa husasishwa kando.")+'</p><a class="wide soft" href="https://digital-elites.vercel.app/">'+tr("Open latest web app","Fungua toleo jipya la web")+'</a>');
  }
  let release;
  try {
    const res=await fetch("/release.json",{cache:"no-store",signal:AbortSignal.timeout(9000)});
    if(!res.ok)throw Error();
    release=(await res.json()).release;
    if(!/^[a-f0-9-]{36}$/.test(release))throw Error();
  }catch{
    return notice(tr("Update check failed. Check your connection.","Imeshindikana kukagua toleo. Kagua mtandao."));
  }
  if(!user || stamp!==authEpoch || groupChat?.busy())return;
  if(release===DE_BUILD){
    if(groupChat)await groupChat.refresh();
    else await sync();
    return notice(tr("App is up to date.","Tayari una toleo la sasa."));
  }
  if(groupChat?.hasDraft() && !confirm(tr("Updating will discard your draft. Continue?","Ujumbe ambao hujatuma utafutwa ukisasisha. Uendelee?")))return;
  if(detachPlayer){detachPlayer();detachPlayer=null;await queue}
  if(!user || stamp!==authEpoch)return;
  const tab=refreshTabs.has(screen)?screen:"home";
  const lesson=tab==="course"?currentLesson()?.id:undefined;
  sessionStorage.setItem("de:update",JSON.stringify({tab,release,lesson,filter,id:user.id}));
  location.replace("/?build="+release);
}
async function sync(op = "read", data = {}, dest = screen) {
  if (detachPlayer) {
    detachPlayer();
    detachPlayer = null;
    await queue;
  }
  const current = epoch;
  const next = await rpc(op, data);
  if (current !== epoch) return;

  state = next;
  if(next.me){
    if(dest==="admin"&&!next.me.admin)dest="entry";
    if(dest==="moderation"&&!next.me.admin&&!next.market?.moderator)dest="entry";
    if(!next.market&&["studio","saved","student","moderation"].includes(dest))dest="entry";
    if(dest==="course"&&!currentLesson())dest="sessions";
    if(dest==="chat"&&!next.active)dest=next.market?landingFor(next):"home";
  }
  if(next.market&&next.me){dest=visibleScreen(dest,next);if(!next.active&&dest==="sessions")filter="replays";}
  if (dest === "entry") filter = "replays";
  screen = dest === "entry" ? "sessions" : dest;
  if (dest==="entry" && next.me){
    const pending=intent();
    sessionStorage.removeItem("de:courseIntent");
    const item=next.sessions?.find(x=>x.replay && (x.product||x.id)===(pending?.id||requested));
    if(pending?.action==="joinCommunity"||communityPage)screen=next.active?"home":"pay";
    else if(pending?.action==="teach"&&next.market)screen="studio";
    else if(item){
      originScreen="sessions";chosen=resumable(partsOf(item)).id;screen="course";
    }
    else if(next.market){
      const last=localStorage.getItem("de:workspace:"+user.id);
      if(["student","saved","studio","home","sessions","admin"].includes(last)&&visibleScreen(last,next)===last&&
         (last!=="studio"||next.market.creator))screen=last;
      else screen=landingFor(next);
    }
    requested=0;communityPage=false;
    if(!native && (location.search.includes("course=")||location.search.includes("community=")))history.replaceState({},"","/");
  }
  render();
}
async function init() {
  await ensureClient();
  const stamp = authEpoch;
  const { data, error } = await db.auth.getSession();
  if (stamp !== authEpoch) return;
  if (error) throw error;
  user = data.session?.user;
  if (user) {
    const { data: level, error: levelError } =
      await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (levelError) throw levelError;
    if (level.currentLevel !== "aal2" && level.nextLevel === "aal2") {
      await factors();
      if (factor) {
        state = null;
        screen = "verify2";
        return render();
      }
    }
  }
  if (screen === "password" && user) return render();
  if (user) {
    try {
      let update;
      try{update=JSON.parse(sessionStorage.getItem("de:update")||"null")}catch{}
      sessionStorage.removeItem("de:update");
      const resume=update?.id===user.id && refreshTabs.has(update.tab)
        && new URLSearchParams(location.search).get("build")===update.release;
      if(resume&&["sessions","course"].includes(update.tab)&&["up","community","replays"].includes(update.filter))filter=update.filter;
      if(resume&&update.tab==="course"){
        chosen=Number.isSafeInteger(update.lesson)?update.lesson:undefined;
        originScreen="sessions";
      }
      await sync("read", {}, resume?update.tab:"entry");
      if(resume)notice(update.release===DE_BUILD?tr("Update installed.","App imesasishwa."):tr("Refresh again to check the version.","Gusa tena kusasisha toleo."));
      const ok =
        user.user_metadata?.de_terms === version ||
        (user.app_metadata?.provider === "google" &&
          localStorage.getItem("de:oauth") === version);
      localStorage.removeItem("de:oauth");
      const name = user.user_metadata?.name?.trim();
      if (
        state?.join &&
        !state.returning &&
        ok &&
        name?.length >= 2 &&
        name.length <= 60
      )
        await sync("join", { name, terms: version }, "entry");
    } catch (e) {
      if (e.message?.includes("need_mfa")) return;
      if (/account_blocked|session_revoked|confirm_email|session_changed|removed/.test(e.message || "")) throw e;
      main.innerHTML =
        "<h2>Hatukupata taarifa zako.</h2>" +
        btn("retry", "Jaribu tena") +
        btn("logout", "Toka", "clear");
      localize(main);
      throw e;
    }
  } else render();
}
async function act(k, d, el) {
  if(!user){
    if(k==="login"&&!d&&requested)sessionStorage.setItem("de:courseIntent",JSON.stringify({id:requested,action:"study"}));
    if(k==="teach"){
      sessionStorage.setItem("de:courseIntent",JSON.stringify({action:"teach"}));screen="login";return render();
    }
    if(k==="retryCatalog")return boot();
    if(k==="start"||k==="browse")return goPublic();
    if(k==="communityInfo")return goPublic(0,true);
    if(k.startsWith("view:"))return goPublic(Number(k.slice(5)));
    if(k.startsWith("study:")||k.startsWith("buy:")||k==="joinCommunity"){
      sessionStorage.setItem("de:courseIntent",JSON.stringify({id:requested,action:k.split(":")[0]}));
      screen="login";return render();
    }
  }
  if (k === "emailCheck") {
    verifyEmail = $("[name=email]")?.value || "";
    screen = "resend";
    return render();
  }
  if (k === "professional" && d && user && state?.me) {
    const uid=user.id, stamp=authEpoch;
    const digital_elites=Object.fromEntries(["bio","skills","company","location"].map(key=>[key,d[key].trim()]));
    const result=await db.auth.updateUser({data:{digital_elites}});
    if(result.error)throw result.error;
    if(stamp!==authEpoch || result.data.user?.id!==uid)return;
    user=result.data.user;
    render();
    return notice(tr("Profile saved","Wasifu umehifadhiwa"));
  }
  if (k === "privacy") return privacy();
  if (k === "security") return openSecurity();
  if (k === "guard") {
    if (window.DeviceGuard.available && !window.DeviceGuard.available()) return notice(tr("Set up fingerprint or screen lock in Android settings first.", "Weka alama ya kidole au kufuli kwenye mipangilio ya Android kwanza."));
    window.DeviceGuard.toggle();
    return;
  }
  if (
    k.startsWith("end:") &&
    confirm(
      tr(
        "Disconnect this session from Digital Elites?",
        "Ondoa kifaa hiki kwenye Digital Elites?",
      ),
    )
  ) {
    devices = await rpc("disconnect", { sid: k.slice(4) });
    return render();
  }
  if (k.startsWith("end:")) return;
  if (k === "resend") {
    if (!d) return;
    const remaining = Math.ceil((resendAfter - Date.now()) / 1000);
    if (remaining > 0) return notice(tr("Try again in " + remaining + " seconds.", "Jaribu tena baada ya sekunde " + remaining + "."));
    resendAfter = Date.now() + 60000;
    const { error } = await db.auth.resend({
      type: "signup",
      email: d.email.trim(),
      options: { emailRedirectTo: SITE },
    });
    if (error) throw error;
    return notice(
      tr(
        "Check your email if confirmation is pending.",
        "Kagua barua pepe ikiwa hujathibitisha.",
      ),
    );
  }
  if (k === "resetLink") {
    if (!user) return;
    const r = await db.auth.resetPasswordForEmail(user.email, {
      redirectTo: SITE,
    });
    if (r.error) throw r.error;
    return notice(tr("Check your email.", "Kagua barua pepe yako."));
  }
  if (k === "removeSelf") {
    const dialog = showDialog(
      "<h2>" +
        tr("Delete membership?", "Futa uanachama?") +
        "</h2><p>" +
        tr(
          "This permanently deletes your membership, access to purchased courses, messages and progress. Payments and admin records remain. Other TIDA services are unaffected. Log in within 10 minutes before deleting. Type DELETE.",
          "Uanachama, ufikiaji wa kozi ulizonunua, ujumbe na maendeleo vitafutwa kabisa. Kumbukumbu za malipo na usimamizi zitabaki. Huduma nyingine za TIDA hazitaathirika. Ingia ndani ya dakika 10 kabla ya kufuta. Andika DELETE.",
        ) +
        '</p><input aria-label="DELETE" autocomplete="off">' +
        btn(
          "eraseSelf",
          tr("Delete permanently", "Futa kabisa"),
          "wide danger",
        ),
    );
    const button = dialog.querySelector("[data-action=eraseSelf]");
    button.disabled = true;
    dialog.querySelector("input").oninput = (e) =>
      (button.disabled = e.target.value !== "DELETE");
    button.onclick = () => {
      if (!button.disabled) {
        dialog.close();
        run("eraseSelf");
      }
    };
    return;
  }
  if (k === "eraseSelf") {
    await rpc("delete_self", { confirmation: "DELETE" });
    return act("logout");
  }
  if (k === "enable2") {
    if (
      !confirm(
        tr(
          "This adds an authenticator to your shared TIDA login. Keep a backup. Continue?",
          "Hii itaongeza authenticator kwenye akaunti ya pamoja ya TIDA. Weka nakala salama. Endelea?",
        ),
      )
    )
      return;
    const r = await db.auth.mfa.enroll({
      factorType: "totp",
      issuer: "Digital Elites",
      friendlyName: "Digital Elites " + Date.now(),
    });
    if (r.error) throw r.error;
    factor = r.data;
    setup = r.data.totp;
    screen = "verify2";
    return render();
  }
  if (k === "cancel2" || k === "disable2") {
    if (
      k === "disable2" &&
      !confirm(
        tr(
          "Remove the Digital Elites authenticator from this shared account?",
          "Ondoa authenticator ya Digital Elites kwenye akaunti hii ya pamoja?",
        ),
      )
    )
      return;
    const r = await db.auth.mfa.unenroll({ factorId: factor.id });
    if (r.error) throw r.error;
    setup = null;
    factor = null;
    return openSecurity();
  }
  if (k === "verify2") {
    const r = await db.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: d.code,
    });
    if (r.error)
      return notice(
        tr(
          "Code not accepted. Try a fresh code.",
          "Msimbo haujakubaliwa. Jaribu mpya.",
        ),
      );
    const wasSetup = !!setup;
    setup = null;
    if (wasSetup) return openSecurity();
    screen = recovering ? "password" : "home";
    return init();
  }

  if (k === "ledger") {
    document.getElementById("history").open = true;
    document.getElementById("ledger")?.scrollIntoView();
    return;
  }
  if (k === "terms") return showDialog(en ? englishTerms : terms);
  if (k === "google") return google();
  if (k === "oauth") return oauth();
  if (d && ["register", "join"].includes(k) && d.terms !== version)
    return notice("Kubali masharti ya uanachama kwanza.");
  if (k === "forgot") {
    if (!d) {
      screen = "forgot";
      return render();
    }
    const { error } = await db.auth.resetPasswordForEmail(d.email.trim(), {
      redirectTo: SITE,
    });
    if (error) throw error;
    if (k === "forgot" && user)
      return notice(tr("Check your email.", "Kagua barua pepe yako."));
    screen = "login";
    render();
    return notice("Kama akaunti ipo, angalia barua pepe yako.");
  }
  if (k === "password" && d) {
    if (d.password !== d.confirm) return notice("Manenosiri hayafanani.");
    const { error } = await db.auth.updateUser({ password: d.password });
    if (error) throw error;
    recovering = false;
    screen = "home";
    await init();
    return notice("Nenosiri limebadilishwa.");
  }
  if (k === "start") {
    if (user && state?.me) {filter="replays";screen="sessions"}
    else screen = "welcome";
    return render();
  }
  if (k.startsWith("find:")) {
    const v = k.slice(5);
    main
      .querySelectorAll('[data-action^="find:"]')
      .forEach((b) => (b.className = b.dataset.action === k ? "dark" : "soft"));
    main.dataset.filter = v;
    return search();
  }
  if (k === "register" && d && d.name.trim().length < 2)
    return notice("Andika jina lako kamili.");
  if (k === "register" && d && d.confirm !== d.password)
    return notice("Manenosiri hayafanani. Rudia tena.");
  if (k === "retry") return init();
  if (k === "logout") {
    setup = factor = null;
    devices = [];
    recovering = false;
    detachPlayer?.();
    detachPlayer = null;
    await queue;
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) throw error;
    paymentDraft = null;
    state = user = null;
    screen = "welcome";
    return render();
  }
  if (k === "login" || k === "register") {
    if (!d) {
      screen = k;
      return render();
    }
    if (k === "login" && !d.remember) sessionStorage.setItem("de:temp", "1");
    else sessionStorage.removeItem("de:temp");
    const arg = { email: d.email.trim(), password: d.password };
    const res =
      k === "register"
        ? await db.auth.signUp({
            ...arg,
            options: {
              emailRedirectTo: SITE,
              data: { name: d.name.trim(), de_terms: version },
            },
          })
        : await db.auth.signInWithPassword(arg);
    if (res.error) throw res.error;
    if (!res.data.session) {
      verifyEmail = arg.email;
      screen = "resend";
      render();
      return notice(
        "Angalia barua pepe yako. Baada ya kuthibitisha, rudi hapa uingie.",
      );
    }
    await init();

    return;
  }
  if (!user) return;
  if (k === "service") {
    checked = 0;
    await checkService();
    return;
  }
  if (k === "refresh") return checkUpdate();
  if (k === "join") return sync(k, d, "entry");
  if (!state?.me) return;
  if(state.market&&k.startsWith("space:")){
    const space=k.slice(6);
    if(!["home","sessions","student","studio","saved","admin","moderation"].includes(space))return;
    if(visibleScreen(space)!==space)return;
    if(space==="sessions")filter="replays";
    if(space!=="moderation"&&(space!=="studio"||state.market.creator))localStorage.setItem("de:workspace:"+user.id,space);
    return sync("read",{},space);
  }
  if(k==="joinCommunityInfo"&&state.market){screen="joinCommunity";return render();}
  if(state.market&&k.startsWith("market:"))return marketAction(k,d,el);
  if(state.market&&["chat","home","alerts","up","communityCourses"].includes(k)&&!state.active){
    if(k==="home")return sync("read",{},"sessions");
    return notice(tr("Community membership required.","Huduma hii inahitaji uanachama wa Community."));
  }
  if(k.startsWith("previewLesson:")&&state.me.admin){
    const [,id,i]=k.split(":"), row=state.market?.courses?.find(x=>x.id===id);
    const stamp=authEpoch;
    const signed=await storeMedia().createSignedUrl(row.lessons[Number(i)].video,300);
    if(stamp!==authEpoch)return;
    if(signed.error)throw signed.error;
    showDialog('<video controls playsinline style="width:100%" src="'+esc(signed.data.signedUrl)+'"></video>');return;
  }
  if(k==="outList"||k==="outSave"||k==="outSend"||k.startsWith("outCheck:"))return outbound(k,d);
  if(k==="priceSet" && state.me.admin && d){
    const {error}=await db.rpc("de_course_settings",{pid:Number(d.pid),amount:Number(d.amount),details:d.details});
    if(error)throw error;
    await sync("read",{},"admin");
    return notice(tr("Published","Imechapishwa"));
  }
  if(k==="retryCoursePayment"){courseService=null;render();return;}
  if(k==="courseBuy"||k==="courseCheck")return coursePayment(d);
  if (k === "charge" || k === "check") {
    const ref = state.payments?.find(
      (p) => p.member === user.id && p.status === "Inasubiri",
    )?.ref;
    if (!ref) {
      if (!d) return;
      const error = (message, field) => {
        const alert = el.querySelector(".payError");
        alert.hidden = false;
        alert.textContent = message;
        if (field === "payer") el.querySelector("details").open = true;
        el.elements[field].focus();
      };
      const phone = d.phone
        .replace(/[\s()-]/g, "")
        .replace(/^\+255|^0/, "255")
        .replace(/^([67]\d{8})$/, "255$1");
      if (!/^255[67]\d{8}$/.test(phone))
        return error(
          tr(
            "Use a Tanzanian number like 0712 345 678.",
            "Tumia namba ya Tanzania kama 0712 345 678.",
          ),
          "phone",
        );
      const parts = d.payer.trim().split(/\s+/),
        first = parts.shift(),
        last = parts.join(" ");
      if (!first || !last || first.length >= 60 || last.length >= 60)
        return error(
          tr(
            "Enter your first and last name.",
            "Weka jina la kwanza na la mwisho.",
          ),
          "payer",
        );
      el.querySelector(".payError").hidden = true;
      const local = "0" + phone.slice(3);
      if (
        !confirm(
          tr(
            "Send a TSh 2,000 payment request to ",
            "Tuma ombi la TSh 2,000 kwa ",
          ) +
            local.slice(0, 4) +
            " " +
            local.slice(4, 7) +
            " " +
            local.slice(7) +
            "?",
        )
      )
        return;
      paymentDraft = { uid: user.id, payer: first + " " + last, phone: local };
      d = { phone, first, last };
    }
    const action =
      el?.querySelector("button") ||
      main.querySelector('[data-action="check"]');
    const label = action?.textContent;
    if (action) {
      action.disabled = true;
      action.textContent = ref
        ? tr("Checking…", "Tunakagua…")
        : tr("Sending request…", "Tunatuma ombi…");
    }
    try {
      const session = (await db.auth.getSession()).data.session;
      const res = await fetch(endpoint, {
        signal: AbortSignal.timeout(30000),
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ref ? { ref } : d),
      });
      await sync();
      const latest = state?.payments?.find(
        (x) => x.member === user?.id && (!ref || x.ref === ref),
      );
      if (latest?.status === "Imethibitishwa" && res.ok) {
        paymentDraft = null;
        if(state?.market&&state.active&&screen==="pay"){screen="home";render()}
        notice("Malipo yamethibitishwa.");
      } else if (!res.ok)
        notice(
          tr(
            "Check history before retrying. If charged, do not pay again.",
            "Kagua historia kabla ya kurudia. Ukikatwa pesa, usilipe tena.",
          ),
        );
      else if (ref && latest?.status === "Inasubiri")
        notice(
          tr("Still waiting for confirmation.", "Bado tunasubiri uthibitisho."),
        );
    } catch (e) {
      try {
        await sync();
      } catch {}
      notice(
        tr(
          "Connection lost. Check payment history before trying again.",
          "Muunganisho umekatika. Kagua historia kabla ya kujaribu tena.",
        ),
      );
    } finally {
      if (action) {
        action.disabled = false;
        action.textContent = label;
      }
    }
    return;
  }
  if (k === "send") {
    if (!d.body.trim()) return;
    await rpc(k, d);
    el.reset();
    await messages();
    scrollTo(0, document.body.scrollHeight);
    return;
  }
  if (k === "publish") return saveSession();
  if (k.startsWith("manage:") && state.me.admin)
    return memberActions(state.members.find((m) => m.id === k.slice(7)));
  if (
    /^(block_member|unblock_member|delete_member):/.test(k) &&
    state.me.admin
  ) {
    const [operation, target] = k.split(":");
    await sync(operation, { target, confirm: target.slice(0, 8) }, "members");
    return notice(tr("Account updated.", "Akaunti imesasishwa."));
  }
  if (k.startsWith("role:") && state.me.admin) {
    const m = state.members.find((x) => x.id === k.slice(5));
    if (!m || m.owner || m.id === user.id) return;
    const question = m.admin
      ? tr("Remove all admin access for", "Ondoa ruhusa zote za usimamizi kwa")
      : tr(
          "Grant full admin access, including payments and appointing other admins, to",
          "Toa usimamizi kamili pamoja na kuona malipo na kuteua wasimamizi wengine kwa",
        );
    if (confirm(question + " " + m.name + " (" + m.id + ")?"))
      await sync(
        m.admin ? "revoke_admin" : "grant_admin",
        { target: m.id },
        "members",
      );
    return;
  }
  if (k.startsWith("watch:") || k.startsWith("lesson:")) {
    if (screen !== "course") originScreen = screen;
    chosen = Number(k.split(":")[1]);
    screen = "course";
    return render();
  }
  if (k === "courseBack") {
    screen = originScreen;
    return render();
  }
  if (k === "retryVideo") return render();
  if (k === "complete") {
    const s = currentLesson();
    if (!s || record(s).done) return;
    const v = $(".screenbox video");
    await remember(
      s,
      v?.currentTime || record(s).seconds || 0,
      Number.isFinite(v?.duration) ? v.duration : record(s).duration || 0,
      true,
    );
    return render();
  }
  if (d) {
    await sync(k, d);
    notice(k === "pay" ? "Ombi limepokelewa." : "Taarifa zimehifadhiwa.");
    return;
  }
  const [op, num] = k.split(":"),
    id = Number(num);
  if (["remove", "moderate"].includes(op)) {
    if (confirm(t("Ondoa taarifa hii?"))) {
      const old = op === "remove" && state.sessions?.find((x) => x.id == id);
      await sync(op, { id });
      if (old?.video || old?.cover || old?.course_cover)
        storeMedia()
          .remove(
            [old.video, old.cover, old.course_cover].filter(
              (x) => x && !state.sessions?.some((s) => s.course_cover === x),
            ),
          )
          .catch(() => {});
    }
    return;
  }
  let sourceForEdit;
  if(state.market && ["append","edit"].includes(op)){
    if(!state.me.admin)return;
    const stamp=authEpoch;
    const response=await db.rpc("de_market",{op:"edit_source",data:{target:id}});
    if(stamp!==authEpoch)return;
    if(response.error)throw response.error;
    sourceForEdit=response.data;
  }
  if (op === "append" && state.me.admin) {
    const source = sourceForEdit || state.sessions.find((x) => x.id === id);
    const group = state.sessions.filter((x) => keyOf(x) === keyOf(source));
    edit = undefined;
    draft = {
      series: source.series,
      instructor: source.instructor,
      unit: source.unit,
      course_cover: source.course_cover,
      numbers: [Math.max(...group.map((x) => x.part)) + 1],
    };
    screen = "editor";
    return render();
  }
  if (k === "new" || op === "edit") {
    edit = sourceForEdit || state.sessions?.find((s) => s.id === id);
    draft = { ...edit, numbers: [edit?.part || 1], unit: edit?.unit || "part" };
    screen = "editor";
    return render();
  }
  if(k==="communityCourses"&&state.market){
    filter="community";
    return sync("read",{},"sessions");
  }
  if (["up", "replays", "sessions"].includes(k)) {
    filter = k === "up" ? "up" : "replays";
    k = "sessions";
  }
  if (
    k === "alerts" ||
    k === "chat" ||
    k === "admin" ||
    k === "pay" ||
    k === "home" ||
    k === "sessions"
  )
    return sync("read", {}, k);
  screen = k;
  render();
}
async function run(...args) {
  if (busy) return;
  busy = true;
  if (args[0] !== "publish") main.setAttribute("aria-busy", "true");
  toast.hidden = true;
  try {
    if (args[1] && !db) await ensureClient();
    await act(...args);
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
    main.removeAttribute("aria-busy");
  }
}
main.onclick = (e) => {
  const b = e.target.closest("[data-action]");
  if (b?.dataset.action === "cancelUpload") {
    activeTransfer?.();
    return;
  }
  if (!busy && b?.dataset.action === "addPart") {
    if (draft.numbers.length >= 30)
      return notice(
        tr("Publish these 30 first.", "Chapisha sehemu hizi 30 kwanza."),
      );
    const n = Math.max(...draft.numbers.map(Number)) + 1;
    $("#rows").insertAdjacentHTML(
      "beforeend",
      partRow(draft.numbers.length, n),
    );
    draft.batch = null;
    updateNumbers();
    $("#rows fieldset:last-child").scrollIntoView({ block: "start" });
    return;
  }
  if (!busy && b?.dataset.action === "dropPart") {
    b.closest(".partRow").remove();
    draft.batch = null;
    updateNumbers();
    return;
  }
  if (b?.dataset.action === "language") {
    if (!busy) switchLanguage();
    return;
  }
  if (b) run(b.dataset.action);
};
main.onsubmit = (e) => {
  e.preventDefault();
  run(
    e.target.dataset.op,
    Object.fromEntries(new FormData(e.target)),
    e.target,
  );
};
window.goBack = () => {
  const modal = Array.from(document.querySelectorAll("dialog")).pop();
  if (modal) {
    modal.close();
    return true;
  }
  if (busy) return true;
  if (screen === "verify2") {
    run(setup ? "cancel2" : "logout");
    return true;
  }
  if (screen === "security") {
    screen = "me";
    render();
    return true;
  }
  if (screen === "course") {
    screen = originScreen;
    render();
    return true;
  }
  if(!user&&screen==="login"){screen="welcome";render();return true}
  if(!user&&screen==="welcome"&&(requested||communityPage)){goPublic();return true}
  if (screen === "welcome" || screen === "home" || state?.join) return false;
  screen = user ? (screen === "editor" ? "admin" : state?.market?"sessions":"home") : "welcome";
  render();
  return true;
};
setInterval(() => {
  if (!document.hidden && $("#messages") && !busy) {
    expirePaid();
    if (state?.active) messages();
  }
}, 15000);
let paymentDraft = null;
let verifying = false,
  lastPoll = 0;
async function reconcile() {
  const tab=screen, course=tab==="course";
  if(document.hidden || busy || verifying || (!course && tab!=="pay") ||
    !user || Date.now()-lastPoll<14000)return;
  const field=course?"orders":"payments";
  const product=course?currentLesson()?.product:null;
  const p=state?.[field]?.find(x=>x.member===user.id && x.status==="Inasubiri" &&
    (!course || (product && x.product===product)));
  if(!p?.ref)return;
  const stamp=epoch, auth=authEpoch;
  const same=()=>stamp===epoch && auth===authEpoch && user?.id===p.member && screen===tab && !busy;
  verifying=true;
  lastPoll=Date.now();
  try{
    const session=(await db.auth.getSession()).data.session;
    if(!same() || session?.user.id!==p.member)return;
    try{
      const res=await fetch(endpoint+(course?"?course=1":""),{
        method:"POST",signal:AbortSignal.timeout(25000),
        headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({ref:p.ref})
      });
      if(res.ok && (await res.json()).status==="Inasubiri")return;
    }catch { /* A verified webhook may have settled the order independently. */ }
    if(!same())return;
    const current=await rpc();
    if(!same())return;
    const order=current[field]?.find(x=>x.member===p.member && x.ref===p.ref && (!course||x.product===product));
    if(!order||order.status==="Inasubiri")return;
    state=current;render();
    if(order.status==="Imethibitishwa"){
      if(!course)paymentDraft=null;
      notice(tr("Payment confirmed.","Malipo yamethibitishwa."));
    }else notice(tr("Payment was not completed.","Malipo hayakukamilika."));
  }catch(e){if(/session_revoked|account_blocked|confirm_email/.test(e.message||""))fail(e)}
  finally{verifying=false}
}
setInterval(reconcile, 15000);
document.addEventListener("visibilitychange", reconcile);
const endpoint = native && !DE_LOCAL
  ? "https://digital-elites.vercel.app/api/payment"
  : "/api/payment";
let enabled = false;
let checking = false,
  checked = 0;
async function checkService() {
  if (checking || Date.now() - checked < 30000) return;
  checking = true;
  try {
    const r = await fetch(endpoint, { signal: AbortSignal.timeout(10000) });
    enabled = r.ok && (await r.json()).status === "ready";
  } catch {
    enabled = false;
  } finally {
    checking = false;
    checked = Date.now();
  }
  if (screen === "pay" && !main.querySelector("form")) render();
}
async function ensureClient() {
  if (db) return;
  if (!sdk)
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "sdk.js";
      script.onload = resolve;
      script.onerror = () => {
        sdk = null;
        script.remove();
        reject(Error("failed to load"));
      };
      document.head.append(script);
    });
  await sdk;
  if (db) return;
  db = window.DEClient(PUBLIC_URL, PUBLIC_KEY, {
    auth: {
      storage: sessionStore,
      flowType: location.search.includes("code=") ? "pkce" : "implicit",
      detectSessionInUrl: [SITE, "https://digital-elites.vercel.app"].includes(
        location.origin,
      ),
    },
  });
  db.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      recovering = true;
      screen = "password";
    }
    if (event === "SIGNED_OUT") {
      clearSession(["login", "resend"].includes(screen) ? screen : "welcome");
    }
  });
}
async function boot() {
  communityPage=new URLSearchParams(location.search).has("community");
  let stored = false;
  try {
    stored = !!sessionStore.getItem(
      "sb-" + new URL(PUBLIC_URL).hostname.split(".")[0] + "-auth-token",
    );

  } catch {
    stored = true;
  }
  if (
    stored ||
    location.hash.includes("access_token") ||
    location.search.includes("code=")
  ) {
    try {
      await init();
    } catch (e) {
      if (!["verify2", "resend"].includes(screen)) screen = "login";
      render();
      fail(e);
    }
  } else {
    if (screen==="welcome" && !PUBLIC_URL.includes("fixture.")){
      try {
        const response=await fetch(PUBLIC_URL+"/rest/v1/rpc/de_catalog",{method:"POST",headers:{apikey:PUBLIC_KEY,"Content-Type":"application/json"},body:"{}",cache:"no-store",signal:AbortSignal.timeout(6000)});
        if(!response.ok)throw Error();
        const rows=await response.json();
        if(!Array.isArray(rows))throw Error();
        catalog=rows;
      } catch {
        catalog=[];
        main.innerHTML=brand+btn("retryCatalog",tr("Retry courses","Jaribu tena kupakia kozi"))+btn("login",tr("Sign in","Ingia"));
        return;
      }
    }
    render();
  }
}
boot();

function payoutOwner(){
  return state?.me?.admin && state.members?.some(m=>m.id===user?.id && m.owner);
}
function payoutPanel(){
  return payoutOwner() ? '<details><summary>Snippe · Payout</summary><p>'+
    tr("Owner only. Sign in with 2FA within 10 minutes. Only preapproved destinations are allowed.",
       "Kwa mmiliki pekee. Ingia kwa 2FA ndani ya dakika 10. Tumia akaunti iliyoidhinishwa tu.")+
    '</p>'+btn("outList",tr("Owner settings & payouts","Mipangilio ya Owner na Payout"),"wide soft")+
    '<div id="outLedger" aria-live="polite"></div></details>' : "";
}
async function outbound(k,d){
  const panel=$("#outLedger"),actor=user?.id,stamp=authEpoch;
  if(!panel||!payoutOwner())return;
  let payload={op:"list"};
  if(k==="outSave"){
    const limit=Number(d.limit);
    if(!confirm(tr("Set the combined 24-hour payout limit to ","Weka kikomo cha simu na benki kwa saa 24 kuwa ")+money(limit)+"?"))return;
    payload={op:"save",limit,revision:Number(d.revision)};
  }else if(k==="outSend"){
    const amount=Number(d.amount),id=d.id,channel=d.bank.trim()?"bank":"mobile";
    if(!confirm([tr("Send via Snippe? Fees may apply.","Tuma kupitia Snippe? Ada zinaweza kutozwa."),
      money(amount),d.name,d.bank||tr("Mobile money","Simu"),d.account].join("\n")))return;
    payload={op:"send",channel,id,confirm:id,amount,bank:d.bank.trim(),account:d.account.trim(),name:d.name.trim()};
  }else if(k.startsWith("outCheck:"))payload={op:"check",id:k.slice(9)};
  const same=()=>panel.isConnected && user?.id===actor && stamp===authEpoch && payoutOwner();
  panel.textContent=tr("Checking…","Inakagua…");
  try{
    const s=(await db.auth.getSession()).data.session;
    if(!same()||s?.user.id!==actor)return;
    const call=async body=>{
      const r=await fetch("/api/payout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.access_token},
        signal:AbortSignal.timeout(35000),body:JSON.stringify(body)});
      if(!r.ok)throw Error(String(r.status));
      return r.json();
    };
    if(["send","check"].includes(payload.op))await call(payload);
    const settings=await call(payload.op==="save"?payload:{op:"settings"});
    if(!same())return;
    const rows=await call({op:"list"});
    if(!same())return;
    const labels={review:tr("Verify with Snippe before any retry","Hakiki na Snippe kabla ya kujaribu tena"),
      pending:tr("Pending","Inasubiri"),completed:tr("Completed","Imekamilika"),failed:tr("Failed","Imeshindikana")};
    const {limit,revision,remaining,mobile,bank}=settings;
    if(![limit,revision,remaining].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error();
    panel.innerHTML='<article><h3>'+tr("Owner settings","Mipangilio ya Owner")+'</h3>'+
      '<form data-op="outSave"><label>'+tr("Mobile + bank · rolling 24 hours (TZS)","Simu na benki · saa 24 zilizopita (TSh)")+
      '<input type="number" inputmode="numeric" name="limit" required min="0" step="1" max="2147483647" value="'+limit+'"></label>'+
      '<input type="hidden" name="revision" value="'+revision+'">'+
      '<small>'+tr("Zero stops new payouts. Provider fees excluded.","Sifuri husimamisha maombi mapya. Ada hazihesabiwi.")+'</small>'+
      '<button type="submit" class="wide soft">'+tr("Save limit","Hifadhi kikomo")+'</button></form>'+
      '<p>'+tr("Remaining","Kiasi kilichobaki")+' · '+money(remaining)+'</p>'+
      (!mobile||!bank?'<small>'+tr("Configuration incomplete","Mipangilio haijakamilika")+' · '+[!mobile&&tr("Mobile","Simu"),!bank&&tr("Bank","Benki")].filter(Boolean).join(", ")+'</small>':"")+'</article>';
    if(payload.op==="save")notice(tr("Limit saved","Kikomo kimehifadhiwa"));
    panel.innerHTML+=rows.map(r=>'<article><b>'+money(r.amount)+'</b> · '+esc(r.channel)+' ••••'+esc(r.suffix)+
      '<p>'+esc(labels[r.status])+'</p><small style="overflow-wrap:anywhere">'+dt(r.created_at)+' EAT · '+esc(r.ref||r.request_id)+'</small>'+
      (r.status==="pending"?btn("outCheck:"+esc(r.request_id),tr("Check status","Kagua hali")):"")+'</article>').join("")||
      '<p>'+tr("No payouts yet.","Bado hakuna fedha zilizotumwa.")+'</p>';
    if(!remaining||(!mobile&&!bank)||rows.some(r=>["pending","review"].includes(r.status)))return;
    const field=(name,label,attrs="")=>'<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
    panel.innerHTML+='<form data-op="outSend" autocomplete="off">'+
      '<input type="hidden" name="id" value="'+crypto.randomUUID()+'">'+
      field("name",tr("Approved recipient","Jina la mpokeaji"),"required")+
      field("bank",tr("Bank code · leave blank for mobile","Kodi ya benki · acha wazi kwa simu"))+
      field("account",tr("Phone (255…) or account number","Simu (255…) au namba ya akaunti"),'inputmode="numeric" required pattern="[0-9]+"')+
      field("amount",tr("Amount (TZS)","Kiasi (TSh)"),'type="number" min="1" step="1" max="'+remaining+'" required')+
      '<button class="wide" type="submit">'+tr("Review payout","Hakiki kabla ya kutuma")+'</button></form>';
  }catch(e){
    if(same())panel.textContent=e.message==="503"?tr("Payouts are disabled.","Huduma ya kutoa fedha haijawashwa."):
      e.message==="400"?tr("Check destination and amount.","Kagua mpokeaji na kiasi."):
      tr("Sign in again with 2FA and check payout history. Do not resend an uncertain payment.",
         "Ingia tena kwa 2FA na ukague historia. Usitume tena bila kuthibitisha hali ya ombi.");
  }
}

// Personal workspaces never replace server authorization.
function workspaces(){
 const w=state.market;
 if(!w||!["sessions","student","saved","studio","home","admin","members","editor","me","moderation","joinCommunity"].includes(screen))return "";
 const creator=!!w.creator,admin=!!state.me.admin,member=!!state.active;
 const options=[["sessions",tr("Courses","Kozi")],["student",tr("My courses","Kozi zangu")],
   ["saved",tr("Saved","Hifadhi")]];
 if(creator||screen==="studio")options.push(["studio",w.creator?.status==="approved"?"Creator Studio":tr("Teaching","Ufundishaji")]);
 if(member)options.push(["home","Community"]);
 if(w.moderator||admin)options.push(["moderation",tr("Moderate","Usimamizi wa chat")]);
 if(admin)options.push(["admin",w.owner?"Owner":"Admin"]);
 return '<div class="workspaces scopedSpaces" role="group" aria-label="Digital Elites">'+options.map(([k,label])=>btn("space:"+k,label,k===screen?"dark":"soft")).join("")+'</div>';
}
function statusText(status){
 return ({approved:tr("Approved","Imeidhinishwa"),pending:tr("Pending review","Inasubiri ukaguzi"),rejected:tr("Rejected","Imekataliwa")})[status]||"";
}
function reviewButtons(op,id){
 return '<div class="workspaces">'+btn("market:"+op+":"+id+":approved",tr("Approve","Idhinisha"),"soft")+
 btn("market:"+op+":"+id+":rejected",tr("Reject","Kataa"),"clear danger")+'</div>';
}
function creatorStudio(){
 const w=state.market,a=w.creator;
 const title='<h1>Creator Studio</h1>';
 if(a?.status!=="approved")return title+'<article class="marketBox"><h2>'+tr("Teach on Digital Elites","Fundisha kupitia Digital Elites")+'</h2><p>'+
 tr("Applying is free. No Community subscription required.","Kuomba ni bure. Huhitaji kulipia Community.")+'</p>'+
 (a?'<strong>'+statusText(a.status)+'</strong><p>'+esc(a.feedback)+'</p>':'')+
 (a?.status==="pending"?"":form("market:apply",'<label>'+tr("Your experience and teaching topics","Uzoefu na mada utakazofundisha")+
 '<textarea name="bio" required minlength="10" maxlength="600">'+esc(a?.bio)+'</textarea></label>',tr("Apply","Tuma ombi")))+'</article>';
 const owned=(w.courses||[]).filter(x=>x.author===user.id);
 return title+'<section class="marketStats">'+[[tr("Sales","Mauzo"),w.sales],[tr("Earnings","Mapato"),money(w.earned)],[tr("Available","Salio"),money(w.available)]].map(([l,v])=>'<article><small>'+l+'</small><strong>'+v+'</strong></article>').join("")+'</section>'+
 '<p>'+tr("Platform commission on new orders","Commission ya platform kwa oda mpya")+' · '+w.rate+'%</p>'+
 '<details class="marketBox"><summary>'+tr("Submit a course","Wasilisha kozi")+'</summary>'+
 form("market:submit",'<input type="hidden" name="id" value="'+crypto.randomUUID()+'">'+
 input("title",tr("Course title","Jina la kozi"),"text","","required minlength=3 maxlength=90")+
 input("category",tr("Category","Kundi"),"text","","required minlength=2 maxlength=60")+
 '<label>'+tr("Description","Maelezo")+'<textarea name="description" required minlength="10" maxlength="1500"></textarea></label>'+
 input("price",tr("Price in TZS · 0 for free","Bei TSh · 0 kwa kozi ya bure"),"number","","required min=0 max=2147483647")+
 '<label>'+tr("Course cover","Picha ya kozi")+'<input required type="file" name="art" accept="image/png,image/jpeg,image/webp"></label>'+
 '<label>'+tr("Lessons in order · 1–30 MP4 or WebM files","Masomo kwa mpangilio · video 1–30 za MP4 au WebM")+
 '<input type="file" name="videos" accept="video/mp4,video/webm" required multiple></label>'+
 '<label>'+tr("One lesson title per line, in file order","Jina la kila somo kwenye mstari wake kwa mpangilio wa faili")+
 '<textarea required name="titles"></textarea></label><small>50 MiB / '+tr("file","faili")+'</small><p role="status"></p>',tr("Send for review","Tuma kwa ukaguzi"))+'</details>'+
 '<h2>'+tr("My submissions","Kozi nilizowasilisha")+'</h2>'+
 (owned.map(x=>'<article><b>'+esc(x.title)+'</b><p>'+statusText(x.status)+' · '+money(x.price)+'</p>'+esc(x.feedback)+'</article>').join("")||'<p>'+tr("No courses submitted yet.","Bado hujatuma kozi.")+'</p>')+
 '<article class="marketBox"><h2>'+tr("Withdrawal requests","Maombi ya kutoa fedha")+'</h2>'+
 (w.minimum?'<p>'+tr("Minimum","Kiwango cha chini")+' · '+money(w.minimum)+' · '+tr("Withdrawal fee","Makato ya withdrawal")+' '+w.withdrawal_rate+'%</p>':'<p>'+tr("Waiting for withdrawal settings.","Inasubiri mipangilio ya withdrawal.")+'</p>')+
 (w.minimum&&w.available>=w.minimum&&!(w.requests||[]).some(x=>x.mine&&x.status==="pending")?
 form("market:withdraw",'<input type="hidden" name="revision" value="'+w.revision+'">'+input("amount",tr("Amount from balance","Kiasi kutoka kwenye salio"),"number","","required min="+w.minimum+" max="+w.available)+'<p id="withdrawQuote" role="status">'+tr("Enter amount to see net payout.","Weka kiasi uone utakachopokea.")+'</p>',tr("Request review","Omba ukaguzi")):"")+
 (w.requests||[]).filter(x=>x.mine).map(x=>'<p>'+dt(x.created)+' · '+money(x.amount)+' · '+tr("Fee","Makato")+' '+money(x.fee)+' · '+tr("Net","Utapokea")+' '+money(x.net)+' · '+statusText(x.status)+'</p>').join("")+
 '<small>'+tr("Approval reserves funds. Transfer is separate.","Idhini hutenga fedha. Uhamisho hufanyika kando.")+'</small></article>';
}
function marketAdmin(){
 const w=state.market;if(!w)return "";
 const people=w.applications||[],pending=(w.courses||[]).filter(x=>x.status==="pending"&&x.author!==user.id);
 const queue=people.map(x=>'<article><b>'+esc(x.name)+'</b><p>'+esc(x.bio)+'</p>'+reviewButtons("creator_review",x.id)+'</article>').join("")+
 pending.map(x=>'<article><b>'+esc(x.title)+'</b><p>'+esc(x.name)+' · '+esc(x.category)+' · '+money(x.price)+'</p><p>'+esc(x.description)+'</p>'+
 '<img class="poster" data-cover="'+esc(x.art)+'" alt="'+esc(x.title)+'">'+x.lessons.map((l,i)=>btn("previewLesson:"+x.id+":"+i,esc(l.title),"wide soft")).join("")+
 reviewButtons("course_review",x.id)+'</article>').join("");
 return '<details class="marketBox"><summary>'+tr("Creator & course review","Ukaguzi wa waandishi na kozi")+' · '+(people.length+pending.length)+'</summary>'+
 (queue||'<p>'+tr("Nothing to review.","Hakuna ombi jipya.")+'</p>')+'</details>'+
 '<details class="marketBox"><summary>'+tr("Withdrawal settings","Mipangilio ya withdrawal")+'</summary><p>'+tr("Applies to future requests only. Requires 2FA.","Inahusu maombi mapya pekee. Inahitaji 2FA.")+'</p>'+
 form("market:withdraw_rules",'<input type="hidden" name="revision" value="'+w.revision+'">'+input("minimum",tr("Minimum withdrawal (TZS)","Kiasi cha chini (TSh)"),"number",w.minimum||"","required min=1 max=2147483647")+
 input("withdrawal_rate",tr("Withdrawal fee (%)","Makato ya withdrawal (%)"),"number",w.withdrawal_rate,"required min=0 max=99 step=1"),tr("Save settings","Hifadhi mipangilio"))+'</details>'+
 (w.owner?'<details class="marketBox"><summary>'+tr("Owner · Marketplace","Owner · Soko la kozi")+'</summary><p>'+tr("Platform share","Sehemu ya platform")+' · '+money(w.income)+'</p>'+
 form("market:rules",'<input type="hidden" name="revision" value="'+w.revision+'">'+input("rate","Commission %","number",w.rate,"required min=0 max=100")+
 input("minimum",tr("Minimum withdrawal · TZS","Kiwango cha chini · TSh"),"number",w.minimum||"","required min=1 max=2147483647"),tr("Save for future orders","Hifadhi kwa oda zijazo"))+
 '<h3>'+tr("Withdrawal review","Ukaguzi wa maombi ya fedha")+'</h3>'+
 (w.requests||[]).map(r=>'<article>'+esc(r.name)+' · '+money(r.amount)+' · '+tr("Fee","Makato")+' '+money(r.fee)+' · '+tr("Net","Utapokea")+' '+money(r.net)+' · '+statusText(r.status)+(r.status==="pending"&&!r.mine?reviewButtons("withdraw_review",r.id):"")+'</article>').join("")+
 '<h3>'+tr("Payment reconciliation","Ukaguzi wa malipo")+'</h3>'+
 (w.reconciliation||[]).map(r=>'<article>'+esc(r.ref)+' · '+money(r.amount)+' · '+esc(r.outcome==="late_completion"?tr("Late confirmation · investigate","Malipo yamethibitishwa kwa kuchelewa · kagua"):tr("Fee mismatch · investigate","Makato hayalingani · kagua"))+'<small> · '+esc(dt(r.last_seen))+'</small></article>').join("")+
 (!(w.reconciliation||[]).length?'<p>'+tr("No unresolved entries.","Hakuna taarifa za ukaguzi.")+'</p>':"")+
 '<h3>'+tr("Chat moderators","Wasimamizi wa chat")+'</h3>'+
 (state.members||[]).filter(m=>!m.admin&&!m.blocked).map(m=>btn('market:moderator:'+m.id+':'+(w.mods?.includes(m.id)?'remove':'add'),esc(m.name)+' · '+(w.mods?.includes(m.id)?tr('Remove role','Ondoa jukumu'):tr('Appoint','Teua')),'wide soft')).join("")+'</details>':"");
}
// File objects are scoped to this form and session. Do not persist private object paths.
const stagedUploads=new WeakMap();
async function marketAction(k,d,el){
 const stamp=authEpoch,actor=user.id,back=screen;
 const valid=()=>stamp===authEpoch&&user?.id===actor;
 const call=async(op,data)=>{
  if(!valid())throw Error("session_changed");
  const r=await db.rpc("de_market",{op,data});
  if(!valid())throw Error("session_changed");
  if(r.error)throw r.error;
  return r.data;
 };
 const [,op,target,decision]=k.split(":");
 let data=d||{target,decision};
 if(op==="submit"){
  const files=Array.from(el.elements.videos.files),titles=d.titles.trim().split(/\r?\n/).map(x=>x.trim());
  const mime={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm"};
  if(!files.length||files.length>30||titles.length!==files.length||titles.some(x=>x.length<3||x.length>110)||
    [d.art,...files].some((f,i)=>!f.size||f.size>52428800||!mime[f.type]||!f.type.startsWith(i?"video/":"image/")))
    return notice(tr("Check titles, file types and 50 MiB limit.","Kagua majina, aina na ukubwa wa faili hadi 50 MiB."));
  const status=el.querySelector('[role="status"]');
  const upload=async(f,i)=>{
   el.querySelector('[role="status"]').textContent=tr("Uploading","Inapakia")+" "+i+" / "+(files.length+1);
   if(!valid()||!el.isConnected)throw Error("session_changed");
   const previous=stagedUploads.get(f);
   let file;
   if(previous?.stamp===stamp&&previous.actor===actor&&previous.form===el){
    const check=await call("asset_status",{target:previous.file});
    if(check==="ready")return previous.file;
    if(check==="retry")file=previous.file;
   }
   if(!file)file=await call("asset",{ext:mime[f.type]});
   stagedUploads.set(f,{file,actor,form:el,stamp});
   const {error}=await storeMedia().upload(file,f,{contentType:f.type,upsert:false});
   if(error)throw error;
   return file;
  };
  const inputs=Array.from(el.elements);
  inputs.forEach(x=>x.disabled=true);
  try{
  data={id:d.id,title:d.title,category:d.category,description:d.description,price:Number(d.price),art:await upload(el.elements.art.files[0],1),lessons:[]};
  for(const [i,file] of files.entries())data.lessons.push({title:titles[i],video:await upload(file,i+2)});
  await call("submit",data);
  if(valid())await sync("read",{},back);
  if(valid())notice(tr("Submitted for review.","Imetumwa kwa ukaguzi."));
  }catch(e){
   if(valid()&&el.isConnected)status.textContent=tr("Submission not confirmed. Retry here to reuse uploaded files.","Uwasilishaji haujathibitishwa. Jaribu tena hapa kuendelea na faili zilizopakiwa.");
   throw e;
  }finally{inputs.forEach(x=>x.disabled=false)}
  return;
 }else if(op==="save")data.saved=decision==="yes";
 else if(op.endsWith("_review")||["rules","withdraw_rules","creator_grant","moderator","withdraw","community","moderate"].includes(op)){
  if(decision==="rejected"){
   data.feedback=prompt(tr("Reason for rejection","Sababu ya kukataa"))?.trim();
   if(!data.feedback||data.feedback.length<3)return;
  }
  const quote=op==="withdraw"?money(data.amount)+" · "+tr("Net payout","Utapokea")+" "+money(Number(data.amount)-Math.floor(Number(data.amount)*(state.market.withdrawal_rate||0)/100)):"";
  const label=op==="creator_grant"?tr("Grant Creator access to this registered user?","Mpe mtumiaji huyu ruhusa za Creator?"):tr("Confirm this action?","Thibitisha hatua hii?");
  if(!confirm(label+" "+(quote||decision||op)))return;
 }
 try{await call(op,data)}catch(e){
  if(valid()&&["rules","withdraw_rules","withdraw"].includes(op)&&e.message==="stale"){
   await sync("read",{},back);
   return notice(tr("Settings changed. Review the new amounts before submitting.","Mipangilio imebadilika. Hakiki kiasi kipya kabla ya kuwasilisha."));
  }
  throw e;
 }
 if(valid())await sync("read",{},back);
 if(valid())notice(tr("Saved","Imehifadhiwa"));
}

async function loadModeration(){
 const node=$("#reviewMessages"),stamp=authEpoch;
 try{
  const {data,error}=await db.rpc("de_market",{op:"messages"});
  if(!node?.isConnected||stamp!==authEpoch)return;
  if(error)throw error;
  node.innerHTML=data.map(row=>'<article><strong>'+esc(row.name)+'</strong><small> · '+dt(row.sent)+'</small><p>'+esc(row.body||row.filename)+'</p>'+
    esc(row.choices?.join(" · "))+btn("market:moderate:"+row.id,tr("Remove message","Ondoa ujumbe"),"clear danger")+'</article>').join("")||tr("No messages","Hakuna ujumbe");
 }catch{if(node?.isConnected)node.textContent=tr("Could not load messages.","Ujumbe haukupatikana.")}
}
