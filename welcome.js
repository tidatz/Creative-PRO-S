import { en } from "./language.js";
const sw = [
  [
    "Jamii ya",
    "watu wa tech.",
    "Kutana na waanzilishi wa kampuni za teknolojia na watu wanaopenda tech. Badilishaneni mawazo na uzoefu.",
  ],
  [
    "Jifunze na",
    "wakufunzi.",
    "Ada zetu za kila mwezi hutuwezesha kualika wakufunzi mbalimbali. Jiunge na mikutano ya moja kwa moja na uulize maswali.",
  ],
  [
    "Ulikosa",
    "mkutano?",
    "Rekodi za mafunzo yaliyopita zinapatikana hapa. Chagua mada unayotaka na utazame wakati unaokufaa.",
  ],
];
export function welcome(root, brand) {
  const slides = en
    ? [
        [
          "Your tech",
          "community.",
          "Meet tech founders and fellow enthusiasts. Share what you're building and learn from each other.",
        ],
        [
          "Learn together,",
          "live.",
          "Your monthly fee helps us invite guest trainers. Join live sessions and ask your questions.",
        ],
        [
          "Missed a",
          "meeting?",
          "Browse recordings of past training sessions and catch up whenever you have time.",
        ],
      ]
    : sw;
  let page = 0,
    clock,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    start = null;
  const ac = new AbortController();
  const on = (target, type, handler) =>
    target.addEventListener(type, handler, { signal: ac.signal });
  root.className = "welcome";
  root.innerHTML = `<section class="story" aria-label="Digital Elites">
 <div class="identity">${brand.replace("<button", "<div").replace("</button>", "</div>").replace('data-action="start"', "")}</div>
 <div class="swipe"><div class="art"><div class="portraits">${[3184291, 3184298, 5905709].map((n, i) => `<img draggable="false" alt="" fetchpriority="${i ? "low" : "high"}" src="p${n}.webp">`).join("")}</div></div>
 <div class="caption">${slides.map(([a, b, c], i) => `<div class="scene" aria-hidden="${i !== 0}"><h1>${a}<br><em>${b}</em></h1><p>${c}</p></div>`).join("")}</div></div>
 <a href="/download/DigitalElites.apk" download class="clear">${en ? "Download Android APK" : "Pakua APK ya Android"}</a>
 <div class="steps">${slides.map((s, i) => `<button class="clear step" aria-label="${en ? "Slide" : "Slaidi"} ${i + 1}"><span></span></button>`).join("")}</div>
 <div class="actions"><button class="soft" data-action="login">Ingia</button><button data-action="register">Jisajili <span aria-hidden="true">→</span></button></div></section>`;
  const get = (s) => root.querySelector(s),
    all = (s) => root.querySelectorAll(s);
  const area = get(".swipe");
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
    get(".portraits").dataset.at = page;
    if (!paused && !done && !document.hidden)
      clock = setTimeout(() => advance(page + 1), 7400);
  }
  function choose(i) {
    paused = true;
    advance(i);
  }
  all(".step").forEach((b, i) => on(b, "click", () => choose(i)));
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

    ac.abort();
  };
}
