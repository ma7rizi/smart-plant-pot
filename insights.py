"""Read-only views over the stored readings: why a face is shown, how the day went,
history by date, achievements and which plant suits the pot's spot.

Nothing here decides the plant's state: rules.py does. These helpers only look
at what rules.py decided and at the numbers the pot sent.
"""

import statistics
import time
from datetime import datetime, timedelta

import rules

# The pot's thresholds, in the same order as rules.POT_RULES. tests/test_rules.py checks they match.
POT_THRESHOLDS = [
    ("SLEEPY", "light", "<", 10),
    ("THIRSTY", "soil", "<", 25),
    ("OVERWATERED", "soil", ">", 85),
    ("HOT", "temp", ">", 30),
    ("COLD", "temp", "<", 15),
]
FACES = [f for f, *_ in POT_THRESHOLDS] + ["HAPPY"]
MAX_GAP = 120   # seconds; a longer gap between readings means the pot was off, so it is not counted


def pot_face(r):
    """The face the pot's own screen shows for a reading (first matching rule, same order as the firmware)."""
    for face, _mood, _state, _s, _d, test in rules.POT_RULES:
        if test(r):
            return face
    return "HAPPY"


def explain(reading, ev, profile_id):
    """Which rule picked the face, the measured value against its threshold, and the healthy range."""
    if not reading or not ev:
        return None
    profile = rules.PROFILES[profile_id]
    checks = []
    fired = None
    for face, sensor, op, limit in POT_THRESHOLDS:
        value = reading[sensor]
        hit = value < limit if op == "<" else value > limit
        checks.append({"face": face, "sensor": sensor, "op": op, "threshold": limit, "value": value, "match": hit})
        if hit and fired is None:
            fired = checks[-1]
    sensors = {s: {"value": reading[s], "ideal": list(profile[s]["ideal"]), "ok": list(profile[s]["ok"]),
                   "level": ev["levels"][s]["level"], "dir": ev["levels"][s]["dir"],
                   "resting": bool(ev["levels"][s].get("resting"))} for s in rules.SENSORS}
    # With another plant profile the website rates each sensor against that plant's ranges;
    # the worst sensor decides the state (rules.evaluate). Name it so the card can say why.
    worst = max(rules.SENSORS, key=lambda s: (rules.RANK[ev["levels"][s]["level"]], rules.WEIGHTS[s]))
    return {
        "pot_face": fired["face"] if fired else "HAPPY",
        "fired": fired, "checks": checks, "sensors": sensors,
        "pot_rules": bool(profile.get("pot_rules")), "state": ev["state"], "mood": ev["mood"],
        "worst": worst if ev["levels"][worst]["level"] != "good" else None, "score": ev["score"],
    }


def _rows(db, since=None, until=None, by="received_at", cols="ts, received_at, soil, temp, humidity, light, state, score"):
    sql, args = f"SELECT {cols} FROM readings", []
    cond = []
    if since is not None:
        cond.append(f"{by} >= ?"); args.append(since)
    if until is not None:
        cond.append(f"{by} < ?"); args.append(until)
    if cond:
        sql += " WHERE " + " AND ".join(cond)
    return db.execute(sql + " ORDER BY id", args).fetchall()


def face_time(rows):
    """Seconds spent in each face, counting the real time between readings."""
    out = {f: 0.0 for f in FACES}
    for a, b in zip(rows, rows[1:]):
        gap = b["received_at"] - a["received_at"]
        if 0 < gap <= MAX_GAP:
            out[pot_face(a)] += gap
    return out


def summary(db, hours=24, now=None):
    """Last `hours` of readings: min/max/average per sensor, waterings and time in each face."""
    now = now or time.time()
    rows = _rows(db, since=now - hours * 3600)
    if not rows:
        return {"count": 0, "hours": hours}
    stats = {}
    for s in rules.SENSORS:
        vals = [r[s] for r in rows]
        stats[s] = {"min": round(min(vals), 1), "max": round(max(vals), 1), "avg": round(sum(vals) / len(vals), 1)}
    waterings = db.execute("SELECT received_at FROM events WHERE title = 'Watered' AND received_at >= ? ORDER BY id",
                           (now - hours * 3600,)).fetchall()
    last = db.execute("SELECT received_at FROM events WHERE title = 'Watered' ORDER BY id DESC LIMIT 1").fetchone()
    ft = face_time(rows)
    total = sum(ft.values()) or 1
    scores = [r["score"] for r in rows]
    return {
        "count": len(rows), "hours": hours, "sensors": stats,
        "score": {"min": min(scores), "max": max(scores), "avg": round(sum(scores) / len(scores))},
        "waterings": len(waterings), "last_watered": last["received_at"] if last else None,
        "faces": {f: round(100 * v / total) for f, v in ft.items() if v},
        "minutes": {f: round(v / 60) for f, v in ft.items() if v},
        "healthy_share": round(100 * sum(r["state"] == "healthy" for r in rows) / len(rows)),
    }


