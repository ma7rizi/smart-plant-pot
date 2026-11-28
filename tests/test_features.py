"""Support tickets, feedback, achievements, CSV export, family access, diary uploads,
account settings, security headers and the CSRF guard."""

import base64

import app as sprout
import garden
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
    assert all(t["due"] for t in tasks)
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
    garden.remind_care(sprout)
    assert len(sent) == 1 and sent[0][0][0] == "Care reminder" and sent[0][1]["category"] == "reminders"
    import lang
    assert lang.localize_event("Care reminder", "Due now: Fertilise, Repot.", "ar")[1] == "حان وقت: التسميد، تغيير الأصيص."
