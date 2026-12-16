"""Support tickets, feedback, achievements, CSV export, family access, diary uploads,
account settings, security headers and the CSRF guard."""

import time
import base64

import app as sprout
import garden
import practical
from conftest import login_admin, send_reading, signup

TICKET = {"name": "Mona Test", "email": "mona@example.com", "phone": "", "topic": "Website problem",
          "message": "The chart does not load on my phone."}


def test_ticket_flow(client):
    signup(client)
    ref = client.post("/api/support", json=TICKET).get_json()["ref"]
    mine = client.get("/api/tickets/mine").get_json()["tickets"]
    assert [t["ref"] for t in mine] == [ref] and mine[0]["status"] == "open"
    client.post("/api/logout")
    login_admin(client)
    r = client.post(f"/api/admin/tickets/{ref}", json={"reply": "Try reloading the app.", "status": "answered"})
    assert r.status_code == 200 and r.get_json()["ticket"]["status"] == "answered"
    client.post("/api/logout")
    # a visitor checks it with the reference number and email
    d = client.post("/api/tickets/lookup", json={"ref": ref, "email": "MONA@example.com"}).get_json()
    assert d["ticket"]["replies"][0]["text"] == "Try reloading the app."
    assert client.post("/api/tickets/lookup", json={"ref": ref, "email": "x@example.com"}).status_code == 404


def test_user_cannot_read_or_reply_to_others_tickets(client):
    ref = client.post("/api/support", json=TICKET).get_json()["ref"]
    signup(client, "other")
    assert client.post(f"/api/tickets/{ref}/reply", json={"text": "hi"}).status_code == 404
    assert client.post(f"/api/admin/tickets/{ref}", json={"status": "closed"}).status_code == 403


def test_feedback_and_survey(client):
    signup(client)
    assert client.post("/api/feedback", json={"kind": "ai", "ref": "msg-1", "vote": 1}).status_code == 200
    assert client.post("/api/feedback", json={"kind": "ai", "ref": "msg-1", "vote": -1}).status_code == 200
    assert client.post("/api/feedback", json={"kind": "bad", "vote": 1}).status_code == 400
    assert client.post("/api/survey", json={"easy": 5, "useful": 4, "recommend": 9}).status_code == 400
    assert client.post("/api/survey", json={"easy": 5, "useful": 4, "recommend": 5, "comment": "Nice"}).status_code == 200
    assert client.get("/api/survey/due").get_json()["due"] is False
    client.post("/api/logout")
    login_admin(client)
    d = client.get("/api/admin/feedback").get_json()
    assert d["votes"] == [{"kind": "ai", "up": 0, "down": 1}] and d["survey"]["responses"] == 1


def test_achievements_from_stored_data(client):
    signup(client)
    send_reading(client, soil_moisture=20)       # THIRSTY
    send_reading(client, soil_moisture=55)       # watered (a 35% jump) and HAPPY again
    d = client.get("/api/achievements").get_json()
    earned = {b["key"] for b in d["badges"] if b["earned"]}
    assert {"first_reading", "first_watering", "rescuer"} <= earned
    assert "heat_wave" not in earned


def test_csv_export(client):
    signup(client)
    send_reading(client, ts="2026-05-01T10:00:00")
    send_reading(client, ts="2026-05-03T10:00:00")
    r = client.get("/api/export.csv?from=2026-05-01&to=2026-05-02")
    lines = r.get_data(as_text=True).strip().splitlines()
    assert r.mimetype == "text/csv" and lines[0].startswith("pot_clock,") and len(lines) == 2 and lines[1].endswith("HAPPY")
    assert client.get("/api/export.csv?from=2026-05-03&to=2026-05-01").status_code == 400


def test_history_by_date_range(client):
    signup(client)
    send_reading(client, ts="2026-05-01T10:00:00")
    send_reading(client, ts="2026-05-02T10:00:00")
    d = client.get("/api/history?range=custom&from=2026-05-02&to=2026-05-02").get_json()
    assert [r["ts"] for r in d["readings"]] == ["2026-05-02T10:00:00"]
    assert client.get("/api/history?range=custom&from=x&to=y").status_code == 400


def test_family_invite_makes_a_read_only_account(client):
    signup(client, "owner")
    url = client.post("/api/family/invite").get_json()["url"]
    token = url.split("invite=")[1]
    client.post("/api/logout")
    viewer = signup(client, "grandma", invite=token)
    assert viewer["access"] == "viewer"
    send_reading(client)
    assert client.get("/api/live").status_code == 200                       # can see the dashboard
    assert client.post("/api/profile", json={"id": "basil"}).status_code == 403   # cannot change settings
    assert client.post("/api/plant", json={"name": "Bob"}).status_code == 403
    assert client.post("/api/family/invite").status_code == 403
    client.post("/api/logout")
    r = client.post("/api/signup", json={"name": "Again", "username": "again", "password": "password123", "invite": token})
    assert r.status_code == 400   # an invite works once


