#!/usr/bin/env python3
"""Build js/data.js from scripts/people.json + Wikidata facts.

Hand-written fields (people.json): wiki (lt.wikipedia title), field, roles, clue.
Fetched from Wikidata: name, gender, birth/death dates, birthplace, county
or country, portrait. Run: python3 scripts/build_data.py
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
INTRO_CACHE = ROOT / "scripts" / ".cache" / "intros.json"
SCHEDULE = ROOT / "js" / "schedule.js"
EPOCH = "2026-12-10"        # puzzle #1; must match EPOCH in js/game.js
SCHEDULE_DAYS = 3 * 366     # how far ahead to plan daily answers
DAILY_FAME_SHARE = 0.65     # daily answers come from the best-known 65% (by Wikipedia editions)

def fame(e):
    """How many Wikipedia language editions have an article: a rough, objective 'how famous' score."""
    skip = {"commonswiki", "specieswiki", "metawiki", "wikidatawiki", "sourceswiki"}
    return sum(1 for k in e.get("sitelinks", {}) if re.fullmatch(r"[a-z_]+wiki", k) and k not in skip)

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
    return out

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

def write_schedule(people):
    """Daily answers, one per day from EPOCH. Past days, today and tomorrow never change; the future is
    re-planned from the best-known people, with no repeats until the pool is used up."""
    from datetime import date, datetime
    from zoneinfo import ZoneInfo
    today = datetime.now(ZoneInfo("Europe/Vilnius")).date()
    n_today = (today - date.fromisoformat(EPOCH)).days
    old = []
    if SCHEDULE.exists():
        old = json.loads(re.search(r"ids: (\[.*?\])", SCHEDULE.read_text(), re.S).group(1))
    ranked = sorted(people, key=lambda e: -e["fame"])
    pool = [e["id"] for e in ranked[: max(1, round(len(ranked) * DAILY_FAME_SHARE))]]
    keep = old[: n_today + 2]  # through tomorrow, so a late-evening build never changes it
    if "--replan" not in sys.argv:  # otherwise keep the planned future too, minus anyone no longer in the pool
        keep += [i for i in old[n_today + 2:] if i in set(pool)]
    rng, ids, used = __import__("random").SystemRandom(), list(keep), set(keep)
    while len(ids) < SCHEDULE_DAYS:
        deck = [i for i in pool if i not in used] or pool[:]
        rng.shuffle(deck)
        if ids and deck[0] == ids[-1] and len(deck) > 1:
            deck.append(deck.pop(0))
        ids += deck
        used = set()
    ids = ids[:SCHEDULE_DAYS]
    SCHEDULE.write_text("// Generated by scripts/build_data.py: one daily answer per day from the epoch.\n"
                        "// Past days, today and tomorrow never change; later days are re-planned only with --replan.\n"
                        f"window.SCHEDULE = {{ epoch: \"{EPOCH}\", ids: {json.dumps(ids)} }};\n")
    print(f"schedule: kept {len(keep)} days, planned to day {len(ids)}; daily pool {len(pool)} of {len(people)}")

IMG_REFUSED = 0  # consecutive rate-limit refusals; after a few we stop asking this run

def download_thumb(file_name, dest):
    """Save a cropped, resized JPEG portrait; skip if it already exists.
    Wikimedia rate-limits thumbnails hard, so a refusal is skipped quickly (re-run later to fill gaps)."""
    global IMG_REFUSED
    if dest.exists():
        return True
    if IMG_REFUSED >= 3:
        return False
    from PIL import Image, ImageOps
    url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(file_name.replace(" ", "_")) + f"?width={THUMB_W * 2}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
            data = r.read()
        IMG_REFUSED = 0
    except urllib.error.HTTPError as e:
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
            "fame": fame(e),
        }
        # manual overrides in people.json win over Wikidata
        for k in ("born", "bornDate", "died", "place", "region", "country", "gender", "img"):
            if k in p:
                entry[k] = p[k]
        out.append(entry)
    # Portraits: artifact pages may only load their own files, so keep local copies + credits.
    credits = commons_credits([e["img"] for e in out if e["img"] and not e["img"].startswith("img/")])
    for e in out:
        f = e["img"]
        if not f or f.startswith("img/"):
            continue
        dest = IMG_DIR / f"{e['id']}.jpg"
        if download_thumb(f, dest):
            e["img"] = f"img/{dest.name}"
            e["credit"] = credits.get(f.replace("_", " ")) or credits.get(f)
        else:
            e["img"] = None
    texts = intros([p["wiki"] for p in people])
    for p, e in zip([p for p in people if p["wiki"] in qids], out):
        for w in cross_check(e, texts.get(p["wiki"], "")):
            about = "place" if w.startswith("born in ") else "born"  # "born in Kaunas but…" / "born 1926 but…"
            if about not in p:
                print(f"  CHECK {e['name']}: {w}", file=sys.stderr)
    write_schedule(out)
    if missing:
        print("MISSING on lt.wikipedia:", missing, file=sys.stderr)
    bad = [e["name"] for e in out if not (e["born"] and e["place"])]
    if bad:
        print("INCOMPLETE (no birth year or place):", bad, file=sys.stderr)
    OUT.write_text("// Generated by scripts/build_data.py: edit scripts/people.json, then re-run.\nwindow.PEOPLE = "
                   + json.dumps(out, ensure_ascii=False, indent=1) + ";\n")
    print(f"wrote {len(out)} people to {OUT.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
