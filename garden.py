"""Features that bring people back: the plant's name, badges, the diary, sharing with family,
care reminders, the plant library, "which plant suits this spot", the health calendar,
the weekly report, CSV export and presentation mode.
"""

import base64
import csv
import io
import os
import re
import secrets
import threading
import time
from datetime import datetime, timedelta

from flask import Blueprint, Response, jsonify, request, send_file, session

import ai
import insights
import lang
import practical
import rules
from webutil import body, check_origin, clean, limited, too_many

UPLOADS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads", "diary")
MAX_PHOTO = 700_000
DIARY_LIMIT = int(float(os.environ.get("DIARY_LIMIT_MB", 25)) * 1024 * 1024)   # per user; the free plan has 512 MB in all

# Care the sensors can't measure: (task, icon) and days between them for each plant.
CARE_TASKS = [("fertilise", "flask"), ("rotate", "rotate"), ("clean", "sparkle"), ("repot", "pot")]
CARE_DAYS = {
    "mint": {"fertilise": 30, "rotate": 7, "clean": 30, "repot": 365},
    "basil": {"fertilise": 21, "rotate": 5, "clean": 21, "repot": 180},
    "rosemary": {"fertilise": 60, "rotate": 7, "clean": 45, "repot": 540},
    "peace_lily": {"fertilise": 45, "rotate": 14, "clean": 14, "repot": 540},
}
CARE_DAYS["pot"] = CARE_DAYS["mint"]

TIPS = {
    "mint": [("Water when the top 2 cm of soil feel dry; mint likes it evenly moist.", "اسقِ عندما يجف أعلى 2 سم من التربة؛ النعناع يحب الرطوبة المتوازنة."),
             ("Pinch off the tips often to keep it bushy, and remove flowers.", "اقطف الأطراف باستمرار لتبقى كثيفة، وأزل الأزهار."),
             ("Bright, indirect light; a little morning sun is fine.", "ضوء ساطع غير مباشر؛ ولا بأس بقليل من شمس الصباح.")],
    "basil": [("Give it 6 hours of sun and keep it warm, above 18 °C.", "أعطه 6 ساعات من الشمس وأبقه دافئاً فوق 18°م."),
              ("Water at the base in the morning; wet leaves invite disease.", "اسقِ عند القاعدة صباحاً؛ الأوراق المبللة تجلب الأمراض."),
              ("Pinch above a pair of leaves to make it branch.", "اقطف فوق زوج من الأوراق ليتفرع.")],
    "rosemary": [("Let the soil dry out between waterings; it hates wet feet.", "دع التربة تجف بين السقيات؛ لا يحب الماء الزائد."),
                 ("As much direct sun as you can give it.", "أكبر قدر ممكن من الشمس المباشرة."),
                 ("Good airflow keeps powdery mildew away.", "التهوية الجيدة تبعد البياض الدقيقي.")],
    "peace_lily": [("Keep the soil damp but never soggy; drooping leaves mean it's thirsty.", "أبقِ التربة رطبة دون إغراق؛ تدلّي الأوراق يعني العطش."),
                   ("Shade or bright indirect light; direct sun burns the leaves.", "ظل أو ضوء ساطع غير مباشر؛ الشمس المباشرة تحرق الأوراق."),
                   ("Wipe the leaves and mist them in dry, air-conditioned rooms.", "امسح الأوراق ورشّها بالماء في الغرف الجافة والمكيّفة.")],
}
TIPS["pot"] = TIPS["mint"]

# Presentation mode: a ~60-second story played through the simulator's normal reading path.
STORY = [
    (0, "happy", {"soil": 60, "temp": 23, "humidity": 55, "exposure": 0.78, "hour": 10, "day_cycle": True, "wifi": True, "speed": 0}),
    (8, "drying", {"soil": 38}),
    (16, "drying", {"soil": 28}),
    (24, "thirsty", {"soil": 14}),
    (36, "watering", "water"),
    (46, "achievement", None),
    (60, "done", {"speed": 5}),   # back to the normal simulator speed
]