def test_plant_name_used_in_alerts_and_display(client):
    signup(client)
    client.post("/api/plant", json={"name": "Minty"})
    send_reading(client)
    send_reading(client, soil_moisture=10)
    d = client.get("/api/live").get_json()
    assert d["display_name"] == "Minty" and d["local"]["headline"] == "Minty needs water"
    ar = client.get("/api/live?lang=ar").get_json()
    assert ar["local"]["headline"] == "Minty يحتاج إلى الماء"
    assert d["eval"]["headline"] == "Mint needs water"   # rules.py's own text is unchanged


def test_diary_upload_checks(client):
    signup(client)
    assert client.post("/api/diary", json={"note": "", "photo": ""}).status_code == 400
    bad = base64.b64encode(b"<svg onload=alert(1)>").decode()
    assert client.post("/api/diary", json={"photo": bad}).status_code == 400
    jpg = base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 200).decode()
    eid = client.post("/api/diary", json={"note": "New leaf!", "photo": jpg}).get_json()["id"]
    r = client.get(f"/api/diary/{eid}/photo")
    assert r.status_code == 200 and r.headers["X-Content-Type-Options"] == "nosniff"
    signup_other = client.application.test_client()
    signup(signup_other, "someone")
    assert signup_other.post(f"/api/diary/{eid}/delete").status_code == 404   # not theirs


def test_account_settings_and_delete(client):
    signup(client)
    r = client.post("/api/account", json={"lang": "ar", "theme": "light", "reduce_motion": True,
                                          "prefs": {"alerts": {"temp": False}, "quiet": {"on": True, "from": "22:00", "to": "07:00"}, "tz": 240}})
    u = r.get_json()["user"]
    assert u["lang"] == "ar" and u["theme"] == "light" and u["reduce_motion"] and not u["prefs"]["alerts"]["temp"]
    assert client.post("/api/account", json={"theme": "pink"}).status_code == 400
    assert client.post("/api/account/password", json={"current": "wrong", "new": "newpassword1"}).status_code == 400
    assert client.post("/api/account/password", json={"current": "password123", "new": "newpassword1"}).status_code == 200
    assert client.post("/api/account/delete", json={"password": "password123"}).status_code == 400
    assert client.post("/api/account/delete", json={"password": "newpassword1"}).status_code == 200
    assert client.get("/api/me").status_code == 401


def test_quiet_hours():
    prefs = sprout.user_prefs('{"quiet": {"on": true, "from": "22:00", "to": "07:00"}, "tz": 240}')
    midnight_oman = 20 * 3600   # 20:00 UTC = 00:00 in Oman (UTC+4)
    noon_oman = 8 * 3600
    assert sprout.in_quiet_hours(prefs, now=midnight_oman)
    assert not sprout.in_quiet_hours(prefs, now=noon_oman)


def test_disabled_user_cannot_sign_in(client):
    signup(client, "badguy")
    uid = client.get("/api/me").get_json()["user"]["id"]
    client.post("/api/logout")
    login_admin(client)
    assert client.post(f"/api/admin/users/{uid}", json={"disabled": True}).status_code == 200
    client.post("/api/logout")
    r = client.post("/api/login", json={"username": "badguy", "password": "password123"})
    assert r.status_code == 403


