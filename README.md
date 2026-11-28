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
