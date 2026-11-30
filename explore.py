"""The Explore pages: the "What if?" plant lab, the quiz, the weekly challenge, this week vs last
week, and "My pots" (every pot that has sent readings).

The lab only runs rules.py on numbers the user picks; nothing it computes is stored as a reading.
"""

import re
import time
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request, session

import insights
import lang
import rules
from webutil import body, check_origin, limited, too_many

QUIZ_LENGTH = 10

# Weekly challenges, one per week in turn. Progress is counted from the real data of the current week.
CHALLENGES = ["no_thirst", "diary", "ask", "care"]
GOALS = {"no_thirst": 7, "diary": 3, "ask": 5, "care": 2}


def week_start(now=None):
    """Monday 00:00 (server time) of the current week."""
    d = datetime.fromtimestamp(now or time.time())
    return (d - timedelta(days=d.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)


def challenge(db, now=None):
    start = week_start(now)
    t0 = start.timestamp()
    key = CHALLENGES[start.isocalendar()[1] % len(CHALLENGES)]
    if key == "no_thirst":
        # Days of this week so far with readings and no THIRSTY face; a single thirsty day resets the count.
        rows = db.execute("SELECT received_at, soil, temp, humidity, light FROM readings WHERE received_at >= ?", (t0,)).fetchall()
        days = {}
        for r in rows:
            day = datetime.fromtimestamp(r["received_at"]).date()
            days[day] = days.get(day, True) and insights.pot_face(r) != "THIRSTY"
        progress = 0
        for d in sorted(days):
            progress = progress + 1 if days[d] else 0
    elif key == "diary":
        progress = db.execute("SELECT COUNT(*) FROM diary_entries WHERE created_at >= ?", (t0,)).fetchone()[0]
    elif key == "ask":
        progress = db.execute("SELECT COUNT(*) FROM chat_messages WHERE role = 'user' AND created_at >= ?", (t0,)).fetchone()[0]
    else:
        progress = db.execute("SELECT COUNT(*) FROM care_done WHERE done_at >= ?", (t0,)).fetchone()[0]
    goal = GOALS[key]
    week = start.strftime("%G-W%V")
    done = progress >= goal
    if done and not db.execute("SELECT 1 FROM challenges WHERE week = ?", (week,)).fetchone():
        db.execute("INSERT INTO challenges (week, key, done_at) VALUES (?,?,?)", (week, key, time.time()))
        db.commit()
    return {"key": key, "goal": goal, "progress": min(progress, goal), "done": done, "week": week,
            "ends": (start + timedelta(days=7)).isoformat(timespec="minutes"),
            "completed_weeks": db.execute("SELECT COUNT(*) FROM challenges").fetchone()[0]}


def compare_weeks(db):
    """The last 7 days of the pot's clock against the 7 days before, from real readings."""
    days = insights.days(db, 14)
    if not days:
        return {"empty": True}
    last = datetime.fromisoformat(days[-1]["date"])
    cut = (last - timedelta(days=6)).date().isoformat()
    prev_cut = (last - timedelta(days=13)).date().isoformat()

    def stats(lo, hi):
        rows = db.execute("SELECT received_at, soil, temp, state, score FROM readings WHERE ts >= ? AND ts < ?", (lo, hi)).fetchall()
        if not rows:
            return None
        n = len(rows)
        waterings = db.execute("SELECT COUNT(*) FROM events WHERE title = 'Watered' AND received_at BETWEEN ? AND ?",
                               (rows[0]["received_at"], rows[-1]["received_at"] + 1)).fetchone()[0]
        return {"readings": n, "score": round(sum(r["score"] for r in rows) / n),
                "healthy": round(100 * sum(r["state"] == "healthy" for r in rows) / n),
                "temp": round(sum(r["temp"] for r in rows) / n, 1), "soil_min": round(min(r["soil"] for r in rows), 1),
                "waterings": waterings}
    end = (last + timedelta(days=1)).date().isoformat()
    return {"this": stats(cut, end), "last": stats(prev_cut, cut), "from": cut, "to": days[-1]["date"]}


def pots(db, profile_id, offline_after):
    """Every pot (device_id) that has sent readings, with its latest reading and the face the pot shows."""
    out = []
    for d in db.execute("SELECT device_id, MAX(id) AS last_id, COUNT(*) AS n FROM readings GROUP BY device_id ORDER BY last_id DESC"):
        r = db.execute("SELECT * FROM readings WHERE id = ?", (d["last_id"],)).fetchone()
        reading = {k: r[k] for k in ("soil", "temp", "humidity", "light")}
        out.append({"device_id": d["device_id"], "readings": d["n"], "last_ts": r["ts"], "received_at": r["received_at"],
                    "online": time.time() - r["received_at"] < offline_after, "reading": reading,
                    "face": insights.pot_face(reading), "state": r["state"], "score": r["score"]})
    return out


def make_api(core):
    bp = Blueprint("explore", __name__)
    bp.before_request(check_origin)
    db, lock = core.db, core.lock

    @bp.post("/api/lab/evaluate")
    def lab():
        """'What if?': run the plant rules on numbers the user chooses. Nothing is stored.
        Open to visitors too (the Explore missions work without an account), so it is rate-limited per visitor."""
        who = session.get("uid") or request.headers.get("X-Real-IP") or request.remote_addr
        if limited(f"lab:{who}", 120, 60):
            return too_many()
        d = body()
        try:
            reading = {"soil": float(d["soil"]), "temp": float(d["temp"]), "light": float(d["light"]), "humidity": float(d["humidity"])}
            hour = float(d.get("hour", 12)) % 24
        except (KeyError, TypeError, ValueError):
            return jsonify(error="Send soil, temp, light and humidity as numbers."), 400
        pid = d.get("profile") if d.get("profile") in rules.PROFILES else core.live["profile"]
        ev = rules.evaluate(reading, pid, hour)
        ln = d.get("lang") if d.get("lang") in lang.LANGS else "en"
        return jsonify(eval=ev, local=lang.localize_eval(ev, pid, ln), explain=insights.explain(reading, ev, pid), profile=pid)

    @bp.post("/api/quiz")
    @core.login_required
    def quiz_result():
        d = body()
        score = d.get("score")
        if not isinstance(score, int) or not 0 <= score <= QUIZ_LENGTH:
            return jsonify(error="Send the score (0 to 10)."), 400
        with lock:
            db.execute("INSERT INTO quiz_results (user_id, score, total, created_at) VALUES (?,?,?,?)",
                       (session["uid"], score, QUIZ_LENGTH, time.time()))
            db.commit()
            best = db.execute("SELECT MAX(score) FROM quiz_results WHERE user_id = ?", (session["uid"],)).fetchone()[0]
        return jsonify(ok=True, best=best, perfect=score == QUIZ_LENGTH)

    @bp.get("/api/challenge")
    @core.login_required
    def get_challenge():
        with lock:
            return jsonify(challenge(db))

    @bp.get("/api/compare")
    @core.login_required
    def get_compare():
        with lock:
            return jsonify(compare_weeks(db))

    # ---- honour board: today's quiz scores under nicknames people choose (opt-in, no accounts needed) ----
    NICK = re.compile(r"^[\w\u0600-\u06FF][\w\u0600-\u06FF \-]{1,15}$")

    def today_start():
        d = datetime.now()
        return d.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()

    @bp.get("/api/honour")
    def honour():
        with lock:
            top = db.execute("SELECT nickname, score, created_at FROM honour_board WHERE created_at >= ? "
                             "ORDER BY score DESC, created_at ASC LIMIT 10", (today_start(),)).fetchall()
            latest = db.execute("SELECT nickname, score, created_at FROM honour_board ORDER BY id DESC LIMIT 5").fetchall()
        return jsonify(top=[dict(r) for r in top], latest=[dict(r) for r in latest], now=time.time())

    @bp.post("/api/honour")
    def honour_add():
        d = body()
        nick = re.sub(r"\s+", " ", str(d.get("nickname") or "")).strip()
        score = d.get("score")
        if not NICK.match(nick) or "http" in nick.lower() or "www" in nick.lower():
            return jsonify(error="Use 2 to 16 letters or numbers for the nickname."), 400
        if not isinstance(score, int) or not 0 <= score <= QUIZ_LENGTH:
            return jsonify(error="Send the score (0 to 10)."), 400
        who = session.get("uid") or request.headers.get("X-Real-IP") or request.remote_addr
        if limited(f"honour:{who}", 3, 60) or limited(f"honour-day:{who}", 20, 86400):
            return too_many()
        with lock:
            db.execute("INSERT INTO honour_board (nickname, score, created_at) VALUES (?,?,?)", (nick, score, time.time()))
            db.execute("DELETE FROM honour_board WHERE id <= (SELECT MAX(id) FROM honour_board) - 500")
            db.commit()
        return jsonify(ok=True)

    @bp.post("/api/admin/honour/clear")
    @core.admin_required
    def honour_clear():
        with lock:
            db.execute("DELETE FROM honour_board")
            db.commit()
        return jsonify(ok=True)

    @bp.get("/api/pots")
    @core.login_required
    def get_pots():
        with lock:
            return jsonify(pots=pots(db, core.live["profile"], core.OFFLINE_AFTER), main=core.live["device_id"])

    return bp
