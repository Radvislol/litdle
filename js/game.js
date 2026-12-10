/* Litdle – guess the daily Lithuanian. No build step, no dependencies. */
(() => {
  "use strict";

  // ---------- config ----------
  const EPOCH = "2026-12-10";       // puzzle #1
  const SHUFFLE_SEED = 20261548;    // changing this reshuffles every future day
  const HINT_CLUE_AT = 4;           // guesses before the clue unlocks
  const HINT_INITIALS_AT = 8;       // guesses before the initials unlock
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
    shooter: ["Šaulys", "Šaulė"],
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

  // ---------- helpers ----------
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("litdle:" + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("litdle:" + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const plural = (n, one, few, many) => {
    const t = n % 10, h = n % 100;
    if (t === 1 && h !== 11) return one;
    if (t >= 2 && (h < 11 || h > 19)) return few;
    return many;
  };
  const guessesWord = n => plural(n, "spėjimas", "spėjimai", "spėjimų");
  const guessesWordAcc = n => plural(n, "spėjimą", "spėjimus", "spėjimų");

  function vilniusParts(d = new Date()) {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(d).map(p => [p.type, p.value]));
    return { date: `${o.year}-${o.month}-${o.day}`, h: +o.hour, m: +o.minute, s: +o.second };
  }
  const dayNumber = iso => Math.round((Date.UTC(...iso.split("-").map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...EPOCH.split("-").map((v, i) => i === 1 ? v - 1 : +v))) / 864e5);

  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // Fixed shuffled order; day N takes the Nth person, so nobody repeats until everyone has had a turn.
  const ORDER = (() => {
    const ids = PEOPLE.map(p => p.id), rnd = mulberry32(SHUFFLE_SEED);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids;
  })();
  const targetForDay = n => BY_ID[ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length]];

  function age(p) {
    if (p.died) return null;
    const today = vilniusParts().date;
    let a = +today.slice(0, 4) - p.born;
    if (p.bornDate && today.slice(5) < p.bornDate.slice(5)) a--;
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
  let mode = "daily";
  let today = vilniusParts().date;
  let state;          // { target, guesses: [ids], won, gaveUp }
  let lastRendered = 0;

  function loadState() {
    if (mode === "daily") {
      today = vilniusParts().date;
      const n = dayNumber(today);
      const saved = store.get("daily", null);
      const target = targetForDay(n);
      state = saved && saved.day === today && saved.target === target.id
        ? { ...saved, target }
        : { day: today, target, guesses: [], won: false };
      state.number = n + 1;
    } else {
      const saved = store.get("endless", null);
      state = saved && BY_ID[saved.target] ? { ...saved, target: BY_ID[saved.target] } : newEndless();
    }
  }
  function newEndless(prev) {
    const pool = PEOPLE.filter(p => !prev || p.id !== prev);
    return { target: pool[Math.floor(Math.random() * pool.length)], guesses: [], won: false };
  }
  function saveState() {
    store.set(mode, { ...state, target: state.target.id });
  }

  // ---------- stats ----------
  function recordDailyResult() {
    const st = store.get("stats", { played: 0, won: 0, streak: 0, maxStreak: 0, lastWin: null, dist: {} });
    st.played++; st.won++;
    const yesterday = dayNumber(today) - 1;
    st.streak = st.lastWin != null && dayNumber(st.lastWin) === yesterday ? st.streak + 1 : 1;
    st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.lastWin = today;
    const k = Math.min(state.guesses.length, 10);
    st.dist[k] = (st.dist[k] || 0) + 1;
    store.set("stats", st);
  }
  function renderStats() {
    const st = store.get("stats", { played: 0, won: 0, streak: 0, maxStreak: 0, lastWin: null, dist: {} });
    const alive = st.lastWin && dayNumber(today) - dayNumber(st.lastWin) <= 1 ? st.streak : 0;
    const total = Object.entries(st.dist).reduce((s, [k, v]) => s + k * v, 0);
    const avg = st.won ? (total / st.won).toFixed(1) : "–";
    $("#stats").innerHTML = [
      [st.won, "Atspėta"], [avg, "Vid. spėjimų"], [alive, "Serija"], [st.maxStreak, "Ilgiausia serija"],
    ].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
    const max = Math.max(1, ...Object.values(st.dist));
    const todayK = mode === "daily" && state.won ? Math.min(state.guesses.length, 10) : null;
    $("#dist").innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map(k => {
      const v = st.dist[k] || 0;
      return `<div class="bar${k === todayK ? " today" : ""}"><span>${k === 10 ? "10+" : k}</span><i style="width:${Math.max(8, v / max * 100)}%">${v}</i></div>`;
    }).join("");
  }

  // ---------- rendering ----------
  function avatar(p, cls = "avatar") {
    const initials = p.name.split(/[\s-]+/).filter(w => /^\p{Lu}/u.test(w)).slice(0, 2).map(w => w[0]).join("");
    const box = el("div", cls, esc(initials));
    if (p.img) {
      const img = new Image();
      img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; img.src = p.img;
      img.onload = () => { box.textContent = ""; box.appendChild(img); };
    }
    return box;
  }

  // At most 3 roles fit in a card; the rest go behind "+N" (all are listed in the tooltip).
  function rolesHtml(g, f) {
    const labels = g.roles.map(k => (ROLES[k] || [k, k])[f]);
    const shown = labels.slice(0, 3).join(", ");
    const more = labels.length > 3 ? ` <span class="more">+${labels.length - 3}</span>` : "";
    return `<span class="roles${labels.length > 2 ? " many" : ""}" title="${esc(labels.join(", "))}">${esc(shown)}${more}</span>`;
  }

  function placeSub(p) {
    if (p.region) return `${p.region} apskr.`;
    return COUNTRY_SHORT[p.country] || p.country || "";
  }

  function row(g, animate) {
    const c = compare(g, state.target);
    const f = g.gender === "f" ? 1 : 0;
    const r = el("div", "row");
    const person = el("div", "cell person");
    person.title = g.name;
    person.appendChild(avatar(g));
    person.appendChild(el("div", "pname", esc(g.name)));
    const a = age(g);
    const cells = [
      person,
      [c.gender, g.gender === "f" ? "Moteris" : "Vyras"],
      [c.field, esc(g.field)],
      [c.roles, rolesHtml(g, f)],
      [c.born, `${g.born}${c.dir ? `<span class="arrow">${c.dir === "up" ? "↑" : "↓"}</span>` : ""}<small>${a != null ? a + " m." : "✝ " + g.died}</small>`],
      [c.place, `${esc(g.place)}<small>${esc(placeSub(g))}</small>`],
      [c.status, g.died ? (f ? "Mirusi" : "Miręs") : (f ? "Gyva" : "Gyvas")],
    ];
    cells.forEach((x, i) => {
      const cell = x instanceof Element ? x : el("div", "cell " + x[0], x[1]);
      if (animate) { cell.classList.add("reveal"); cell.style.animationDelay = `${i * 0.13}s`; }
      r.appendChild(cell);
    });
    return r;
  }

  function maskName(name) {
    return name.split(" ").map(w => w.split("-").map(part =>
      [...part].map((ch, i) => (i === 0 ? ch : /\p{L}/u.test(ch) ? "_" : ch)).join(" ")
    ).join(" - ")).join("   ");
  }

  function renderHints() {
    const n = state.guesses.length, done = state.won || state.gaveUp;
    const set = (btn, at, label) => {
      const left = at - n;
      btn.disabled = left > 0 && !done;
      btn.querySelector(".hint-sub").textContent = btn.disabled ? `po ${left} ${guessesWordAcc(left)}` : label;
    };
    set($("#hint-clue"), HINT_CLUE_AT, "Spausk, kad pamatytum");
    set($("#hint-initials"), HINT_INITIALS_AT, "Spausk, kad pamatytum");
  }
  function showHint(which) {
    const t = state.target, box = $("#hint-text");
    const text = which === "clue" ? esc(t.clue) : `<code style="font-size:1.1rem;letter-spacing:.04em">${esc(maskName(t.name))}</code>`;
    const open = box.dataset.which === which && !box.hidden;
    box.hidden = open; box.dataset.which = open ? "" : which; box.innerHTML = text;
    $("#hint-clue").classList.toggle("open", !open && which === "clue");
    $("#hint-initials").classList.toggle("open", !open && which === "initials");
  }

  function render({ animateLast = false } = {}) {
    const rows = $("#rows");
    rows.innerHTML = "";
    const gs = state.guesses.map(id => BY_ID[id]).filter(Boolean);
    gs.slice().reverse().forEach((g, i) => rows.appendChild(row(g, animateLast && i === 0)));
    $("#board").hidden = gs.length === 0;
    $("#legend").hidden = gs.length === 0;

    const n = gs.length;
    if (mode === "daily") {
      $("#intro-text").textContent = state.won ? "Šiandienos lietuvis atspėtas!" : "Kas šiandien slepiasi? Įvesk bet kurio žinomo lietuvio vardą.";
      $("#intro-meta").textContent = `Litdle #${state.number}` + (n ? ` · ${n} ${guessesWord(n)}` : "");
      const y = targetForDay(dayNumber(today) - 1);
      $("#yesterday").innerHTML = state.number > 1 ? `Vakar buvo: <b>${esc(y.name)}</b>` : "";
    } else {
      $("#intro-text").textContent = state.won ? "Atspėta! Nori dar?" : state.gaveUp ? "Pasidavei. Kitą kartą pavyks!" : "Begalinis režimas: atsitiktinis lietuvis, žaisk kiek nori.";
      $("#intro-meta").innerHTML = (n ? `${n} ${guessesWord(n)}` : "") +
        (!state.won && !state.gaveUp && n ? ` · <a href="#" id="give-up">Pasiduoti</a>` : "");
      $("#yesterday").textContent = "";
      const gu = $("#give-up");
      if (gu) gu.onclick = e => { e.preventDefault(); state.gaveUp = true; saveState(); render(); };
    }

    const done = state.won || state.gaveUp;
    $("#guess-input").disabled = done;
    $(".submit").disabled = done;
    $("#guess-form").hidden = done;
    renderHints();
    if (done) setTimeout(renderWin, animateLast ? 7 * 130 + 450 : 0);
    else $("#win").hidden = true;
    lastRendered = n;
  }

  let countdownTimer = null;
  function renderWin() {
    const t = state.target, n = state.guesses.length, w = $("#win");
    const title = state.won
      ? (n === 1 ? "Iš pirmo karto! 🤯" : `Atspėjai per ${n} ${guessesWordAcc(n)}!`)
      : "Teisingas atsakymas buvo";
    const sub = [t.field, t.place].filter(Boolean).join(" · ");
    const wiki = `https://lt.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(t.name)}`;
    w.innerHTML = `
      <h2>${title}</h2>
      <div class="who"></div>
      <p class="clue">„${esc(t.clue)}“</p>
      <div class="actions">
        ${mode === "daily" && state.won ? `<button class="btn" id="share">Dalintis rezultatu</button>` : ""}
        ${mode === "endless" ? `<button class="btn" id="next">Kitas lietuvis</button>` : `<button class="btn ghost" id="to-endless">Žaisti begalinį režimą</button>`}
        <a class="btn ghost" href="${wiki}" target="_blank" rel="noopener">Plačiau Vikipedijoje</a>
      </div>
      ${mode === "daily" ? `<div class="countdown">Kitas lietuvis po<b id="cd">--:--:--</b></div>` : ""}`;
    const who = w.querySelector(".who");
    who.appendChild(avatar(t));
    who.appendChild(el("div", null, `<b>${esc(t.name)}</b><span>${esc(sub)}</span>`));
    w.hidden = false;
    const share = $("#share"); if (share) share.onclick = doShare;
    const next = $("#next"); if (next) next.onclick = () => { state = newEndless(state.target.id); saveState(); render(); $("#guess-input").focus(); };
    const te = $("#to-endless"); if (te) te.onclick = () => setMode("endless");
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
    return `Litdle #${state.number} 🇱🇹\nAtspėjau per ${n} ${guessesWordAcc(n)}\n\n${shown.join("\n")}\n\n${location.origin}${location.pathname}`;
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

  // ---------- guessing ----------
  function submitGuess(p) {
    if (!p || state.won || state.gaveUp) return;
    if (state.guesses.includes(p.id)) { toast("Šį asmenį jau spėjai."); return; }
    state.guesses.push(p.id);
    if (p.id === state.target.id) {
      state.won = true;
      if (mode === "daily") recordDailyResult();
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
        const full = p._search.some(s => s.startsWith(nq)) ? 0 : 1;
        const ok = full === 0 || words.every(w => p._words.some(pw => pw.startsWith(w))) || p._search.some(s => s.includes(nq));
        return ok ? { p, score: full } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score || a.p.name.localeCompare(b.p.name, "lt"))
      .slice(0, 8)
      .map(x => x.p);
  }
  function openSuggest() {
    matches = search(input.value); active = 0;
    list.innerHTML = "";
    if (!input.value.trim()) return closeSuggest();
    if (!matches.length) {
      list.appendChild(el("li", "empty", "Tokio asmens sąraše nėra"));
    }
    matches.forEach((p, i) => {
      const li = el("li");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active);
      li.appendChild(avatar(p));
      li.appendChild(el("div", null, `<div class="s-name">${esc(p.name)}</div><div class="s-sub">${esc(p.field)}</div>`));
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

  // ---------- modes, dialogs ----------
  function setMode(m) {
    mode = m;
    document.querySelectorAll(".mode").forEach(b => {
      const on = b.dataset.mode === m; b.classList.toggle("active", on); b.setAttribute("aria-selected", on);
    });
    clearInterval(countdownTimer);
    $("#hint-text").hidden = true;
    document.querySelectorAll(".hint").forEach(h => h.classList.remove("open"));
    loadState(); render();
  }
  document.querySelectorAll(".mode").forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $("#hint-clue").onclick = () => showHint("clue");
  $("#hint-initials").onclick = () => showHint("initials");
  $("#btn-help").onclick = () => $("#dlg-help").showModal();
  $("#btn-stats").onclick = () => { renderStats(); $("#dlg-stats").showModal(); };
  document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
  $("#count").textContent = `${PEOPLE.length} ${plural(PEOPLE.length, "asmenybė", "asmenybės", "asmenybių")} duomenų bazėje`;

  // ---------- start ----------
  loadState();
  render();
  if (!store.get("seenHelp", false)) { store.set("seenHelp", true); $("#dlg-help").showModal(); }
})();
