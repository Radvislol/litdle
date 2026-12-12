# Litdle 🇱🇹

**Atspėk dienos lietuvį.** A daily guessing game in the style of Loldle, Marveldle and Wordle, built around famous Lithuanians: presidents, singers, basketball legends, actors, writers, comedians and historical figures.

Plain HTML, CSS and JavaScript. No build step, no dependencies, no server. Open `index.html` or host the folder anywhere (GitHub Pages works as is).

## How to play

There are five daily puzzles, numbered 1–5 across the top of the page, each with its own hidden person; new ones arrive at midnight Lithuanian time. Everyone gets the same puzzles on the same day. Everything else (endless mode, earlier days, stats, theme, installing, reporting a mistake) is in the **Meniu** at the top right, so the page itself only shows the puzzle.

| Puzzle | What you see | What opens up as you miss |
|---|---|---|
| **Klasika** | a grid of tiles comparing your guess with the answer (below) | a clue after 4 guesses, initials after 8, a blurred photo after 12 |
| **Emoji** | one of four emoji describing the person | another emoji with each miss |
| **Kūriniai** | one of the person's famous works (book, song, film, play…) | another work with each miss |
| **Nuotrauka** | the portrait at 6 pixels across | a sharper portrait with each miss |
| **Citata** | one thing the person said or wrote (from lt.wikiquote) | another quote with each miss, three in all |

In the emoji, works, photo and quote puzzles the person's field shows after 5 misses and the written clue after 8 (a line under the puzzle says when the next one comes), and a wrong guess from the same field is marked *ta pati sritis*.

In **Klasika**, a row of tiles flips open after each guess:

| Tile | Green | Yellow | Grey |
|---|---|---|---|
| **Lytis** (gender) | same | – | different |
| **Sritis** (field: Politika, Muzika, Sportas, Kinas ir teatras, TV ir humoras, Literatūra, Istorija, Mokslas, Menas) | same | – | different |
| **Veikla** (roles, e.g. Prezidentas, Krepšininkas, TV vedėjas) | identical set | at least one shared | none shared |
| **Amžius** (age; for someone who has died, the age they would be now) with *↑ daugiau* (the hidden person is older) or *↓ mažiau* (younger) | same age | within 5 years | further off |
| **Gimtinė** (birthplace, with county) | same place | same county (or same foreign country) | different |
| **Statusas** (alive / deceased) | same | – | different |

Guesses are unlimited; the goal is to need as few as possible. Hints open by themselves under the input: after 4 guesses a written **clue**, after 8 the **initials** (`A_____ S______`), and after 12 a **blurred photo** that sharpens with every further guess. A line says how many guesses until the next one. A result shared without reaching the first hint says *be užuominų*.

### Features
- **Daily puzzles** with a puzzle number, countdown, yesterday's answer and a green tick on each step you've solved. After a win, *Toliau* takes you to the next unsolved puzzle, and after the fifth, to endless mode. No two puzzles share a person on the same day.
- **Endless mode** (Meniu → *Begalinis režimas*) for every puzzle type. It deals from a shuffled deck (crypto RNG): everyone comes up once before anyone repeats, and today's daily answer for that puzzle is never dealt. A line under the title shows the current choices; *Keisti* opens them: the puzzle, a difficulty (*Tik žinomiausi*, the best-known half, or *Visi*, everyone) and a field (Sportas, Muzika, Politika…). You can also skip a person or give up. Each puzzle type keeps its own endless stats.
- **Archive** (Meniu → *Ankstesni galvosūkiai*): replay any earlier day of the puzzle you're on. Archive games are saved separately, never change streaks or stats, and share as `Litdle #4 (archyvas)`.
- **Share button** that copies an emoji grid without spoilers:
  ```
  Litdle #12
  Atspėjau per 4 spėjimus

  🟩⬜🟨⬆️⬜🟩
  🟩🟩⬜⬇️🟨🟩
  🟩🟩🟨⬆️🟩🟩
  🟩🟩🟩🟩🟩🟩
  ```
  The other puzzles share one line, e.g. `Litdle Emoji #12` and `⬜⬜🟩`.
