"""The existing API keeps its request and response shapes (the pot and older clients rely on them)."""

from conftest import READING, login_admin, send_reading, signup


def test_reading_reply_shape_is_unchanged(client):
    out = send_reading(client)
    assert set(out) == {"state", "mood", "display"}
    assert out == {"state": "healthy", "mood": "happy", "display": "HAPPY"}


def test_bad_reading_is_rejected(client):
    r = client.post("/api/readings", json={"soil_moisture": 10})
    assert r.status_code == 400


def test_api_key_is_still_checked(client, monkeypatch):
    import app as sprout
    monkeypatch.setattr(sprout, "API_KEY", "secret")
    assert client.post("/api/readings", json=READING).status_code == 401
    r = client.post("/api/readings", json=READING, headers={"X-Api-Key": "secret"})
    assert r.status_code == 200


def test_live_keeps_old_fields_and_adds_new_ones(client):
    signup(client)
    send_reading(client)
    d = client.get("/api/live").get_json()
    for key in ("online", "age", "device_id", "via", "profile", "reading", "eval", "last_watered", "total_readings", "now", "events", "spark"):
        assert key in d
    assert d["local"]["headline"] == d["eval"]["headline"]   # English with no custom name: same text
    assert "spark_hour" in d and "display_name" in d


def test_history_by_count_still_works(client):
    signup(client)
    for _ in range(3):
        send_reading(client)
    d = client.get("/api/history?limit=10").get_json()
    assert len(d["readings"]) == 3 and set(d["readings"][0]) == {"ts", "soil", "temp", "humidity", "light", "state", "score"}


def test_support_form_still_gives_a_reference(client):
    r = client.post("/api/support", json={"name": "Visitor", "email": "v@example.com", "phone": "", "topic": "Other",
                                          "message": "Hello, the pot is great."})
    d = r.get_json()
    assert r.status_code == 200 and d["ok"] and d["ref"].startswith("SP-")


def test_signed_out_endpoints_answer_401(client):
    for url in ("/api/live", "/api/history", "/api/profiles", "/api/me", "/api/ai/chat", "/api/achievements"):
        assert client.get(url).status_code == 401, url


def test_admin_only_endpoints(client):
    signup(client)
    assert client.post("/api/reset").status_code == 403
    assert client.get("/api/admin/status").status_code == 403
    assert client.get("/api/admin/tickets").status_code == 403
    client.post("/api/logout")
    login_admin(client)
    assert client.get("/api/admin/status").status_code == 200


def test_session_endpoint_never_401(client):
    assert client.get("/api/session").get_json() == {"user": None}
    signup(client)
    assert client.get("/api/session").get_json()["user"]["username"] == "mona"


def test_reset_clears_everything_built_from_readings(client):
    login_admin(client)
    send_reading(client, soil_moisture=20)
    send_reading(client, soil_moisture=60)
    client.get("/api/achievements")
    assert client.post("/api/reset").get_json() == {"ok": True}
    d = client.get("/api/live").get_json()
    assert d["reading"] is None and d["total_readings"] == 0 and d["events"] == []
    assert not any(b["earned"] for b in client.get("/api/achievements").get_json()["badges"])


def test_site_files_are_kept_by_the_browser(client):
    """JS and CSS carry a fingerprint (?v=) and are kept for a year; data and pages are never kept."""
    import re
    import app as sprout
    page = client.get("/").get_data(as_text=True)
    assert 'src="js/app.js?v=' + sprout.ASSET_V + '"' in page and 'href="css/style.css?v=' + sprout.ASSET_V + '"' in page
    assert not re.search(r'src="js/[^"?]+\.js"', page)           # every script has its fingerprint
    assert "immutable" in client.get("/js/app.js?v=" + sprout.ASSET_V).headers["Cache-Control"]
    assert client.get("/js/app.js").headers["Cache-Control"] == "no-cache"   # without it: checked each time
    assert client.get("/").headers["Cache-Control"] == "no-store"
    assert client.get("/api/session").headers["Cache-Control"] == "no-store"
