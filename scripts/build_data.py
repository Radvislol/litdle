#!/usr/bin/env python3
"""Build js/data.js from scripts/people.json + Wikidata facts.

Hand-written fields (people.json): wiki (lt.wikipedia title), field, roles, clue.
Fetched from Wikidata: name, gender, birth/death dates, birthplace, county
or country, portrait. Run: python3 scripts/build_data.py
"""
import json, sys, time, urllib.error, urllib.parse, urllib.request, pathlib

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

def entities(ids):
    need = [i for i in dict.fromkeys(ids) if i and i not in ENT]
    for batch in chunks(need):
        d = get("https://www.wikidata.org/w/api.php", {"action": "wbgetentities", "ids": "|".join(batch),
                "props": "labels|claims", "languages": "lt|en"})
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

def main():
    people = json.loads(SRC.read_text())
    qids = qids_for_titles([p["wiki"] for p in people])
    entities(list(qids.values()))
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
            "img": ("https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(imgs[0].replace(" ", "_")) + "?width=160") if imgs else None,
            "clue": p["clue"],
            "aka": p.get("aka", []),
        }
        # manual overrides in people.json win over Wikidata
        for k in ("born", "bornDate", "died", "place", "region", "country", "gender", "img"):
            if k in p:
                entry[k] = p[k]
        out.append(entry)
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