- **Share as a picture** (*Dalintis paveikslėliu*, under the share button): the same grid drawn as a square-or-taller 1080 px PNG in the site's newspaper style, for Instagram stories or Messenger. Phones open the share sheet with the image; computers download it.
- **Installs like an app and works offline.** `manifest.webmanifest` makes it installable (the menu has an *Įdiegti* button where the browser offers it, and explains Safari's *Į pradžios ekraną* on iPhone). `sw.js` keeps a copy of the game: pages and scripts come from the network when it answers within 4 seconds and from the cache otherwise, and after the first visit every portrait is cached in the background, so all puzzles work without a connection.
- **Settings** (in the menu): theme (auto, light, dark) and a colour-blind palette that swaps green and yellow for orange and blue, adds ✓ and ≈ marks to the tiles, and uses 🟧🟦 in shared results. Each tile also carries a hidden "sutampa / iš dalies / nesutampa" label for screen readers.
- **Stats** (in the menu) for every puzzle: wins, average guesses, streaks, guess distribution (kept in `localStorage`).
- **Diacritic-insensitive search** that highlights the match: `sarunas` finds *Šarūnas*, and aliases work (`Donatas Montvydas` → Donny Montell).
- **Portraits** stored locally in `img/` (240×300 JPEG crops from Wikimedia Commons), with an author and licence credit for every photo.
- **Phone layout:** each guess becomes a compact card (portrait and name, then 6 labelled tiles), so there's no sideways scrolling.
- Keyboard navigation, and reduced motion respected.
- In the photo puzzle the autocomplete shows initials instead of faces, so it can't be matched against the list.

## Data

310 people. Each one's **gender, birth date, birthplace, county and portrait come from Wikidata and Commons**, not from memory. The **field, roles and clue** are written by hand.

```
scripts/people.json     ← edit this: lt.wikipedia title, field, roles, clue, emoji, works (+ optional overrides)
scripts/build_data.py   ← fetches Wikidata facts and writes js/data.js
js/data.js              ← generated, don't edit by hand
scripts/views.json      ← generated lt.wikipedia page views, used for fame
scripts/accepted_issues.json ← builder warnings checked by a person and left as they are (see below)
js/schedule.js          ← generated daily answers for every puzzle, one per day (past days, today and tomorrow never change)
img/Q….jpg              ← generated portrait crops (+ author/licence in data.js)
img/icon-*.png          ← app icons (192, 512, maskable 512, apple-touch 180)
manifest.webmanifest    ← makes the site installable
sw.js                   ← offline copy of the game (service worker)
js/prefs.js             ← applies the saved theme and palette before the page paints
tests/                  ← data checks (*.test.mjs) and browser tests (browser/*.spec.mjs)
img/preview.png         ← the picture shown when a link is shared (from scripts/preview.html, see below)
.github/ISSUE_TEMPLATE/ ← the form behind the game's "Pastebėjai klaidą? Pranešk" links
```

**Fame.** Each person gets a `fame` score from 0 to 100 that mixes two percentiles: how many Wikipedia language editions have an article about them (40%, how known abroad) and how often their lt.wikipedia article was read in the last 60 days (60%, how known at home). The page views live in `scripts/views.json` and each rebuild averages the new numbers with the old, so a week in the news moves someone only part way. Daily answers come from the best-known 65% (`DAILY_FAME_SHARE`), and endless mode's *Žinomiausi* uses the top half.

**Cross-check.** Wikidata is sometimes wrong about Lithuanian birthplaces (it once had Jurga Šeduikytė born in Telšiai instead of Klaipėda). The builder compares each birth year and birthplace with the opening line of the person's lt.wikipedia article and prints `CHECK` lines where they disagree. Fix those with an override in `people.json` (e.g. `"place": "Klaipėda", "region": "Klaipėdos"`); an overridden field is no longer reported.

**Works are checked too.** A work only reaches the game if its title appears in the person's lt.wikipedia article; the rest are printed as `WORK not in article, left out`. Where the article words it differently (it calls Kudirka "Lietuvos himno autorius" rather than naming *Tautiška giesmė*), list the title in `worksChecked` after checking it yourself.

**New warnings stop the build.** `CHECK` and `WORK` lines, and people missing from lt.wikipedia (`MISSING`) or without a birth year or place (`INCOMPLETE`), are warnings. If one appears that isn't in `scripts/accepted_issues.json`, the builder stops with `STOP: … new warning(s)` and writes neither `js/data.js` nor `js/schedule.js`, so a Wikidata edit can't slip a wrong birthplace or work into the game unnoticed. Fix it in `people.json` and run again, or, if the game is right as it is, run with `--accept` to record every current warning as checked. Accepted warnings that stop occurring are dropped from the file, so they'd stop the build again if they came back.

**Quotes come from lt.wikiquote.** For everyone whose Wikidata entry links to a Lithuanian Wikiquote page, the builder takes the numbered quotes on it, skipping sections about the person (*Apie …*), quotes that name them (they'd give it away), and anything shorter than 30 or longer than 220 characters. It keeps up to 12 per person and fetches the pages afresh on every run, so new quotes turn up by themselves. People with at least 3 make the quote pool (19 so far). The quote's source, if the page gives one, only shows after the round. To drop a bad quote, add its opening words to `quotesSkip` in `people.json`. The game picks three quotes per round, the same three for everyone on a given day.

**Emoji and works are hand-written.** 210 people have four emoji (vaguest first) and 61 have two to four works (best-known last). The emoji pool is everyone with emoji, the works pool everyone with at least one confirmed work, the photo pool the better-known people who have a portrait, and the quote pool everyone with three or more quotes.

The script caches Wikidata responses in `scripts/.cache/` and skips portraits that already exist. Wikimedia rate-limits heavily, so a first run can take a while. Just run it again if a few images fail, or pass `--no-images` to use only the portraits already in `img/`.

To add a person, append an entry to `scripts/people.json` and run `python3 scripts/build_data.py`:

```json
{"wiki": "Arvydas Sabonis", "field": "Sportas", "roles": ["basketball"],
 "clue": "Olimpinis čempionas (1988), vėliau žaidęs „Portland Trail Blazers“."}
```

- `wiki` is the exact lt.wikipedia.org article title. Disambiguated names need the suffix, e.g. `"Saulius Sondeckis (1928)"`.
- `roles` are keys from the `ROLES` table at the top of `js/game.js`, which holds the masculine and feminine label for each key. Add a new key there if needed.
- Optional fields: `emoji` (four emoji, one per reveal; keycap runs like `1️⃣9️⃣6️⃣8️⃣` count as one), `works` (`[["Metai", "poema"], …]`), `worksChecked`, `quotesSkip`, `name` (display name), `aka` (search aliases), and overrides for `born`, `bornDate`, `died`, `place`, `region`, `country`, `gender`, `img` when Wikidata is wrong or clumsy.
- The clue should help without simply giving the name away.

Rebuilding keeps the whole schedule in `js/schedule.js` as it is (dropping only people who left the daily pool) and extends it so it always reaches about three years past today. After adding people, run `python3 scripts/build_data.py --replan` to work them in: it keeps every day up to tomorrow and re-plans the days after that (no repeats until the pool is used up, and nobody from the last half of a pool comes straight back). Days past the end of the schedule fall back to a seeded shuffle (`SHUFFLE_SEED` in `js/game.js`). New puzzles get planned automatically the first time they appear in the builder.

## Publishing and the weekly rebuild

`.github/workflows/site.yml` does both:

- **Every push** to `claude/happy-planck-r2bx7r` runs the tests and, if they pass, publishes the site to GitHub Pages (`index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `img/`).
- **Every Monday** (or by hand: Actions → Site → Run workflow) it runs `scripts/build_data.py`, which refreshes facts from Wikidata, downloads portraits still missing from `img/` and extends the schedules. If the data checks pass, the changes are committed by `github-actions[bot]`, tested and published. The run's summary lists the warnings; if the builder stopped on a new one, the run fails, nothing changes on the site, and the summary says which warning to look at.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Link previews

A link to the game shows a card with `img/preview.png` (1200×630) in Facebook, Messenger, Discord, X and the like. The tags are at the top of `index.html`. To change the picture, edit `scripts/preview.html` and run `node scripts/make_preview.mjs`. Sites keep their copy of a preview for a while; Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) fetches it afresh.

### Visitor counts

Off until you turn them on. They use [GoatCounter](https://www.goatcounter.com): free for a site like this, no cookies, nothing personal stored, so there's no cookie banner to show.

1. Sign up at goatcounter.com and pick a code, e.g. `litdle` (your dashboard is then litdle.goatcounter.com).
2. Put the code in `index.html`: `<meta name="goatcounter" content="litdle">`, then commit and push.

From then on the dashboard shows visits, where people came from, and these events:

- `classic/12/pradeta`: someone made a first guess in puzzle #12 of *Klasika* (likewise `emoji`, `works`, `photo`, `quote`).
- `classic/12/atspeta/4-6`: someone got it in 4–6 guesses (groups: `1`, `2-3`, `4-6`, `7-10`, `11+`).
- `begalinis/classic/atspeta` and `begalinis/classic/pasiduota/<name>`: endless rounds solved, and who people gave up on.

A puzzle with many starts but few `atspeta`, or mostly `11+`, had an answer that's too hard: worth a better clue, or taking that person out of the daily pool. Replays from the archive aren't counted. A line in the footer tells players about the counting once it's on.

### Mistake reports

The answer card and the menu link to a short GitHub form (`.github/ISSUE_TEMPLATE/klaida.yml`) with the person and the puzzle already filled in. Reports arrive as issues in this repository, and GitHub emails you about each one. Players need a GitHub account to send one.

### Your own domain

The game works on any address, but players' streaks and stats are saved per address, so they start from zero after a move. If you want one, move early.

1. Buy the domain, e.g. litdle.lt from a .lt registrar.
2. At the registrar, point it at GitHub Pages:
   - For `litdle.lt` itself: four `A` records, 185.199.108.153, 185.199.109.153, 185.199.110.153 and 185.199.111.153.
   - For `www.litdle.lt`: a `CNAME` to `radvislol.github.io`.
3. In **Settings → Pages → Custom domain**, enter it and save. Once the DNS check passes, tick **Enforce HTTPS**. No `CNAME` file is needed with this workflow. The old github.io address then redirects to the new one.
4. Change `https://radvislol.github.io/litdle/` in the `canonical` and `og:` tags of `index.html` and the address on `scripts/preview.html`, then re-run `node scripts/make_preview.mjs`.

## Tests

```
npm install             # once: the Playwright test runner (uses Chromium; `npx playwright install chromium` if you have none)
npm test                # everything
npm run test:data       # data checks only, a second or two, no browser
npm run test:browser    # plays the game in Chromium against a local copy of the site
```

The **data checks** (`tests/data.test.mjs`) read `js/data.js` and `js/schedule.js` and fail on: missing or malformed fields, duplicate people, roles with no label, clues that contain the person's surname, portraits without a file or a credit, emoji sets that aren't four different emoji, a schedule that runs out within a year or names someone outside its pool, the same person answering two puzzles on one day or the same puzzle two days running, and files the page or the service worker asks for that don't exist.

The **browser tests** (`tests/browser/`) play every daily puzzle at a fixed date and time, endless mode for every puzzle type and filter, the archive, the settings, the share picture, offline play after one visit, the link preview, the mistake-report link and the visitor counts (against a stand-in for GoatCounter), and check that nothing spills sideways on a small phone or in the tiles. Any error in the page's console fails a test.

## Ideas for later
- More quotes: the quote pool is only as big as lt.wikiquote. Adding pages there (with sources) grows it automatically.
- An English interface toggle.
- Even more people: influencers, YouTubers and current sports stars.
- A native speaker's read-through of the clues and emoji sets.

---

## The original idea, rewritten as a prompt

> Build **Litdle**, a daily browser guessing game in the style of Loldle and Marveldle where players guess a famous Lithuanian: politicians, musicians, athletes, actors, comedians, TV hosts, writers, scientists and historical figures.
>
> **Core loop.** Everyone gets the same hidden person each day (rotating at midnight Europe/Vilnius). The player types a name into a search box with autocomplete (diacritic-insensitive, showing a portrait and field), submits it, and a row of attribute cards flips open one by one. Guesses are unlimited; the aim is the fewest guesses.
>
> **Attribute cards.** Gender · Field · Roles/occupations · Birth year (show age too) · Birthplace · Alive/deceased. Colour each card **green** when it matches exactly, **orange** when it partly matches (shared role, birth year within 5, same county) and **red** otherwise. Birth year shows an **↑/↓ arrow** pointing toward the answer.
>
> **Help when stuck.** A written clue unlocks after 4 guesses and the masked initials after 8.
>
> **After winning.** Show the person's portrait, name and clue, a link to Wikipedia, a spoiler-free emoji share grid, and a countdown to tomorrow. Also show yesterday's answer, local stats (streak, average, distribution) and an endless practice mode.
>
> **Style and tech.** Lithuanian-language UI, dark theme in flag colours (yellow, green, red), mobile first, simple and fast, like the existing "-dle" sites. Static HTML/CSS/JS with no backend. Person data is checked against Wikidata, and adding a person means adding one line.
