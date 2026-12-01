"""Ask Sprout endpoints: chat with the plant, "Why this face?", plant doctor and the daily summary.

The server builds the AI's context itself from the latest reading, what rules.py
decided and the stored history. The browser never sends sensor data to the AI.
"""

import base64
import threading
import time

from flask import Blueprint, jsonify, request, session

import ai
import insights
import lang
import rules
from webutil import body, check_origin, clean, limited, too_many

MAX_MESSAGE = 500
MAX_IMAGE = 700_000   # bytes after base64 decoding; the page resizes photos to 1024 px / ~500 KB first
HISTORY_TURNS = 6


def build_context(core, ui_lang):
    """Everything the plant may talk about, from the server's own data (never from the browser)."""
    live, db = core.live, core.db
    with core.lock:
        reading, ev, pid = live["reading"], live["eval"], live["profile"]
        today = insights.summary(db, 24)
        events = db.execute("SELECT received_at, severity, title, message FROM events ORDER BY id DESC LIMIT 6").fetchall()
        received, last_watered = live["received"], live["last_watered"]
        custom = live["plant_name"]
    profile = rules.PROFILES[pid]
    local = lang.localize_eval(ev, pid, ui_lang, custom)
    name = lang.plant_label(pid, ui_lang, custom)
    explained = insights.explain(reading, ev, pid)
    now = time.time()
    if today.get("last_watered"):
        last_watered = today["last_watered"]
    ctx = {
        "name": name, "plant_profile": profile["name"], "latin": profile["latin"],
        "ranges": {s: {"ideal": list(profile[s]["ideal"]), "ok": list(profile[s]["ok"])} for s in rules.SENSORS},
        "reading": {k: reading[k] for k in rules.SENSORS} if reading else None,
        "pot_clock": reading["ts"] if reading else None,
        "pot_online": bool(received) and now - received < core.OFFLINE_AFTER,
        "seconds_since_last_reading": round(now - received) if received else None,
    }
    if ev:
        ctx.update(state=ev["state"], face=explained["pot_face"], mood=ev["mood"], score=ev["score"], night=ev["night"],
                   headline=local["headline"], advice=local["recommendations"][0]["text"] if local["recommendations"] else None,
                   rule=explained["fired"], sensor_levels={s: ev["levels"][s]["level"] for s in rules.SENSORS})
    ctx["today"] = today
    ctx["last_watered_ago"] = round(now - last_watered) if last_watered else None
    ctx["recent_notifications"] = [
        {"minutes_ago": round((now - e["received_at"]) / 60), "severity": e["severity"],
         "title": lang.localize_event(e["title"], e["message"], ui_lang, name)[0]} for e in events]
    return ctx


def _today():
    return time.strftime("%Y-%m-%d", time.gmtime())   # the daily limit resets at midnight UTC


def used_today(db, uid):
    return db.execute("SELECT COUNT(*) FROM ai_log WHERE user_id = ? AND day = ? AND kind IN ('chat','doctor','help','minty') "
                      "AND provider != 'off'", (uid, _today())).fetchone()[0]


def log_use(core, uid, kind, provider, fallback):
    with core.lock:
        core.db.execute("INSERT INTO ai_log (user_id, kind, provider, fallback, day, created_at) VALUES (?,?,?,?,?,?)",
                        (uid, kind, provider, int(fallback), _today(), time.time()))
        core.db.commit()


