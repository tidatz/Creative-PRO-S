const slides = [
  [
    "Jifunze",
    "kwa vitendo.",
    "Anza kujenga tovuti kwenye kipindi cha moja kwa moja.",
  ],
  [
    "Uliza",
    "ukikwama.",
    "Weka swali lako kwenye chat. Eleza ulichofanya na ulipokwama.",
  ],
  [
    "Endelea",
    "ulipoishia.",
    "Tazama rekodi na umalizie tovuti yako. Uanachama ni TSh 2,000 kwa mwezi.",
  ],
];
function panorama() {
  const stars = Array.from(
    { length: 3 },
    (_, i) => `<g transform="translate(${400 * i} 0)">
 <circle cx="200" cy="162" r="128" stroke="#60361e" stroke-width=".7" fill="none" stroke-dasharray="2 7"/>
 <circle cx="200" cy="162" r="150" stroke="#432618" opacity=".65" fill="none"/>
 <circle cx="200" cy="162" r="155" fill="url(#haze)"/>
 <g fill="url(#pearl)"><circle cx="74" cy="98" r="6"/><circle cx="316" cy="244" r="10"/><circle cx="97" cy="256" r="3"/></g>
 <path fill="#ffb84a" d="M293 36Q294 50 306 51Q294 52 293 66Q292 52 280 51Q292 50 293 36M64 225Q65 233 72 234Q65 235 64 243Q63 235 56 234Q63 233 64 225"/>
 </g>`,
  ).join("");
  return `<svg class="panorama" aria-hidden="true" viewBox="0 0 1200 320" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="fire" x2=".8" y2="1"><stop stop-color="#fff0ad"/><stop offset=".18" stop-color="#ffc42c"/><stop offset=".55" stop-color="#ff7300"/><stop offset="1" stop-color="#dc2701"/></linearGradient>
 <linearGradient id="steel" x2=".7" y2="1"><stop stop-color="#68615f"/><stop offset=".24" stop-color="#393637"/><stop offset=".77" stop-color="#19181b"/><stop offset="1" stop-color="#492616"/></linearGradient>
 <linearGradient id="rim" x2=".9" y2="1"><stop stop-color="#ffd8a6"/><stop offset=".34" stop-color="#9b7263"/><stop offset=".55" stop-color="#48352f"/><stop offset="1" stop-color="#fa6c00"/></linearGradient>
 <radialGradient id="haze"><stop stop-color="#fd6500" stop-opacity=".43"/><stop offset="1" stop-color="#ff6500" stop-opacity="0"/></radialGradient>
 <radialGradient id="pearl" cx=".3" cy=".2" r=".8"><stop stop-color="#fff7bd"/><stop offset=".36" stop-color="#ffad0a"/><stop offset=".82" stop-color="#f54f00"/><stop offset="1" stop-color="#a42500"/></radialGradient>
 <path id="flow" d="M-12 226C160 275 232 32 403 100S642 326 802 198S1075 54 1210 166"/>
 </defs>
 ${stars}
 <g fill="none"><use href="#flow" stroke="#ff5400" opacity=".12" stroke-width="22"/><use href="#flow" stroke="#ec3900" stroke-width="7"/><use href="#flow" stroke="#ffb10b" stroke-width="3" transform="translate(0 -3)"/><use href="#flow" stroke="#ff9600" opacity=".54" transform="translate(0 13)"/></g>
 <g class="lift">
 <g transform="rotate(-9 200 160)">
 <rect x="98" y="93" width="219" height="148" rx="23" fill="#160e0a" stroke="#9c380d" stroke-width="2"/>
 <rect x="92" y="82" width="219" height="148" rx="22" fill="url(#steel)" stroke="url(#rim)" stroke-width="2"/>
 <rect x="103" y="94" width="197" height="124" rx="15" fill="#181416"/>
 <circle cx="202" cy="151" r="39" fill="#852700"/>
 <circle cx="200" cy="147" r="39" fill="url(#fire)" stroke="#ffd080"/>
 <path d="M191 130Q187 128 187 134V160Q187 167 193 163L216 150Q220 147 216 144Z" fill="#fff7e7"/>
 <path d="M120 201H281" stroke="#574438" stroke-width="4" stroke-linecap="round"/>
 <path d="M120 201H172" stroke="#ff8812" stroke-width="4" stroke-linecap="round"/><circle cx="172" cy="201" r="5" fill="#ffcf79"/>
 </g>
 <g transform="rotate(12 289 99)"><rect x="257" y="68" width="66" height="60" rx="17" fill="url(#fire)"/><path d="M277 89L269 98L277 106M302 89L310 98L302 106M294 84L285 111" fill="none" stroke="#361609" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>
 </g>
 <g class="lift">
 <g transform="rotate(-9 568 144)">
 <path d="M512 84H615Q645 84 645 114V161Q645 193 615 193H548L508 220L510 192Q482 191 482 163V114Q482 84 512 84Z" fill="#732006" transform="translate(3 8)"/>
 <path d="M512 84H615Q645 84 645 114V161Q645 193 615 193H548L508 220L510 192Q482 191 482 163V114Q482 84 512 84Z" fill="url(#fire)" stroke="#ffd284" stroke-width="1.5"/>
 <path d="M543 125C541 96 595 97 584 125C580 135 565 133 565 146" fill="none" stroke="#331507" stroke-linecap="round" stroke-width="10"/><circle cx="565" cy="164" r="6" fill="#331507"/></g>
 <g transform="rotate(9 646 193)"><path d="M611 150H694Q719 150 719 175V207Q719 230 697 232L698 255L663 232H611Q586 232 586 207V175Q586 150 611 150Z" fill="url(#steel)" stroke="url(#rim)" stroke-width="2"/>
 <g fill="url(#pearl)"><circle cx="625" cy="191" r="8"/><circle cx="652" cy="191" r="8"/><circle cx="679" cy="191" r="8"/></g></g>
 </g>
 <g class="lift">
 <rect x="907" y="76" width="182" height="129" rx="22" fill="#722307" stroke="#f98722" transform="rotate(-16 999 150)"/>
 <rect x="909" y="91" width="182" height="129" rx="22" fill="url(#fire)" transform="rotate(-5 999 150)"/>
 <g transform="rotate(7 1000 178)"><rect x="905" y="107" width="190" height="134" rx="21" fill="url(#steel)" stroke="url(#rim)" stroke-width="2"/>
 <path d="M967 150A40 40 0 1 1 961 187M966 127V152H990" fill="none" stroke="url(#fire)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M991 160L1017 175L991 190Z" fill="#fff5de"/></g>
 <circle cx="1087" cy="220" r="27" fill="url(#fire)"/><path d="M1075 220L1084 229L1100 210" fill="none" stroke="#341500" stroke-width="6" stroke-linecap="round"/>
 </g></svg>`;
}
export function welcome(root, brand) {
  let page = 0,
    clock,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    start = null;
  const ac = new AbortController();
  const on = (target, type, handler) =>
    target.addEventListener(type, handler, { signal: ac.signal });
  root.className = "welcome";
  root.innerHTML = `<section class="story" aria-label="Karibu Digital Elites">
 <div class="identity">${brand.replace("<button", "<div").replace("</button>", "</div>").replace('data-action="start"', "")}</div>
 <div class="swipe"><div class="art"><div class="window">${panorama()}</div></div>
 <div class="caption">${slides.map(([a, b, c], i) => `<div class="scene" aria-hidden="${i !== 0}"><h1>${a}<br><em>${b}</em></h1><p>${c}</p></div>`).join("")}</div></div>
 <div class="steps">${slides.map((s, i) => `<button class="clear step" aria-label="Slaidi ${i + 1}"><span></span></button>`).join("")}<button class="clear pause"></button></div>
 <div class="actions"><button class="soft" data-action="login">Ingia</button><button data-action="register">Jisajili <span aria-hidden="true">→</span></button></div></section>`;
  const get = (s) => root.querySelector(s),
    all = (s) => root.querySelectorAll(s);
  const area = get(".swipe"),
    toggle = get(".pause");
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    get(".window").style.width = Math.min(width, height * 1.25) + "px";
  });
  observer.observe(get(".art"));
  function advance(next) {
    clearTimeout(clock);
    page = Math.max(0, Math.min(2, next));
    get(".story").dataset.page = page;
    all(".scene").forEach((x, i) =>
      x.setAttribute("aria-hidden", String(i !== page)),
    );
    all(".step").forEach((x, i) =>
      x.setAttribute("aria-current", String(i === page)),
    );
    const done = page === 2;
    toggle.setAttribute(
      "aria-label",
      done ? "Rudia slaidi" : paused ? "Endelea" : "Sitisha",
    );
    toggle.textContent = done ? "↻" : paused ? "▶" : "Ⅱ";
    if (!paused && !done && !document.hidden)
      clock = setTimeout(() => advance(page + 1), 5500);
  }
  function choose(i) {
    paused = true;
    advance(i);
  }
  all(".step").forEach((b, i) => on(b, "click", () => choose(i)));
  on(toggle, "click", () => {
    paused = page === 2 ? false : !paused;
    advance(page === 2 ? 0 : page);
  });
  on(document, "visibilitychange", () => advance(page));
  on(document, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      choose(page + (e.key === "ArrowRight" ? 1 : -1));
    }
  });
  on(area, "pointerdown", (e) => {
    if (!e.isPrimary) return;
    clearTimeout(clock);
    start = e.clientX;
    area.setPointerCapture(e.pointerId);
  });
  on(area, "pointerup", (e) => {
    if (start === null) return;
    const dx = e.clientX - start;
    start = null;
    if (Math.abs(dx) > 32) choose(page + (dx < 0 ? 1 : -1));
    else advance(page);
  });
  on(area, "pointercancel", () => {
    start = null;
    advance(page);
  });
  advance(0);
  return () => {
    clearTimeout(clock);
    observer.disconnect();
    ac.abort();
  };
}
