#!/usr/bin/env python3
"""Build js/data.js from scripts/people.json + Wikidata facts.

Hand-written fields (people.json): wiki (lt.wikipedia title), field, roles, clue.
Fetched from Wikidata: name, gender, birth/death dates, birthplace, county
or country, portrait; quotes from lt.wikiquote. Run: python3 scripts/build_data.py
Options: --replan (re-plan all future days), --no-images (use only portraits already in img/),
--accept (accept the current CHECK/WORK/MISSING/INCOMPLETE warnings, see ACCEPTED below).
"""
import html, io, json, re, sys, time, urllib.error, urllib.parse, urllib.request, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "people.json"
OUT = ROOT / "js" / "data.js"
UA = {"User-Agent": "litdle-data-builder/1.0 (static quiz game)", "Accept": "application/sparql-results+json"}

def get(url, params):
    url = url + "?" + urllib.parse.urlencode({**params, "format": "json", "formatversion": "2"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 4:
                raise
            wait = int(e.headers.get("Retry-After") or 0) or 20 * (attempt + 1)
            print(f"  {e.code} from {url[:40]}..., waiting {wait} s", file=sys.stderr)
            time.sleep(wait)
        finally:
            time.sleep(1)  # be gentle

def chunks(xs, n=50):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]

def qids_for_titles(titles):
    """lt.wikipedia title -> Wikidata Q-id (follows redirects)."""
    out = {}
    for batch in chunks(titles):
        d = get("https://lt.wikipedia.org/w/api.php", {"action": "query", "prop": "pageprops",
                "ppprop": "wikibase_item", "redirects": 1, "titles": "|".join(batch)})["query"]
        alias = {}
        for k in ("normalized", "redirects"):
            for x in d.get(k, []):
                alias[x["to"]] = alias.get(x["from"], x["from"])
        for page in d["pages"]:
            q = page.get("pageprops", {}).get("wikibase_item")
            t = page["title"]
            while t in alias and t not in batch:
                t = alias[t]
            if q:
                out[t] = q
    return out

CACHE = ROOT / "scripts" / ".cache" / "entities.json"
ENT = json.loads(CACHE.read_text()) if CACHE.exists() else {}

def save_cache():
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps(ENT))

def entities(ids, sitelinks=False):
    need = [i for i in dict.fromkeys(ids) if i and (i not in ENT or (sitelinks and "sitelinks" not in ENT[i]))]
    for batch in chunks(need):
        d = get("https://www.wikidata.org/w/api.php", {"action": "wbgetentities", "ids": "|".join(batch),
                "props": "labels|claims" + ("|sitelinks" if sitelinks else ""), "languages": "lt|en"})
        ENT.update(d["entities"])
        save_cache()
    return [ENT[i] for i in ids if i]

def claims(e, prop):
    """Values of a property, preferred rank first, deprecated dropped."""
    cs = [c for c in e.get("claims", {}).get(prop, []) if c["rank"] != "deprecated"]
    cs.sort(key=lambda c: c["rank"] != "preferred")
    return [c["mainsnak"]["datavalue"]["value"] for c in cs if c["mainsnak"].get("datavalue")]

def label(e):
    l = e.get("labels", {})
    return (l.get("lt") or l.get("en") or {}).get("value")

def year(v):
    return int(v["time"].lstrip("+")[:4]) if v else None

COUNTIES = {"Alytaus", "Kauno", "Klaipėdos", "Marijampolės", "Panevėžio",
            "Šiaulių", "Tauragės", "Telšių", "Utenos", "Vilniaus"}

def is_county(e):
    """One of the 10 present-day Lithuanian counties (not interwar or historical ones)."""
    name = label(e) or ""
    return name.endswith(" apskritis") and name[:-len(" apskritis")] in COUNTIES

def prefetch_places(place_ids, depth=5):
    """Load birthplaces and all their P131 ancestors (plus countries) in batches."""
    level = list(place_ids)
    for _ in range(depth):
        es = entities(level)
        nxt = []
        for e in es:
            if is_county(e):
                continue
            nxt += [v["id"] for v in claims(e, "P131")] + [v["id"] for v in claims(e, "P17")[:1]]
        level = [i for i in dict.fromkeys(nxt) if i not in ENT]
        if not level:
            break

