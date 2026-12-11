/* Litdle – guess the daily Lithuanian. No build step, no dependencies. */
(() => {
  "use strict";

  // ---------- config ----------
  const EPOCH = "2026-12-10";       // puzzle #1
  const SHUFFLE_SEED = 20261548;    // changing this reshuffles every future day
  const HINT_AT = { clue: 4, initials: 8, photo: 12 }; // guesses before each hint unlocks
  const CLOSE_YEARS = 5;            // birth years this close turn orange
  const TZ = "Europe/Vilnius";

  // role key -> [masculine, feminine] label
  const ROLES = {
    president: ["Prezidentas", "Prezidentė"], pm: ["Premjeras", "Premjerė"], minister: ["Ministras", "Ministrė"],
    mp: ["Seimo narys", "Seimo narė"], mep: ["Europarlamentaras", "Europarlamentarė"], mayor: ["Meras", "Merė"],
    economist: ["Ekonomistas", "Ekonomistė"], diplomat: ["Diplomatas", "Diplomatė"], engineer: ["Inžinierius", "Inžinierė"],
    musicologist: ["Muzikologas", "Muzikologė"], professor: ["Profesorius", "Profesorė"], police: ["Pareigūnas", "Pareigūnė"],
    pilot: ["Lakūnas", "Lakūnė"], chess: ["Šachmatininkas", "Šachmatininkė"], publicist: ["Publicistas", "Publicistė"],
    lawyer: ["Teisininkas", "Teisininkė"], showman: ["Šoumenas", "Šoumenė"], tvhost: ["TV vedėjas", "TV vedėja"],
    doctor: ["Gydytojas", "Gydytoja"], writer: ["Rašytojas", "Rašytoja"], composer: ["Kompozitorius", "Kompozitorė"],
    partisan: ["Partizanas", "Partizanė"], officer: ["Karininkas", "Karininkė"], teacher: ["Mokytojas", "Mokytoja"],
    bishop: ["Vyskupas", "Vyskupė"], priest: ["Kunigas", "Kunigė"], poet: ["Poetas", "Poetė"],
    director: ["Režisierius", "Režisierė"], archaeologist: ["Archeologas", "Archeologė"], semiotician: ["Semiotikas", "Semiotikė"],
    linguist: ["Kalbininkas", "Kalbininkė"], painter: ["Dailininkas", "Dailininkė"], operasinger: ["Operos solistas", "Operos solistė"],
    conductor: ["Dirigentas", "Dirigentė"], singer: ["Dainininkas", "Dainininkė"], songwriter: ["Dainų autorius", "Dainų autorė"],
    actor: ["Aktorius", "Aktorė"], journalist: ["Žurnalistas", "Žurnalistė"], activist: ["Aktyvistas", "Aktyvistė"],
    comedian: ["Komikas", "Komikė"], chef: ["Kulinaras", "Kulinarė"], filmmaker: ["Kino kūrėjas", "Kino kūrėja"],
    basketball: ["Krepšininkas", "Krepšininkė"], coach: ["Treneris", "Trenerė"], swimmer: ["Plaukikas", "Plaukikė"],
    athlete: ["Lengvaatletis", "Lengvaatletė"], strongman: ["Galiūnas", "Galiūnė"], pentathlete: ["Penkiakovininkas", "Penkiakovininkė"],
    tennis: ["Tenisininkas", "Tenisininkė"], footballer: ["Futbolininkas", "Futbolininkė"], racer: ["Lenktynininkas", "Lenktynininkė"],
    shooter: ["Šaulys", "Šaulė"], rebel: ["Sukilėlis", "Sukilėlė"], philosopher: ["Filosofas", "Filosofė"],
    historian: ["Istorikas", "Istorikė"], cardinal: ["Kardinolas", "Kardinolė"], scientist: ["Mokslininkas", "Mokslininkė"],
    pianist: ["Pianistas", "Pianistė"], dj: ["Didžėjus", "Didžėja"], producer: ["Prodiuseris", "Prodiuserė"],
    designer: ["Dizaineris", "Dizainerė"], businessman: ["Verslininkas", "Verslininkė"], rower: ["Irkluotojas", "Irkluotoja"],
    cyclist: ["Dviratininkas", "Dviratininkė"], boxer: ["Boksininkas", "Boksininkė"], wrestler: ["Imtynininkas", "Imtynininkė"],
    skater: ["Šokėjas ant ledo", "Šokėja ant ledo"], dancer: ["Šokėjas", "Šokėja"], violinist: ["Smuikininkas", "Smuikininkė"],
  };
  const COUNTRY_SHORT = { "Jungtinės Amerikos Valstijos": "JAV" };

  // ---------- data ----------
  const PEOPLE = window.PEOPLE.slice().sort((a, b) => a.id.localeCompare(b.id));
  const BY_ID = Object.fromEntries(PEOPLE.map(p => [p.id, p]));
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  PEOPLE.forEach(p => {
    p._search = [p.name, ...(p.aka || [])].map(norm);
    p._words = p._search.join(" ").split(/[\s\-–.]+/).filter(Boolean);
  });
  // "Best-known" = top half by number of Wikipedia language editions (fame), used by endless mode.
  const FAME_CUT = (() => { const f = PEOPLE.map(p => p.fame || 0).sort((a, b) => b - a); return f[Math.floor(f.length / 2)] || 0; })();
  const isKnown = p => (p.fame || 0) >= FAME_CUT;

  // Endless-mode filter chips: only fields big enough to play several rounds in.
  const MIN_FIELD = 5;
  const FIELDS = [...new Set(PEOPLE.map(p => p.field))]
    .filter(f => PEOPLE.filter(p => p.field === f).length >= MIN_FIELD)
    .sort((a, b) => a.localeCompare(b, "lt"));

  // ---------- helpers ----------
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("litdle:" + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("litdle:" + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const plural = (n, one, few, many) => {
    const t = n % 10, h = n % 100;
    if (t === 1 && h !== 11) return one;
    if (t >= 2 && (h < 11 || h > 19)) return few;
    return many;
  };
  const guessesWord = n => plural(n, "spėjimas", "spėjimai", "spėjimų");
  const guessesWordAcc = n => plural(n, "spėjimą", "spėjimus", "spėjimų");
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function vilniusParts(d = new Date()) {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(d).map(p => [p.type, p.value]));
    return { date: `${o.year}-${o.month}-${o.day}`, h: +o.hour, m: +o.minute, s: +o.second };
  }
  const utc = iso => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const dayNumber = iso => Math.round((utc(iso) - utc(EPOCH)) / 864e5);

  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // Unbiased random integer in [0, n) from the browser's cryptographic RNG.
  function randInt(n) {
    const c = globalThis.crypto;
    if (!c?.getRandomValues) return Math.floor(Math.random() * n);
    const max = Math.floor(0x100000000 / n) * n, buf = new Uint32Array(1);
    do c.getRandomValues(buf); while (buf[0] >= max);
    return buf[0] % n;
  }
  function shuffle(arr, rnd = null) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rnd ? Math.floor(rnd() * (i + 1)) : randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // Fixed shuffled order; day N takes the Nth person, so nobody repeats until everyone has had a turn.
  const ORDER = shuffle(PEOPLE.map(p => p.id), mulberry32(SHUFFLE_SEED));
  // Daily answers come from js/schedule.js (fixed in advance, so adding people never changes past days).
  // Days beyond the schedule fall back to the seeded shuffle.
  const SCHED = (window.SCHEDULE && window.SCHEDULE.epoch === EPOCH ? window.SCHEDULE.ids : []);
  const targetForDay = n => BY_ID[SCHED[n]] || BY_ID[ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length]];

  function age(p) {
    if (p.died) return null;
    const t = vilniusParts().date;
    let a = +t.slice(0, 4) - p.born;
    if (p.bornDate && t.slice(5) < p.bornDate.slice(5)) a--;
    return a;
  }

  // ---------- comparison ----------
  function compare(g, t) {
    const gr = new Set(g.roles), tr = new Set(t.roles);
    const shared = [...gr].filter(r => tr.has(r)).length;
    const roles = shared === gr.size && shared === tr.size ? "ok" : shared ? "part" : "no";
    const diff = t.born - g.born;
    const born = diff === 0 ? "ok" : Math.abs(diff) <= CLOSE_YEARS ? "part" : "no";
    let place = "no";
    if (g.place === t.place && g.country === t.country) place = "ok";
    else if (g.region && g.region === t.region) place = "part";
    else if (!g.region && !t.region && g.country && g.country === t.country) place = "part";
    return {
      gender: g.gender === t.gender ? "ok" : "no",
      field: g.field === t.field ? "ok" : "no",
      roles, born, dir: diff > 0 ? "up" : diff < 0 ? "down" : null, place,
      status: !g.died === !t.died ? "ok" : "no",
      win: g.id === t.id,
    };
  }

  // ---------- state ----------
  // A round: { target, guesses: [ids], won, gaveUp, hint: null | "clue" | "initials" }.
  // Everything shown on screen is derived from the round, so a new round can never inherit old hints.
  let mode = "daily";
  let today = vilniusParts().date;
  let state;

  function loadState() {
    today = vilniusParts().date;
    if (mode === "daily") {
      const n = dayNumber(today);
      const target = targetForDay(n);
      const saved = store.get("daily", null);
      state = saved && saved.day === today && saved.target === target.id
        ? { ...saved, target }
        : { day: today, target, guesses: [], won: false, hint: null };
      state.number = n + 1;
    } else {
      const saved = store.get("endless", null);
      if (saved && BY_ID[saved.target]) state = { ...saved, target: BY_ID[saved.target] };
      else { state = newEndless(); saveState(); } // save now, so a reload keeps the same person
    }
    state.hint ??= null;
  }
  function saveState() {
    store.set(mode, { ...state, target: state.target.id });
  }

  // Endless mode deals from a shuffled deck: every person (in the chosen field) comes up once
  // before anyone repeats, today's daily answer is never dealt, and a new deck never starts
  // with the person you just played.
  function endlessFilter() { const f = store.get("endlessFilter", "all"); return FIELDS.includes(f) ? f : "all"; }
  function endlessLevel() { return store.get("endlessLevel", "known") === "all" ? "all" : "known"; }
  const inEndlessPool = (p, filter = endlessFilter(), level = endlessLevel()) =>
    (filter === "all" || p.field === filter) && (level === "all" || isKnown(p));
  function drawEndless(prevId) {
    const filter = endlessFilter(), level = endlessLevel(), key = filter + "|" + level;
    const dailyId = targetForDay(dayNumber(today)).id;
    let pool = PEOPLE.filter(p => inEndlessPool(p) && p.id !== dailyId).map(p => p.id);
    if (!pool.length) pool = PEOPLE.filter(p => inEndlessPool(p)).map(p => p.id);
    if (!pool.length) pool = PEOPLE.map(p => p.id);
    let deck = store.get("endlessDeck", null);
    const valid = deck && deck.filter === key && Array.isArray(deck.ids);
    let ids = valid ? deck.ids.filter(id => pool.includes(id) && id !== prevId) : [];
    if (!ids.length) {
      ids = shuffle(pool);
      if (ids.length > 1 && ids[0] === prevId) ids.push(ids.shift());
    }
    const next = ids.shift();
    store.set("endlessDeck", { filter: key, ids });
    return BY_ID[next];
  }
  function newEndless(prevId) {
    return { target: drawEndless(prevId), guesses: [], won: false, gaveUp: false, hint: null };
  }
  function startNewEndless() {
    const prev = state && mode === "endless" ? state.target.id : null;
    state = newEndless(prev);
    saveState();
    render();
  }

  // ---------- stats ----------
  const blankStats = () => ({ played: 0, won: 0, streak: 0, maxStreak: 0, lastWin: null, dist: {} });
  function recordDailyWin() {
    const st = store.get("stats", blankStats());
    st.played++; st.won++;
    st.streak = st.lastWin != null && dayNumber(st.lastWin) === dayNumber(today) - 1 ? st.streak + 1 : 1;
    st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.lastWin = today;
    const k = Math.min(state.guesses.length, 10);
    st.dist[k] = (st.dist[k] || 0) + 1;
    store.set("stats", st);
  }
  function recordEndless(won) {
    const st = store.get("statsEndless", { played: 0, won: 0, guesses: 0, best: null });
    st.played++;
    if (won) {
      st.won++; st.guesses += state.guesses.length;
      st.best = st.best == null ? state.guesses.length : Math.min(st.best, state.guesses.length);
    }
    store.set("statsEndless", st);
  }
  function renderStats() {
    const st = store.get("stats", blankStats());
    const streak = st.lastWin && dayNumber(today) - dayNumber(st.lastWin) <= 1 ? st.streak : 0;
    const total = Object.entries(st.dist).reduce((s, [k, v]) => s + k * v, 0);
    const tiles = list => list.map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`).join("");
    $("#stats").innerHTML = tiles([
      [st.won, "Atspėta"], [st.won ? (total / st.won).toFixed(1) : "–", "Vid. spėjimų"], [streak, "Serija"], [st.maxStreak, "Geriausia serija"],
    ]);
    const max = Math.max(1, ...Object.values(st.dist));
    const todayK = mode === "daily" && state.won ? Math.min(state.guesses.length, 10) : null;
    $("#dist").innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map(k => {
      const v = st.dist[k] || 0;
      return `<div class="bar${k === todayK ? " today" : ""}"><span>${k === 10 ? "10+" : k}</span><i style="width:${Math.max(8, v / max * 100)}%">${v}</i></div>`;
    }).join("");
    const se = store.get("statsEndless", { played: 0, won: 0, guesses: 0, best: null });
    $("#stats-endless").innerHTML = tiles([
      [se.played, "Sužaista"], [se.won, "Atspėta"], [se.won ? (se.guesses / se.won).toFixed(1) : "–", "Vid. spėjimų"], [se.best ?? "–", "Geriausias"],
    ]);
  }

  // ---------- rendering ----------
  function avatar(p, cls = "avatar") {
    const initials = p.name.split(/[\s-]+/).filter(w => /^\p{Lu}/u.test(w)).slice(0, 2).map(w => w[0]).join("");
    const box = el("div", cls, esc(initials));
    if (p.img) {
      const img = new Image();
      img.alt = ""; img.decoding = "async"; img.src = p.img;
      img.onload = () => { box.textContent = ""; box.appendChild(img); };
    }
    return box;
  }

  // At most 3 roles fit in a card; the rest go behind "+N" (all are listed in the tooltip).
  function rolesHtml(g, f) {
    const labels = g.roles.map(k => (ROLES[k] || [k, k])[f]);
    const more = labels.length > 3 ? ` <span class="more">+${labels.length - 3}</span>` : "";
    return `<span class="roles${labels.length > 2 ? " many" : ""}" title="${esc(labels.join(", "))}">${esc(labels.slice(0, 3).join(", "))}${more}</span>`;
  }
  const placeSub = p => p.region ? `${p.region} apskr.` : (COUNTRY_SHORT[p.country] || p.country || "");

  function row(g, animate) {
    const c = compare(g, state.target);
    const f = g.gender === "f" ? 1 : 0;
    const r = el("div", "row");
    const person = el("div", "cell person" + (c.win ? " win-cell" : ""));
    person.title = g.name;
    person.appendChild(avatar(g));
    person.appendChild(el("div", "pname", esc(g.name)));
    const a = age(g);
    const lbl = t => `<span class="lbl">${t}</span>`;
    const cells = [
      person,
      [c.gender, lbl("Lytis") + (f ? "Moteris" : "Vyras")],
      [c.field, lbl("Sritis") + esc(g.field)],
      [c.roles, lbl("Veikla") + rolesHtml(g, f)],
      [c.born, lbl("Gimė") + `<b>${g.born}</b>${c.dir ? `<span class="arrow" aria-label="${c.dir === "up" ? "vėliau" : "anksčiau"}">${c.dir === "up" ? "↑" : "↓"}</span>` : ""}<small>${a != null ? a + " m." : "✝ " + g.died}</small>`],
      [c.place, lbl("Gimtinė") + `${esc(g.place)}<small>${esc(placeSub(g))}</small>`],
      [c.status, lbl("Statusas") + (g.died ? (f ? "Mirusi" : "Miręs") : (f ? "Gyva" : "Gyvas"))],
    ];
    cells.forEach((x, i) => {
      const cell = x instanceof Element ? x : el("div", "cell " + x[0], x[1]);
      if (animate) { cell.classList.add("reveal"); cell.style.animationDelay = `${i * 0.12}s`; }
      r.appendChild(cell);
    });
    return r;
  }

  function maskName(name) {
    return name.split(" ").map(w => w.split("-").map(part =>
      [...part].map((ch, i) => (i === 0 ? ch : /\p{L}/u.test(ch) ? "_" : ch)).join("")
    ).join("-")).join(" ");
  }

  function renderHints() {
    const n = state.guesses.length, done = state.won || state.gaveUp;
    document.querySelectorAll(".hint").forEach(btn => {
      const at = HINT_AT[btn.dataset.hint], left = at - n;
      btn.disabled = left > 0 && !done;
      btn.classList.toggle("open", state.hint === btn.dataset.hint);
      btn.querySelector(".hint-sub").textContent = btn.disabled ? `dar ${left} ${guessesWord(left)}` : state.hint === btn.dataset.hint ? "Slėpti" : "Rodyti";
      btn.querySelector(".hint-bar i").style.width = `${Math.min(100, n / at * 100)}%`;
    });
    const box = $("#hint-text"), t = state.target;
    box.hidden = !state.hint;
    if (state.hint === "clue") box.textContent = t.clue;
    else if (state.hint === "initials") box.innerHTML = `<code>${esc(maskName(t.name))}</code>`;
    else if (state.hint === "photo") {
      box.textContent = "";
      if (t.img) {
        // the photo sharpens a little with every guess after it unlocks
        const blur = Math.max(4, 16 - (n - HINT_AT.photo) * 2);
        const fig = el("div", "blur-photo");
        const img = new Image(); img.alt = "Užuomina: sulieta nuotrauka"; img.src = t.img; img.style.filter = `blur(${blur}px) grayscale(.3)`;
        fig.appendChild(img);
        box.appendChild(fig);
        box.appendChild(el("small", null, "Su kiekvienu spėjimu nuotrauka ryškėja."));
      } else {
        box.textContent = `Nuotraukos neturime, bet štai dar viena užuomina: gimė ${t.place}${t.region ? ` (${t.region} apskr.)` : ""}.`;
      }
    }
    else box.textContent = "";
  }

  function renderChips() {
    const chips = $("#chips");
    chips.hidden = mode !== "endless";
    if (chips.hidden) return;
    const f = endlessFilter(), lv = endlessLevel();
    const count = field => PEOPLE.filter(p => inEndlessPool(p, field, lv)).length;
    const levels = [["known", "Žinomiausi"], ["all", "Visi, ir sunkesni"]];
    chips.innerHTML =
      `<div class="seg" role="group" aria-label="Sunkumas">${levels.map(([k, l]) =>
        `<button class="seg-btn${k === lv ? " on" : ""}" data-level="${k}" aria-pressed="${k === lv}">${l}</button>`).join("")}</div>` +
      `<div class="chip-row">${["all", ...FIELDS].map(x =>
        `<button class="chip${x === f ? " on" : ""}" data-f="${esc(x)}" aria-pressed="${x === f}">${x === "all" ? "Visos sritys" : esc(x)}<small>${count(x)}</small></button>`
      ).join("")}</div>`;
  }

  function render({ animateLast = false } = {}) {
    const rows = $("#rows");
    rows.innerHTML = "";
    const gs = state.guesses.map(id => BY_ID[id]).filter(Boolean);
    gs.slice().reverse().forEach((g, i) => rows.appendChild(row(g, animateLast && i === 0)));
    $("#board").hidden = !gs.length;
    $("#legend").hidden = !gs.length;

    const n = gs.length, done = state.won || state.gaveUp;
    const count = n ? ` · <b>${n}</b> ${guessesWord(n)}` : "";
    if (mode === "daily") {
      $("#status-title").textContent = state.won ? "Šiandienos lietuvis atspėtas!" : "Kas šiandien slepiasi?";
      $("#status-meta").innerHTML = `Litdle <b>#${state.number}</b>${count}`;
      const y = targetForDay(dayNumber(today) - 1);
      $("#yesterday").innerHTML = state.number > 1 ? `Vakar buvo: <b>${esc(y.name)}</b>` : "";
    } else {
      const f = endlessFilter();
      $("#status-title").textContent = state.won ? "Atspėta! Nori dar?" : state.gaveUp ? "Kitą kartą pavyks!" : "Atsitiktinis lietuvis";
      $("#status-meta").innerHTML = `${endlessLevel() === "known" ? "Žinomiausi" : "Visi"} · ${f === "all" ? "visos sritys" : esc(f)}${count}` +
        (!done && n ? ` · <button class="linkish" id="give-up">Pasiduoti</button>` : "") +
        (!done && !n ? ` · <button class="linkish" id="skip">Kitas</button>` : "");
      $("#yesterday").textContent = "";
    }
    renderChips();
    $("#guess-form").hidden = done;
    renderHints();
    clearTimeout(render.winTimer);
    if (done) render.winTimer = setTimeout(renderWin, animateLast ? 7 * 120 + 450 : 0);
    else { $("#win").hidden = true; clearInterval(countdownTimer); }
  }

  let countdownTimer = null;
  function renderWin() {
    const t = state.target, n = state.guesses.length, w = $("#win");
    const title = state.won
      ? (n === 1 ? "Iš pirmo karto! Neįtikėtina!" : `Atspėjai per ${n} ${guessesWordAcc(n)}!`)
      : "Teisingas atsakymas";
    const sub = [t.field, `${t.born}${t.died ? "–" + t.died : ""}`, t.place].filter(Boolean).join(" · ");
    const wiki = `https://lt.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(t.name)}`;
    const cr = t.credit;
    w.className = "win" + (state.won ? "" : " lost");
    w.innerHTML = `
      <div class="sash" aria-hidden="true"></div>
      <h2>${title}</h2>
      <div class="who"></div>
      <p class="clue">„${esc(t.clue)}“</p>
      <div class="actions">
        ${mode === "daily" ? `<button class="btn" id="share">Dalintis rezultatu</button>` : `<button class="btn" id="next">Kitas lietuvis</button>`}
        ${mode === "daily" ? `<button class="btn ghost" id="to-endless">Žaisti begalinį</button>` : ""}
        <a class="btn ghost" href="${wiki}" target="_blank" rel="noopener">Vikipedija</a>
      </div>
      ${cr ? `<p class="photo-credit">Nuotr.: <a href="${esc(cr.page)}" target="_blank" rel="noopener">${esc(cr.author)}</a>, ${esc(cr.license)}</p>` : ""}
      ${mode === "daily" ? `<div class="countdown">Kitas dienos lietuvis po<b id="cd">--:--:--</b></div>` : ""}`;
    const who = w.querySelector(".who");
    who.appendChild(avatar(t));
    who.appendChild(el("div", null, `<b>${esc(t.name)}</b><span>${esc(sub)}</span>`));
    w.hidden = false;
    $("#share")?.addEventListener("click", doShare);
    $("#next")?.addEventListener("click", () => { startNewEndless(); $("#guess-input").focus(); });
    $("#to-endless")?.addEventListener("click", () => setMode("endless"));
    clearInterval(countdownTimer);
    if (mode === "daily") { tick(); countdownTimer = setInterval(tick, 1000); }
  }
  function tick() {
    const p = vilniusParts();
    if (p.date !== today) { clearInterval(countdownTimer); loadState(); render(); return; }
    const left = 86400 - (p.h * 3600 + p.m * 60 + p.s);
    const cd = $("#cd");
    if (cd) cd.textContent = [left / 3600, left % 3600 / 60, left % 60].map(v => String(Math.floor(v)).padStart(2, "0")).join(":");
  }

  function shareText() {
    const sq = { ok: "🟩", part: "🟧", no: "🟥" };
    const lines = state.guesses.map(id => {
      const c = compare(BY_ID[id], state.target);
      const born = c.born === "ok" ? "🟩" : c.dir === "up" ? "⬆️" : "⬇️";
      return [sq[c.gender], sq[c.field], sq[c.roles], born, sq[c.place], sq[c.status]].join("");
    });
    const shown = lines.length > 8 ? [...lines.slice(0, 7), `… +${lines.length - 8}`, lines[lines.length - 1]] : lines;
    const n = state.guesses.length;
    const hints = Object.keys(HINT_AT).filter(h => n >= HINT_AT[h]).length;
    return `Litdle #${state.number} 🇱🇹\nAtspėjau per ${n} ${guessesWordAcc(n)}${hints ? "" : " be užuominų"}\n\n${shown.join("\n")}\n\n${location.origin}${location.pathname}`;
  }
  async function doShare() {
    const text = shareText();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; }
      catch (e) { if (e && e.name === "AbortError") return; /* share sheet unavailable: copy instead */ }
    }
    try { await navigator.clipboard.writeText(text); toast("Nukopijuota! Įklijuok draugams."); }
    catch { toast("Nepavyko nukopijuoti."); }
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function confetti() {
    if (reducedMotion()) return;
    const box = $("#confetti"), colors = ["#fdb913", "#2c9f5d", "#c1272d", "#f3f1e7"];
    for (let i = 0; i < 90; i++) {
      const c = el("i");
      c.style.left = `${Math.random() * 100}vw`;
      c.style.background = colors[i % colors.length];
      c.style.setProperty("--dx", `${(Math.random() - .5) * 220}px`);
      c.style.setProperty("--rot", `${Math.random() * 900 - 450}deg`);
      c.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
      c.style.animationDelay = `${Math.random() * .4}s`;
      box.appendChild(c);
    }
    setTimeout(() => { box.innerHTML = ""; }, 4200);
  }

  // ---------- guessing ----------
  function submitGuess(p) {
    if (!p || state.won || state.gaveUp) return;
    if (state.guesses.includes(p.id)) { toast("Šį asmenį jau spėjai."); return; }
    state.guesses.push(p.id);
    if (p.id === state.target.id) {
      state.won = true;
      if (mode === "daily") recordDailyWin(); else recordEndless(true);
      setTimeout(confetti, 7 * 120 + 300);
    }
    saveState();
    input.value = ""; closeSuggest();
    render({ animateLast: true });
  }

  // ---------- autocomplete ----------
  const input = $("#guess-input"), list = $("#suggestions");
  let matches = [], active = 0;

  function search(q) {
    const nq = norm(q.trim());
    if (!nq) return [];
    const words = nq.split(/\s+/);
    const guessed = new Set(state.guesses);
    return PEOPLE
      .filter(p => !guessed.has(p.id))
      .map(p => {
        const starts = p._search.some(s => s.startsWith(nq));
        const ok = starts || words.every(w => p._words.some(pw => pw.startsWith(w))) || p._search.some(s => s.includes(nq));
        return ok ? { p, score: starts ? 0 : 1 } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score || a.p.name.localeCompare(b.p.name, "lt"))
      .slice(0, 8)
      .map(x => x.p);
  }
  // Bold the typed part of the name (accent-insensitive).
  function highlightName(name, q) {
    const nq = norm(q.trim());
    const i = nq ? norm(name).indexOf(nq) : -1;
    if (i < 0) return esc(name);
    return esc(name.slice(0, i)) + "<mark>" + esc(name.slice(i, i + nq.length)) + "</mark>" + esc(name.slice(i + nq.length));
  }
  function openSuggest() {
    matches = search(input.value); active = 0;
    list.innerHTML = "";
    if (!input.value.trim()) return closeSuggest();
    if (!matches.length) list.appendChild(el("li", "empty", "Tokio asmens sąraše nėra"));
    matches.forEach((p, i) => {
      const li = el("li");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active);
      li.appendChild(avatar(p));
      li.appendChild(el("div", null, `<div class="s-name">${highlightName(p.name, input.value)}</div><div class="s-sub">${esc(p.field)}</div>`));
      li.onmousedown = e => { e.preventDefault(); submitGuess(p); };
      list.appendChild(li);
    });
    list.hidden = false; input.setAttribute("aria-expanded", "true");
  }
  function closeSuggest() { list.hidden = true; input.setAttribute("aria-expanded", "false"); matches = []; }
  function highlight(i) {
    active = (i + matches.length) % matches.length;
    [...list.children].forEach((li, j) => li.setAttribute("aria-selected", j === active));
    list.children[active]?.scrollIntoView({ block: "nearest" });
  }
  input.addEventListener("input", openSuggest);
  input.addEventListener("focus", () => input.value && openSuggest());
  input.addEventListener("blur", () => setTimeout(closeSuggest, 100));
  input.addEventListener("keydown", e => {
    if (list.hidden || !matches.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); highlight(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); highlight(active - 1); }
    else if (e.key === "Escape") closeSuggest();
  });
  $("#guess-form").addEventListener("submit", e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    const m = matches.length ? matches : search(input.value);
    if (m.length) submitGuess(m[Math.min(active, m.length - 1)]);
    else toast("Tokio asmens sąraše nėra.");
  });

  // ---------- modes, hints, dialogs ----------
  function setMode(m) {
    mode = m;
    document.querySelectorAll(".mode").forEach(b => {
      const on = b.dataset.mode === m; b.classList.toggle("active", on); b.setAttribute("aria-selected", on);
    });
    clearInterval(countdownTimer);
    loadState(); render();
  }
  document.querySelectorAll(".mode").forEach(b => b.onclick = () => setMode(b.dataset.mode));
  document.querySelectorAll(".hint").forEach(b => b.onclick = () => {
    state.hint = state.hint === b.dataset.hint ? null : b.dataset.hint;
    saveState(); renderHints();
  });
  $("#status").addEventListener("click", e => {
    const seg = e.target.closest(".seg-btn");
    if (seg) {
      if (seg.dataset.level === endlessLevel()) return;
      if (state.guesses.length && !state.won && !state.gaveUp) recordEndless(false);
      store.set("endlessLevel", seg.dataset.level);
      startNewEndless();
      toast(seg.dataset.level === "known" ? "Tik žinomiausi lietuviai" : "Visi lietuviai, ir mažiau žinomi");
      return;
    }
    const chip = e.target.closest(".chip");
    if (chip) {
      if (chip.dataset.f === endlessFilter()) return;
      if (state.guesses.length && !state.won && !state.gaveUp) recordEndless(false);
      store.set("endlessFilter", chip.dataset.f);
      startNewEndless();
      toast(chip.dataset.f === "all" ? "Naujas lietuvis iš visų sričių" : `Naujas lietuvis: ${chip.dataset.f}`);
    } else if (e.target.id === "give-up") {
      state.gaveUp = true; recordEndless(false); saveState(); render();
    } else if (e.target.id === "skip") {
      startNewEndless();
    }
  });
  $("#btn-help").onclick = () => $("#dlg-help").showModal();
  $("#btn-stats").onclick = () => { renderStats(); $("#dlg-stats").showModal(); };
  $("#btn-credits").onclick = () => {
    const ul = $("#credits");
    if (!ul.children.length) {
      PEOPLE.filter(p => p.credit).sort((a, b) => a.name.localeCompare(b.name, "lt")).forEach(p => {
        const li = el("li");
        li.appendChild(avatar(p));
        li.appendChild(el("div", null, `<b>${esc(p.name)}</b><br><a href="${esc(p.credit.page)}" target="_blank" rel="noopener">${esc(p.credit.author)}</a> · ${esc(p.credit.license)}`));
        ul.appendChild(li);
      });
    }
    $("#dlg-credits").showModal();
  };
  document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
  $("#count").textContent = `${PEOPLE.length} ${plural(PEOPLE.length, "asmenybė", "asmenybės", "asmenybių")} duomenų bazėje`;

  // ---------- start ----------
  loadState();
  render();
  if (!store.get("seenHelp", false)) { store.set("seenHelp", true); $("#dlg-help").showModal(); }
})();