CARE_NAMES = {"fertilise": "Fertilise", "rotate": "Rotate the pot", "clean": "Clean the leaves", "repot": "Repot"}


def care_list(db, profile):
    """Each care task with when it was last done and whether it is due (call with the lock held)."""
    days = CARE_DAYS[profile]
    now = time.time()
    # A task nobody has marked yet counts from the day care tracking started, so a new pot is not
    # told that every task is overdue on day one.
    row = db.execute("SELECT value FROM settings WHERE key = 'care_start'").fetchone()
    start = float(row["value"]) if row else now
    if not row:
        db.execute("INSERT INTO settings (key, value) VALUES ('care_start', ?)", (str(now),))
    out = []
    for task, icon in CARE_TASKS:
        last = db.execute("SELECT done_at FROM care_done WHERE task = ? ORDER BY id DESC LIMIT 1", (task,)).fetchone()
        last_t = last["done_at"] if last else None
        due_in = days[task] - (now - (last_t or start)) / 86400
        out.append({"task": task, "icon": icon, "every": days[task], "last_done": last_t,
                    "due_in_days": round(due_in, 1), "due": due_in <= 0})
    return out


def remind_care(core):
    """Push one reminder a day for care that is due (each user's alert choices and quiet hours apply),
    and run the other background checks. Started by app.py and wsgi.py; it runs every 5 minutes."""
    try:
        practical.check_alerts(core)   # offline pot, sensor faults, watering forecast, morning message
        today = time.strftime("%Y-%m-%d")
        with core.lock:
            sent = core.db.execute("SELECT value FROM settings WHERE key = 'care_push_day'").fetchone()
            due = [c["task"] for c in care_list(core.db, core.live["profile"]) if c["due"]] if core.live["reading"] else []
            if due and (not sent or sent["value"] != today):
                core.db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('care_push_day', ?)", (today,))
                core.db.commit()
            else:
                due = []
        if due:
            core.push_later("Care reminder", "Due now: " + ", ".join(CARE_NAMES[t] for t in due) + ".", "care",
                            category="reminders", translate=True)
    finally:
        start_reminders(core, 300)   # every 5 minutes (each alert itself is sent once)


def start_reminders(core, delay=60):
    """Check for due care after `delay` seconds, in the background (a daemon, so Ctrl+C still stops the server)."""
    timer = threading.Timer(delay, remind_care, args=(core,))
    timer.daemon = True
    timer.start()