def make_api(core):
    bp = Blueprint("assistant", __name__)
    bp.before_request(check_origin)
    summary_cache = {}   # (hour, lang) -> text, so the AI writes the daily summary at most once an hour
    busy = set()

    def ui_lang(user, text=None):
        default = request.args.get("lang") or (body().get("lang") if request.is_json else None) or user["lang"] or "en"
        default = default if default in lang.LANGS else "en"
        return ai.detect_lang(text, default) if text else default

    def over_limit(uid):
        cfg = ai.config()
        with core.lock:
            return cfg["provider"] != "off" and used_today(core.db, uid) >= cfg["daily_limit"]

    @bp.get("/api/ai/status")
    @core.login_required
    def status():
        cfg = ai.config()
        uid = session["uid"]
        with core.lock:
            used = used_today(core.db, uid)
        return jsonify(enabled=cfg["provider"] != "off", provider=cfg["provider"], daily_limit=cfg["daily_limit"],
                       used_today=used, max_message=MAX_MESSAGE)

    @bp.get("/api/ai/chat")
    @core.login_required
    def history():
        with core.lock:
            rows = core.db.execute("SELECT id, role, text, created_at, mode FROM chat_messages WHERE user_id = ? "
                                   "ORDER BY id DESC LIMIT 60", (session["uid"],)).fetchall()[::-1]
        return jsonify(messages=[dict(r) for r in rows])

    @bp.post("/api/ai/chat")
    @core.login_required
    def chat():
        user, uid = core.current_user(), session["uid"]
        d = body()
        text = clean(d.get("message"), MAX_MESSAGE + 1)
        if not text:
            return jsonify(error="Write a question first."), 400
        if len(text) > MAX_MESSAGE:
            return jsonify(error=f"Please keep your question under {MAX_MESSAGE} characters."), 400
        if limited(f"chat:{uid}", 8, 60):
            return too_many()
        ln = ui_lang(user, text)
        if over_limit(uid):
            limit = ai.config()["daily_limit"]
            msg = (f"لقد طرحت {limit} سؤالاً اليوم، وهذا هو الحد اليومي. سأكون هنا غداً! وحتى ذلك الحين، لوحة التحكم ومركز المساعدة متاحان."
                   if ln == "ar" else
                   f"You've asked {limit} questions today, which is the daily limit. I'll be here again tomorrow! Meanwhile the dashboard and Help center have the answers.")
            return jsonify(error=msg, limit_reached=True), 429
        ctx = build_context(core, ln)
        with core.lock:
            past = core.db.execute("SELECT role, text FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT ?",
                                   (uid, HISTORY_TURNS)).fetchall()[::-1]
        turns = [(r["role"], r["text"]) for r in past] + [("user", text)]
        provider = ai.config()["provider"]
        try:
            reply, mode = ai.call(ai.system_prompt(ctx, ln), turns, max_tokens=1024), "ai"
        except ai.AIError:
            reply, mode = ai.fallback_reply(text, ctx, ln), "basic"
        reply = clean(reply, 2000)
        tz_hour = d.get("hour") if isinstance(d.get("hour"), int) and 0 <= d["hour"] < 24 else None
        now = time.time()
        with core.lock:
            core.db.execute("INSERT INTO chat_messages (user_id, role, text, created_at, mode, tz_hour) VALUES (?,?,?,?,?,?)",
                            (uid, "user", text, now, None, tz_hour))
            cur = core.db.execute("INSERT INTO chat_messages (user_id, role, text, created_at, mode) VALUES (?,?,?,?,?)",
                                  (uid, "assistant", reply, now, mode))
            core.db.commit()
        log_use(core, uid, "chat", provider, mode == "basic")
        with core.lock:
            left = max(0, ai.config()["daily_limit"] - used_today(core.db, uid)) if provider != "off" else None
        return jsonify(reply=reply, mode=mode, lang=ln, id=cur.lastrowid, remaining=left)

    @bp.post("/api/ai/clear")
    @core.login_required
    def clear():
        with core.lock:
            core.db.execute("DELETE FROM chat_messages WHERE user_id = ?", (session["uid"],))
            core.db.commit()
        return jsonify(ok=True)

    @bp.get("/api/explain")
    @core.login_required
    def explain():
        """'Why this face?': the rule that fired, worked out in the same order as rules.py. No AI."""
        with core.lock:
            out = insights.explain(core.live["reading"], core.live["eval"], core.live["profile"])
        if out is None:
            return jsonify(error="No readings yet."), 404
        return jsonify(out)

    @bp.post("/api/ai/doctor")
    @core.login_required
    def doctor():
        """Plant doctor: a photo of a leaf plus the readings go to a vision model. The photo is not kept."""
        user, uid = core.current_user(), session["uid"]
        if not ai.enabled():
            return jsonify(error="The plant doctor needs the AI assistant, which is switched off on this server."), 503
        d = body()
        if limited(f"doctor:{uid}", 4, 60):
            return too_many()
        ln = ui_lang(user)
        if over_limit(uid):
            return jsonify(error="You've reached today's question limit. Try again tomorrow.", limit_reached=True), 429
        try:
            raw = base64.b64decode(str(d.get("image", "")).split(",")[-1], validate=True)
        except ValueError:
            raw = b""
        mime = ai.sniff_image(raw)
        if not mime:
            return jsonify(error="Please choose a photo (JPEG, PNG or WebP)."), 400
        if len(raw) > MAX_IMAGE:
            return jsonify(error="That photo is too big. Try another one."), 413
        note = clean(d.get("note"), 300)
        ctx = build_context(core, ln)
        prompt = ai.DOCTOR_PROMPT[ln].format(note=(("The owner adds: " if ln == "en" else "يضيف صاحب النبتة: ") + note) if note else "")
        provider = ai.config()["provider"]
        try:
            reply = ai.call(ai.system_prompt(ctx, ln).replace("in under 120 words", "in under 180 words"),
                            [("user", prompt)], image={"mime": mime, "data": base64.b64encode(raw).decode()}, max_tokens=1500)
            fallback = False
        except ai.AIError:
            reply, fallback = None, True
        log_use(core, uid, "doctor", provider, fallback)
        if reply is None:
            return jsonify(error="The plant doctor couldn't look at the photo right now. Try again in a minute."), 502
        return jsonify(reply=clean(reply, 3000), mode="ai")

    def _write_summary(key, ln, ctx):
        try:
            text = ai.call(ai.system_prompt(ctx, ln), [("user", ai.SUMMARY_PROMPT[ln])], max_tokens=600)
            summary_cache[key] = clean(text, 1200)
            log_use(core, None, "summary", ai.config()["provider"], False)
        except ai.AIError:
            log_use(core, None, "summary", ai.config()["provider"], True)
        finally:
            busy.discard(key)

    @bp.get("/api/ai/summary")
    @core.login_required
    def daily_summary():
        """Today's paragraph. The AI version is written in the background once an hour, so the
        dashboard never waits for it; until then (or with AI off) the built-in summary is shown."""
        ln = ui_lang(core.current_user())
        ctx = build_context(core, ln)
        key = (ai.now_hour_key(), ln)
        if key in summary_cache:
            return jsonify(text=summary_cache[key], mode="ai")
        if ai.enabled() and key not in busy and ctx["today"].get("count"):
            busy.add(key)
            threading.Thread(target=_write_summary, args=(key, ln, ctx), daemon=True).start()
        return jsonify(text=ai.fallback_summary(ctx, ln), mode="basic", pending=key in busy)

    return bp
