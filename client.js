import { en, t, change, localize } from "./language.js";
import { englishTerms } from "./terms.js";
import { version, terms } from "./terms.js";
import { welcome } from "./welcome.js";
let leaveWelcome, sdk;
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
  busy = false,
  edit,
  filter = "up",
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
async function rpc(op = "read", data = {}) {
  const r = await db.rpc("cp_app", { op, data });
  if (r.error) throw r.error;
  return r.data;
}
const brand = `<button type="button" class="brand" data-action="start"><span class="mark"></span><span>Digital <em>Elites</em><small>BY CREATIVE PRO’S</small></span></button>`;
const photos = ["AI", "HTML", "Canva", "Python", "Excel", "CSS"];
const topic = (t) =>
  photos.find((x) => new RegExp("\\b" + x + "\\b", "i").test(t)) || "Tech";
function cover(t) {
  const n = photos.indexOf(topic(t));
  return (
    '<div class="cover ' +
    (n < 0 ? "team" : "lesson l" + n) +
    '">' +
    ic("play-circle") +
    "</div>"
  );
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
  if (screen === "register" && !$("input[name=terms]").checked)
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
const native = location.hostname === "creativepros.invalid";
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
        : SITE + "/",
      skipBrowserRedirect: true,
    },
  });
  if (error) throw error;
  localStorage.setItem("de:oauth", version);
  location.assign(data.url);
}
window.receiveCode = async (code) => {
  if (!native || localStorage.getItem("de:oauth") !== version) return;
  try {
    await ensureClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (error) throw error;
    await init();
  } catch (e) {
    fail(e);
  }
};
function auth() {
  if (screen === "forgot")
    return (
      '<section class="narrow"><h1>Umesahau nenosiri?</h1><p>Tumia barua pepe uliyosajilia akaunti yako. Utapokea kiungo cha kuweka nenosiri jipya.</p>' +
      form("forgot", input("email", "Barua pepe", "email"), "Tuma kiungo") +
      btn("login", "Rudi kuingia", "wide clear") +
      "</section>"
    );
  const reg = screen === "register";
  return `<section class="sign"><div class="photo ${reg ? "join" : "login"}"></div><div class="fields"><h1>${reg ? "Fungua akaunti" : "Karibu tena"}</h1>${googleButton()}<p class="divider">au kwa barua pepe</p>${form(screen, (reg ? input("name", "Jina kamili", "text", "", 'placeholder="Jina lako" required minlength=2 maxlength=60 autocomplete=name') : "") + input("email", "Barua pepe", "email", "", 'required placeholder="Barua pepe" autocomplete=email') + input("password", "Nenosiri", "password", "", 'required minlength=8 placeholder="Angalau herufi 8" autocomplete=' + (reg ? "new-password" : "current-password")) + (reg ? input("confirm", "Thibitisha nenosiri", "password", "", 'required placeholder="Rudia nenosiri" autocomplete=new-password') : "") + '<div class="line">' + "" + (reg ? "" : btn("forgot", "Umesahau nenosiri?", "clear eye")) + "</div>" + (reg ? agreement() : ""), reg ? "Jisajili" : "Ingia")}<div class="switch">${reg ? "Una akaunti?" : "Huna akaunti?"} ${btn(reg ? "login" : "register", reg ? "Ingia" : "Jisajili", "clear")}</div></div></section>`;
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
        const status = m.admin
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
          "</span><div><b>" +
          esc(m.name) +
          "</b><small>" +
          esc(m.id.slice(0, 8)) +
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
          "</span></article>"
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
    "</div><article><h3>Malipo yaliyothibitishwa</h3>" +
    trend(counts) +
    "</article>"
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
  return `<article data-item="${topic(s.title)}" class="course">${cover(s.title)}<small>${s.replay ? (en ? "RECORDING" : "REKODI") : Date.parse(s.starts) > Date.now() ? (en ? "UPCOMING" : "KIPINDI KIJACHO") : en ? "SESSION" : "KIPINDI"} · ${dt(s.starts)} EAT</small><h2>${esc(s.title)}</h2>${url ? '<a class="wide" rel="noopener noreferrer" href="' + esc(url) + '">' + ic("play-circle") + (s.replay ? "Tazama rekodi" : "Fungua kiungo cha kipindi") + "</a>" : btn("pay", "Lipia ili ufungue", "wide soft")}${admin ? btn("edit:" + s.id, "Hariri", "clear") + btn("remove:" + s.id, "Ondoa", "clear") : ""}</article>`;
}
function dashboard() {
  const { me, active, recipient } = state,
    sessions = state.sessions || [],
    payments = state.payments || [],
    mine = payments.filter((p) => p.member === user.id),
    pending = mine.some((p) => p.status === "Inasubiri");
  const until = me.expires
    ? (en ? "Until " : "Hadi ") + dt(me.expires) + " EAT"
    : me.admin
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
    old = sessions.filter((s) => s.replay);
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
    case "home":
      return (
        `<div class="eyebrow">${en ? "Member dashboard" : "Dashibodi ya mwanachama"}</div><h1>${en ? "Welcome" : "Karibu"}, ${esc(me.name.trim().split(" ")[0])}!</h1>
        <div class="panels"><article class="passcard">` +
        `<h3>${ic("checkmark-circle-outline")}Uanachama wako</h3><strong class="status">${active ? "Hai" : pending ? "Inasubiri" : me.expires ? "Imeisha" : "Haujaanza"}</strong><p>${until}</p>${btn("pay", active ? "Angalia malipo" : access)}</article><article class="next livecard"><h3>${ic("videocam-outline")}${next && Date.parse(next.starts) <= Date.now() ? (en ? "Live session" : "Kipindi cha moja kwa moja") : "Kipindi kijacho"}</h3><h2 translate="${next ? "no" : "yes"}">${next ? esc(next.title) : "Ratiba mpya itaonekana hapa"}</h2><p>${next ? dt(next.starts) + " EAT" : "Unaweza kutafuta rekodi za awali."}</p>${next?.url && /^https:\/\//i.test(next.url) && Date.parse(next.starts) <= Date.now() ? '<a class="wide" rel="noopener noreferrer" href="' + esc(next.url) + '">Fungua kiungo cha kipindi</a>' : btn(next ? "sessions" : "replays", next ? "Angalia ratiba" : "Tazama rekodi")}</article></div>${tile("chat", "chatbubbles-outline", "Gumzo la jamii", "Uliza swali au shiriki kazi yako")}<div class="line"><h2>Masomo ya karibuni</h2>${btn("replays", "Yote →", "clear")}</div><section class="grid">${
          old
            .slice(0, 3)
            .map((s) => session(s))
            .join("") || "<p>Hakuna rekodi bado.</p>"
        }</section>`
      );
    case "members":
      if (me.admin) return members();
      break;
    case "sessions":
      return (
        "<h1>" +
        (filter === "up" ? "Ratiba ya vipindi" : "Vipindi vilivyopita") +
        '</h1><p>Saa za Tanzania</p><div class="tabs">' +
        btn("up", "Ratiba", filter === "up" ? "dark" : "soft") +
        btn("replays", "Rekodi", filter === "replays" ? "dark" : "soft") +
        "</div>" +
        filters("kipindi kwa mada") +
        (filter === "replays"
          ? '<div class="tabs">' +
            ["Zote", ...photos, "Tech"]
              .map((t, i) => btn("find:" + t, t, i ? "soft" : "dark"))
              .join("") +
            "</div>"
          : "") +
        '<section class="grid">' +
        ((filter === "up" ? up : old).map((s) => session(s)).join("") ||
          "<article>Hakuna vipindi kwenye sehemu hii bado.</article>") +
        "</section>"
      );
    case "pay": {
      const order = mine.find((p) => p.status === "Inasubiri");
      return (
        '<h1>Lipia uanachama</h1><div class="panels"><div><article class="hero"><small>' +
        access +
        "</small><h1>TSh 2,000 / mwezi</h1><p>" +
        until +
        "</p></article>" +
        (me.admin
          ? "Una ruhusa za msimamizi."
          : order?.ref
            ? "<article>Thibitisha kwenye simu. Kama umeshalipa, usilipe tena.</article>" +
              btn("check", "Angalia malipo")
            : !enabled
              ? checking
                ? "<article>Inakagua huduma ya malipo…</article>"
                : "<article>Malipo bado hayajafunguliwa. Tafadhali usitume pesa.</article>"
              : form(
                  "charge",
                  '<h3>Lipa kwa simu</h3><div class="networks"><b>M-Pesa</b><b>Airtel Money</b><b>Mixx by Yas</b><b>HaloPesa</b></div><p>Tutatumia jina, barua pepe na namba yako kuomba malipo kupitia Snippe. Weka PIN kwenye ujumbe wa mtandao wako pekee.</p>' +
                    input("first", "Jina la kwanza") +
                    input("last", "Jina la mwisho") +
                    input("phone", "Namba ya simu · 07 au 06", "tel") +
                    "<p>Mwezi mmoja utaongezwa baada ya malipo. Hakuna makato ya moja kwa moja.</p>",
                  order ? "Endelea na ombi" : "Lipa TSh 2,000",
                )) +
        "</div><div><h2>Historia ya malipo</h2>" +
        (mine.map(list).join("") || "Hujalipa bado.") +
        "</div></div>"
      );
    }
    case "chat":
      return (
        "<h1>Gumzo la jamii</h1>" +
        (active
          ? '<section id="messages">Inatafuta ujumbe…</section>' +
            form(
              "send",
              '<input name="body" aria-label="Ujumbe" placeholder="Andika ujumbe…" required maxlength=1000>',
              ic("send") + " Tuma",
              "row composer",
            )
          : "<p>Ukishalipia utaweza kuzungumza na wanachama.</p>" +
            btn("pay", access))
      );
    case "me":
      return (
        "<h1>Wasifu</h1>" +
        btn("terms", "Masharti ya uanachama", "clear") +
        "<p>" +
        esc(user.email) +
        "</p>" +
        tile("pay", "wallet", access, until) +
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
          stats() +
          '<h2 id="ledger">' +
          (en ? "Pending payments" : "Malipo yanayosubiri") +
          " (" +
          waiting.length +
          ")</h2><p>Snippe ikithibitisha malipo, muda utaongezeka moja kwa moja.</p>" +
          (waiting.map(list).join("") || "Hakuna ombi jipya.") +
          "<details id=history><summary>Historia ya maombi</summary>" +
          payments
            .filter((p) => p.status !== "Inasubiri")
            .map(list)
            .join("") +
          "</details><h2>Vipindi</h2>" +
          btn("new", "Ongeza kipindi") +
          '<section class="grid">' +
          (sessions.map((s) => session(s, true)).join("") ||
            "<p>Hakuna vipindi kwenye sehemu hii bado.</p>") +
          "</section>"
        );
      }
      break;
    case "editor":
      if (me.admin)
        return (
          "<h1>Kipindi</h1>" +
          form(
            "publish",
            input(
              "title",
              "Mada",
              "text",
              edit?.title,
              "required minlength=3 maxlength=110",
            ) +
              input(
                "starts",
                "Tarehe na saa za Tanzania",
                "datetime-local",
                edit
                  ? new Date(Date.parse(edit.starts) + 10800000)
                      .toISOString()
                      .slice(0, 16)
                  : "",
              ) +
              input("url", "Kiungo cha HTTPS", "url", edit?.url) +
              '<label>Aina<select name="replay"><option value="false">Moja kwa moja</option><option value="true" ' +
              (edit?.replay ? "selected" : "") +
              ">Rekodi</option></select></label>",
            "Chapisha",
          ) +
          btn("admin", "Ghairi", "wide soft")
        );
  }
  return "";
}
function stop() {
  epoch++;
  if (stream) db.removeChannel(stream);
  stream = null;
}
async function messages() {
  const node = $("#messages");
  if (!node) return;
  const { data, error } = await db
    .from("cp_messages")
    .select("*")
    .order("id", { ascending: false })
    .limit(100);
  if (!node.isConnected) return;
  if (error) {
    node.textContent = t("Imeshindikana kupata ujumbe.");
    return;
  }
  const bottom = innerHeight + scrollY >= document.body.scrollHeight - 160;
  node.innerHTML =
    data
      .reverse()
      .map(
        (m) =>
          '<div class="bubble ' +
          (m.sender === user.id ? "mine" : "") +
          '"><b>' +
          esc(m.name) +
          "</b>" +
          esc(m.body) +
          "<small>" +
          dt(m.sent) +
          "</small>" +
          (state.me.admin ? btn("moderate:" + m.id, t("Ondoa"), "clear") : "") +
          "</div>",
      )
      .join("") || "<article>Anzisha mazungumzo kwa kuuliza swali.</article>";
  localize(node);
  if (bottom) scrollTo(0, document.body.scrollHeight);
}
function search() {
  const q = main.querySelector("input[type=search]").value.trim().toLowerCase(),
    v = main.dataset.filter;
  const items = [...main.querySelectorAll("[data-item]")];
  for (const x of items)
    x.hidden = !(
      x.textContent.toLowerCase().includes(q) &&
      (!v || ["Zote", "Wote"].includes(v) || x.dataset.item === v)
    );
  $("#nothing").hidden = !items.length || items.some((x) => !x.hidden);
}
main.oninput = (e) => {
  if (e.target.type === "search") search();
};
const languageButton = () =>
  btn("language", en ? "Kiswahili" : "English", "clear lang");
