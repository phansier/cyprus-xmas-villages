# Cyprus Christmas Villages 2026–27

Map of the Christmas villages with a per-day activity counter, plus a timetable page for each village.

## Run

The pages load JSON with `fetch`, so they need a local web server (opening `index.html` by double-click won't work):

```bash
cd /Users/beriukhov/Downloads/vilages && python3 -m http.server 8765
```

Then open http://localhost:8765

Test helpers: `?today=2026-12-20` pretends it's that date, `?now=18:00` pretends it's that time (for the "now" and past markers).

## Files

| File | What |
|---|---|
| `index.html` | Map + village list for a day (Today / Tomorrow / calendar), tag filter (pick tags to show only those) |
| `index.html#<id>` (e.g. `#lefkara`) | One village's timetable (same page, hash route) |
| `common.js`, `style.css` | Shared code and styles |
| `data/villages.json` | **The single data file**: villages + all activities (parsed once from the PDFs; workshops excluded) |
| `picnic.html`, `picnic.js` | **Picnic sites (beta)**: map + list, opened by the 🔥 button on the main page |
| `data/picnic.json` | Picnic sites (see below) |
| `data/truck.json` | Coca-Cola truck stops, from https://www.coca-cola.com/cy/el/offerings/christmas-truck-tour |

## Categories

`music` 🎵 · `show` 🎭 (dance, theatre, magic, acrobatics…) · `kids` 🧸 (face painting, mascots, Santa…) · `special` ✨ (opening, tree lighting, drone show…) · `other` 📍 (exhibitions, tours, cinema, markets, church services…)

The map counter counts only activities with a start time that match the active filters; "all day" items are listed but not counted.

## Adding a village

Add an object to `villages` in `data/villages.json`:

```json
{"id": "myvillage", "name": "My Village", "short": "My Village", "district": "Limassol",
 "lat": 34.9, "lon": 32.9, "official": false, "label_side": "right",
 "url": "", "pdf": "", "opening_hours": "", "notes": "", "open_dates": []}
```

`official: false` draws a dashed marker. Empty `open_dates` means "unknown" (never shown as closed).
Then add its activities to `events`:

```json
{"village": "myvillage", "date": "2026-12-19", "start": "17:00", "end": "19:00",
 "title": "Live music", "description": "", "location": "Square", "category": "music"}
```

## Offline / installable (PWA)

`manifest.webmanifest` + `sw.js` make the site installable ("Add to Home Screen") and usable offline.
- Page and `data/*.json` are fetched **network first**: when online you always get the latest programme / truck schedule; offline you get the last saved copy (an "Offline · saved programme" badge shows).
- JS, CSS, icons and Leaflet come from the cache and refresh in the background (a code change shows on the second load). Bump `VERSION` in `sw.js` when you add files to the precache list.
- The service worker is skipped on localhost unless you add `?sw` to the URL.

Icons: `icons/icon.svg` is the source; PNG sizes were rendered from it.

## Picnic sites (beta)

`picnic.html` shows picnic sites across Cyprus from `data/picnic.json`. Each site:

```json
{"id": "platania", "name": "Platania", "name_el": "Πλατάνια", "district": "Nicosia", "region": "republic",
 "lat": 34.948036, "lon": 32.92907, "official": true, "status": "draft", "checked_on": null,
 "tables": true, "grill": true, "no_fire": false, "water": true, "wc": true, "playground": true,
 "capacity": 2900, "elevation_m": 1120, "notes": "", "sources": ["forestry", "monopatia", "osm"]}
```

- Features (`tables`, `grill`, `no_fire`, `water`, `wc`, `playground`): `true`, `false` or `null` (unknown). Only `true` shows an icon. `wc` was seeded for the 18 sites whose sources mention toilets.
- `status`: every site starts as `"draft"`. After checking a site on the ground, set `"status": "checked"` and `"checked_on": "YYYY-MM-DD"`.
- `official`: on the Cyprus Department of Forests picnic-site list. `tables` was set to `true` for those 45 sites; the rest are unknown.
- `id` must stay stable: issue links use it. Open a site directly with `picnic.html#<id>`.

Corrections and new sites come in as GitHub issues (label `picnic`), from the forms in `.github/ISSUE_TEMPLATE/`. The map's "Suggest a correction" button pre-fills the form with the site's id, name, coordinates and features (ticked `[x]` = has it, unticked = doesn't).

### Applying an issue

1. Read the issue; edit its text if something needs fixing (the features list is applied exactly as ticked).
2. Comment `/apply` on it, or `/apply checked` if it was checked on the ground (sets `status: "checked"` and today's `checked_on`).
   Only the repo owner's comment does anything; anyone else's is ignored.
3. The **Picnic apply** workflow runs `scripts/picnic_apply.py`, which edits `data/picnic.json`, and opens a PR from `picnic/issue-<n>`. If the issue can't be parsed, it comments the error instead.
4. Review the diff and **approve** the PR. The **Picnic merge** workflow then squash-merges it, which closes the issue.

Run the script by hand: `gh issue view <n> --json number,title,body > issue.json && python3 scripts/picnic_apply.py issue.json [--checked]`.

Sources: Cyprus Department of Forests picnic-site list, monopatia.info, OpenStreetMap (© OpenStreetMap contributors, ODbL) and travel guides, merged December 2026.
