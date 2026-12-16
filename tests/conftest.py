"""Test setup: a fresh temporary database, AI switched off unless a test switches it on,
and a Flask test client for the real app (no simulator, no network)."""

import json
import os
import sys
import tempfile

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
_tmp = tempfile.mkdtemp()
os.environ["SPROUT_DB"] = os.path.join(_tmp, "test.db")   # must be set before app is imported
os.environ["SPROUT_FULL"] = "1"   # the tests cover every feature; tests/test_focus.py checks focus mode
for key in ("AI_PROVIDER", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "AI_MODEL", "SUPPORT_WHATSAPP", "API_KEY", "REAL_POT"):
    os.environ.pop(key, None)

import app as sprout  # noqa: E402
import garden  # noqa: E402
import practical  # noqa: E402
import webutil  # noqa: E402

sprout.init_db()
garden.UPLOADS = os.path.join(_tmp, "uploads")

READING = {"device_id": "pot-test", "soil_moisture": 55, "temperature": 23, "humidity": 55, "light": 12000}


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    """Each test starts with no readings, no rate-limit history and AI off."""
    webutil._hits.clear()
    practical._last_check[0] = float('inf')   # background alert checks only run in the tests that ask for them
    db = sprout.db
    for table in ("readings", "events", "chat_messages", "ai_log", "feedback", "surveys", "achievements", "diary_entries",
                  "care_done", "ticket_replies", "support_messages", "invites", "pot_attempts", "honour_board", "forest", "minty_memory"):
        db.execute(f"DELETE FROM {table}")
    db.execute("DELETE FROM users WHERE username != 'admin'")
    db.execute("DELETE FROM settings WHERE key IN ('plant_name', 'profile', 'alert_state', 'care_start', 'care_push_day')")
    db.commit()
    sprout.live.update(reading=None, eval=None, received=0.0, device_id=None, last_watered=None,
                       profile="pot", via=None, plant_name="")
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    yield


@pytest.fixture
def client():
    return sprout.app.test_client()


def signup(client, username="mona", name="Mona Test", password="password123", **extra):
    r = client.post("/api/signup", json={"name": name, "username": username, "password": password, **extra})
    assert r.status_code == 200, r.get_json()
    return r.get_json()["user"]


def login_admin(client):
    r = client.post("/api/login", json={"username": "admin", "password": "admin123"})
    assert r.status_code == 200
    return r.get_json()["user"]


def send_reading(client, **override):
    body = {**READING, **override}
    r = client.post("/api/readings", data=json.dumps(body), content_type="application/json")
    assert r.status_code == 200, r.get_json()
    return r.get_json()


def fake_gemini(monkeypatch, text="Hello from the AI.", calls=None):
    """Switch AI on with a fake Gemini that answers `text` (and records what it was sent)."""
    import ai
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    def post(url, headers, body, timeout):
        if calls is not None:
            calls.append({"url": url, "headers": headers, "body": body, "timeout": timeout})
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}
    monkeypatch.setattr(ai, "_post", post)
