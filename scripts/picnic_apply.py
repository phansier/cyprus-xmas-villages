#!/usr/bin/env python3
"""Apply a picnic-site GitHub issue to data/picnic.json.

Usage: picnic_apply.py ISSUE_JSON [--checked] [--data data/picnic.json]

ISSUE_JSON holds {"number", "title", "body"} (gh issue view N --json number,title,body).
The body is GitHub issue-form markdown from .github/ISSUE_TEMPLATE/picnic-site.yml
(correction) or picnic-new-site.yml (new site).

--checked marks the site "checked" with today's date. Prints a markdown summary of the
change on stdout. Exits 1 with a message on stderr if the issue can't be applied.
"""
import argparse, datetime, json, re, sys, unicodedata

# key, icon, words that identify the line (lower case). Keep in step with FEATS in picnic.js.
FEATS = [
    ("tables", "🪑", ["table"]),
    ("grill", "🔥", ["grill", "barbecue", "bbq"]),
    ("no_fire", "🚫", ["no fire"]),
    ("water", "💧", ["water"]),
    ("wc", "🚻", ["wc", "toilet"]),
    ("playground", "🛝", ["playground"]),
]
LAT, LON = (34.4, 35.8), (32.2, 34.7)  # Cyprus, with a margin


class Bad(Exception):
    pass


def sections(body):
    """'### Label' sections of an issue-form body -> {label: text}; '_No response_' -> ''."""
    out, cur = {}, None
    for line in body.replace("\r\n", "\n").split("\n"):
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m:
            cur = m.group(1)
            out[cur] = []
        elif cur is not None:
            out[cur].append(line)
    return {k: ("" if "\n".join(v).strip() == "_No response_" else "\n".join(v).strip()) for k, v in out.items()}


def field(sec, *prefixes):
    for k, v in sec.items():
        if any(k.lower().startswith(p.lower()) for p in prefixes):
            return v
    return None


def parse_coords(text):
    nums = re.findall(r"-?\d+(?:\.\d+)?", text or "")
    if len(nums) != 2:
        raise Bad(f"Coordinates must be two numbers, lat, lon (got {text!r}).")
    lat, lon = float(nums[0]), float(nums[1])
    if not (LAT[0] <= lat <= LAT[1] and LON[0] <= lon <= LON[1]):
        raise Bad(f"Coordinates {lat}, {lon} are not in Cyprus (lat first, then lon).")
    return round(lat, 6), round(lon, 6)


def parse_features(text):
    """Checklist lines -> {key: True/False}. Features not listed are left out (unchanged)."""
    got = {}
    for line in (text or "").split("\n"):
        m = re.match(r"^\s*[-*]?\s*\[([ xX])\]\s*(.*?)\s*$", line)
        if not m:
            continue
        label = re.sub(r"\(unknown\)", "", m.group(2), flags=re.I).strip()
        low = label.lower()
        keys = [k for k, icon, _ in FEATS if icon in label] or \
               [k for k, _, words in FEATS if any(w in low for w in words)]
        if k := (keys[0] if len(keys) == 1 else None):
            if k in got:
                raise Bad(f"Feature listed twice: {label!r}.")
            got[k] = m.group(1) != " "
        elif label:
            raise Bad(f"Unknown feature line: {line.strip()!r}.")
    if not got:
        raise Bad("No features checklist found (lines like '- [x] 🪑 Tables').")
    if got.get("grill") and got.get("no_fire"):
        raise Bad("A site can't have both a built-in grill and 'no fire allowed'.")
    return got


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"\(.*?\)", "", s)
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def fmt(v):
    return "unknown" if v is None else ("yes" if v is True else ("no" if v is False else str(v)))


def apply(issue, doc, checked, today):
    sec = sections(issue.get("body") or "")
    sites = doc["sites"]
    changes = []

    def setv(s, k, v):
        if s.get(k) != v:
            changes.append(f"- `{k}`: {fmt(s.get(k))} → {fmt(v)}")
            s[k] = v

    name = (field(sec, "Name") or "").strip()
    if len(name) > 100:
        raise Bad("Name is too long.")
    feats = parse_features(field(sec, "Features"))

    site_id = field(sec, "Site id")
    if site_id is not None:  # correction
        site_id = site_id.strip()
        s = next((x for x in sites if x["id"] == site_id), None)
        if not s:
            raise Bad(f"No site with id {site_id!r} in data/picnic.json.")
        head = f"Correction to **{s['name']}** (`{s['id']}`)"
        if name:
            setv(s, "name", name)
        lat, lon = parse_coords(field(sec, "Coordinates"))
        setv(s, "lat", lat)
        setv(s, "lon", lon)
    else:  # new site
        if not name:
            raise Bad("The new site has no name.")
        lat, lon = parse_coords(field(sec, "Coordinates"))
        place = (field(sec, "Where") or "").strip()
        districts = sorted({x["district"] for x in sites if x.get("district")}, key=len, reverse=True)
        district = next((d for d in districts if d.lower() in place.lower()), None)
        sid, n = slug(name) or f"site-{issue['number']}", 2
        base = sid
        while any(x["id"] == sid for x in sites):
            sid, n = f"{base}-{n}", n + 1
        s = {"id": sid, "name": name, "name_el": None, "name_tr": None, "district": district or place or None,
             "region": "north" if district and district in {x["district"] for x in sites if x["region"] == "north"} else "republic",
             "lat": lat, "lon": lon, "official": False, "status": "draft", "checked_on": None,
             **{k: None for k, _, _ in FEATS}, "capacity": None, "elevation_m": None,
             "notes": f"Place: {place}." if place else "", "sources": ["issue"]}
        sites.append(s)
        sites.sort(key=lambda x: x["name"])
        head = f"New site **{name}** (`{sid}`) at {lat}, {lon}"
        changes.append(f"- district: {s['district']}, region: {s['region']}")
    for k, v in feats.items():
        setv(s, k, v)
    if s.get("grill") and s.get("no_fire"):
        raise Bad("After this change the site would have both a grill and 'no fire allowed'.")
    if checked:
        setv(s, "status", "checked")
        setv(s, "checked_on", today)
    if site_id is not None and not changes:
        raise Bad("The issue matches the current data: nothing to change.")
    doc["updated"] = today
    ev = field(sec, "How do you know")
    return "\n".join([head + f", from #{issue['number']}.", ""] + changes +
                     ([f"\nEvidence: {ev}"] if ev else []))


def write(doc, path):
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("{\n")
        for k in ("source", "updated", "fields"):
            fh.write(f'"{k}": {json.dumps(doc[k], ensure_ascii=False)},\n')
        fh.write('"sites": [\n' + ",\n".join(json.dumps(s, ensure_ascii=False) for s in doc["sites"]) + "\n]}\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("issue_json")
    ap.add_argument("--checked", action="store_true")
    ap.add_argument("--data", default="data/picnic.json")
    a = ap.parse_args()
    issue = json.load(open(a.issue_json, encoding="utf-8"))
    doc = json.load(open(a.data, encoding="utf-8"))
    try:
        summary = apply(issue, doc, a.checked, datetime.date.today().isoformat())
    except Bad as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    write(doc, a.data)
    print(summary)


if __name__ == "__main__":
    main()
