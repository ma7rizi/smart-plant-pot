"""Everyday helpers that act on the readings: when the plant will need water next, sensor fault
detection, an alert when the pot goes quiet, the morning message, "I watered it by hand",
the new-pot setup check and a database backup for the admin.

Nothing here decides the plant's state (rules.py does); these only look at the stored readings.
"""

import json
import os
import sqlite3
import tempfile
import time
from datetime import datetime

from flask import Blueprint, jsonify, request, send_file, session

import lang
import rules
from webutil import check_origin, limited, too_many

OFFLINE_ALERT = 30 * 60     # seconds without a reading before "Pot offline" is sent
FORECAST_ALERT = 3          # hours before the soil reaches the plant's lower limit
CHECK_EVERY = 60            # seconds between background checks
_last_check = [0.0]

# Fault key -> (sensor, English text). Arabic is in lang.py.
FAULTS = {
    "soil_zero": ("soil", "The soil sensor reads 0% all the time. Check that it is in the soil and its three wires are connected."),
    "soil_full": ("soil", "The soil sensor reads 100% all the time. Check its wires, or whether it is sitting in water."),
    "temp_stuck": ("temp", "The temperature has not changed at all for over an hour. The DHT22 may be disconnected."),
    "temp_error": ("temp", "The temperature reading is impossible. Check the DHT22 wiring (data pin D4)."),
    "humidity_stuck": ("humidity", "Air humidity has not changed at all for over an hour. The DHT22 may be disconnected."),
    "light_zero": ("light", "The light sensor reads 0 lux in the middle of the day. Check the BH1750 wiring (SDA D21, SCL D22)."),
}


# ---- watering forecast ---------------------------------------------------------------
def _hours(ts):
    return datetime.fromisoformat(ts).timestamp() / 3600


def predict_watering(db, profile_id):
    """When the soil will reach the plant's lower ideal limit, from how fast it dried since the last watering.
    Times are on the pot's clock (the simulator can run faster than real time)."""
    limit = rules.PROFILES[profile_id]["soil"]["ideal"][0]
    last_w = db.execute("SELECT received_at FROM events WHERE title = 'Watered' ORDER BY id DESC LIMIT 1").fetchone()
    since = last_w["received_at"] + 1 if last_w else 0
    rows = db.execute("SELECT ts, soil FROM readings WHERE received_at >= ? ORDER BY id DESC LIMIT 400", (since,)).fetchall()[::-1]
    if len(rows) < 8:
        return {"status": "learning", "limit": limit}
    soil = rows[-1]["soil"]
    if soil <= limit:
        return {"status": "now", "soil": soil, "limit": limit}
    xs = [_hours(r["ts"]) for r in rows]
    if xs[-1] - xs[0] < 0.5:
        return {"status": "learning", "limit": limit, "soil": soil}
    ys = [r["soil"] for r in rows]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    var = sum((x - mx) ** 2 for x in xs)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / var if var else 0.0   # % per hour
    if slope > -0.05:
        return {"status": "steady", "soil": soil, "limit": limit, "rate": round(slope, 2)}
    hours = (soil - limit) / -slope
    at = datetime.fromisoformat(rows[-1]["ts"]).timestamp() + hours * 3600
    return {"status": "forecast", "soil": soil, "limit": limit, "rate": round(slope, 2), "hours": round(hours, 1),
            "at": datetime.fromtimestamp(at).isoformat(timespec="minutes")}


