/* Litdle: guess the daily Lithuanian. No build step, no dependencies. */
(() => {
  "use strict";

  // ---------- config ----------
  const EPOCH = "2026-12-10";       // puzzle #1
  const SHUFFLE_SEED = 20261548;    // fallback order for days past the end of js/schedule.js
  const HINT_AT = { clue: 4, initials: 8, photo: 12 }; // classic: guesses before each hint unlocks
  const EXTRA_AT = { field: 5, clue: 8 };               // emoji, works, photo: misses before these show
  const PIXELS = [6, 9, 13, 19, 28, 42];                // photo: columns of pixels after 0, 1, 2… misses
  const QUOTES_SHOWN = 3;                               // quote: how many of the person's quotes a round uses
  const CLOSE_YEARS = 5;            // ages this close turn yellow
  const TZ = "Europe/Vilnius";

  // Modes. "store" and "stats" keep the keys earlier versions used, so nobody loses a streak.
  const MODES = {
    classic: { label: "Klasika", title: "Kas šiandien slepiasi?", how: "Spėk asmenį, o langeliai parodys, kas sutampa su atsakymu.", store: "daily", stats: "stats", share: "Litdle" },
    emoji: { label: "Emoji", title: "Kas slepiasi už šių emoji?", how: "Kiekviena klaida atveria dar vieną emoji.", store: "day:emoji", stats: "stats:emoji", share: "Litdle Emoji", pool: p => p.emoji && p.emoji.length },
    works: { label: "Kūriniai", title: "Kieno šie kūriniai?", how: "Kiekviena klaida atveria dar vieną šio žmogaus kūrinį.", store: "day:works", stats: "stats:works", share: "Litdle Kūriniai", pool: p => p.works && p.works.length },
    photo: { label: "Nuotrauka", title: "Kas šioje nuotraukoje?", how: "Kiekviena klaida padaro nuotrauką ryškesnę.", store: "day:photo", stats: "stats:photo", share: "Litdle Nuotrauka", pool: p => p.img },
    quote: { label: "Citata", title: "Kas tai pasakė?", how: "Kiekviena klaida atveria dar vieną šio žmogaus citatą.", store: "day:quote", stats: "stats:quote", share: "Litdle Citata", pool: p => p.quotes && p.quotes.length >= QUOTES_SHOWN },
    endless: { label: "Begalinis", store: "endless", how: "Klasikinės taisyklės, o raundų kiek tik nori." },
  };
  const DAILY = ["classic", "emoji", "works", "photo", "quote"]; // also the puzzle kinds endless mode can deal

  // role key -> [masculine, feminine] label. \u00AD (soft hyphen) marks where a long word may wrap in a tile.
  const ROLES = {
    president: ["Prezidentas", "Prezidentė"], pm: ["Premjeras", "Premjerė"], minister: ["Ministras", "Ministrė"],
    mp: ["Seimo narys", "Seimo narė"], mep: ["Europarla\u00ADmentaras", "Europarla\u00ADmentarė"], mayor: ["Meras", "Merė"],
    economist: ["Ekonomistas", "Ekonomistė"], diplomat: ["Diplomatas", "Diplomatė"], engineer: ["Inžinierius", "Inžinierė"],
    musicologist: ["Muzikologas", "Muzikologė"], professor: ["Profesorius", "Profesorė"], police: ["Pareigūnas", "Pareigūnė"],
    pilot: ["Lakūnas", "Lakūnė"], chess: ["Šachmati\u00ADninkas", "Šachmati\u00ADninkė"], publicist: ["Publicistas", "Publicistė"],
    lawyer: ["Teisininkas", "Teisininkė"], showman: ["Šoumenas", "Šoumenė"], tvhost: ["TV vedėjas", "TV vedėja"],
    doctor: ["Gydytojas", "Gydytoja"], writer: ["Rašytojas", "Rašytoja"], composer: ["Kompozi\u00ADtorius", "Kompozitorė"],
    partisan: ["Partizanas", "Partizanė"], officer: ["Karininkas", "Karininkė"], teacher: ["Mokytojas", "Mokytoja"],
    bishop: ["Vyskupas", "Vyskupė"], priest: ["Kunigas", "Kunigė"], poet: ["Poetas", "Poetė"],
    director: ["Režisierius", "Režisierė"], archaeologist: ["Archeologas", "Archeologė"], semiotician: ["Semiotikas", "Semiotikė"],
    linguist: ["Kalbininkas", "Kalbininkė"], painter: ["Dailininkas", "Dailininkė"], operasinger: ["Operos solistas", "Operos solistė"],
    conductor: ["Dirigentas", "Dirigentė"], singer: ["Dainininkas", "Dainininkė"], songwriter: ["Dainų autorius", "Dainų autorė"],
    actor: ["Aktorius", "Aktorė"], journalist: ["Žurnalistas", "Žurnalistė"], activist: ["Aktyvistas", "Aktyvistė"],
    comedian: ["Komikas", "Komikė"], chef: ["Kulinaras", "Kulinarė"], filmmaker: ["Kino kūrėjas", "Kino kūrėja"],
    basketball: ["Krepšininkas", "Krepšininkė"], coach: ["Treneris", "Trenerė"], swimmer: ["Plaukikas", "Plaukikė"],
    athlete: ["Lengva\u00ADatletis", "Lengvaatletė"], strongman: ["Galiūnas", "Galiūnė"], pentathlete: ["Penkiakovi\u00ADninkas", "Penkiakovi\u00ADninkė"],
    tennis: ["Tenisininkas", "Tenisininkė"], footballer: ["Futboli\u00ADninkas", "Futbolininkė"], racer: ["Lenktyni\u00ADninkas", "Lenktyni\u00ADninkė"],
    shooter: ["Šaulys", "Šaulė"], rebel: ["Sukilėlis", "Sukilėlė"], philosopher: ["Filosofas", "Filosofė"],
    historian: ["Istorikas", "Istorikė"], cardinal: ["Kardinolas", "Kardinolė"], scientist: ["Mokslininkas", "Mokslininkė"],
    pianist: ["Pianistas", "Pianistė"], dj: ["Didžėjus", "Didžėja"], producer: ["Prodiuseris", "Prodiuserė"],
    designer: ["Dizaineris", "Dizainerė"], businessman: ["Verslininkas", "Verslininkė"], rower: ["Irkluotojas", "Irkluotoja"],
    cyclist: ["Dvirati\u00ADninkas", "Dviratininkė"], boxer: ["Boksininkas", "Boksininkė"], wrestler: ["Imtynininkas", "Imtynininkė"],
    skater: ["Šokėjas ant ledo", "Šokėja ant ledo"], dancer: ["Šokėjas", "Šokėja"], violinist: ["Smuikininkas", "Smuikininkė"],
    architect: ["Architektas", "Architektė"], artist: ["Menininkas", "Menininkė"], sculptor: ["Skulptorius", "Skulptorė"],
    photographer: ["Fotografas", "Fotografė"], illustrator: ["Iliustra\u00ADtorius", "Iliustratorė"], playwright: ["Dramaturgas", "Dramaturgė"],
    mathematician: ["Matematikas", "Matematikė"], naturalist: ["Gamtininkas", "Gamtininkė"], geographer: ["Geografas", "Geografė"],
    pharmacist: ["Vaistininkas", "Vaistininkė"], librarian: ["Biblioteki\u00ADninkas", "Biblioteki\u00ADninkė"], publisher: ["Leidėjas", "Leidėja"],
    banker: ["Finansi\u00ADninkas", "Finansininkė"], signatory: ["Signataras", "Signatarė"], dissident: ["Disidentas", "Disidentė"],
    nun: ["Vienuolis", "Vienuolė"], booksmuggler: ["Knygnešys", "Knygnešė"], outlaw: ["Plėšikas", "Plėšikė"],
    grandduke: ["Didysis kunigaikštis", "Didžioji kunigaikš\u00ADtienė"], duke: ["Kunigaikštis", "Kunigaikš\u00ADtienė"],
    king: ["Karalius", "Karalienė"], skier: ["Slidininkas", "Slidininkė"],
  };
  const COUNTRY_SHORT = { "Jungtinės Amerikos Valstijos": "JAV" };
  const MONTHS = ["sausio", "vasario", "kovo", "balandžio", "gegužės", "birželio", "liepos", "rugpjūčio", "rugsėjo", "spalio", "lapkričio", "gruodžio"];

  // ---------- data ----------
  const PEOPLE = window.PEOPLE.slice().sort((a, b) => a.id.localeCompare(b.id));
  const BY_ID = Object.fromEntries(PEOPLE.map(p => [p.id, p]));
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  PEOPLE.forEach(p => {
    p._search = [p.name, ...(p.aka || [])].map(norm);
    p._words = p._search.join(" ").split(/[\s\-–.]+/).filter(Boolean);
  });
  // "Best-known" = top half by fame (Wikipedia editions + lt.wikipedia page views), used by endless mode.
  const FAME_CUT = (() => { const f = PEOPLE.map(p => p.fame || 0).sort((a, b) => b - a); return f[Math.floor(f.length / 2)] || 0; })();
  const isKnown = p => (p.fame || 0) >= FAME_CUT;
  const fitsKind = (p, k) => !MODES[k].pool || !!MODES[k].pool(p);
  const MIN_FIELD = 5; // endless filter chips only for fields big enough to play several rounds in
  const MIN_CHIP = 3;  // …and only while the chosen puzzle and level leave at least this many people in it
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
  const missesGen = n => plural(n, "klaidos", "klaidų", "klaidų"); // after "po": po 1 klaidos, po 5 klaidų
  const guessesGen = n => plural(n, "spėjimo", "spėjimų", "spėjimų"); // po 1 spėjimo, po 4 spėjimų

  function vilniusParts(d = new Date()) {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(d).map(p => [p.type, p.value]));
    return { date: `${o.year}-${o.month}-${o.day}`, h: +o.hour, m: +o.minute, s: +o.second };
  }
  const utc = iso => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const dayNumber = iso => Math.round((utc(iso) - utc(EPOCH)) / 864e5);
  const dayIso = n => new Date(utc(EPOCH) + n * 864e5).toISOString().slice(0, 10);
  const ltDate = iso => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)} d.`;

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

  const hashStr = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  // The quotes a round shows: the same three for everyone on a given day, a fresh three in each endless round.
  function roundQuotes(t, seed) {
    const order = shuffle(t.quotes.map((_, i) => i), mulberry32(hashStr(t.id) ^ seed));
    return order.slice(0, QUOTES_SHOWN).map(i => t.quotes[i]);
  }

  // Daily answers come from js/schedule.js, fixed in advance so adding people never changes past days.
  // Days beyond the schedule fall back to a seeded shuffle of the mode's pool.
  const SCHEDULE = window.SCHEDULE && window.SCHEDULE.epoch === EPOCH ? window.SCHEDULE : { ids: [], modes: {} };
  const fallback = {};
  function targetFor(m, n) {
    const info = MODES[m], list = m === "classic" ? SCHEDULE.ids : (SCHEDULE.modes || {})[m] || [];
    const p = BY_ID[list[n]];
    if (p && (!info.pool || info.pool(p))) return p;
    if (!fallback[m]) {
      const pool = PEOPLE.filter(x => !info.pool || info.pool(x)).map(x => x.id);
      fallback[m] = shuffle(pool, mulberry32(SHUFFLE_SEED + DAILY.indexOf(m)));
    }
    const o = fallback[m];
    return BY_ID[o[((n % o.length) + o.length) % o.length]];
  }

  // Years since birth, today. For someone who has died, the age they would be now.
  function age(p) {
    const t = vilniusParts().date;
    let a = +t.slice(0, 4) - p.born;
    if (p.bornDate && t.slice(5) < p.bornDate.slice(5)) a--;
    return a;
  }

  // ---------- comparison (classic) ----------
  function compare(g, t) {
    const gr = new Set(g.roles), tr = new Set(t.roles);
    const shared = [...gr].filter(r => tr.has(r)).length;
    const roles = shared === gr.size && shared === tr.size ? "ok" : shared ? "part" : "no";
    const diff = age(t) - age(g); // > 0: the hidden person is older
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
  // A round: { target, guesses: [ids], won, gaveUp, hint }. Everything on screen is derived from it,
  // so a new round can never inherit an old one's hints.
  let mode = "classic";
  let today = vilniusParts().date;
  let state;
  let archiveN = null; // day index of a past puzzle being replayed from the archive, or null for today

  // Which puzzle is on screen: the daily mode itself, or the kind endless mode is dealing.
  const kind = () => mode === "endless" ? state.kind : mode;

  // Today's saved game in a daily mode, or a past day's if `day` is given.
  // A day that has passed is replayed from the archive copy; before that it may still be in the main slot.
  function savedDaily(m, day = today) {
    const target = targetFor(m, dayNumber(day));
    const old = day !== today && store.get("archive:" + m, {})[day];
    if (old && old.target === target.id) return old;
    const saved = store.get(MODES[m].store, null);
    return saved && saved.day === day && saved.target === target.id ? saved : null;
  }
  function loadState() {
    today = vilniusParts().date;
    if (archiveN != null && archiveN >= dayNumber(today)) archiveN = null;
    if (mode !== "endless") {
      const n = archiveN ?? dayNumber(today), day = dayIso(n), target = targetFor(mode, n), saved = savedDaily(mode, day);
      state = saved ? { ...saved, target } : { day, target, guesses: [], won: false, hint: null };
      state.number = n + 1;
    } else {
      const saved = store.get("endless", null), k = endlessKind();
      if (saved && BY_ID[saved.target] && (saved.kind || "classic") === k && fitsKind(BY_ID[saved.target], k)) state = { ...saved, kind: k, target: BY_ID[saved.target] };
      else { state = newEndless(); saveState(); } // save now, so a reload keeps the same person
    }
    state.hint ??= null;
  }
  function saveState() {
    const s = { ...state, target: state.target.id };
    if (mode !== "endless" && state.day !== today) {
      // a past day: kept apart from today's game, and only the 120 most recent are remembered
      const key = "archive:" + mode, all = store.get(key, {});
      delete s.number; all[state.day] = s;
      const days = Object.keys(all).sort();
      days.slice(0, Math.max(0, days.length - 120)).forEach(d => delete all[d]);
      store.set(key, all);
    } else store.set(MODES[mode].store, s);
  }
  const misses = () => state.guesses.filter(id => id !== state.target.id).length;
  const isDone = () => state.won || state.gaveUp;

  // Endless mode deals from a shuffled deck: everyone in the chosen field comes up once before anyone
  // repeats, today's answer for that puzzle is never dealt, and a new deck never starts with the last person.
  // Each puzzle kind only deals people it has material for (emoji, works or a photo).
  function endlessKind() { const k = store.get("endlessKind", "classic"); return DAILY.includes(k) ? k : "classic"; }
  function endlessFilter() { const f = store.get("endlessFilter", "all"); return FIELDS.includes(f) ? f : "all"; }
  function endlessLevel() { return store.get("endlessLevel", "known") === "all" ? "all" : "known"; }
  const inEndlessPool = (p, filter = endlessFilter(), level = endlessLevel(), k = endlessKind()) =>
    fitsKind(p, k) && (filter === "all" || p.field === filter) && (level === "all" || isKnown(p));
  function drawEndless(prevId) {
    const k = endlessKind(), filter = endlessFilter(), level = endlessLevel(), key = [k, filter, level].join("|");
    const dailyId = targetFor(k, dayNumber(today)).id;
    let pool = PEOPLE.filter(p => inEndlessPool(p) && p.id !== dailyId).map(p => p.id);
    if (!pool.length) pool = PEOPLE.filter(p => inEndlessPool(p)).map(p => p.id);
    if (!pool.length) pool = PEOPLE.filter(p => inEndlessPool(p, filter, "all")).map(p => p.id); // no well-known people in this field
    if (!pool.length) pool = PEOPLE.filter(p => fitsKind(p, k)).map(p => p.id);
    const deck = store.get("endlessDeck", null);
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
    return { kind: endlessKind(), target: drawEndless(prevId), seed: randInt(2 ** 31), guesses: [], won: false, gaveUp: false, hint: null };
  }
  function startNewEndless() {
    const prev = state && mode === "endless" ? state.target.id : null;
    state = newEndless(prev);
    saveState();
    render();
  }

  // ---------- visitor counts ----------
  // Off unless index.html has a GoatCounter code in <meta name="goatcounter">. Then GoatCounter counts page
  // visits (no cookies, nothing personal) and, as events, how each daily puzzle goes: how many start it and
  // in how many guesses they get it, so the answers almost nobody gets can be spotted and swapped out.
  const COUNTER = (document.querySelector("meta[name=goatcounter]")?.content || "").trim();
  const pendingCounts = [];
  function count(path) {
    if (!/^[a-z0-9-]+$/.test(COUNTER)) return;
    if (window.goatcounter?.count) window.goatcounter.count({ path, title: path, event: true });
    else pendingCounts.push(path); // the script is still loading
  }
  if (/^[a-z0-9-]+$/.test(COUNTER)) {
    const s = document.createElement("script");
    s.async = true; s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${COUNTER}.goatcounter.com/count`;
    s.onload = () => pendingCounts.splice(0).forEach(count);
    document.head.appendChild(s);
    $("#privacy").hidden = false;
  }
  const guessBucket = n => n === 1 ? "1" : n <= 3 ? "2-3" : n <= 6 ? "4-6" : n <= 10 ? "7-10" : "11+";
  function countGuess() {
    const n = state.guesses.length;
    if (mode === "endless") { if (state.won) count(`begalinis/${state.kind || "classic"}/atspeta`); return; }
    if (state.day !== today) return; // replays from the archive aren't counted
    if (n === 1) count(`${mode}/${state.number}/pradeta`);
    if (state.won) count(`${mode}/${state.number}/atspeta/${guessBucket(n)}`);
  }

  // ---------- stats ----------
  const blankStats = () => ({ played: 0, won: 0, streak: 0, maxStreak: 0, lastWin: null, dist: {} });
  function recordDailyWin() {
    const key = MODES[mode].stats, st = store.get(key, blankStats());
    st.played++; st.won++;
    st.streak = st.lastWin != null && dayNumber(st.lastWin) === dayNumber(today) - 1 ? st.streak + 1 : 1;
    st.maxStreak = Math.max(st.maxStreak, st.streak);
    st.lastWin = today;
    const k = Math.min(state.guesses.length, 10);
    st.dist[k] = (st.dist[k] || 0) + 1;
    store.set(key, st);
  }
  const endlessStatsKey = k => k === "classic" ? "statsEndless" : "statsEndless:" + k;
  function recordEndless(won) {
    const key = endlessStatsKey(state.kind || "classic");
    const st = store.get(key, { played: 0, won: 0, guesses: 0, best: null });
    st.played++;
    if (won) {
      st.won++; st.guesses += state.guesses.length;
      st.best = st.best == null ? state.guesses.length : Math.min(st.best, state.guesses.length);
    }
    store.set(key, st);
  }
  function renderStats() {
    const rows = DAILY.map(m => {
      const st = store.get(MODES[m].stats, blankStats());
      const streak = st.lastWin && dayNumber(today) - dayNumber(st.lastWin) <= 1 ? st.streak : 0;
      const total = Object.entries(st.dist).reduce((s, [k, v]) => s + k * v, 0);
      return `<tr><td>${MODES[m].label}</td><td>${st.won}</td><td>${st.won ? (total / st.won).toFixed(1) : "–"}</td><td>${streak}</td><td>${st.maxStreak}</td></tr>`;
    }).join("");
    $("#stats").innerHTML = `<thead><tr><th></th><th>Atspėta</th><th>Vidutiniškai spėjimų</th><th>Serija</th><th>Geriausia serija</th></tr></thead><tbody>${rows}</tbody>`;
    const dm = DAILY.includes(mode) ? mode : "classic";
    const st = store.get(MODES[dm].stats, blankStats());
    $("#dist-title").textContent = `${MODES[dm].label}: per kiek spėjimų`;
    const max = Math.max(1, ...Object.values(st.dist));
    const todayK = mode === dm && state.won ? Math.min(state.guesses.length, 10) : null;
    $("#dist").innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map(k => {
      const v = st.dist[k] || 0;
      return `<div class="bar${k === todayK ? " today" : ""}"><span>${k === 10 ? "10+" : k}</span><i style="width:${Math.max(6, v / max * 100)}%">${v}</i></div>`;
    }).join("");
    const lines = DAILY.map(k => [k, store.get(endlessStatsKey(k), null)]).filter(([, se]) => se && se.played)
      .map(([k, se]) => `<li><b>${MODES[k].label}:</b> sužaista ${se.played}, atspėta ${se.won}${se.won ? `, vidutiniškai ${(se.guesses / se.won).toFixed(1)} spėjimo, geriausiai per ${se.best}` : ""}.</li>`);
    $("#stats-endless").innerHTML = lines.length ? `<ul class="plain">${lines.join("")}</ul>` : "Dar nežaidei.";
  }

  // ---------- shared pieces ----------
  function avatar(p, cls = "avatar", photo = true) {
    const initials = p.name.split(/[\s-]+/).filter(w => /^\p{Lu}/u.test(w)).slice(0, 2).map(w => w[0]).join("");
    const box = el("div", cls, esc(initials));
    if (p.img && photo) {
      const img = new Image();
      img.alt = ""; img.decoding = "async"; img.src = p.img;
      img.onload = () => { box.textContent = ""; box.appendChild(img); };
    }
    return box;
  }
  function maskName(name) {
    return name.split(" ").map(w => w.split("-").map(part =>
      [...part].map((ch, i) => (i === 0 ? ch : /\p{L}/u.test(ch) ? "_" : ch)).join("")
    ).join("-")).join(" ");
  }

  // ---------- classic board ----------
  // At most 3 roles fit in a tile; the rest go behind "+N" (all are listed in the tooltip).
  function rolesHtml(g, f) {
    const labels = g.roles.map(k => (ROLES[k] || [k, k])[f]);
    const more = labels.length > 3 ? ` <span class="more">+${labels.length - 3}</span>` : "";
    return `<span class="roles${labels.length > 2 ? " many" : ""}" title="${esc(labels.join(", ").replace(/\u00AD/g, ""))}">${esc(labels.slice(0, 3).join(", "))}${more}</span>`;
  }
  // A single long word (Novorosijskas, Stebeikėliai) gets a smaller size instead of breaking mid-word.
  const longWord = s => Math.max(0, ...String(s ?? "").split(/\s+/).map(w => w.length)) > 11 ? `<span class="long">${esc(s)}</span>` : esc(s);
  const placeSub = p => p.region ? `${p.region} apskr.` : (COUNTRY_SHORT[p.country] || p.country || "");

  const SAYS = { ok: "sutampa", part: "iš dalies", no: "nesutampa" }; // read out by screen readers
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
      [c.born, lbl("Amžius") + `<b>${a} m.</b>` +
        (c.dir ? `<span class="dir" title="${c.dir === "up" ? "Ieškomas asmuo vyresnis" : "Ieškomas asmuo jaunesnis"}">${c.dir === "up" ? "↑ daugiau" : "↓ mažiau"}</span>` : "") +
        (g.died ? `<small>${f ? "jei būtų gyva" : "jei būtų gyvas"}</small>` : ""), `Gimė ${g.bornDate || g.born}${g.died ? `, mirė ${g.died}` : ""}`],
      [c.place, lbl("Gimtinė") + longWord(g.place) + `<small>${esc(placeSub(g))}</small>`],
      [c.status, lbl("Statusas") + (g.died ? (f ? "Mirusi" : "Miręs") : (f ? "Gyva" : "Gyvas"))],
    ];
    cells.forEach((x, i) => {
      const cell = x instanceof Element ? x : el("div", "cell " + x[0], x[1] + `<span class="sr">: ${SAYS[x[0]]}</span>`);
      if (!(x instanceof Element) && x[2]) cell.title = x[2];
      if (animate) { cell.classList.add("reveal"); cell.style.animationDelay = `${i * 0.1}s`; }
      r.appendChild(cell);
    });
    return r;
  }

  // Classic hints open by themselves after 4, 8 and 12 guesses (the share text counts them as used from then on).
  function renderHints() {
    const box = $("#hints"), n = state.guesses.length;
    box.hidden = kind() !== "classic" || isDone() || !n;
    if (box.hidden) return;
    const t = state.target, names = { clue: "Užuomina", initials: "Inicialai", photo: "Nuotrauka" };
    const open = Object.keys(HINT_AT).filter(h => n >= HINT_AT[h]);
    const next = Object.keys(HINT_AT).find(h => n < HINT_AT[h]);
    box.innerHTML = "";
    for (const h of open) {
      const item = el("div", "hint-item" + (n === HINT_AT[h] ? " new" : ""), `<b>${names[h]}</b>`);
      if (h === "clue") item.appendChild(el("p", null, esc(t.clue)));
      else if (h === "initials") item.appendChild(el("p", null, `<code>${esc(maskName(t.name))}</code>`));
      else if (t.img) {
        // the photo sharpens a little with every guess after it opens
        const fig = el("div", "blur-photo");
        const img = new Image(); img.alt = "Sulieta nuotrauka"; img.src = t.img;
        img.style.filter = `blur(${Math.max(4, 16 - (n - HINT_AT.photo) * 2)}px)`;
        fig.appendChild(img);
        item.appendChild(fig);
      } else item.appendChild(el("p", null, esc(`Gimė ${t.place}${t.region ? ` (${t.region} apskr.)` : ""}.`)));
      box.appendChild(item);
    }
    if (next) {
      const left = HINT_AT[next] - n;
      box.appendChild(el("p", "hint-next", `${open.length ? "Kita užuomina" : "Užuomina"} atsivers po ${open.length || n ? "dar " : ""}${left} ${guessesGen(left)}.`));
    }
  }

  // ---------- emoji, works, photo ----------
  let lastShown = { key: null, n: 0 }; // to animate only what has just opened

  // Field and clue for the emoji, works, photo and quote puzzles: what has opened, and when the next one will.
  function extrasHtml() {
    const m = misses(), done = isDone(), t = state.target;
    const items = [["field", "Sritis", t.field], ["clue", "Užuomina", t.clue]];
    const open = items.filter(([k]) => done || m >= EXTRA_AT[k]);
    const next = items.find(([k]) => !done && m < EXTRA_AT[k]);
    const lines = open.map(([, label, value]) => `<li class="open">${label}: <b>${esc(value)}</b></li>`);
    if (next && m) lines.push(`<li>${next[1]} atsivers po dar ${EXTRA_AT[next[0]] - m} ${missesGen(EXTRA_AT[next[0]] - m)}.</li>`);
    return lines.length ? `<ul class="extras">${lines.join("")}</ul>` : "";
  }

  function renderStage() {
    const stage = $("#stage");
    const k = kind();
    stage.hidden = k === "classic";
    stage.dataset.kind = k;
    if (stage.hidden) return;
    const t = state.target, m = misses(), done = isDone();
    const key = mode + ":" + k + ":" + t.id;
    const before = lastShown.key === key ? lastShown.n : Infinity;
    let shown;
    if (k === "emoji") {
      shown = done ? t.emoji.length : Math.min(t.emoji.length, 1 + m);
      stage.innerHTML = `<div class="emoji-row" role="img" aria-label="Emoji užuominos">${t.emoji.map((e, i) =>
        i < shown ? `<div class="emoji-slot${i >= before ? " new" : ""}">${esc(e)}</div>` : `<div class="emoji-slot hidden">${i + 1}</div>`
      ).join("")}</div>${extrasHtml()}`;
    } else if (k === "quote") {
      const qs = roundQuotes(t, mode === "endless" ? state.seed || 0 : dayNumber(state.day));
      shown = done ? qs.length : Math.min(qs.length, 1 + m);
      stage.innerHTML = `<ol class="quotes">${qs.map(([q, src], i) =>
        i < shown
          ? `<li class="${i >= before ? "new" : ""}"><blockquote>„${esc(q)}“</blockquote>${done && src ? `<cite>${esc(src)}</cite>` : ""}</li>`
          : `<li class="hidden">Atsivers po ${i} ${missesGen(i)}</li>`
      ).join("")}</ol>${done ? `<p class="q-more"><a href="https://lt.wikiquote.org/wiki/${encodeURIComponent(t.quotePage.replace(/ /g, "_"))}" target="_blank" rel="noopener">Daugiau citatų Vikicitatose</a></p>` : ""}${extrasHtml()}`;
    } else if (k === "works") {
      shown = done ? t.works.length : Math.min(t.works.length, 1 + m);
      stage.innerHTML = `<ol class="works">${t.works.map(([title, kind], i) =>
        i < shown
          ? `<li class="${i >= before ? "new" : ""}"><span class="w-title">„${esc(title)}“<span class="w-kind">${esc(kind)}</span></span></li>`
          : `<li class="hidden"><span class="w-title">Atsivers po ${i} ${missesGen(i)}</span></li>`
      ).join("")}</ol>${extrasHtml()}`;
    } else {
      const level = done ? PIXELS.length : Math.min(PIXELS.length, m);
      shown = level;
      stage.innerHTML = `<div class="photo-stage"><canvas width="440" height="550" aria-label="Supikseliuota nuotrauka"></canvas>
        <div><p>${done ? "Visa nuotrauka." : level === PIXELS.length ? "Daugiau ryškiau nebus." : "Su kiekviena klaida nuotrauka ryškėja."}</p>
        <div class="steps" aria-hidden="true">${Array.from({ length: PIXELS.length + 1 }, (_, i) => `<i class="${i <= level ? "on" : ""}"></i>`).join("")}</div></div></div>${extrasHtml()}`;
      drawPixels(stage.querySelector("canvas"), t.img, done ? 0 : PIXELS[level] || 0);
    }
    lastShown = { key, n: shown };
  }

  // Draws the portrait at `cols` pixels across (0 = full detail).
  function drawPixels(canvas, src, cols) {
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      if (!cols) { ctx.imageSmoothingEnabled = true; ctx.drawImage(img, 0, 0, W, H); return; }
      const rows = Math.round(cols * H / W);
      const off = document.createElement("canvas"); off.width = cols; off.height = rows;
      off.getContext("2d").drawImage(img, 0, 0, cols, rows);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, W, H);
    };
    img.src = src;
  }

  function tryItem(g, animate) {
    const ok = g.id === state.target.id;
    const li = el("li", "try" + (ok ? " ok" : "") + (animate ? " reveal" : ""));
    li.appendChild(avatar(g));
    li.appendChild(el("span", "t-name", esc(g.name)));
    if (!ok && g.field === state.target.field) li.appendChild(el("span", "t-tag", "ta pati sritis"));
    return li;
  }

  // ---------- page ----------
  function renderTabs() {
    document.querySelectorAll(".tab").forEach((b, i) => {
      const m = b.dataset.mode, on = m === mode, solved = !!savedDaily(m)?.won;
      b.setAttribute("aria-selected", on);
      b.classList.toggle("solved", solved);
      b.querySelector(".num").textContent = solved ? "✓" : i + 1;
      b.setAttribute("aria-label", `${MODES[m].label}${solved ? ", atspėta" : ""}`);
    });
  }

  // The choices for endless mode, in their own dialog.
  function renderChips() {
    const f = endlessFilter(), lv = endlessLevel(), kd = endlessKind();
    const count = field => PEOPLE.filter(p => inEndlessPool(p, field, lv)).length;
    const levels = [["known", "Tik žinomiausi"], ["all", "Visi"]];
    $("#chips").innerHTML =
      `<h3>Galvosūkis</h3><div class="chip-row kinds" role="group" aria-label="Galvosūkis">${DAILY.map(k =>
        `<button class="chip kind${k === kd ? " on" : ""}" data-kind="${k}" aria-pressed="${k === kd}">${MODES[k].label}</button>`).join("")}</div>` +
      `<h3>Kas gali pasitaikyti</h3><div class="seg" role="group" aria-label="Kas gali pasitaikyti">${levels.map(([k, l]) =>
        `<button class="seg-btn${k === lv ? " on" : ""}" data-level="${k}" aria-pressed="${k === lv}">${l}</button>`).join("")}</div>` +
      `<h3>Sritis</h3><div class="chip-row">${["all", ...FIELDS].filter(x => x === f || x === "all" || count(x) >= MIN_CHIP).map(x =>
        `<button class="chip${x === f ? " on" : ""}" data-f="${esc(x)}" aria-pressed="${x === f}">${x === "all" ? "Visos" : esc(x)}<small>${count(x)}</small></button>`
      ).join("")}</div>`;
  }
  const endlessSummary = () => [MODES[endlessKind()].label, endlessLevel() === "known" ? "tik žinomiausi" : "visi",
    endlessFilter() === "all" ? "visos sritys" : esc(endlessFilter())].join(" · ");

  function render({ animateLast = false } = {}) {
    document.body.dataset.mode = mode;
    const gs = state.guesses.map(id => BY_ID[id]).filter(Boolean);
    const n = gs.length, done = isDone();
    const classic = kind() === "classic";

    const rows = $("#rows"), tries = $("#tries");
    rows.innerHTML = ""; tries.innerHTML = "";
    if (classic) gs.slice().reverse().forEach((g, i) => rows.appendChild(row(g, animateLast && i === 0)));
    else gs.slice().reverse().forEach((g, i) => tries.appendChild(tryItem(g, animateLast && i === 0)));
    $("#board").hidden = !classic || !n;
    $("#legend").hidden = !classic || !n;
    tries.hidden = classic || !n;

    const count = n ? `, ${n} ${guessesWord(n)}` : "";
    $("#status-how").textContent = mode === "endless" && !classic ? MODES[kind()].how : MODES[mode].how;
    $("#status-how").hidden = n > 0 || done; // only until the first guess
    if (mode !== "endless") {
      const past = state.day !== today;
      $("#status-title").textContent = MODES[mode].title;
      $("#status-meta").innerHTML = `${past ? "Archyvas: " : ""}Nr. ${state.number}, ${ltDate(state.day)}${count}` +
        (past ? ` · <button class="linkish" id="to-today">Grįžti į šiandieną</button>` : "");
    } else {
      $("#status-title").textContent = state.won ? "Atspėta! Dar vienas?" : state.gaveUp ? "Kitą kartą pavyks" : classic ? "Atsitiktinis lietuvis" : MODES[kind()].title;
      $("#status-meta").innerHTML = `<b>Begalinis:</b> ${endlessSummary()} · <button class="linkish" id="endless-opts">Keisti</button>` +
        (done ? "" : n ? ` · <button class="linkish" id="give-up">Pasiduoti</button>` : ` · <button class="linkish" id="skip">Kitas</button>`);
    }
    renderTabs();
    renderHints();
    renderStage();
    $("#guess-form").hidden = done;
    clearTimeout(render.winTimer);
    if (done) render.winTimer = setTimeout(() => {
      renderWin();
      if (animateLast) $("#win").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, animateLast ? (classic ? 7 * 100 + 450 : 350) : 0);
    else { $("#win").hidden = true; clearInterval(countdownTimer); }
  }

  let countdownTimer = null;
  function renderWin() {
    const t = state.target, n = state.guesses.length, w = $("#win");
    const title = state.won
      ? (n === 1 ? "Iš pirmo karto." : `Atspėjai per ${n} ${guessesWordAcc(n)}.`)
      : "Teisingas atsakymas";
    const sub = [t.field, `${t.born}${t.died ? "–" + t.died : ""}`, t.place].filter(Boolean).join(", ");
    const wiki = `https://lt.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(t.name)}`;
    const cr = t.credit;
    const daily = mode !== "endless", past = daily && state.day !== today;
    const next = DAILY.find(m => m !== mode && !savedDaily(m)?.won);
    const older = past && state.number > 1 ? state.number - 2 : null; // day index of the puzzle before this one
    const btn = (id, label, ghost) => `<button class="btn small${ghost ? " ghost" : ""}" id="${id}">${label}</button>`;
    const actions = !daily ? btn("next", "Kitas lietuvis")
      : past ? btn("share", "Dalintis") + btn("to-older", older != null ? `Ankstesnis: Nr. ${older + 1}` : "Grįžti į šiandieną", true)
      : next ? btn("to-next", `Toliau: ${MODES[next].label} →`) + btn("share", "Dalintis", true)
      : btn("share", "Dalintis") + btn("to-next", "Žaisti begalinį", true);
    const y = daily && !past && state.number > 1 ? targetFor(mode, dayNumber(today) - 1) : null;
    w.innerHTML = `
      <h2>${title}</h2>
      ${state.won && daily && !past ? `<p class="streak">${streakText()}</p>` : ""}
      <div class="who"></div>
      <p class="clue">${esc(t.clue)}</p>
      <div class="actions">${actions}</div>
      <p class="win-links">${daily ? `<button class="linkish" id="share-img">Dalintis paveikslėliu</button> · ` : ""}<span class="report"><a href="${reportUrl(t)}" target="_blank" rel="noopener">Pastebėjai klaidą?</a></span></p>
      ${cr ? `<p class="photo-credit">Nuotrauka: <a href="${esc(cr.page)}" target="_blank" rel="noopener">${esc(cr.author)}</a>, ${esc(cr.license)}</p>` : ""}
      ${daily && !past ? `<p class="countdown">Kitas galvosūkis po<b id="cd">--:--:--</b></p>` : ""}
      ${y ? `<p class="yesterday">Vakar buvo <b>${esc(y.name)}</b>.</p>` : ""}`;

    const who = w.querySelector(".who");
    who.appendChild(avatar(t));
    who.appendChild(el("div", null, `<a class="who-name" href="${wiki}" target="_blank" rel="noopener" title="Skaityti Vikipedijoje">${esc(t.name)}<span aria-hidden="true"> ↗</span></a><span>${esc(sub)}</span>`));
    w.hidden = false;
    $("#share")?.addEventListener("click", doShare);
    $("#share-img")?.addEventListener("click", shareImage);
    $("#next")?.addEventListener("click", () => { startNewEndless(); input.focus(); });
    $("#to-next")?.addEventListener("click", () => { setMode(next || "endless"); scrollTo({ top: 0 }); });
    $("#to-older")?.addEventListener("click", () => { openDay(older); scrollTo({ top: 0 }); });
    clearInterval(countdownTimer);
    if (daily && !past) { tick(); countdownTimer = setInterval(tick, 1000); }
  }
  // A GitHub issue form (.github/ISSUE_TEMPLATE/klaida.yml) with the person and the puzzle filled in.
  function reportUrl(t) {
    const puzzle = mode === "endless" ? `Begalinis: ${MODES[state.kind || "classic"].label}` : `${MODES[mode].label} Nr. ${state.number}`;
    const q = new URLSearchParams({ template: "klaida.yml", title: `${t.name}: `, person: `${t.name} (${t.id})`, puzzle });
    return `https://github.com/radvislol/litdle/issues/new?${q}`;
  }
  function streakText() {
    const st = store.get(MODES[mode].stats, blankStats());
    const s = st.lastWin === today ? st.streak : 0;
    return s > 1 ? `Serija: ${s} ${plural(s, "diena", "dienos", "dienų")} iš eilės.` : "Rytoj vėl, ir serija augs.";
  }
  function tick() {
    const p = vilniusParts();
    if (p.date !== today) { clearInterval(countdownTimer); loadState(); render(); return; }
    const left = 86400 - (p.h * 3600 + p.m * 60 + p.s);
    const cd = $("#cd");
    if (cd) cd.textContent = [left / 3600, left % 3600 / 60, left % 60].map(v => String(Math.floor(v)).padStart(2, "0")).join(":");
  }

  // The result, without spoilers: for the classic puzzle one row per guess of
  // gender, field, roles, age ("ok", or its colour and arrow like "part-up"), birthplace, status;
  // for the others one mark per guess.
  function resultRows() {
    if (mode === "classic") return state.guesses.map(id => {
      const c = compare(BY_ID[id], state.target);
      return [c.gender, c.field, c.roles, c.born === "ok" ? "ok" : `${c.born}-${c.dir}`, c.place, c.status];
    });
    return [state.guesses.map(id => id === state.target.id ? "ok" : "no")];
  }
  const shareTitle = () => `${MODES[mode].share} #${state.number}${state.day !== today ? " (archyvas)" : ""}`;
  const usedHints = () => Object.keys(HINT_AT).filter(h => state.guesses.length >= HINT_AT[h]).length;

  function shareText() {
    const n = state.guesses.length, url = `${location.origin}${location.pathname}`;
    const contrast = settings.palette === "contrast";
    const sq = { ok: contrast ? "🟧" : "🟩", part: contrast ? "🟦" : "🟨", no: "⬜" };
    const rows = resultRows().map(r => r.map(x => x.endsWith("-up") ? "⬆️" : x.endsWith("-down") ? "⬇️" : sq[x]));
    if (mode === "classic") {
      const lines = rows.map(r => r.join(""));
      const shown = lines.length > 8 ? [...lines.slice(0, 7), `… +${lines.length - 8}`, lines[lines.length - 1]] : lines;
      return `${shareTitle()}\nAtspėjau per ${n} ${guessesWordAcc(n)}${usedHints() ? "" : " be užuominų"}\n\n${shown.join("\n")}\n\n${url}`;
    }
    const marks = rows[0];
    const line = marks.length > 12 ? [...marks.slice(0, 10), "…", marks[marks.length - 1]].join("") : marks.join("");
    return `${shareTitle()}\nAtspėjau per ${n} ${guessesWordAcc(n)}\n${line}\n\n${url}`;
  }
  async function doShare() {
    const text = shareText();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; }
      catch (e) { if (e && e.name === "AbortError") return; /* share sheet unavailable: copy instead */ }
    }
    try { await navigator.clipboard.writeText(text); toast("Nukopijuota. Įklijuok draugams."); }
    catch { toast("Nepavyko nukopijuoti."); }
  }

  // ---------- share as a picture ----------
  // A 1080px-wide card (fits Instagram stories and Messenger) in the site's newspaper style:
  // masthead, puzzle and date, the headline and the coloured grid, the address at the foot.
  async function shareImage() {
    const W = 1080, PAD = 84, INK = "#111111", MUTED = "#5b5f64", PAPER = "#ffffff";
    const css = getComputedStyle(document.documentElement);
    const contrast = settings.palette === "contrast";
    const COL = { ok: contrast ? "#c85400" : "#1f8a4c", part: contrast ? "#5ab4e6" : "#e8ae10", no: "#878c92" };
    const ON = { ok: "#fff", part: contrast ? "#08202e" : "#1d1600", no: "#fff" };
    const FONT = css.getPropertyValue("--font").trim() || "sans-serif";
    try { await Promise.race([Promise.all(["800 76px Archivo", "600 40px Archivo"].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch { /* system font */ }

    const n = state.guesses.length, rows = resultRows(), classic = mode === "classic";
    let grid; // list of rows of cells, each { x: status } or { text }
    if (classic) {
      grid = rows.length > 8 ? [...rows.slice(0, 7), { more: rows.length - 8 }, rows[rows.length - 1]] : rows;
    } else {
      const marks = rows[0], per = 6;
      const shown = marks.length > 24 ? [...marks.slice(0, 22), "more", marks[marks.length - 1]] : marks;
      grid = []; for (let i = 0; i < shown.length; i += per) grid.push(shown.slice(i, i + per));
    }
    const cols = 6, GAP = 14;
    const tile = Math.floor((W - 2 * PAD - (cols - 1) * GAP) / cols);
    // at least square, so it crops well in stories; a short grid sits in the middle of the free space
    const gridH = grid.length * (tile + GAP) - GAP, H = Math.max(W, 400 + gridH + 200);
    const top = 400 + Math.round((H - 200 - 400 - gridH) / 2);

    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    // masthead: flag, name, puzzle number, a heavy rule
    [["#FDB913", 0], ["#006A44", 1], ["#C1272D", 2]].forEach(([c, i]) => { g.fillStyle = c; g.fillRect(PAD, 86 + i * 20, 60, 20); });
    g.fillStyle = INK; g.textBaseline = "alphabetic";
    g.font = `800 84px ${FONT}`; g.fillText("Litdle", PAD + 84, 142);
    g.font = `700 44px ${FONT}`; g.textAlign = "right";
    g.fillText(`#${state.number}`, W - PAD, 140); g.textAlign = "left";
    g.fillRect(PAD, 184, W - 2 * PAD, 5);
    g.fillStyle = MUTED; g.font = `500 38px ${FONT}`;
    g.fillText(`${MODES[mode].label} · ${ltDate(state.day)}${state.day !== today ? " · archyvas" : ""}`, PAD, 252);
    g.fillStyle = INK; g.font = `800 60px ${FONT}`;
    g.fillText(n === 1 ? "Iš pirmo karto!" : `Atspėjau per ${n} ${guessesWordAcc(n)}`, PAD, 330);
    if (classic && !usedHints()) { g.fillStyle = MUTED; g.font = `500 34px ${FONT}`; g.fillText("be užuominų", PAD, 378); }

    const box = (x, y, s, status) => {
      const [st, dir] = status.split("-"); // the age tile carries an arrow: "part-up", "no-down"
      g.fillStyle = COL[st] || COL.no;
      g.beginPath(); g.roundRect ? g.roundRect(x, y, s, s, 10) : g.rect(x, y, s, s); g.fill();
      const mark = dir ? (dir === "up" ? "↑" : "↓") : contrast && st === "ok" ? "✓" : contrast && st === "part" ? "≈" : "";
      if (mark) {
        g.fillStyle = ON[st] || ON.no;
        g.font = `800 ${Math.round(s * 0.5)}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(mark, x + s / 2, y + s / 2 + 2); g.textAlign = "left"; g.textBaseline = "alphabetic";
      }
    };
    grid.forEach((r, i) => {
      const y = top + i * (tile + GAP);
      if (r.more) {
        g.fillStyle = MUTED; g.font = `600 40px ${FONT}`; g.textBaseline = "middle";
        g.fillText(`… dar ${r.more} ${guessesWord(r.more)}`, PAD, y + tile / 2); g.textBaseline = "alphabetic"; return;
      }
      r.forEach((st, j) => {
        const x = PAD + j * (tile + GAP);
        if (st === "more") { g.fillStyle = MUTED; g.font = `700 ${Math.round(tile * 0.5)}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("…", x + tile / 2, y + tile / 2); g.textAlign = "left"; g.textBaseline = "alphabetic"; }
        else box(x, y, tile, st);
      });
    });
    g.fillStyle = INK; g.fillRect(PAD, H - 120, W - 2 * PAD, 2);
    g.fillStyle = MUTED; g.font = `500 34px ${FONT}`;
    g.fillText(`${location.host}${location.pathname}`.replace(/\/$/, "") || "Litdle", PAD, H - 66);

    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    if (!blob) { toast("Nepavyko sukurti paveikslėlio."); return; }
    const file = new File([blob], `litdle-${mode}-${state.number}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = el("a"); a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Paveikslėlis atsisiųstas.");
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- guessing ----------
  function submitGuess(p) {
    if (!p || isDone()) return;
    if (state.guesses.includes(p.id)) { toast("Šį asmenį jau spėjai."); return; }
    state.guesses.push(p.id);
    if (p.id === state.target.id) {
      state.won = true;
      if (mode === "endless") recordEndless(true);
      else if (state.day === today) recordDailyWin(); // archive wins don't touch streaks or stats
    }
    countGuess();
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
  // Underline the typed part of the name (accent-insensitive).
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
      li.appendChild(avatar(p, "avatar", kind() !== "photo")); // in the photo puzzle, faces in the list would give it away
      li.appendChild(el("div", null, `<div class="s-name">${highlightName(p.name, input.value)}</div><div class="s-sub">${esc(p.field)}, ${p.died ? `${p.born}–${p.died}` : `${age(p)} m.`}</div>`));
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
  function setMode(m, day = null) {
    mode = m; archiveN = day;
    clearInterval(countdownTimer);
    input.value = ""; closeSuggest();
    loadState(); render();
  }
  // Replay a past day of the current daily mode (null: back to today).
  const openDay = n => setMode(mode, n);

  function renderArchive() {
    const ul = $("#archive"), last = dayNumber(today);
    $("#archive-title").textContent = `${MODES[mode].label}: ankstesni galvosūkiai`;
    ul.innerHTML = "";
    for (let n = last; n >= 0; n--) {
      const day = dayIso(n), saved = savedDaily(mode, day), on = n === (archiveN ?? last);
      const t = saved?.won ? BY_ID[saved.target] : null;
      const status = saved?.won ? `✓ ${saved.guesses.length} ${guessesWord(saved.guesses.length)}: ${esc(t?.name)}`
        : saved?.gaveUp ? "Pasiduota" : saved?.guesses?.length ? "Pradėta" : n === last ? "Šiandien" : "Nežaista";
      const li = el("li", (saved?.won ? "won" : "") + (on ? " on" : ""));
      li.innerHTML = `<button data-n="${n}"><b>Nr. ${n + 1}</b><span>${ltDate(day)}</span><em>${status}</em></button>`;
      ul.appendChild(li);
    }
  }
  $("#archive").addEventListener("click", e => {
    const b = e.target.closest("button[data-n]");
    if (!b) return;
    const n = +b.dataset.n;
    $("#dlg-archive").close();
    openDay(n === dayNumber(today) ? null : n);
    scrollTo({ top: 0 });
  });
  document.querySelectorAll(".tab").forEach(b => b.onclick = () => { if (b.dataset.mode !== mode) setMode(b.dataset.mode); });
  $("#status").addEventListener("click", e => {
    if (e.target.id === "to-today") openDay(null);
    else if (e.target.id === "endless-opts") { renderChips(); $("#dlg-endless").showModal(); }
    else if (e.target.id === "give-up") {
      state.gaveUp = true; recordEndless(false); saveState(); render();
      count(`begalinis/${state.kind || "classic"}/pasiduota/${state.target.name}`);
    } else if (e.target.id === "skip") startNewEndless();
  });
  // Changing a choice deals a new person straight away (an unfinished round counts as not solved).
  $("#chips").addEventListener("click", e => {
    const kb = e.target.closest("[data-kind]");
    if (kb) {
      if (kb.dataset.kind === endlessKind()) return;
      if (state.guesses.length && !isDone()) recordEndless(false);
      store.set("endlessKind", kb.dataset.kind);
      startNewEndless(); renderChips();
      return;
    }
    const seg = e.target.closest(".seg-btn");
    if (seg) {
      if (seg.dataset.level === endlessLevel()) return;
      if (state.guesses.length && !isDone()) recordEndless(false);
      store.set("endlessLevel", seg.dataset.level);
      startNewEndless(); renderChips();
      return;
    }
    const chip = e.target.closest(".chip");
    if (chip) {
      if (chip.dataset.f === endlessFilter()) return;
      if (state.guesses.length && !isDone()) recordEndless(false);
      store.set("endlessFilter", chip.dataset.f);
      startNewEndless(); renderChips();
    }
  });
  $(".brand").onclick = e => { e.preventDefault(); setMode("classic"); };
  $("#btn-help").onclick = () => $("#dlg-help").showModal();
  // The menu: each entry closes it and opens what it names.
  const fromMenu = fn => () => { $("#dlg-menu").close(); fn(); };
  $("#btn-menu").onclick = () => { renderInstall(); $("#open-archive").hidden = dayNumber(today) < 1; $("#dlg-menu").showModal(); };
  $("#open-endless").onclick = fromMenu(() => { if (mode !== "endless") setMode("endless"); scrollTo({ top: 0 }); });
  $("#open-archive").onclick = fromMenu(() => { if (mode === "endless") setMode("classic"); renderArchive(); $("#dlg-archive").showModal(); });
  $("#btn-stats").onclick = fromMenu(() => { renderStats(); $("#dlg-stats").showModal(); });
  $("#btn-credits").onclick = () => {
    const ul = $("#credits");
    if (!ul.children.length) {
      PEOPLE.filter(p => p.credit).sort((a, b) => a.name.localeCompare(b.name, "lt")).forEach(p => {
        const li = el("li");
        li.appendChild(avatar(p));
        li.appendChild(el("div", null, `<b>${esc(p.name)}</b><br><a href="${esc(p.credit.page)}" target="_blank" rel="noopener">${esc(p.credit.author)}</a>, ${esc(p.credit.license)}`));
        ul.appendChild(li);
      });
    }
    $("#dlg-credits").showModal();
  };
  document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
  $("#count").textContent = `Duomenų bazėje ${PEOPLE.length} ${plural(PEOPLE.length, "asmenybė", "asmenybės", "asmenybių")}.`;

  // ---------- settings ----------
  const THEME_COLOUR = { light: "#ffffff", dark: "#121314" };
  const settings = { theme: "auto", palette: "normal", ...store.get("settings", {}) };
  function applySettings() {
    const r = document.documentElement;
    if (settings.theme === "light" || settings.theme === "dark") r.dataset.theme = settings.theme; else delete r.dataset.theme;
    if (settings.palette === "contrast") r.dataset.palette = "contrast"; else delete r.dataset.palette;
    document.querySelectorAll('meta[name="theme-color"]').forEach(m =>
      m.content = THEME_COLOUR[settings.theme] || THEME_COLOUR[m.media.includes("dark") ? "dark" : "light"]);
    document.querySelectorAll("#dlg-menu [data-setting]").forEach(grp => grp.querySelectorAll(".seg-btn").forEach(b => {
      const on = b.dataset.v === settings[grp.dataset.setting];
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    }));
  }
  $("#dlg-menu").addEventListener("click", e => {
    const b = e.target.closest(".seg-btn"), grp = b?.closest("[data-setting]");
    if (!grp) return;
    settings[grp.dataset.setting] = b.dataset.v;
    store.set("settings", settings);
    applySettings();
  });

  // ---------- install and offline ----------
  // Browsers that support it offer "install" through beforeinstallprompt; iPhone and iPad need Safari's
  // share menu. sw.js keeps a copy of the game so it opens without a connection.
  let installPrompt = null;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function renderInstall() {
    const can = !!installPrompt && !standalone();
    $("#btn-install").hidden = !can;
    $("#install-text").textContent = standalone() ? "Litdle jau įdiegta. Žaisti galima ir be interneto."
      : can ? "Įdiek Litdle kaip programėlę: ji atsidarys be naršyklės juostų ir veiks be interneto."
      : isIOS() ? "iPhone ar iPad: „Safari“ spausk „Bendrinti“, tada „Į pradžios ekraną“. Žaidimas veiks ir be interneto."
      : "Naršyklės meniu rinkis „Įdiegti programą“ arba „Pridėti prie pradžios ekrano“. Kartą atidarytas žaidimas veikia ir be interneto.";
  }
  async function install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    installPrompt = null; renderInstall();
  }
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; renderInstall(); });
  addEventListener("appinstalled", () => { installPrompt = null; renderInstall(); toast("Litdle įdiegta."); });
  $("#btn-install").onclick = install;
  if ("serviceWorker" in navigator && isSecureContext)
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* not allowed here, e.g. inside an embed */ }));
  addEventListener("offline", () => toast("Nėra interneto, bet žaisti galima."));
  applySettings();

  // ---------- start ----------
  loadState();
  render();
  if (!store.get("seenHelp", false)) { store.set("seenHelp", true); $("#dlg-help").showModal(); }
})();
