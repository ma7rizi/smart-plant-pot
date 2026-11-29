"""Account settings (name, password, language, theme, motion, alerts, delete) and the admin panel
additions: users list, system status and AI usage.
"""

import json
import os
import re
import time

from flask import Blueprint, jsonify, session
from werkzeug.security import check_password_hash, generate_password_hash

import insights
import lang
from webutil import body, check_origin, clean, limited, too_many

THEMES = ("auto", "light", "dark")
POT_STYLES = ("classic", "terracotta", "concrete", "glazed")
# Minty's accessories and how many badges unlock each one
MINTY_ACC = {"none": 0, "cap": 1, "glasses": 3, "flower": 5, "massar": 7, "grad": 9}
TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


def make_api(core):
    bp = Blueprint("accounts", __name__)
    bp.before_request(check_origin)
    db, lock = core.db, core.lock

    @bp.post("/api/account")
    @core.login_required
    def update():
        d, uid = body(), session["uid"]
        sets, args, errors = [], [], {}
        if "name" in d:
            name = clean(d["name"], 81)
            if not 2 <= len(name) <= 80:
                errors["name"] = "Enter your full name."
            sets.append("name = ?"); args.append(name)
        for key, allowed in (("lang", lang.LANGS), ("theme", THEMES), ("pot_style", POT_STYLES)):
            if key in d:
                if d[key] not in allowed:
                    errors[key] = "Choose one of the options."
                sets.append(f"{key} = ?"); args.append(d[key])
        if "minty_acc" in d:
            if d["minty_acc"] not in MINTY_ACC:
                errors["minty_acc"] = "Unknown accessory."
            else:
                with lock:
                    # Badges already stored plus any the data earns now (the same rule as the badges page).
                    stored = {r[0] for r in db.execute("SELECT key FROM achievements")}
                    earned = len(stored | set(insights.compute_badges(db)))
                if earned < MINTY_ACC[d["minty_acc"]]:
                    errors["minty_acc"] = f"Earn {MINTY_ACC[d['minty_acc']]} badges to unlock this."
            sets.append("minty_acc = ?"); args.append(d["minty_acc"])
        for key in ("reduce_motion", "seasonal"):
            if key in d:
                sets.append(f"{key} = ?"); args.append(1 if d[key] else 0)
        if "prefs" in d:
            p = d["prefs"] if isinstance(d["prefs"], dict) else {}
            alerts = {k: bool(v) for k, v in (p.get("alerts") or {}).items() if k in core.DEFAULT_PREFS["alerts"]}
            q = p.get("quiet") or {}
            if q and not (TIME.fullmatch(str(q.get("from", ""))) and TIME.fullmatch(str(q.get("to", "")))):
                errors["quiet"] = "Use times like 22:00."
            tz = p.get("tz", 0)
            tz = int(tz) if isinstance(tz, (int, float)) and -840 <= tz <= 840 else 0
            m = p.get("morning") or {}
            if m and not TIME.fullmatch(str(m.get("time", ""))):
                errors["morning"] = "Use a time like 08:00."
            prefs = {"alerts": alerts, "quiet": {"on": bool(q.get("on")), "from": str(q.get("from", "22:00")),
                                                  "to": str(q.get("to", "07:00"))}, "tz": tz,
                     "morning": {"on": bool(m.get("on")), "time": str(m.get("time", "08:00"))}}
            sets.append("prefs = ?"); args.append(json.dumps(prefs))
        if errors:
            return jsonify(error="Check the highlighted fields.", errors=errors), 400
        if sets:
            with lock:
                db.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", (*args, uid))
                db.commit()
        return jsonify(user=core._user_json(core.current_user()))

    @bp.post("/api/account/password")
    @core.login_required
    def password():
        d, uid = body(), session["uid"]
        if limited(f"pw:{uid}", 5, 300):
            return too_many()
        new = str(d.get("new", ""))
        with lock:
            row = db.execute("SELECT username, password_hash FROM users WHERE id = ?", (uid,)).fetchone()
        if not check_password_hash(row["password_hash"], str(d.get("current", ""))):
            return jsonify(error="Your current password is wrong.", errors={"current": "Wrong password."}), 400
        if row["username"] == core.ADMIN_USER and os.environ.get("ADMIN_PASSWORD"):
            return jsonify(error="The admin password is set on the server (ADMIN_PASSWORD). Change it there."), 400
        if not 8 <= len(new) <= 128:
            return jsonify(error="Use at least 8 characters.", errors={"new": "Use at least 8 characters."}), 400
        with lock:
            db.execute("UPDATE users SET password_hash = ? WHERE id = ?", (generate_password_hash(new), uid))
            db.commit()
        return jsonify(ok=True)

    @bp.post("/api/account/delete")
    @core.login_required
    def delete():
        """Delete the account and what belongs only to it. The pot's readings are shared and stay."""
        d, uid = body(), session["uid"]
        if limited(f"del:{uid}", 5, 300):
            return too_many()
        with lock:
            row = db.execute("SELECT username, password_hash FROM users WHERE id = ?", (uid,)).fetchone()
        if row["username"] == core.ADMIN_USER:
            return jsonify(error="The built-in admin account can't be deleted."), 400
        if not check_password_hash(row["password_hash"], str(d.get("password", ""))):
            return jsonify(error="Wrong password.", errors={"password": "Wrong password."}), 400
        with lock:
            photos = [r["photo"] for r in db.execute("SELECT photo FROM diary_entries WHERE user_id = ? AND photo IS NOT NULL", (uid,))]
            for table in ("push_subscriptions", "chat_messages", "diary_entries", "feedback", "surveys"):
                db.execute(f"DELETE FROM {table} WHERE user_id = ?", (uid,))
            db.execute("UPDATE support_messages SET user_id = NULL WHERE user_id = ?", (uid,))
            db.execute("DELETE FROM users WHERE id = ?", (uid,))
            db.commit()
        import garden
        for p in photos:
            try:
                os.remove(os.path.join(garden.UPLOADS, p))
            except OSError:
                pass
        session.clear()
        return jsonify(ok=True)

    @bp.get("/api/account/export")
    @core.login_required
    def export_my_data():
        """Everything stored about the signed-in user, as one JSON file (diary photos are listed, not included)."""
        uid = session["uid"]
        rows = lambda sql: [dict(r) for r in db.execute(sql, (uid,))]
        with lock:
            u = db.execute("SELECT name, username, role, access, lang, theme, reduce_motion, seasonal, pot_style, prefs, created_at "
                           "FROM users WHERE id = ?", (uid,)).fetchone()
            out = {
                "account": {**dict(u), "prefs": core.user_prefs(u["prefs"])},
                "chat_messages": rows("SELECT role, text, created_at, mode FROM chat_messages WHERE user_id = ? ORDER BY id"),
                "diary": rows("SELECT note, photo IS NOT NULL AS has_photo, created_at FROM diary_entries WHERE user_id = ? ORDER BY id"),
                "support_requests": rows("SELECT id, created_at, topic, message, status FROM support_messages WHERE user_id = ? ORDER BY id"),
                "feedback": rows("SELECT kind, ref, vote, created_at FROM feedback WHERE user_id = ? ORDER BY id"),
                "surveys": rows("SELECT easy, useful, recommend, comment, created_at FROM surveys WHERE user_id = ? ORDER BY id"),
                "care_done": rows("SELECT task, done_at FROM care_done WHERE user_id = ? ORDER BY id"),
                "phones_with_alerts": db.execute("SELECT COUNT(*) FROM push_subscriptions WHERE user_id = ?", (uid,)).fetchone()[0],
            }
        body = json.dumps(out, ensure_ascii=False, indent=2, default=str)
        return core.app.response_class(body, mimetype="application/json", headers={
            "Content-Disposition": f'attachment; filename="sprout-my-data-{u["username"]}.json"'})

    # ---- admin ----------------------------------------------------------------------
    @bp.get("/api/admin/users")
    @core.admin_required
    def users():
        with lock:
            rows = db.execute("SELECT u.id, u.name, u.username, u.role, u.access, u.disabled, u.created_at, u.lang, "
                              "(SELECT COUNT(*) FROM push_subscriptions p WHERE p.user_id = u.id) AS phones "
                              "FROM users u ORDER BY u.id").fetchall()
        return jsonify(users=[{**dict(r), "disabled": bool(r["disabled"]), "builtin": r["username"] == core.ADMIN_USER} for r in rows])

    @bp.post("/api/admin/users/<int:uid>")
    @core.admin_required
    def change_user(uid):
        d = body()
        with lock:
            row = db.execute("SELECT username FROM users WHERE id = ?", (uid,)).fetchone()
            if row is None:
                return jsonify(error="User not found."), 404
            if row["username"] == core.ADMIN_USER or uid == session["uid"]:
                return jsonify(error="You can't change the built-in admin or your own account here."), 400
            if d.get("role") in ("user", "admin"):
                db.execute("UPDATE users SET role = ? WHERE id = ?", (d["role"], uid))
            if "disabled" in d:
                db.execute("UPDATE users SET disabled = ? WHERE id = ?", (1 if d["disabled"] else 0, uid))
                if d["disabled"]:
                    db.execute("DELETE FROM push_subscriptions WHERE user_id = ?", (uid,))
            db.commit()
        return jsonify(ok=True)

    @bp.get("/api/admin/status")
    @core.admin_required
    def system_status():
        live = core.live
        with lock:
            count = db.execute("SELECT COUNT(*) FROM readings").fetchone()[0]
            users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            phones = db.execute("SELECT COUNT(*) FROM push_subscriptions").fetchone()[0]
            open_t = db.execute("SELECT COUNT(*) FROM support_messages WHERE status IN ('open','in_progress')").fetchone()[0]
        size = os.path.getsize(core.DB_PATH) if os.path.exists(core.DB_PATH) else 0
        import garden
        uploads = sum(os.path.getsize(os.path.join(garden.UPLOADS, f)) for f in os.listdir(garden.UPLOADS)) \
            if os.path.isdir(garden.UPLOADS) else 0
        age = time.time() - live["received"] if live["received"] else None
        import ai
        cfg = ai.config()
        return jsonify(last_reading=live["received"] or None, age=age, online=age is not None and age < core.OFFLINE_AFTER,
                       via=live["via"], device_id=live["device_id"], readings=count, max_readings=core.MAX_READINGS,
                       db_bytes=size, upload_bytes=uploads, users=users, phones=phones, open_tickets=open_t,
                       push=bool(core.VAPID["public"]), real_pot=core.REAL_POT, simulator=core.SIM is not None,
                       ai={"provider": cfg["provider"], "model": cfg["model"] if cfg["provider"] != "off" else None,
                           "daily_limit": cfg["daily_limit"]},
                       whatsapp=bool(os.environ.get("SUPPORT_WHATSAPP")))

    @bp.get("/api/admin/ai-usage")
    @core.admin_required
    def ai_usage():
        with lock:
            rows = db.execute("SELECT day, kind, COUNT(*) AS n, SUM(fallback) AS fallback FROM ai_log "
                              "GROUP BY day, kind ORDER BY day DESC LIMIT 120").fetchall()
            total = db.execute("SELECT COUNT(*) AS n, SUM(fallback) AS f FROM ai_log").fetchone()
        return jsonify(days=[dict(r) for r in rows], total=total["n"],
                       fallback_rate=round(100 * (total["f"] or 0) / total["n"]) if total["n"] else 0)

    return bp