# ---- sensor faults -----------------------------------------------------------------
def sensor_faults(db, now=None):
    """Readings that look like a disconnected or broken sensor rather than a real plant problem."""
    now = now or time.time()
    rows = db.execute("SELECT ts, received_at, soil, temp, humidity, light FROM readings WHERE received_at >= ? ORDER BY id",
                      (now - 2 * 3600,)).fetchall()
    if len(rows) < 30 or rows[-1]["received_at"] - rows[0]["received_at"] < 1800:
        return []
    col = lambda k: [r[k] for r in rows]
    found = []
    if all(v <= 0.5 for v in col("soil")):
        found.append("soil_zero")
    elif all(v >= 99.5 for v in col("soil")):
        found.append("soil_full")
    temps = col("temp")
    if any(v <= -39 or v >= 80 for v in temps):
        found.append("temp_error")
    elif len(rows) >= 60 and max(temps) - min(temps) < 0.05 and rows[-1]["received_at"] - rows[0]["received_at"] >= 3600:
        found.append("temp_stuck")
    hums = col("humidity")
    if len(rows) >= 60 and max(hums) - min(hums) < 0.05 and rows[-1]["received_at"] - rows[0]["received_at"] >= 3600:
        found.append("humidity_stuck")
    if all(v == 0 for v in col("light")) and all(10 <= int(r["ts"][11:13]) < 15 for r in rows):
        found.append("light_zero")
    return found


# ---- background checks: offline, faults, forecast, morning message ------------------------------
def _state(db):
    row = db.execute("SELECT value FROM settings WHERE key = 'alert_state'").fetchone()
    try:
        return json.loads(row["value"]) if row else {}
    except ValueError:
        return {}


def _save(db, st):
    db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('alert_state', ?)", (json.dumps(st),))
    db.commit()


def morning_text(db, core, user_lang):
    """The morning message: how the plant is, and when it needs water."""
    live = core.live
    name = lang.plant_label(live["profile"], user_lang, live["plant_name"])
    ar = user_lang == "ar"
    if not live["eval"]:
        return ("صباح الخير", f"لم تصل قراءات من الأصيص بعد. هل {name} متصل؟") if ar else \
               ("Good morning", f"No readings from the pot yet. Is {name}'s pot connected?")
    local = lang.localize_eval(live["eval"], live["profile"], user_lang, live["plant_name"])
    p = predict_watering(db, live["profile"])
    if p["status"] == "now":
        water = "يحتاج ماء الآن." if ar else "Needs water now."
    elif p["status"] == "forecast" and p["hours"] <= 24:
        water = f"سيحتاج ماء خلال {round(p['hours'])} ساعة تقريباً." if ar else f"Needs water in about {round(p['hours'])} hours."
    else:
        water = "لا يحتاج ماء اليوم." if ar else "No water needed today."
    return ("صباح الخير 🌱" if ar else "Good morning 🌱"), f"{local['headline']}. {water}"


def check_alerts(core, now=None, force=False):
    """Run at most once a minute (after API requests, and from the background timer where threads run)."""
    now = now or time.time()
    if not force and now - _last_check[0] < CHECK_EVERY:
        return
    _last_check[0] = now
    db, live = core.db, core.live
    morning = []
    with core.lock:
        st = _state(db)
        changed = False
        # 1. the pot went quiet
        if live["received"] and now - live["received"] > OFFLINE_ALERT and st.get("offline_for") != live["received"]:
            mins = round((now - live["received"]) / 60)
            core.add_event("bad", "Pot offline", f"No reading for {mins} minutes. Check the pot's power and Wi-Fi.")
            st["offline_for"] = live["received"]
            changed = True
        # 2. sensor faults, once a day each
        today = time.strftime("%Y-%m-%d", time.gmtime(now))
        seen = st.setdefault("faults", {})
        for f in sensor_faults(db, now):
            if seen.get(f) != today:
                core.add_event("warn", "Sensor problem", FAULTS[f][1], FAULTS[f][0])
                seen[f] = today
                changed = True
        # 3. water soon, once per drying cycle (a cycle ends at the next watering)
        p = predict_watering(db, live["profile"])
        last_w = db.execute("SELECT id FROM events WHERE title = 'Watered' ORDER BY id DESC LIMIT 1").fetchone()
        cycle = last_w["id"] if last_w else 0
        if p["status"] == "forecast" and p["hours"] <= FORECAST_ALERT and st.get("forecast_cycle") != cycle:
            core.add_event("warn", "Water soon (forecast)",
                           f"Soil is {p['soil']:.0f}% and drying; water within about {max(1, round(p['hours']))} hours.", "soil")
            st["forecast_cycle"] = cycle
            changed = True
        # 4. the morning message, at each user's chosen time in their own time zone
        sent = st.setdefault("morning", {})
        for u in db.execute("SELECT id, lang, prefs FROM users WHERE NOT disabled AND prefs IS NOT NULL"):
            prefs = core.user_prefs(u["prefs"])
            m = prefs["morning"]
            if not m["on"]:
                continue
            local = time.gmtime(now + prefs["tz"] * 60)
            day, hhmm = time.strftime("%Y-%m-%d", local), time.strftime("%H:%M", local)
            if hhmm >= m["time"] and sent.get(str(u["id"])) != day:
                morning.append((u["id"],) + morning_text(db, core, u["lang"] or "en"))
                sent[str(u["id"])] = day
                changed = True
        if changed:
            _save(db, st)
        db.commit()
    for uid, title, body in morning:
        core.push_later(title, body, f"morning-{uid}", uid, category="morning")