function render() {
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
}
function switchLanguage() {
  const y = scrollY,
    page = main.querySelector(".story")?.dataset.page;
  const saved = Array.from(main.querySelectorAll("input,select"), (x) => [
    x.value,
    x.checked,
  ]);
  const current = main.dataset.filter;
  change();
  render();
  main.querySelectorAll("input,select").forEach((x, i) => {
    if (saved[i]) {
      x.value = saved[i][0];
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
  leaveWelcome?.();
  leaveWelcome = null;
  if (screen === "welcome" && !state?.me && !user) {
    stop();
    leaveWelcome = welcome(main, brand);
    try {
      localStorage.setItem("de:intro", "seen");
    } catch {}
    scrollTo(0, 0);
    return;
  }
  if (screen === "pay") checkService();

  main.dataset.filter = "";
  stop();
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
  const menu = [
    ...tabs,
    ...(state?.me?.admin ? [["admin", "shield-checkmark", "Admin"]] : []),
  ];
  main.innerHTML =
    "<header>" +
    brand +
    (ready
      ? '<div class="row">' +
        btn(
          "alerts",
          ic("notifications-outline") + '<span class="sr">Taarifa</span>',
          "clear icon",
        ) +
        btn(
          "refresh",
          ic("refresh") + '<span class="sr">Sasisha</span>',
          "clear icon",
        ) +
        "</div>"
      : user
        ? btn("logout", "Toka", "clear")
        : btn("start", "Mwanzo", "soft")) +
    "</header>" +
    (ready
      ? dashboard() +
        "<nav>" +
        menu
          .map(([k, i, t]) =>
            btn(
              k,
              ic((k === "pay" ? "card" : i) + "-outline") + t,
              k === screen ? "on" : "",
            ),
          )
          .join("") +
        "</nav>"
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
async function sync(op = "read", data = {}, dest = screen) {
  const current = epoch;
  const next = await rpc(op, data);
  if (current !== epoch) return;
  const stateBefore = state?.me;
  state = next;
  screen = dest === "home" && next.me?.admin && !stateBefore ? "admin" : dest;
  render();
}
async function init() {
  await ensureClient();
  const { data, error } = await db.auth.getSession();
  if (error) throw error;
  user = data.session?.user;
  if (screen === "password" && user) return render();
  if (user) {
    try {
      await sync("read", {}, "home");
      const ok =
        user.user_metadata?.de_terms === version ||
        (user.app_metadata?.provider === "google" &&
          localStorage.getItem("de:oauth") === version);
      localStorage.removeItem("de:oauth");
      const name = user.user_metadata?.name?.trim();
      if (state?.join && ok && name?.length >= 2 && name.length <= 60)
        await sync("join", { name, terms: version }, "home");
    } catch (e) {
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
    screen = "login";
    render();
    return notice("Kama akaunti ipo, angalia barua pepe yako.");
  }
  if (k === "password" && d) {
    if (d.password !== d.confirm) return notice("Manenosiri hayafanani.");
    const { error } = await db.auth.updateUser({ password: d.password });
    if (error) throw error;
    screen = "home";
    await init();
    return notice("Nenosiri limebadilishwa.");
  }
  if (k === "start") {
    if (user && state?.me) screen = "home";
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
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) throw error;
    state = user = null;
    screen = "welcome";
    return render();
  }
  if (k === "login" || k === "register") {
    if (!d) {
      screen = k;
      return render();
    }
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
      screen = "login";
      render();
      return notice(
        "Angalia barua pepe yako. Baada ya kuthibitisha, rudi hapa uingie.",
      );
    }
    await init();

    return;
  }
  if (!user) return;
  if (k === "refresh") return sync();
  if (k === "join") return sync(k, d, "home");
  if (!state?.me) return;
  if (k === "charge" || k === "check") {
    const ref = state.payments?.find(
      (p) => p.member === user.id && p.status === "Inasubiri",
    )?.ref;
    if (!ref) {
      if (!d) return;
      d.phone = d.phone.replace(/[ +()-]/g, "").replace(/^0/, "255");
      if (!/^255[67]\d{8}$/.test(d.phone))
        return notice("Kagua namba yako ya simu.");
      if (
        !confirm(
          (en
            ? "Send a TSh 2,000 request to "
            : "Tuma ombi la TSh 2,000 kwa ") +
            d.phone +
            "?",
        )
      )
        return;
    }
    const session = (await db.auth.getSession()).data.session;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(ref ? { ref } : d),
    });
    await sync();
    notice(
      !res.ok
        ? "Hatukuweza kuthibitisha. Kagua historia kabla ya kurudia."
        : state.payments?.[0]?.status === "Imethibitishwa"
          ? "Malipo yamethibitishwa."
          : state.payments?.[0]?.status === "Imekataliwa"
            ? "Malipo hayajakamilika."
            : "Angalia ombi kwenye simu yako.",
    );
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
  if (k === "publish") {
    if (!/^https:\/\//i.test(d.url)) return notice("Kiungo kianze na https://");
    d.starts = new Date(d.starts + ":00+03:00").toISOString();
    d.replay = d.replay === "true";
    if (edit) d.id = edit.id;
    return sync(k, d, "admin");
  }
  if (d) {
    await sync(k, d);
    notice(k === "pay" ? "Ombi limepokelewa." : "Taarifa zimehifadhiwa.");
    return;
  }
  const [op, num] = k.split(":"),
    id = Number(num);
  if (["remove", "moderate"].includes(op)) {
    if (confirm(t("Ondoa taarifa hii?"))) await sync(op, { id });
    return;
  }
  if (k === "new" || op === "edit") {
    edit = state.sessions?.find((s) => s.id === id);
    screen = "editor";
    return render();
  }
  if (["up", "replays", "sessions"].includes(k)) {
    filter = k === "replays" ? k : "up";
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
  main.setAttribute("aria-busy", "true");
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
  if (screen === "welcome" || screen === "home" || state?.join) return false;
  screen = user ? (screen === "editor" ? "admin" : "home") : "welcome";
  render();
  return true;
};
setInterval(() => {
  if (!document.hidden && $("#messages") && !busy) {
    if (!state.me.admin && Date.parse(state.me.expires) <= Date.now()) {
      state.active = false;
      state.sessions = [];
      render();
    } else messages();
  }
}, 15000);
setInterval(async () => {
  if (document.hidden || busy || screen !== "pay" || !user || !enabled) return;
  const p = state?.payments?.find(
    (x) => x.member === user.id && x.status === "Inasubiri",
  );
  if (!p?.ref) return;
  const stamp = epoch;
  try {
    const current = await rpc();
    if (
      epoch === stamp &&
      !busy &&
      current.payments?.find((x) => x.id === p.id)?.status !== "Inasubiri"
    ) {
      state = current;
      render();
      notice("Hali ya malipo imesasishwa.");
    }
  } catch {}
}, 12000);
const endpoint = SITE + "/api/payment";
let enabled = false;
let checking = false,
  checked = 0;
async function checkService() {
  if (checking || Date.now() - checked < 30000) return;
  checking = true;
  try {
    const r = await fetch(endpoint);
    enabled = r.ok;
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
      flowType: location.search.includes("code=") ? "pkce" : "implicit",
      detectSessionInUrl: location.origin === SITE,
    },
  });
  db.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      screen = "password";
      render();
    }
    if (event === "SIGNED_OUT") {
      state = user = null;
      screen = "welcome";
      render();
    }
  });
}
async function boot() {
  let stored = false;
  try {
    stored = !!localStorage.getItem(
      "sb-" + new URL(PUBLIC_URL).hostname.split(".")[0] + "-auth-token",
    );
    if (localStorage.getItem("de:intro")) screen = "login";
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
      screen = "login";
      render();
      fail(e);
    }
  } else render();
}
boot();