def day(v):
    """ISO date when Wikidata knows the exact day (precision 11), else None."""
    return v["time"].lstrip("+")[:10] if v and v.get("precision", 0) >= 11 else None

def county_and_country(place_id, depth=5):
    """Breadth-first up 'located in' (P131) until a current Lithuanian county."""
    e = ENT[place_id]
    c = claims(e, "P17")
    country = label(ENT[c[0]["id"]]) if c and c[0]["id"] in ENT else None
    level = [place_id]
    for _ in range(depth):
        nxt = []
        for i in level:
            pe = ENT.get(i)
            if not pe:
                continue
            if is_county(pe):
                return label(pe).replace(" apskritis", ""), country
            nxt += [v["id"] for v in claims(pe, "P131")]
        level = list(dict.fromkeys(nxt))
    return None, country

IMG_DIR = ROOT / "img"
THUMB_W = 240  # px; cards are 84 CSS px, so this stays sharp on 2x screens

CREDITS_CACHE = ROOT / "scripts" / ".cache" / "credits.json"
ARTICLE_CACHE = ROOT / "scripts" / ".cache" / "articles.json"
# Warnings a person has looked at and decided to live with. Any other warning stops the build before
# js/data.js and js/schedule.js are written, so a Wikidata edit can't slip a wrong fact into the game.
ACCEPTED = ROOT / "scripts" / "accepted_issues.json"
ISSUES = {}  # stable key ("CHECK|Maironis|place") -> the message shown

def issue(key, message):
    ISSUES[key] = message
    print("  " + message, file=sys.stderr)

def stop_on_new_issues():
    """Exit before writing anything if a warning appeared that isn't in ACCEPTED (unless --accept)."""
    accepted = json.loads(ACCEPTED.read_text()) if ACCEPTED.exists() else {}
    new = {k: v for k, v in ISSUES.items() if k not in accepted}
    gone = [k for k in accepted if k not in ISSUES]
    if "--accept" in sys.argv:
        ACCEPTED.write_text(json.dumps(dict(sorted(ISSUES.items())), ensure_ascii=False, indent=1) + "\n")
        print(f"accepted {len(ISSUES)} warning(s) in {ACCEPTED.relative_to(ROOT)}")
        return
    if new:
        print(f"\nSTOP: {len(new)} new warning(s); js/data.js and js/schedule.js were not written:", file=sys.stderr)
        for v in new.values():
            print("  " + v, file=sys.stderr)
        print("Fix them in scripts/people.json (an override, a corrected title, or removing the entry),\n"
              "or, if the game is right as it is, run again with --accept.", file=sys.stderr)
        sys.exit(1)
    if gone:  # fixed since they were accepted: forget them, so they'd stop the build if they came back
        ACCEPTED.write_text(json.dumps({k: v for k, v in sorted(accepted.items()) if k not in gone}, ensure_ascii=False, indent=1) + "\n")
        print(f"{len(gone)} accepted warning(s) no longer occur and were removed from {ACCEPTED.relative_to(ROOT)}")

QUOTE_CACHE = ROOT / "scripts" / ".cache" / "quotes.json"
QUOTES_KEPT = 12        # quotes stored per person; the game shows three a day
QUOTES_MIN = 3          # fewer than this and the person stays out of the quote puzzle
INTRO_CACHE = ROOT / "scripts" / ".cache" / "intros.json"
SCHEDULE = ROOT / "js" / "schedule.js"
EPOCH = "2026-12-10"        # puzzle #1; must match EPOCH in js/game.js
SCHEDULE_DAYS = 3 * 366     # how far ahead of today to plan daily answers (a weekly rebuild keeps extending it)
DAILY_FAME_SHARE = 0.65     # daily answers come from the best-known 65% (see fame_scores)
VIEWS = ROOT / "scripts" / "views.json"  # lt.wikipedia page views, kept in the repo so fame changes slowly

