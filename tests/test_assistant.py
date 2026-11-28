"""Ask Sprout: built-in answers without AI, real answers with a (fake) provider, fallback on
failure, the daily limit, message length, and that the server builds the context itself."""

import base64

import ai
from conftest import fake_gemini, send_reading, signup


def test_chat_without_ai_uses_basic_mode(client):
    signup(client)
    send_reading(client, soil_moisture=12)
    d = client.post("/api/ai/chat", json={"message": "Why this face?"}).get_json()
    assert d["mode"] == "basic"
    assert "thirsty" in d["reply"].lower() and "25" in d["reply"]


def test_basic_mode_answers_in_arabic(client):
    signup(client)
    send_reading(client)
    d = client.post("/api/ai/chat", json={"message": "متى أسقيك؟"}).get_json()
    assert d["lang"] == "ar" and d["mode"] == "basic"
    assert any("؀" <= ch <= "ۿ" for ch in d["reply"])


def test_basic_mode_without_readings_says_so(client):
    signup(client)
    d = client.post("/api/ai/chat", json={"message": "How are you?"}).get_json()
    assert "readings" in d["reply"]


def test_chat_with_ai_sends_server_context(client, monkeypatch):
    calls = []
    fake_gemini(monkeypatch, "I'm doing great, thanks!", calls)
    signup(client)
    send_reading(client, temperature=31.5)
    # Anything the browser sends besides the message is ignored: the context comes from the server.
    d = client.post("/api/ai/chat", json={"message": "How are you?", "reading": {"temp": 99}}).get_json()
    assert d["mode"] == "ai" and d["reply"] == "I'm doing great, thanks!"
    system = calls[0]["body"]["system_instruction"]["parts"][0]["text"]
    assert '"temp": 31.5' in system and "99" not in system
    assert '"face": "HOT"' in system
    assert "never invent readings" in system.lower() or "Never invent readings" in system
    assert calls[0]["timeout"] <= 15
    assert calls[0]["headers"]["x-goog-api-key"] == "test-key"   # the key goes in a header, not the URL
    assert "key=" not in calls[0]["url"]


def test_chat_history_and_clear(client, monkeypatch):
    fake_gemini(monkeypatch, "Answer.")
    signup(client)
    send_reading(client)
    client.post("/api/ai/chat", json={"message": "one"})
    msgs = client.get("/api/ai/chat").get_json()["messages"]
    assert [m["role"] for m in msgs] == ["user", "assistant"]
    client.post("/api/ai/clear")
    assert client.get("/api/ai/chat").get_json()["messages"] == []


def test_ai_failure_falls_back(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    def boom(*a, **k):
        raise ai.AIError("timed out")
    monkeypatch.setattr(ai, "_post", boom)
    signup(client)
    send_reading(client)
    d = client.post("/api/ai/chat", json={"message": "When should I water you?"}).get_json()
    assert d["mode"] == "basic" and "soil" in d["reply"].lower()


def test_daily_limit_is_enforced(client, monkeypatch):
    fake_gemini(monkeypatch)
    monkeypatch.setenv("AI_DAILY_LIMIT", "2")
    signup(client)
    send_reading(client)
    assert client.post("/api/ai/chat", json={"message": "a"}).status_code == 200
    assert client.post("/api/ai/chat", json={"message": "b"}).status_code == 200
    r = client.post("/api/ai/chat", json={"message": "c"})
    assert r.status_code == 429 and r.get_json()["limit_reached"]


def test_message_length_limit(client):
    signup(client)
    assert client.post("/api/ai/chat", json={"message": "x" * 501}).status_code == 400
    assert client.post("/api/ai/chat", json={"message": "   "}).status_code == 400


def test_claude_provider_request_shape(monkeypatch):
    calls = []
    monkeypatch.setenv("AI_PROVIDER", "claude")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

    def post(url, headers, body, timeout):
        calls.append((url, headers, body))
        return {"content": [{"type": "text", "text": "hi"}], "stop_reason": "end_turn"}
    monkeypatch.setattr(ai, "_post", post)
    assert ai.call("system", [("assistant", "old"), ("user", "q")]) == "hi"
    url, headers, body = calls[0]
    assert url.endswith("/v1/messages") and headers["anthropic-version"] == "2023-06-01"
    assert body["model"] == "claude-haiku-5-5" and body["messages"][0]["role"] == "user"   # leading assistant turn dropped


def test_provider_off_without_key(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    assert ai.config()["provider"] == "off"


def test_explain_reports_the_rule_that_fired(client):
    signup(client)
    assert client.get("/api/explain").status_code == 404
    send_reading(client, soil_moisture=20, temperature=35)
    d = client.get("/api/explain").get_json()
    assert d["pot_face"] == "THIRSTY"   # THIRSTY is checked before HOT
    assert d["fired"] == {"face": "THIRSTY", "sensor": "soil", "op": "<", "threshold": 25, "value": 20.0, "match": True}
    assert [c["face"] for c in d["checks"] if c["match"]] == ["THIRSTY", "HOT"]


def test_doctor_needs_ai_and_a_real_image(client, monkeypatch):
    signup(client)
    send_reading(client)
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 100).decode()
    assert client.post("/api/ai/doctor", json={"image": png}).status_code == 503
    fake_gemini(monkeypatch, "- Likely causes: dry soil")
    assert client.post("/api/ai/doctor", json={"image": base64.b64encode(b"not an image").decode()}).status_code == 400
    assert client.post("/api/ai/doctor", json={"image": base64.b64encode(b"\x89PNG" + b"0" * 800_000).decode()}).status_code == 413
    d = client.post("/api/ai/doctor", json={"image": "data:image/png;base64," + png}).get_json()
    assert d["mode"] == "ai" and "Likely" in d["reply"]


def test_summary_falls_back_when_ai_off(client):
    signup(client)
    send_reading(client)
    d = client.get("/api/ai/summary").get_json()
    assert d["mode"] == "basic" and "24 hours" in d["text"]