def make_api(core):
    bp = Blueprint("practical", __name__)
    bp.before_request(check_origin)
    db, lock, live = core.db, core.lock, core.live

    @bp.after_app_request
    def run_checks(resp):
        # Checks run after a request, so a reading that just arrived is never mistaken for an outage.
        if request.path.startswith("/api/"):
            try:
                check_alerts(core)
            except Exception as exc:   # a check must never break the request
                core.logging.warning("alert check failed: %s", exc)
        return resp

    @bp.get("/api/forecast")
    @core.login_required
    def forecast():
        with lock:
            return jsonify(watering=predict_watering(db, live["profile"]), faults=sensor_faults(db))

    @bp.post("/api/water/manual")
    @core.login_required
    def water_by_hand():
        """Log a watering the sensor did not catch (or a plant without a smart pot)."""
        uid = session["uid"]
        if limited(f"water:{uid}", 1, 60):
            return too_many()
        user = core.current_user()
        with lock:
            core.add_event("info", "Watered", f"Watered by hand ({user['name']}).", "soil")
            live["last_watered"] = time.time()
            db.commit()
        return jsonify(ok=True)

    @bp.get("/api/setup/status")
    @core.login_required
    def setup_status():
        """For the new-pot setup page: has a reading arrived yet, and what to put in secrets.h."""
        with lock:
            total = db.execute("SELECT COUNT(*) FROM readings").fetchone()[0]
        age = time.time() - live["received"] if live["received"] else None
        url = request.host_url.replace("https://", "http://").rstrip("/") + "/api/readings"
        return jsonify(readings=total, online=age is not None and age < core.OFFLINE_AFTER, age=age, via=live["via"],
                       device_id=live["device_id"], key_required=bool(core.API_KEY), server_url=url,
                       simulator=core.SIM is not None)

    @bp.get("/api/setup/attempts")
    @core.login_required
    def setup_attempts():
        """What reached the server from the pot, newest first, and a plain diagnosis."""
        with lock:
            rows = [dict(r) for r in db.execute("SELECT at, status, reason, device_id, agent FROM pot_attempts ORDER BY id DESC LIMIT 12")]
        last = rows[0] if rows else None
        if not last:
            diagnosis = "none"
        elif last["status"] == 200:
            diagnosis = "ok" if time.time() - last["at"] < core.OFFLINE_AFTER else "stopped"
        else:
            diagnosis = last["reason"].split(":")[0]
        return jsonify(attempts=rows, diagnosis=diagnosis, now=time.time())

    @bp.post("/api/setup/attempts/clear")
    @core.admin_required
    def setup_attempts_clear():
        """Start a fresh check (for example after changing secrets.h)."""
        with lock:
            db.execute("DELETE FROM pot_attempts")
            db.commit()
        return jsonify(ok=True)

    @bp.get("/api/admin/backup")
    @core.admin_required
    def backup():
        """Download a consistent copy of the whole database (made with SQLite's backup API)."""
        fd, path = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        with lock:
            target = sqlite3.connect(path)
            db.backup(target)
            target.close()
        name = "sprout-backup-" + time.strftime("%Y-%m-%d") + ".db"
        resp = send_file(path, mimetype="application/x-sqlite3", as_attachment=True, download_name=name)
        resp.call_on_close(lambda: os.remove(path))
        return resp

    return bp