def editions(e):
    """How many Wikipedia language editions have an article: how known someone is abroad."""
    skip = {"commonswiki", "specieswiki", "metawiki", "wikidatawiki", "sourceswiki"}
    return sum(1 for k in e.get("sitelinks", {}) if re.fullmatch(r"[a-z_]+wiki", k) and k not in skip)

def pageviews(titles):
    """lt.wikipedia views per title over the last 60 days (the most the API gives): how known at home."""
    out = {}
    for batch in chunks(titles):
        params = {"action": "query", "prop": "pageviews", "pvipdays": 60, "titles": "|".join(batch)}
        while True:
            d = get("https://lt.wikipedia.org/w/api.php", params)
            for page in d["query"]["pages"]:
                if page.get("pageviews"):
                    out[page["title"]] = sum(v or 0 for v in page["pageviews"].values())
            if "continue" not in d:
                break
            params = {**params, **d["continue"]}
    return out

def fame_scores(out, titles):
    """fame = 0-100: a percentile mix of Wikipedia editions (40%) and lt.wikipedia page views (60%).
    Views are averaged with the last run's, so a week in the news moves someone only part way."""
    old = json.loads(VIEWS.read_text()) if VIEWS.exists() else {}
    try:
        new = pageviews(titles)
    except Exception as err:  # keep last run's numbers rather than fail the build
        print("  page views unavailable:", err, file=sys.stderr)
        new = {}
    views = {t: round((old[t] + new[t]) / 2) if t in old and t in new else new.get(t, old.get(t)) for t in titles}
    VIEWS.write_text(json.dumps({t: v for t, v in sorted(views.items()) if v is not None}, ensure_ascii=False, indent=0) + "\n")
    def pct(values):  # share of people below, ties counted half
        vs = sorted(values)
        return lambda v: (sum(x < v for x in vs) + 0.5 * (sum(x == v for x in vs) - 1)) / max(1, len(vs) - 1)
    ed = pct([e["fame"] for e in out])
    vw = pct([v for v in views.values() if v is not None])
    for e, t in zip(out, titles):
        a = ed(e["fame"])
        b = vw(views[t]) if views.get(t) is not None else a
        e["fame"] = round(100 * (0.4 * a + 0.6 * b))

def commons_credits(files):
    """File name -> {author, license, page} from the Commons API (needed for CC attribution). Cached."""
    cache = json.loads(CREDITS_CACHE.read_text()) if CREDITS_CACHE.exists() else {}
    out = {f: cache[f] for f in files if f in cache}
    for batch in chunks([f for f in dict.fromkeys(files) if f not in cache]):
        d = get("https://commons.wikimedia.org/w/api.php", {"action": "query", "prop": "imageinfo",
                "iiprop": "extmetadata", "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl",
                "titles": "|".join("File:" + f for f in batch)})["query"]
        alias = {x["to"]: x["from"] for x in d.get("normalized", [])}
        for page in d["pages"]:
            meta = (page.get("imageinfo") or [{}])[0].get("extmetadata", {})
            val = lambda k: re.sub(r"<[^>]+>", "", html.unescape(meta.get(k, {}).get("value", ""))).strip()
            name = alias.get(page["title"], page["title"])[len("File:"):]
            out[name] = {"author": re.sub(r"\s+", " ", val("Artist")) or "nežinomas",
                         "license": val("LicenseShortName") or "žr. Commons",
                         "page": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(page["title"].replace(" ", "_"))}
        cache.update(out); CREDITS_CACHE.parent.mkdir(exist_ok=True); CREDITS_CACHE.write_text(json.dumps(cache))
    return {f: {**c, "author": clean_author(c["author"])} for f, c in out.items()}

def clean_author(a):
    """Commons' Artist field, readable: its "Unknown author" template often comes out twice in a row."""
    a = re.sub(r"\s+", " ", a).strip()
    m = re.fullmatch(r"(.{4,}?)\s*\1", a)
    if m: a = m.group(1)
    return "nežinomas" if re.fullmatch(r"(?i)unknown( author)?|anonymous|autor nieznany", a) else a