def test_security_headers_and_csrf(client):
    r = client.get("/")
    assert "default-src 'self'" in r.headers["Content-Security-Policy"]
    assert r.headers["X-Content-Type-Options"] == "nosniff" and r.headers["Referrer-Policy"]
    signup(client)
    r = client.post("/api/feedback", json={"kind": "ai", "ref": "x", "vote": 1}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    r = client.post("/api/feedback", json={"kind": "ai", "ref": "x", "vote": 1}, headers={"Origin": "http://localhost"})
    assert r.status_code == 200


def test_rate_limit_on_new_endpoints(client):
    signup(client)
    codes = [client.post("/api/feedback", json={"kind": "ai", "ref": str(i), "vote": 1}).status_code for i in range(32)]
    assert codes.count(429) == 2


def test_whatsapp_number_only_from_environment(client, monkeypatch):
    assert client.get("/api/support/config").get_json()["whatsapp"] == ""
    monkeypatch.setenv("SUPPORT_WHATSAPP", "+968 1234 5678")
    assert client.get("/api/support/config").get_json()["whatsapp"] == "96812345678"


def test_friendly_404(client):
    r = client.get("/no-such-page")
    assert r.status_code == 404 and b"wandered off" in r.data
    assert client.get("/api/no-such").get_json()["error"]


def test_presentation_needs_simulator(client):
    login_admin(client)
    assert client.post("/api/admin/presentation", json={}).status_code == 409


def test_care_reminders(client):
    signup(client)
    tasks = client.get("/api/care").get_json()["tasks"]
    assert not any(t["due"] for t in tasks)   # a new pot is not told that everything is overdue
    sprout.db.execute("UPDATE settings SET value = ? WHERE key = 'care_start'", (str(time.time() - 400 * 86400),))
    sprout.db.commit()
    tasks = client.get("/api/care").get_json()["tasks"]
    assert all(t["due"] for t in tasks)       # counted from the start date, so they fall due later
    tasks = client.post("/api/care/done", json={"task": "rotate"}).get_json()["tasks"]
    rotate = next(t for t in tasks if t["task"] == "rotate")
    assert not rotate["due"] and rotate["due_in_days"] == 7


def test_daily_care_reminder_is_sent_once_a_day(client, monkeypatch):
    sent = []
    monkeypatch.setattr(sprout, "push_later", lambda *a, **k: sent.append((a, k)))
    monkeypatch.setattr(garden.threading, "Timer", lambda *a, **k: type("T", (), {"start": lambda self: None, "daemon": True})())
    signup(client)
    send_reading(client)
    garden.remind_care(sprout)
    assert sent == []                         # nothing is due on day one
    sprout.db.execute("UPDATE settings SET value = ? WHERE key = 'care_start'", (str(time.time() - 400 * 86400),))
    sprout.db.execute("DELETE FROM settings WHERE key = 'care_push_day'")
    sprout.db.commit()
    garden.remind_care(sprout)
    garden.remind_care(sprout)
    assert len(sent) == 1 and sent[0][0][0] == "Care reminder" and sent[0][1]["category"] == "reminders"
    import lang
    assert lang.localize_event("Care reminder", "Due now: Fertilise, Repot.", "ar")[1] == "حان وقت: التسميد، تغيير الأصيص."


def _readings_at(client, start_ts, soils, minutes=10, **extra):
    """Send readings on the pot's clock, `minutes` apart."""
    from datetime import datetime, timedelta
    t0 = datetime.fromisoformat(start_ts)
    for i, s in enumerate(soils):
        send_reading(client, soil_moisture=s, ts=(t0 + timedelta(minutes=minutes * i)).isoformat(), **extra)


def test_watering_forecast(client):
    signup(client)
    assert client.get("/api/forecast").get_json()["watering"]["status"] == "learning"
    _readings_at(client, "2026-05-01T08:00:00", [60 - i for i in range(12)])   # drying 6% per hour
    w = client.get("/api/forecast").get_json()["watering"]
    assert w["status"] == "forecast" and abs(w["rate"] + 6) < 0.1 and 3.9 < w["hours"] < 4.1   # 49% down to 25% at 6% an hour
    send_reading(client, soil_moisture=20, ts="2026-05-01T10:00:00")
    assert client.get("/api/forecast").get_json()["watering"]["status"] == "now"


def test_sensor_fault_detection():
    import time as _t
    now = _t.time()
    db = sprout.db
    for i in range(40):   # 40 minutes of soil at 0%
        db.execute("INSERT INTO readings (device_id, ts, received_at, soil, temp, humidity, light, state, score) VALUES (?,?,?,?,?,?,?,?,?)",
                   ("p", f"2026-05-01T12:{i:02d}:00", now - 2400 + i * 60, 0.0, 22 + i * 0.01, 50 + i * 0.1, 5000, "normal", 50))
    db.commit()
    assert practical.sensor_faults(db, now) == ["soil_zero"]


def test_alerts_offline_fault_and_forecast_are_sent_once(client, monkeypatch):
    sent = []
    monkeypatch.setattr(sprout, "push_later", lambda *a, **k: sent.append(a[0]))
    signup(client)
    _readings_at(client, "2026-05-01T08:00:00", [49 - 3 * i for i in range(8)], minutes=60)   # ends at 28%, 3% an hour: 1 h to 25%
    practical.check_alerts(sprout, force=True)
    practical.check_alerts(sprout, force=True)
    assert sent.count("Water soon (forecast)") == 1
    sprout.live["received"] -= 31 * 60   # the pot has been quiet for 31 minutes
    practical.check_alerts(sprout, force=True)
    practical.check_alerts(sprout, force=True)
    assert sent.count("Pot offline") == 1
    titles = [r["title"] for r in sprout.db.execute("SELECT title FROM events")]
    assert "Pot offline" in titles   # also shown in the notifications list
    import lang
    assert lang.localize_event("Pot offline", "No reading for 31 minutes. Check the pot's power and Wi-Fi.", "ar")[0] == "الأصيص غير متصل"


def test_morning_message_once_a_day(client, monkeypatch):
    sent = []
    monkeypatch.setattr(sprout, "push_later", lambda *a, **k: sent.append((a, k)))
    signup(client)
    client.post("/api/account", json={"prefs": {"morning": {"on": True, "time": "00:00"}, "tz": 0}})
    send_reading(client)
    practical.check_alerts(sprout, force=True)
    practical.check_alerts(sprout, force=True)
    morning = [s for s in sent if s[1].get("category") == "morning"]
    assert len(morning) == 1 and morning[0][0][0].startswith("Good morning")
    assert client.post("/api/account", json={"prefs": {"morning": {"on": True, "time": "8am"}}}).status_code == 400


def test_manual_watering(client):
    signup(client)
    send_reading(client)
    assert client.post("/api/water/manual").status_code == 200
    assert client.post("/api/water/manual").status_code == 429   # once a minute
    ev = client.get("/api/live?lang=ar").get_json()["events"]
    assert any(e["title"] == "Watered" and e["title_local"] == "تم السقي يدوياً" for e in ev)
    assert {b["key"] for b in client.get("/api/achievements").get_json()["badges"] if b["earned"]} >= {"first_watering"}


def test_setup_status_and_backup(client):
    signup(client)
    d = client.get("/api/setup/status").get_json()
    assert d["readings"] == 0 and d["server_url"].endswith("/api/readings") and d["server_url"].startswith("http://")
    send_reading(client)
    assert client.get("/api/setup/status").get_json()["online"] is True
    assert client.get("/api/admin/backup").status_code == 403
    client.post("/api/logout")
    login_admin(client)
    r = client.get("/api/admin/backup")
    assert r.status_code == 200 and r.data[:16] == b"SQLite format 3\x00"


def test_download_my_data(client):
    signup(client)
    client.post("/api/feedback", json={"kind": "ai", "ref": "m1", "vote": 1})
    r = client.get("/api/account/export")
    d = r.get_json(force=True)
    assert "attachment" in r.headers["Content-Disposition"]
    assert d["account"]["username"] == "mona" and "password_hash" not in d["account"]
    assert d["feedback"][0]["ref"] == "m1"
    client.post("/api/logout")
    assert client.get("/api/account/export").status_code == 401


def test_pot_attempts_are_logged_for_the_setup_diagnosis(client, monkeypatch):
    sprout.db.execute("DELETE FROM pot_attempts"); sprout.db.commit()
    signup(client)
    assert client.get("/api/setup/attempts").get_json()["diagnosis"] == "none"
    monkeypatch.setattr(sprout, "API_KEY", "right-key")
    client.post("/api/readings", json={"soil_moisture": 40}, headers={"X-Api-Key": "nope"})
    d = client.get("/api/setup/attempts").get_json()
    assert d["diagnosis"] == "wrong_key" and d["attempts"][0]["status"] == 401
    assert "right-key" not in str(d) and "nope" not in str(d)          # the key is never stored or shown
    client.post("/api/readings", json={"soil_moisture": 40}, headers={"X-Api-Key": "right-key"})
    d = client.get("/api/setup/attempts").get_json()
    assert d["diagnosis"] == "missing" and "temperature" in d["attempts"][0]["reason"]
    client.post("/api/readings", json={"soil_moisture": 40, "temperature": 25, "humidity": 50, "light": 300},
                headers={"X-Api-Key": "right-key"})
    assert client.get("/api/setup/attempts").get_json()["diagnosis"] == "ok"


def test_username_with_spaces_and_capitals_works(client):
    """User test (Dec 2026): testers typed names like 'Said Sami'. Spaces become _ and case is ignored."""
    user = signup(client, username="  Said Sami ")
    assert user["username"] == "said_sami"
    client.post("/api/logout")
    assert client.post("/api/login", json={"username": "SAID SAMI", "password": "password123"}).status_code == 200
    r = client.post("/api/signup", json={"name": "Arabic", "username": "سعيد", "password": "password123"})
    assert r.status_code == 400 and "English" in r.get_json()["errors"]["username"]


def test_new_account_sees_the_shared_pot_readings(client):
    """A brand-new account sees the readings the pot has already sent (and its History)."""
    send_reading(client, soil_moisture=44)
    signup(client, username="newbie")
    assert client.get("/api/live").get_json()["reading"]["soil"] == 44
    assert client.get("/api/history").status_code == 200