def days(db, limit=None):
    """One entry per day of the pot's clock: average health, share of healthy readings and faces seen."""
    out = {}
    for r in _rows(db, cols="ts, soil, temp, humidity, light, state, score"):
        d = r["ts"][:10]
        e = out.setdefault(d, {"date": d, "n": 0, "score": 0, "healthy": 0, "faces": {}, "temp_max": -99, "soil_min": 999,
                               "first": r["ts"], "last": r["ts"]})
        e["last"] = r["ts"]
        e["n"] += 1
        e["score"] += r["score"]
        e["healthy"] += r["state"] == "healthy"
        f = pot_face(r)
        e["faces"][f] = e["faces"].get(f, 0) + 1
        e["temp_max"] = max(e["temp_max"], r["temp"])
        e["soil_min"] = min(e["soil_min"], r["soil"])
    result = []
    for e in sorted(out.values(), key=lambda e: e["date"]):
        result.append({"date": e["date"], "readings": e["n"], "score": round(e["score"] / e["n"]),
                       "healthy": round(100 * e["healthy"] / e["n"]), "faces": e["faces"],
                       "temp_max": round(e["temp_max"], 1), "soil_min": round(e["soil_min"], 1),
                       "hours": round((_hour_of(e["last"]) - _hour_of(e["first"])), 1)})
    return result[-limit:] if limit else result


# ---- history by date range ---------------------------------------------------
RANGES = {"today": 1, "7d": 7, "30d": 30}
MAX_POINTS = 1500