def intros(titles):
    """lt.wikipedia intro text per title (cached), used to cross-check Wikidata facts."""
    cache = json.loads(INTRO_CACHE.read_text()) if INTRO_CACHE.exists() else {}
    for batch in chunks([t for t in titles if t not in cache], 20):
        d = get("https://lt.wikipedia.org/w/api.php", {"action": "query", "prop": "extracts", "exintro": 1,
                "explaintext": 1, "exchars": 600, "exlimit": 20, "redirects": 1, "titles": "|".join(batch)})["query"]
        alias = {}
        for k in ("normalized", "redirects"):
            for x in d.get(k, []):
                alias[x["to"]] = alias.get(x["from"], x["from"])
        for page in d["pages"]:
            t = page["title"]
            while t in alias:
                t = alias[t]
            cache[t] = page.get("extract", "")
        INTRO_CACHE.parent.mkdir(exist_ok=True); INTRO_CACHE.write_text(json.dumps(cache, ensure_ascii=False))
    return cache

def cross_check(entry, intro):
    """Warn when lt.wikipedia's opening line disagrees with the birth year or birthplace we use."""
    head = intro.split(")", 1)[0] if "(" in intro else ""
    head = re.split(r" – | - ", head)[0]  # birth part only, not the death part
    warnings = []
    m = re.search(r"(\d{4}) m\.", head)
    if m and entry["born"] and int(m.group(1)) != entry["born"]:
        warnings.append(f"born {entry['born']} but Wikipedia says {m.group(1)}")
    norm = lambda x: x.lower().replace("ė", "e").replace("ų", "u").replace("ū", "u").replace("į", "i").replace("š", "s").replace("ž", "z").replace("ą", "a").replace("ę", "e").replace("č", "c")
    stem = norm(entry["place"] or "")[:4]
    places = re.findall(r"\b[A-ZĄČĘĖĮŠŲŪŽ][a-ząčęėįšųūž]+(?:oje|uje|yje|uose|iuose|ose|je|e)\b", head)
    if stem and places and not any(norm(w).startswith(stem) for w in places):
        warnings.append(f"born in {entry['place']} but Wikipedia mentions {', '.join(places)}")
    return warnings

