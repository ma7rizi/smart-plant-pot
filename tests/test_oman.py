"""Sprout for Oman: the forest, water saved and plant identification."""

import json

import ai
from conftest import send_reading, signup

PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="


def test_forest_counts_trees_by_region(client):
    assert client.get("/api/forest").get_json()["total"] == 0
    assert client.post("/api/forest/plant", json={"region": "dhofar"}).get_json()["total"] == 1
    client.post("/api/forest/plant", json={"region": "dhofar"})
    client.post("/api/forest/plant", json={"region": "muscat"})
    assert client.post("/api/forest/plant", json={"region": "mars"}).status_code == 400
    d = client.get("/api/forest").get_json()
    assert d["total"] == 3 and d["regions"]["dhofar"] == 2 and d["regions"]["muscat"] == 1 and d["today"] == 3


def test_water_saved_uses_real_waterings(client):
    signup(client)
    assert client.get("/api/water/saved").get_json() == {"empty": True}
    send_reading(client, soil_moisture=20)
    send_reading(client, soil_moisture=60)   # a 40 % jump: a watering
    d = client.get("/api/water/saved").get_json()
    assert d["days"] == 1 and d["waterings"] == 1 and d["saved"] == 0 and d["cup_ml"] == 250


def test_identify_needs_ai_and_a_photo(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert client.post("/api/ai/identify", json={"image": PNG}).status_code == 503
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    assert client.post("/api/ai/identify", json={"image": "not a photo"}).status_code == 400
    sent = {}

    def fake_post(url, headers, body, timeout):
        sent.update(body=body)
        out = {"is_plant": True, "name": "ريحان", "latin": "Ocimum basilicum", "confidence": "sure!", "care": "Sun.", "oman_tip": "Water early."}
        return {"candidates": [{"content": {"parts": [{"text": json.dumps(out)}]}}]}
    monkeypatch.setattr(ai, "_post", fake_post)
    d = client.post("/api/ai/identify", json={"image": PNG, "lang": "ar"}).get_json()
    assert d["name"] == "ريحان" and d["confidence"] == "low"   # an unknown confidence becomes low
    parts = sent["body"]["contents"][-1]["parts"]
    assert parts[0]["inline_data"]["mime_type"] == "image/png" and sent["body"]["generationConfig"]["responseMimeType"] == "application/json"


def test_csp_allows_the_weather_service_only(client):
    csp = client.get("/").headers["Content-Security-Policy"]
    assert "connect-src 'self' https://api.open-meteo.com;" in csp