def make_api(core):
    bp = Blueprint("garden", __name__)
    bp.before_request(check_origin)
    db, lock, live = core.db, core.lock, core.live
    badge_cache = {"t": 0, "data": None}
    _calendar_cache = {}   # days -> (time, calendar)
    show = {"running": False, "step": None, "started": 0}

    # ---- the plant's name ------------------------------------------------------
    @bp.get("/api/plant")
    @core.login_required
    def get_plant():
        return jsonify(name=live["plant_name"], profile=live["profile"])

    @bp.post("/api/plant")
    @core.owner_required
    def set_plant():
        name = clean(body().get("name"), 41)
        if len(name) > 40:
            return jsonify(error="Use up to 40 characters."), 400
        with lock:
            live["plant_name"] = name
            db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('plant_name', ?)", (name,))
            db.commit()
        return jsonify(name=name)

    # ---- achievements -------------------------------------------------------------
    def badges():
        with lock:   # the cache is only used while no readings were added or cleared
            key = db.execute("SELECT (SELECT COUNT(*) FROM readings), (SELECT COUNT(*) FROM achievements), "
                             "(SELECT COUNT(*) FROM quiz_results), (SELECT COUNT(*) FROM challenges)").fetchone()[:]
        if time.time() - badge_cache["t"] < 20 and badge_cache["data"] and badge_cache.get("key") == key:
            return badge_cache["data"]
        with lock:
            found = insights.compute_badges(db)
            stored = {r["key"]: r["earned_at"] for r in db.execute("SELECT key, earned_at FROM achievements")}
            for k, t in found.items():   # keep badges even after old readings are trimmed
                if k not in stored:
                    db.execute("INSERT INTO achievements (key, earned_at) VALUES (?, ?)", (k, t))
                    stored[k] = t
            db.commit()
        data = [{"key": k, "icon": ic, "earned": k in stored, "earned_at": stored.get(k)} for k, ic in insights.BADGES]
        with lock:
            key = db.execute("SELECT (SELECT COUNT(*) FROM readings), (SELECT COUNT(*) FROM achievements), "
                             "(SELECT COUNT(*) FROM quiz_results), (SELECT COUNT(*) FROM challenges)").fetchone()[:]
        badge_cache.update(t=time.time(), data=data, key=key)
        return data

    @bp.get("/api/achievements")
    @core.login_required
    def achievements():
        data = badges()
        return jsonify(badges=data, earned=sum(b["earned"] for b in data))

    # ---- diary ---------------------------------------------------------------------
    def used_bytes(uid):
        return db.execute("SELECT COALESCE(SUM(photo_bytes), 0) FROM diary_entries WHERE user_id = ?", (uid,)).fetchone()[0]

    @bp.get("/api/diary")
    @core.login_required
    def diary():
        with lock:
            rows = db.execute("SELECT d.id, d.note, d.photo IS NOT NULL AS has_photo, d.created_at, d.user_id, u.name AS author "
                              "FROM diary_entries d LEFT JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 200").fetchall()
            used = used_bytes(session["uid"])
        return jsonify(entries=[{**dict(r), "has_photo": bool(r["has_photo"]), "mine": r["user_id"] == session["uid"]} for r in rows],
                       used=used, limit=DIARY_LIMIT)

    @bp.post("/api/diary")
    @core.login_required
    def add_entry():
        uid = session["uid"]
        if limited(f"diary:{uid}", 10, 60):
            return too_many()
        d = body()
        note = clean(d.get("note"), 1000)
        raw, name = None, None
        if d.get("photo"):
            try:
                raw = base64.b64decode(str(d["photo"]).split(",")[-1], validate=True)
            except ValueError:
                raw = b""
            mime = ai.sniff_image(raw)
            if not mime:
                return jsonify(error="Please choose a photo (JPEG, PNG or WebP)."), 400
            if len(raw) > MAX_PHOTO:
                return jsonify(error="That photo is too big."), 413
            with lock:
                if used_bytes(uid) + len(raw) > DIARY_LIMIT:
                    return jsonify(error="Your diary is full. Delete some photos to add new ones."), 413
            os.makedirs(UPLOADS, exist_ok=True)
            name = secrets.token_hex(12) + {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}[mime]
            with open(os.path.join(UPLOADS, name), "wb") as f:
                f.write(raw)
        if not note and not raw:
            return jsonify(error="Write a note or add a photo."), 400
        with lock:
            cur = db.execute("INSERT INTO diary_entries (user_id, note, photo, photo_bytes, created_at) VALUES (?,?,?,?,?)",
                             (uid, note, name, len(raw) if raw else 0, time.time()))
            db.commit()
        badge_cache["t"] = 0
        return jsonify(id=cur.lastrowid)

    @bp.get("/api/diary/<int:eid>/photo")
    @core.login_required
    def photo(eid):
        with lock:
            r = db.execute("SELECT photo FROM diary_entries WHERE id = ?", (eid,)).fetchone()
        if not r or not r["photo"] or not re.fullmatch(r"[0-9a-f]{24}\.(jpg|png|webp)", r["photo"]):
            return jsonify(error="Not found."), 404
        return send_file(os.path.join(UPLOADS, r["photo"]))

    @bp.post("/api/diary/<int:eid>/delete")
    @core.login_required
    def delete_entry(eid):
        user = core.current_user()
        with lock:
            r = db.execute("SELECT user_id, photo FROM diary_entries WHERE id = ?", (eid,)).fetchone()
            if not r or (r["user_id"] != user["id"] and user["role"] != "admin"):
                return jsonify(error="Not found."), 404
            db.execute("DELETE FROM diary_entries WHERE id = ?", (eid,))
            db.commit()
        if r["photo"]:
            try:
                os.remove(os.path.join(UPLOADS, r["photo"]))
            except OSError:
                pass
        return jsonify(ok=True)

    # ---- family (read-only) access --------------------------------------------------
    @bp.get("/api/family")
    @core.owner_required
    def family():
        with lock:
            invites = db.execute("SELECT i.token, i.created_at, i.used_at, u.name, u.username FROM invites i "
                                 "LEFT JOIN users u ON u.id = i.used_by WHERE i.created_by = ? ORDER BY i.created_at DESC",
                                 (session["uid"],)).fetchall()
            viewers = db.execute("SELECT id, name, username FROM users WHERE access = 'viewer' AND NOT disabled").fetchall()
        return jsonify(invites=[dict(i) for i in invites], viewers=[dict(v) for v in viewers])

    @bp.post("/api/family/invite")
    @core.owner_required
    def invite():
        if limited(f"invite:{session['uid']}", 10, 3600):
            return too_many()
        token = secrets.token_urlsafe(18)
        with lock:
            db.execute("INSERT INTO invites (token, created_by, created_at) VALUES (?,?,?)", (token, session["uid"], time.time()))
            db.commit()
        return jsonify(token=token, url=request.host_url.rstrip("/") + "/?invite=" + token)

    @bp.post("/api/family/remove")
    @core.owner_required
    def remove_viewer():
        uid = body().get("id")
        with lock:
            db.execute("UPDATE users SET disabled = 1 WHERE id = ? AND access = 'viewer'", (uid,))
            db.execute("DELETE FROM push_subscriptions WHERE user_id = ? AND user_id IN (SELECT id FROM users WHERE access='viewer')", (uid,))
            db.commit()
        return jsonify(ok=True)

    # ---- care reminders -------------------------------------------------------------
    @bp.get("/api/care")
    @core.login_required
    def care():
        with lock:
            return jsonify(tasks=care_list(db, live["profile"]))

    @bp.post("/api/care/done")
    @core.login_required
    def care_done():
        task = body().get("task")
        if task not in dict(CARE_TASKS):
            return jsonify(error="Unknown task."), 400
        with lock:
            db.execute("INSERT INTO care_done (task, user_id, done_at) VALUES (?,?,?)", (task, session["uid"], time.time()))
            db.commit()
            return jsonify(tasks=care_list(db, live["profile"]))

    # ---- library, spot, calendar, report, export ----------------------------------------
    @bp.get("/api/library")
    @core.login_required
    def library():
        ln = "ar" if request.args.get("lang") == "ar" else "en"
        out = []
        for pid, p in rules.PROFILES.items():
            out.append({"id": pid, "name": p["name"], "local_name": lang.plant_label(pid, ln), "latin": p["latin"],
                        "blurb": lang.BLURB_AR[pid] if ln == "ar" else p["blurb"], "pot_rules": bool(p.get("pot_rules")),
                        "ranges": {s: {"ideal": list(p[s]["ideal"]), "ok": list(p[s]["ok"])} for s in rules.SENSORS},
                        "tips": [t[1] if ln == "ar" else t[0] for t in TIPS[pid]],
                        "faces": insights.faces_for_profile(pid), "care": CARE_DAYS[pid]})
        return jsonify(plants=out, current=live["profile"])

    @bp.get("/api/spot")
    @core.login_required
    def spot():
        with lock:
            return jsonify(insights.spot_ranking(db))

    @bp.get("/api/calendar")
    @core.login_required
    def calendar():
        n = max(7, min(366, request.args.get("days", 120, type=int)))
        # Kept for a minute: the calendar goes through every stored reading, and the website's single worker
        # would make every other request wait each time the History page opens.
        hit = _calendar_cache.get(n)
        if hit and time.time() - hit[0] < 60:
            return jsonify(days=hit[1])
        with lock:
            ds = insights.days(db, n)
        _calendar_cache[n] = (time.time(), ds)
        return jsonify(days=ds)

    @bp.get("/api/report")
    @core.login_required
    def report():
        """Weekly report: the last 7 days of the pot's clock (the page prints it as PDF)."""
        n = max(1, min(31, request.args.get("days", 7, type=int)))
        with lock:
            ds = insights.days(db, n)
            if not ds:
                return jsonify(days=[], empty=True)
            lo = ds[0]["date"]
            rows = db.execute("SELECT ts, received_at, soil, temp, humidity, light, state, score FROM readings WHERE ts >= ? ORDER BY id",
                              (lo,)).fetchall()
            waterings = db.execute("SELECT COUNT(*) FROM events WHERE title = 'Watered' AND received_at >= ?",
                                   (rows[0]["received_at"] if rows else time.time(),)).fetchone()[0]
        stats = {s: {"min": round(min(r[s] for r in rows), 1), "max": round(max(r[s] for r in rows), 1),
                     "avg": round(sum(r[s] for r in rows) / len(rows), 1)} for s in rules.SENSORS} if rows else {}
        faces = {}
        for d in ds:
            for f, c in d["faces"].items():
                faces[f] = faces.get(f, 0) + c
        total = sum(faces.values()) or 1
        earned = [b for b in badges() if b["earned"] and rows and b["earned_at"] >= rows[0]["received_at"]]
        return jsonify(days=ds, sensors=stats, faces={f: round(100 * c / total) for f, c in faces.items()},
                       waterings=waterings, achievements=earned, readings=len(rows),
                       plant=lang.plant_label(live["profile"], "en", live["plant_name"]), profile=rules.PROFILES[live["profile"]]["name"],
                       ranges={s: list(rules.PROFILES[live["profile"]][s]["ideal"]) for s in rules.SENSORS},
                       series=[{"date": d["date"], "score": d["score"]} for d in ds])

    @bp.get("/api/export.csv")
    @core.login_required
    def export_csv():
        start, end = request.args.get("from", ""), request.args.get("to", "")
        if not (re.fullmatch(r"\d{4}-\d{2}-\d{2}", start) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", end)) or start > end:
            return jsonify(error="Choose a start and end date (YYYY-MM-DD)."), 400
        if limited(f"csv:{session['uid']}", 10, 60):
            return too_many()
        hi = (datetime.fromisoformat(end) + timedelta(days=1)).date().isoformat()
        with lock:
            rows = db.execute("SELECT ts, device_id, soil, temp, humidity, light, state, score FROM readings "
                              "WHERE ts >= ? AND ts < ? ORDER BY id", (start, hi)).fetchall()
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["pot_clock", "device_id", "soil_moisture_pct", "temperature_c", "humidity_pct", "light_lux",
                    "state", "health_score", "pot_face"])
        for r in rows:
            w.writerow([r["ts"], r["device_id"], r["soil"], r["temp"], r["humidity"], r["light"], r["state"], r["score"],
                        insights.pot_face(r)])
        return Response(out.getvalue(), mimetype="text/csv",
                        headers={"Content-Disposition": f'attachment; filename="sprout-{start}-to-{end}.csv"'})

    # ---- presentation mode (admin, simulator only) ---------------------------------------
    def play():
        sim = core.SIM
        t0 = show["started"]
        try:
            for at, step, action in STORY:
                while time.time() - t0 < at:
                    if not show["running"]:
                        return
                    time.sleep(0.2)
                show["step"] = step
                if action == "water":
                    sim.water(45)
                elif action:
                    sim.apply(action)
        finally:
            show["running"] = False

    @bp.get("/api/admin/presentation")
    @core.admin_required
    def presentation_status():
        return jsonify(available=core.SIM is not None, running=show["running"], step=show["step"],
                       elapsed=round(time.time() - show["started"], 1) if show["started"] else None,
                       steps=[{"at": a, "step": s} for a, s, _ in STORY])

    @bp.post("/api/admin/presentation")
    @core.admin_required
    def presentation_start():
        if core.SIM is None:
            return jsonify(error="Presentation mode needs the simulator (run python app.py without --real)."), 409
        if body().get("stop"):
            show["running"] = False
            return jsonify(running=False)
        if show["running"]:
            return jsonify(error="The presentation is already running."), 409
        show.update(running=True, step=None, started=time.time())
        threading.Thread(target=play, daemon=True).start()
        return jsonify(running=True, steps=[{"at": a, "step": s} for a, s, _ in STORY])

    return bp