def plan(old, pool, n_today, rng, avoid=None, replan=False):
    """One mode's daily answers. Days up to tomorrow are never changed; later days are kept too unless
    replan is set (minus anyone no longer in the pool). New days come from shuffled decks of the pool,
    no repeats until it is used up, and where possible not the person another mode has that day."""
    pool_set = set(pool)
    ids = old[: n_today + 2]  # through tomorrow, so a late-evening build never changes it
    if not replan:
        ids += [i for i in old[n_today + 2:] if i in pool_set]
    kept, deck = len(ids), []
    horizon = n_today + SCHEDULE_DAYS
    while len(ids) < horizon:
        if not deck:  # a fresh deck, without anyone from the last half-deck of days
            recent = set(ids[-(len(pool) // 2):]) if len(pool) > 1 else set()
            deck = [i for i in pool if i not in recent] or pool[:]
            rng.shuffle(deck)
        day = len(ids)
        taken = {a[day] for a in (avoid or []) if day < len(a)}
        free = lambda i: i not in taken and (not ids or i != ids[-1])
        pick = next((i for i in deck if free(i)), None)
        if pick is None:  # only taken people left in this deck: borrow someone not seen lately
            recent = set(ids[-(len(pool) // 2):])
            spare = [i for i in pool if free(i) and i not in recent] or [i for i in pool if free(i)] or deck
            pick = rng.choice(spare)
        if pick in deck:
            deck.remove(pick)
        ids.append(pick)
    return ids[:horizon], kept

def write_schedule(people):
    """Daily answers for every mode, one per day from EPOCH (see plan())."""
    from datetime import date, datetime
    from zoneinfo import ZoneInfo
    today = datetime.now(ZoneInfo("Europe/Vilnius")).date()
    n_today = (today - date.fromisoformat(EPOCH)).days
    old = {"ids": [], "modes": {}}
    if SCHEDULE.exists():
        text = SCHEDULE.read_text()
        m = re.search(r"window\.SCHEDULE = (\{.*\});", text, re.S)
        try:
            old = json.loads(m.group(1))
        except (AttributeError, ValueError):  # older file format: only the classic list
            old["ids"] = json.loads(re.search(r"ids: (\[.*?\])", text, re.S).group(1))
    ranked = sorted(people, key=lambda e: -e["fame"])
    known = [e["id"] for e in ranked[: max(1, round(len(ranked) * DAILY_FAME_SHARE))]]
    pools = {
        "emoji": [e["id"] for e in ranked if e.get("emoji")],
        "works": [e["id"] for e in ranked if e.get("works")],
        "photo": [i for i in known if next(e for e in people if e["id"] == i)["img"]],
        "quote": [e["id"] for e in ranked if len(e.get("quotes", [])) >= QUOTES_MIN],
    }
    olds = {"classic": old.get("ids", []), **{m: old.get("modes", {}).get(m, []) for m in pools}}
    # Re-plan every mode's future when asked, or when a pool gained people (new entries, or new portraits
    # for the photo mode): otherwise newcomers would only turn up years from now, at the end of the
    # schedule. All modes together, so no two of them get the same person on the same day.
    grown = [m for m, pool in {"classic": known, **pools}.items() if set(pool) - set(olds[m])]
    replan = "--replan" in sys.argv or bool(grown)
    if grown and "--replan" not in sys.argv:
        print("schedule: re-planning, new people in", ", ".join(grown))
    rng = __import__("random").SystemRandom()
    ids, kept = plan(olds["classic"], known, n_today, rng, replan=replan)
    modes, done = {}, [ids]
    for mode, pool in pools.items():
        modes[mode], _ = plan(olds[mode], pool, n_today, rng, avoid=done, replan=replan)
        done.append(modes[mode])
    SCHEDULE.write_text("// Generated by scripts/build_data.py: one daily answer per day from the epoch, for each mode.\n"
                        "// Past days, today and tomorrow never change; later days are re-planned when the pool grows or with --replan.\n"
                        "window.SCHEDULE = " + json.dumps({"epoch": EPOCH, "ids": ids, "modes": modes}) + ";\n")
    print(f"schedule: kept {kept} days, planned to day {len(ids)}; pools: classic {len(known)}, "
          + ", ".join(f"{k} {len(v)}" for k, v in pools.items()) + f" (of {len(people)})")

def articles(titles):
    """Full lt.wikipedia wikitext per title (cached), used to confirm the works listed in people.json."""
    cache = json.loads(ARTICLE_CACHE.read_text()) if ARTICLE_CACHE.exists() else {}
    for batch in chunks([t for t in titles if t not in cache], 20):
        d = get("https://lt.wikipedia.org/w/api.php", {"action": "query", "prop": "revisions", "rvprop": "content",
                "rvslots": "main", "redirects": 1, "titles": "|".join(batch)})["query"]
        alias = {}
        for k in ("normalized", "redirects"):
            for x in d.get(k, []):
                alias[x["to"]] = alias.get(x["from"], x["from"])
        for page in d["pages"]:
            t = page["title"]
            while t in alias:
                t = alias[t]
            revs = page.get("revisions") or [{}]
            cache[t] = revs[0].get("slots", {}).get("main", {}).get("content", "")
        ARTICLE_CACHE.parent.mkdir(exist_ok=True); ARTICLE_CACHE.write_text(json.dumps(cache, ensure_ascii=False))
    return cache

def confirmed_works(p, text):
    """Keep only works whose title appears in the person's Wikipedia article (or that are marked as checked)."""
    flat = re.sub(r"[„“”\"'’‘«»]", "", text).lower()
    ok = []
    for title, kind in p.get("works", []):
        if title in p.get("worksChecked", []) or re.sub(r"[„“”\"'’‘«»]", "", title).lower() in flat:
            ok.append([title, kind])
        else:
            issue(f"WORK|{p['wiki']}|{title}", f"WORK not in article, left out: {p['wiki']}: {title}")
    return ok

def wikiquote_pages(titles):
    """lt.wikiquote wikitext per page title, fetched fresh each run so new quotes turn up; the cache
    is only a fallback for when Wikiquote can't be reached."""
    cache = json.loads(QUOTE_CACHE.read_text()) if QUOTE_CACHE.exists() else {}
    try:
        for batch in chunks(titles, 20):
            d = get("https://lt.wikiquote.org/w/api.php", {"action": "query", "prop": "revisions", "rvprop": "content",
                    "rvslots": "main", "titles": "|".join(batch)})["query"]
            for page in d["pages"]:
                revs = page.get("revisions") or [{}]
                cache[page["title"]] = revs[0].get("slots", {}).get("main", {}).get("content", "")
        QUOTE_CACHE.parent.mkdir(exist_ok=True); QUOTE_CACHE.write_text(json.dumps(cache, ensure_ascii=False))
    except (urllib.error.URLError, OSError, KeyError) as err:
        print(f"  wikiquote unreachable ({err}), using cached pages", file=sys.stderr)
    return cache

def wiki_plain(x):
    """Wikitext of one line -> plain text."""
    x = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", x, flags=re.S)
    x = re.sub(r"<[^>]+>", "", x)
    for _ in range(3):
        x = re.sub(r"\{\{[^{}]*\}\}", "", x)
    x = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", x)
    x = re.sub(r"\[https?://\S+\s*([^\]]*)\]", r"\1", x)
    x = html.unescape(x.replace("'" * 3, "").replace("'" * 2, "")).replace("­", "")
    return re.sub(r"\s+", " ", x).strip()

def name_stems(entry):
    """Word stems of the person's surname(s) and other names, to spot quotes that name them."""
    words = set()
    for n in [entry["name"], *entry.get("aka", [])]:
        parts = n.split()
        for part in (parts if len(parts) == 1 or n in entry.get("aka", []) else parts[-1:]):
            words |= {w.lower() for w in part.split("-") if len(w) >= 4 and w[0].isupper()}
    return {w[:max(3, len(w) - 2)] for w in words}

def page_quotes(text, entry, skip=()):
    """Quotes by the person from their lt.wikiquote page: numbered lines, outside sections about them
    ("Apie Andrių Kubilių") and outside link lists. Drops quotes that name the person (they'd give the
    answer away), long passages and anything with markup left over. Returns [[quote, source or None]]."""
    stems, sec, out = name_stems(entry), "", []
    for line in text.splitlines():
        m = re.match(r"^(=+)\s*(.*?)\s*=+\s*$", line)
        if m:
            sec = m.group(2); continue
        if not re.match(r"^[#*](?![#:*])", line):
            continue
        if re.match(r"(?i)^(nuorodos|šaltiniai|literatūra|taip pat|išorinės)", sec) or re.match(r"^Apie\s+(\w\.\s*)*[A-ZĄČĘĖĮŠŲŪŽ]", sec):
            continue
        q, src = wiki_plain(line[1:]), None
        m = re.match(r"^(.*?[.!?…“”»])\s*[–—-]\s*(.+)$", q)
        if m and len(m.group(2)) < 120:
            q, src = m.group(1).strip(), m.group(2).strip(" .") or None
        q = re.sub(r"\s*\([^()]*\)$", "", q).strip(" „“\"")  # an editor's note after the quote: "(pasakė…)"
        while q.count("“") > q.count("„"):  # a closing mark left over from the page's own quoting
            i = q.rindex("“"); q = q[:i] + q[i + 1:]
        low = re.findall(r"\w+", q.lower())
        if not 30 <= len(q) <= 220 or re.search(r"\[\[|\]\]|\{\{|\||https?:", q) or any(w.startswith(st) for w in low for st in stems):
            continue
        if any(q.startswith(x) for x in skip):
            continue
        out.append([q, src])
    return out[:QUOTES_KEPT]

IMG_REFUSED = 0  # consecutive rate-limit refusals; after a few we stop asking this run
IMG_WAIT_BUDGET = 20 * 60  # seconds this run may spend waiting out image rate limits

def thumb_urls(files):
    """Commons file name -> address of a standard-size thumbnail, 50 files per API call."""
    out = {}
    for batch in chunks(sorted(set(files))):
        d = get("https://commons.wikimedia.org/w/api.php", {"action": "query", "prop": "imageinfo", "iiprop": "url",
                "iiurlwidth": 330, "titles": "|".join("File:" + f for f in batch)})["query"]
        alias = {x["to"]: x["from"] for x in d.get("normalized", [])}
        for page in d["pages"]:
            url = ((page.get("imageinfo") or [{}])[0]).get("thumburl")
            if url:
                t = alias.get(page["title"], page["title"])
                out[t.split(":", 1)[1]] = url
    return out

def download_thumb(file_name, dest, url):
    """Save a cropped, resized JPEG portrait; skip if it already exists.
    Rate limits are waited out for up to IMG_WAIT_BUDGET in all; after that, three refusals in a row
    leave the rest for the next run."""
    global IMG_REFUSED
    if dest.exists():
        return True
    if IMG_REFUSED >= 3 or "--no-images" in sys.argv:
        return False
    from PIL import Image, ImageOps
    # url comes from thumb_urls(): a standard, cached size, which Wikimedia serves far more freely
    # than Special:FilePath redirects.
    if not url:
        print("  image skipped:", file_name, "(no such file on Commons)", file=sys.stderr)
        return False
    global IMG_WAIT_BUDGET
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read()
            IMG_REFUSED = 0
            time.sleep(1)  # be gentle
            break
        except urllib.error.HTTPError as e:
            # Wait out a rate limit while this run's budget lasts; otherwise leave it for the next run.
            wait = min(int(e.headers.get("Retry-After") or 30), 120)
            if e.code == 429 and attempt < 2 and wait <= IMG_WAIT_BUDGET:
                IMG_WAIT_BUDGET -= wait
                time.sleep(wait)
                continue
            IMG_REFUSED += e.code == 429
            print("  image skipped:", file_name, e.code, "(stopping image downloads for this run)" if IMG_REFUSED >= 3 else "", file=sys.stderr)
            time.sleep(5)
            return False
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    w, h = im.size
    # crop to 4:5, keeping the top (faces are usually in the upper part of portraits)
    th = min(h, int(w * 5 / 4)); tw = min(w, int(th * 4 / 5))
    left = (w - tw) // 2; top = max(0, min(int(h * 0.08), h - th)) if h > th else 0
    im = im.crop((left, top, left + tw, top + th)).resize((THUMB_W, int(THUMB_W * 5 / 4)), Image.LANCZOS)
    IMG_DIR.mkdir(exist_ok=True)
    im.save(dest, "JPEG", quality=82, optimize=True, progressive=True)
    time.sleep(1)
    return True

def main():
    people = json.loads(SRC.read_text())
    qids = qids_for_titles([p["wiki"] for p in people])
    entities(list(qids.values()), sitelinks=True)
    prefetch_places([v["id"] for q in qids.values() for v in claims(ENT[q], "P19")])
    out, missing = [], []
    for p in people:
        q = qids.get(p["wiki"])
        if not q:
            missing.append(p["wiki"]); continue
        e = ENT[q]
        births = claims(e, "P569")
        if len({year(b) for b in births}) > 1:
            print("  note: several birth years for", p["wiki"], [year(b) for b in births], file=sys.stderr)
        deaths = claims(e, "P570")
        places = claims(e, "P19")
        place = region = country = None
        if places:
            pe = entities([places[0]["id"]])[0]
            place = label(pe)
            region, country = county_and_country(places[0]["id"])
            if len(places) > 1:
                print("  note: several birthplaces for", p["wiki"], [label(x) for x in entities([v["id"] for v in places])], file=sys.stderr)
        g = claims(e, "P21")
        imgs = claims(e, "P18")
        entry = {
            "id": q,
            "name": p.get("name") or label(e) or p["wiki"],
            "gender": "f" if g and g[0]["id"] == "Q6581072" else "m",
            "field": p["field"],
            "roles": p["roles"],
            "born": year(births[0]) if births else None,
            "bornDate": day(births[0]) if births else None,
            "died": year(deaths[0]) if deaths else None,
            "place": place,
            "region": region if country == "Lietuva" else None,
            "country": country,
            "img": imgs[0] if imgs else None,  # Commons file name; replaced by a local path below
            "clue": p["clue"],
            "aka": p.get("aka", []),
            "fame": editions(e),  # replaced by fame_scores() below
        }
        if p.get("emoji"):
            entry["emoji"] = p["emoji"]
        # manual overrides in people.json win over Wikidata
        for k in ("born", "bornDate", "died", "place", "region", "country", "gender", "img"):
            if k in p:
                entry[k] = p[k]
        out.append(entry)
    # Portraits: artifact pages may only load their own files, so keep local copies + credits.
    credits = commons_credits([e["img"] for e in out if e["img"] and not e["img"].startswith("img/")])
    urls = {} if "--no-images" in sys.argv else thumb_urls([e["img"] for e in out if e["img"] and not e["img"].startswith("img/")
                       and not (IMG_DIR / f"{e['id']}.jpg").exists()])
    for e in out:
        f = e["img"]
        if not f or f.startswith("img/"):
            continue
        dest = IMG_DIR / f"{e['id']}.jpg"
        if download_thumb(f, dest, urls.get(f)):
            e["img"] = f"img/{dest.name}"
            e["credit"] = credits.get(f.replace("_", " ")) or credits.get(f)
        else:
            e["img"] = None
    texts = intros([p["wiki"] for p in people])
    for p, e in zip([p for p in people if p["wiki"] in qids], out):
        for w in cross_check(e, texts.get(p["wiki"], "")):
            about = "place" if w.startswith("born in ") else "born"  # "born in Kaunas but…" / "born 1926 but…"
            if about not in p:
                issue(f"CHECK|{p['wiki']}|{about}", f"CHECK {e['name']}: {w}")
    texts = articles([p["wiki"] for p in people if p.get("works")])
    for p, e in zip([p for p in people if p["wiki"] in qids], out):
        works = confirmed_works(p, texts.get(p["wiki"], ""))
        if works:
            e["works"] = works
    wq = {e["id"]: ENT[e["id"]].get("sitelinks", {}).get("ltwikiquote", {}).get("title") for e in out}
    pages = wikiquote_pages(sorted(t for t in wq.values() if t))
    # a page that couldn't be fetched (and isn't cached) keeps the quotes from the last build
    prev = {}
    if OUT.exists():
        m = re.search(r"window\.PEOPLE = (\[.*\]);", OUT.read_text(), re.S)
        prev = {x["id"]: x for x in json.loads(m.group(1))} if m else {}
    for p, e in zip([p for p in people if p["wiki"] in qids], out):
        if wq[e["id"]] and wq[e["id"]] not in pages and prev.get(e["id"], {}).get("quotes"):
            e["quotes"], e["quotePage"] = prev[e["id"]]["quotes"], prev[e["id"]]["quotePage"]
            continue
        qs = page_quotes(pages.get(wq[e["id"]]) or "", e, p.get("quotesSkip", [])) if wq[e["id"]] else []
        if len(qs) >= QUOTES_MIN:
            e["quotes"], e["quotePage"] = qs, wq[e["id"]]
    print(f"quotes: {sum(1 for e in out if e.get('quotes'))} people with {QUOTES_MIN}+ quotes from lt.wikiquote")
    fame_scores(out, [p["wiki"] for p in people if p["wiki"] in qids])
    for t in missing:
        issue(f"MISSING|{t}", f"MISSING on lt.wikipedia: {t}")
    for e in out:
        if not (e["born"] and e["place"]):
            issue(f"INCOMPLETE|{e['id']}", f"INCOMPLETE (no birth year or place): {e['name']}")
    stop_on_new_issues()
    write_schedule(out)
    OUT.write_text("// Generated by scripts/build_data.py: edit scripts/people.json, then re-run.\nwindow.PEOPLE = "
                   + json.dumps(out, ensure_ascii=False, indent=1) + ";\n")
    print(f"wrote {len(out)} people to {OUT.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