def history_range(db, rng, start=None, end=None):
    """Readings for today / 7 days / 30 days / a custom range of the pot's clock, thinned to MAX_POINTS."""
    if rng == "custom":
        lo, hi = start, (datetime.fromisoformat(end) + timedelta(days=1)).date().isoformat()
    else:
        last = db.execute("SELECT ts FROM readings ORDER BY id DESC LIMIT 1").fetchone()
        top = datetime.fromisoformat(last["ts"]) if last else datetime.now()
        lo = (top.date() - timedelta(days=RANGES[rng] - 1)).isoformat()
        hi = (top.date() + timedelta(days=1)).isoformat()
    rows = db.execute("SELECT ts, received_at, soil, temp, humidity, light, state, score FROM readings "
                      "WHERE ts >= ? AND ts < ? ORDER BY id", (lo, hi)).fetchall()
    step = max(1, -(-len(rows) // MAX_POINTS))
    picked = [dict(r) for r in rows[::step]]
    # Waterings are stored with the server's time; place each at the nearest reading of the pot's clock.
    waterings = []
    if rows:
        ev = db.execute("SELECT received_at FROM events WHERE title='Watered' AND received_at BETWEEN ? AND ?",
                        (rows[0]["received_at"], rows[-1]["received_at"] + 1)).fetchall()
        i = 0
        for e in ev:
            while i < len(rows) - 1 and rows[i]["received_at"] < e["received_at"]:
                i += 1
            waterings.append(rows[i]["ts"])
    for p in picked:
        p.pop("received_at", None)
    return {"readings": picked, "waterings": waterings, "from": lo, "to": hi, "total": len(rows)}


# ---- achievements -------------------------------------------------------------
BADGES = [
    ("first_watering", "drop"), ("first_reading", "leaf"), ("readings_1000", "chart"),
    ("happy_7", "sun"), ("perfect_day", "check"), ("heat_wave", "thermo"), ("cold_snap", "cloud"),
    ("rescuer", "shield"), ("night_owl", "moon"), ("chatterbox", "chat"), ("diarist", "book"),
    ("week_one", "calendar"), ("quiz_master", "star"), ("challenger", "trophy"),
]


def compute_badges(db):
    """Which badges the stored data earns. Returns {key: earned_at (unix time)}."""
    earned = {}
    first = db.execute("SELECT received_at FROM readings ORDER BY id LIMIT 1").fetchone()
    if first:
        earned["first_reading"] = first["received_at"]
    row = db.execute("SELECT received_at FROM readings ORDER BY id LIMIT 1 OFFSET 999").fetchone()
    if row:
        earned["readings_1000"] = row["received_at"]
    w = db.execute("SELECT received_at FROM events WHERE title='Watered' ORDER BY id LIMIT 1").fetchone()
    if w:
        earned["first_watering"] = w["received_at"]

    # Walk the readings once: survived heat / cold (back to HAPPY after the face), rescued from thirst.
    seen = {"HOT": False, "COLD": False, "THIRSTY": False}
    for r in db.execute("SELECT received_at, soil, temp, humidity, light FROM readings ORDER BY id"):
        f = pot_face(r)
        if f in seen:
            seen[f] = True
        elif f == "HAPPY":
            for face, key in (("HOT", "heat_wave"), ("COLD", "cold_snap"), ("THIRSTY", "rescuer")):
                if seen[face] and key not in earned:
                    earned[key] = r["received_at"]
            seen = dict.fromkeys(seen, False)

    ds = days(db)
    streak = 0
    for i, d in enumerate(ds):
        prev = ds[i - 1]["date"] if i else None
        consecutive = prev and (datetime.fromisoformat(d["date"]) - datetime.fromisoformat(prev)).days == 1
        happy = d["healthy"] >= 60 and d["readings"] >= 10
        streak = (streak + 1 if consecutive else 1) if happy else 0
        if streak >= 7 and "happy_7" not in earned:
            earned["happy_7"] = _day_end(db, d["date"])
        if d["healthy"] >= 95 and d["readings"] >= 50 and d["hours"] >= 20 and "perfect_day" not in earned:
            earned["perfect_day"] = _day_end(db, d["date"])
    if len(ds) >= 7:
        earned["week_one"] = _day_end(db, ds[6]["date"])

    late = db.execute("SELECT created_at FROM chat_messages WHERE role='user' AND tz_hour BETWEEN 0 AND 3 "
                      "ORDER BY id LIMIT 1").fetchone()
    if late:
        earned["night_owl"] = late["created_at"]
    c = db.execute("SELECT created_at FROM chat_messages WHERE role='user' ORDER BY id LIMIT 1 OFFSET 9").fetchone()
    if c:
        earned["chatterbox"] = c["created_at"]
    d = db.execute("SELECT created_at FROM diary_entries ORDER BY id LIMIT 1").fetchone()
    if d:
        earned["diarist"] = d["created_at"]
    q = db.execute("SELECT created_at FROM quiz_results WHERE score = total ORDER BY id LIMIT 1").fetchone()
    if q:
        earned["quiz_master"] = q["created_at"]
    c = db.execute("SELECT done_at FROM challenges ORDER BY done_at LIMIT 1").fetchone()
    if c:
        earned["challenger"] = c["done_at"]
    return earned


def _hour_of(ts):
    return int(ts[11:13]) + int(ts[14:16]) / 60


def _day_end(db, date):
    r = db.execute("SELECT received_at FROM readings WHERE ts < ? ORDER BY id DESC LIMIT 1",
                   ((datetime.fromisoformat(date) + timedelta(days=1)).date().isoformat(),)).fetchone()
    return r["received_at"] if r else time.time()


# ---- which plant suits this spot ------------------------------------------------
def spot_ranking(db, sample_days=7):
    """Rank the plant profiles by how much of the pot's real (daytime) conditions fall in their ranges."""
    last = db.execute("SELECT ts FROM readings ORDER BY id DESC LIMIT 1").fetchone()
    if not last:
        return {"readings": 0, "ranking": []}
    since = (datetime.fromisoformat(last["ts"]) - timedelta(days=sample_days)).isoformat()
    rows = db.execute("SELECT ts, temp, humidity, light FROM readings WHERE ts >= ? ORDER BY id", (since,)).fetchall()
    rows = rows[::max(1, len(rows) // 3000)]
    day = [r for r in rows if not rules.is_night(int(r["ts"][11:13]))]
    if len(rows) < 20 or not day:
        return {"readings": len(rows), "ranking": []}
    seen = {"light": statistics.median(r["light"] for r in day),
            "temp": round(sum(r["temp"] for r in rows) / len(rows), 1),
            "humidity": round(sum(r["humidity"] for r in rows) / len(rows), 1)}

    def share(values, spec):
        ideal = sum(spec["ideal"][0] <= v <= spec["ideal"][1] for v in values)
        ok = sum(spec["ok"][0] <= v <= spec["ok"][1] for v in values)
        return (ideal + 0.5 * (ok - ideal)) / len(values)

    ranking = []
    for pid, p in rules.PROFILES.items():
        if p.get("pot_rules"):
            continue   # the pot's own rules are not a plant
        parts = {"light": share([r["light"] for r in day], p["light"]),
                 "temp": share([r["temp"] for r in rows], p["temp"]),
                 "humidity": share([r["humidity"] for r in rows], p["humidity"])}
        # Soil is left out on purpose: the owner controls watering, the spot does not.
        score = round(100 * (0.5 * parts["light"] + 0.35 * parts["temp"] + 0.15 * parts["humidity"]))
        ranking.append({"id": pid, "name": p["name"], "score": score,
                        "parts": {k: round(100 * v) for k, v in parts.items()}})
    ranking.sort(key=lambda x: -x["score"])
    return {"readings": len(rows), "days": sample_days, "seen": seen, "ranking": ranking}


def faces_for_profile(pid):
    """Pot faces a plant tends to show when kept in its own ideal range (the pot judges with fixed thresholds)."""
    p = rules.PROFILES[pid]
    faces = []
    for face, sensor, op, limit in POT_THRESHOLDS:
        lo, hi = p[sensor]["ideal"]
        if face == "SLEEPY":
            continue   # every plant sleeps at night
        if (op == "<" and lo < limit) or (op == ">" and hi > limit):
            faces.append(face)
    return faces
