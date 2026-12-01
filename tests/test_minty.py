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
    assert fmt["type"] == "json_schema" and fmt["schema"]["required"] == ["answer", "mood", "point_to", "follow_up", "action"]
    assert "tool_choice" not in sent["body"]
    assert '"PLANT": {' in sent["body"]["system"]   # the signed-in owner's plant, built on the server


def test_bad_ai_reply_falls_back(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(ai, "_post", lambda *a: {"candidates": [{"content": {"parts": [{"text": "not json"}]}}]})
    d = client.post("/api/minty/ask", json=Q).get_json()
    assert d["mode"] == "basic" and d["answer"]


# ---- Minty does what the user asks, within the user's rights ----------------------------------------
def ask_with_action(client, monkeypatch, action, question="Please do it"):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    sent = {}

    def fake_post(url, headers, body, timeout):
        sent["system"] = body["system_instruction"]["parts"][0]["text"]
        text = json.dumps({"answer": "Done!", "mood": "happy", "point_to": "", "follow_up": "", "action": action})
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}
    monkeypatch.setattr(ai, "_post", fake_post)
    d = client.post("/api/minty/ask", json={**Q, "question": question}).get_json()
    return d, sent["system"]


def test_visitor_actions_are_limited_to_moving_around(client, monkeypatch):
    d, system = ask_with_action(client, monkeypatch, {"type": "theme", "arg": "Dark"})
    assert d["action"] == {"type": "theme", "theme": "dark"}
    assert '"plant_type"' not in system and '"theme"' in system and '"SIGNED_IN": false' in system
    # a visitor cannot change the pot, nor open a page that needs an account
    assert ask_with_action(client, monkeypatch, {"type": "plant_type", "arg": "mint"})[0]["action"] is None
    assert ask_with_action(client, monkeypatch, {"type": "go", "arg": "settings"})[0]["action"] is None
    assert ask_with_action(client, monkeypatch, {"type": "go", "arg": "forest"})[0]["action"] == {"type": "go", "page": "forest"}


def test_signed_in_owner_can_set_times_and_the_plant(client, monkeypatch):
    signup(client)
    d, system = ask_with_action(client, monkeypatch, {"type": "morning", "arg": "07:30"})
    assert d["action"] == {"type": "morning", "on": True, "time": "07:30"} and '"plant_type"' in system
    assert ask_with_action(client, monkeypatch, {"type": "quiet", "arg": "22:00 - 06:30"})[0]["action"] == {"type": "quiet", "on": True, "from": "22:00", "to": "06:30"}
    assert ask_with_action(client, monkeypatch, {"type": "alert", "arg": "temp:off"})[0]["action"] == {"type": "alert", "key": "temp", "on": False}
    assert ask_with_action(client, monkeypatch, {"type": "plant_type", "arg": "basil"})[0]["action"] == {"type": "plant_type", "id": "basil"}
    assert ask_with_action(client, monkeypatch, {"type": "plant_name", "arg": "Nana"})[0]["action"] == {"type": "plant_name", "name": "Nana"}
    # bad values and unknown actions are dropped
    for bad in ({"type": "morning", "arg": "25:00"}, {"type": "alert", "arg": "door:on"}, {"type": "delete_account", "arg": ""},
                {"type": "none", "arg": ""}, "go settings"):
        assert ask_with_action(client, monkeypatch, bad)[0]["action"] is None


def test_read_only_family_cannot_change_the_pot():
    viewer = {"access": "viewer"}
    assert minty.parse_action({"type": "plant_type", "arg": "mint"}, viewer) is None
    assert minty.parse_action({"type": "plant_name", "arg": "Nana"}, viewer) is None
    assert minty.parse_action({"type": "watered", "arg": ""}, viewer) == {"type": "watered"}
    assert "plant_type" not in minty.can_doc(viewer)


def test_explain_the_whole_site_starts_the_tour_even_without_ai(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    for q in ("اشرح لي الموقع كله", "ابدأ جولة الحكام", "Explain the whole site to me", "اشرح عن الموقع بشكل مختصر",
              "عرفني على التطبيق", "شرح مختصر للموقع", "give me a quick tour", "explain the website briefly", "tell me about the app"):
        d = client.post("/api/minty/ask", json={**Q, "question": q}).get_json()
        assert d["action"] == {"type": "tour"} and d["mode"] == "basic"
    assert client.post("/api/minty/ask", json={**Q, "question": "Why is the pot thirsty?"}).get_json()["action"] is None


# ---- feedback, memory and the week ----------------------------------------------------------------
def test_visitors_can_rate_an_answer_and_the_admin_sees_it(client):
    assert client.post("/api/minty/feedback", json={"vote": 1}).status_code == 400
    assert client.post("/api/minty/feedback", json={"vote": -1, "question": "Why?", "answer": "Because."}).get_json() == {"ok": True}
    from conftest import login_admin
    login_admin(client)
    d = client.get("/api/admin/feedback").get_json()
    assert {"kind": "minty", "up": 0, "down": 1} in d["votes"] and d["most_disliked"][0]["ref"] == "Why?"


def test_minty_remembers_a_signed_in_user_and_can_forget(client, monkeypatch):
    signup(client)
    send_reading(client)
    sent = []

    def fake_post(url, headers, body, timeout):
        sent.append(body["system_instruction"]["parts"][0]["text"])
        return {"candidates": [{"content": {"parts": [{"text": json.dumps({"answer": "Water it at sunset.", "mood": "happy", "point_to": "", "follow_up": "", "action": {"type": "none", "arg": ""}})}]}}]}
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(ai, "_post", fake_post)
    client.post("/api/minty/ask", json={**Q, "question": "When should I water?", "info": {"weather": "Muscat: today max 41 C"}})
    client.post("/api/minty/ask", json={**Q, "question": "And tomorrow?"})
    assert '"MEMORY": null' in sent[0] and "When should I water?" in sent[1] and "Water it at sunset." in sent[1]
    assert "Muscat: today max 41 C" in sent[0] and '"week"' in sent[0]   # the weather and the week reach the AI
    assert client.post("/api/minty/forget").get_json() == {"ok": True}
    client.post("/api/minty/ask", json={**Q, "question": "Hi"})
    assert '"MEMORY": null' in sent[2]


def test_visitors_have_no_memory(client):
    assert client.post("/api/minty/forget").status_code == 401
