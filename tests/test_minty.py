"""Ask Minty: the site guide with structured replies {answer, mood, point_to}."""

import json

import ai
import minty
from conftest import send_reading, signup

Q = {"question": "Why is the pot thirsty?", "lang": "en", "page": "dashboard", "targets": ["oled", "sensors"]}


def test_visitor_gets_a_basic_answer_when_ai_is_off(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert client.get("/api/minty").get_json()["enabled"] is False
    d = client.post("/api/minty/ask", json=Q).get_json()
    assert d["mode"] == "basic" and "25" in d["answer"] and d["mood"] in minty.MOODS and d["point_to"] is None
    ar = client.post("/api/minty/ask", json={**Q, "question": "ما هي الحساسات؟", "lang": "ar"}).get_json()
    assert "ESP32" in ar["answer"] and ar["lang"] == "ar"
    assert client.post("/api/minty/ask", json={**Q, "question": ""}).status_code == 400
    assert client.post("/api/minty/ask", json={**Q, "question": "x" * 501}).status_code == 400


def test_parse_reply_keeps_only_known_moods_and_targets():
    r = minty.parse_reply({"answer": " Hi ", "mood": "furious", "point_to": "evil"}, ["oled"])
    assert r == {"answer": "Hi", "mood": "unsure", "point_to": None, "follow_up": None}
    assert minty.parse_reply({"answer": "Look", "mood": "worried", "point_to": "oled"}, ["oled"])["point_to"] == "oled"
    assert minty.parse_reply({"mood": "happy"}, []) is None


def test_request_is_cleaned():
    req, err = minty.clean_request({"question": "hi", "page": "../etc", "targets": ["ok-id", "<b>", 5],
                                    "history": [{"role": "assistant", "text": "a"}, {"role": "user", "text": "u"}, {"role": "assistant", "text": "b"}]})
    assert err is None and req["page"] == "unknown" and req["targets"] == ["ok-id"]
    assert req["history"] == [("user", "u"), ("assistant", "b")]


def test_gemini_structured_reply(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    sent = {}

    def fake_post(url, headers, body, timeout):
        sent.update(url=url, body=body)
        text = json.dumps({"answer": "My screen shows THIRSTY.", "mood": "worried", "point_to": "oled", "follow_up": "How do I fix it?"})
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}
    monkeypatch.setattr(ai, "_post", fake_post)
    d = client.post("/api/minty/ask", json=Q).get_json()
    assert d == {**d, "answer": "My screen shows THIRSTY.", "mood": "worried", "point_to": "oled", "mode": "ai", "follow_up": "How do I fix it?"}
    gc = sent["body"]["generationConfig"]
    assert gc["responseMimeType"] == "application/json" and gc["responseSchema"]["properties"]["mood"]["enum"] == minty.MOODS
    assert "generateContent" in sent["url"]
    # a visitor's question never carries the owner's plant data
    assert '"PLANT": null' in sent["body"]["system_instruction"]["parts"][0]["text"]


def test_claude_structured_reply_and_plant_context(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("AI_PROVIDER", "claude")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    sent = {}

    def fake_post(url, headers, body, timeout):
        sent.update(body=body)
        return {"stop_reason": "end_turn", "content": [{"type": "text", "text": json.dumps({"answer": "All good!", "mood": "happy", "point_to": ""})}]}
    monkeypatch.setattr(ai, "_post", fake_post)
    signup(client)
    send_reading(client, soil_moisture=50)
    d = client.post("/api/minty/ask", json=Q).get_json()
    assert d["answer"] == "All good!" and d["mood"] == "happy" and d["point_to"] is None
    fmt = sent["body"]["output_config"]["format"]
    assert fmt["type"] == "json_schema" and fmt["schema"]["required"] == ["answer", "mood", "point_to", "follow_up"]
    assert "tool_choice" not in sent["body"]
    assert '"PLANT": {' in sent["body"]["system"]   # the signed-in owner's plant, built on the server


def test_bad_ai_reply_falls_back(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(ai, "_post", lambda *a: {"candidates": [{"content": {"parts": [{"text": "not json"}]}}]})
    d = client.post("/api/minty/ask", json=Q).get_json()
    assert d["mode"] == "basic" and d["answer"]
