# Litdle 🇱🇹

**Atspėk dienos lietuvį.** A daily guessing game in the style of Loldle, Marveldle and Wordle, built around famous Lithuanians: presidents, singers, basketball legends, actors, writers, comedians and historical figures.

Plain HTML, CSS and JavaScript. No build step, no dependencies, no server. Open `index.html` or host the folder anywhere (GitHub Pages works as is).

## How to play

Each day everyone gets the same hidden person, and a new one arrives at midnight Lithuanian time. You type a name, pick it from the autocomplete and submit it. A row of cards then flips open, comparing your guess with the answer:

| Card | Green | Orange | Red |
|---|---|---|---|
| **Lytis** (gender) | same | – | different |
| **Sritis** (field: Politika, Muzika, Sportas, Kinas ir teatras, TV ir humoras, Literatūra, Istorija, Mokslas, Menas) | same | – | different |
| **Veikla** (roles, e.g. Prezidentas, Krepšininkas, TV vedėjas) | identical set | at least one shared | none shared |
| **Gimė** (birth year + current age, with ↑ / ↓ arrow) | same year | within 5 years | further off |
| **Gimtinė** (birthplace, with county) | same place | same county (or same foreign country) | different |
| **Statusas** (alive / deceased) | same | – | different |

Guesses are unlimited; the goal is to need as few as possible. After 4 guesses a written **clue** unlocks, after 8 the **initials** (`A_____ S______`), and after 12 a **blurred photo** that sharpens with every further guess.

### Features
- **Daily mode** with a puzzle number, countdown to the next person and yesterday's answer. Daily answers are drawn from the best-known people, so they stay guessable.
- **Endless mode** that deals from a shuffled deck (crypto RNG): everyone comes up once before anyone repeats, and today's daily answer is never dealt. You can choose a difficulty (*Žinomiausi*, the best-known half, or *Visi*, everyone) and a field (Sportas, Muzika, Politika…), skip a person or give up, and it has its own stats.
- **Share button** that copies an emoji grid without spoilers:
  ```
  Litdle #12 🇱🇹
  Atspėjau per 4 spėjimus

  🟩🟥🟧⬆️🟥🟩
  🟩🟩🟥⬇️🟧🟩
  🟩🟩🟧⬆️🟩🟩
  🟩🟩🟩🟩🟩🟩
  ```
- **Stats** for both modes: wins, average guesses, streaks, guess distribution (kept in `localStorage`).
- **Diacritic-insensitive search** that highlights the match: `sarunas` finds *Šarūnas*, and aliases work (`Donatas Montvydas` → Donny Montell).
- **Portraits** stored locally in `img/` (240×300 JPEG crops from Wikimedia Commons), with an author and licence credit for every photo.
- **Phone layout:** each guess becomes a compact card (portrait and name, then 6 labelled tiles), so there's no sideways scrolling.
- Confetti on a win, keyboard navigation, and reduced motion respected.

## Data

178 people. Each one's **gender, birth date, birthplace, county and portrait come from Wikidata and Commons**, not from memory. The **field, roles and clue** are written by hand.

```
scripts/people.json     ← edit this: lt.wikipedia title, field, roles, clue (+ optional overrides)
scripts/build_data.py   ← fetches Wikidata facts and writes js/data.js
js/data.js              ← generated, don't edit by hand
js/schedule.js          ← generated daily answers, one per day (past days, today and tomorrow are never changed)
img/Q….jpg              ← generated portrait crops (+ author/licence in data.js)
```

**Fame.** Each person gets a `fame` score: the number of Wikipedia language editions with an article about them. Daily answers come from the best-known 65% (`DAILY_FAME_SHARE`), and endless mode's *Žinomiausi* uses the top half.

**Cross-check.** Wikidata is sometimes wrong about Lithuanian birthplaces (it once had Jurga Šeduikytė born in Telšiai instead of Klaipėda). The builder compares each birth year and birthplace with the opening line of the person's lt.wikipedia article and prints `CHECK` lines where they disagree. Fix those with an override in `people.json` (e.g. `"place": "Klaipėda", "region": "Klaipėdos"`); an overridden field is no longer reported.

The script caches Wikidata responses in `scripts/.cache/` and skips portraits that already exist. Wikimedia rate-limits heavily, so a first run can take a while. Just run it again if a few images fail.

To add a person, append an entry to `scripts/people.json` and run `python3 scripts/build_data.py`:

```json
{"wiki": "Arvydas Sabonis", "field": "Sportas", "roles": ["basketball"],
 "clue": "Olimpinis čempionas (1988), vėliau žaidęs „Portland Trail Blazers“."}
```

- `wiki` is the exact lt.wikipedia.org article title. Disambiguated names need the suffix, e.g. `"Saulius Sondeckis (1928)"`.
- `roles` are keys from the `ROLES` table at the top of `js/game.js`, which holds the masculine and feminine label for each key. Add a new key there if needed.
- Optional fields: `name` (display name), `aka` (search aliases), and overrides for `born`, `bornDate`, `died`, `place`, `region`, `country`, `gender`, `img` when Wikidata is wrong or clumsy.
- The clue should help without simply giving the name away.

Rebuilding keeps the whole schedule in `js/schedule.js` as it is (dropping only people who left the daily pool) and adds days at the end if it is short. After adding people, run `python3 scripts/build_data.py --replan` to work them in: it keeps every day up to tomorrow and re-plans the days after that (no repeats until the pool is used up). Days past the end of the schedule fall back to a seeded shuffle (`SHUFFLE_SEED` in `js/game.js`).

## Ideas for later
- A "Kas pasakė?" quote mode and a blurred-photo mode, like Loldle's extra modes.
- Difficulty tiers so household names come up more often than niche figures.
- An English interface toggle.
- Even more people: influencers, YouTubers and current sports stars.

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
