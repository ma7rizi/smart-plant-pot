"""The Explore endpoints: the lab, the quiz, the weekly challenge, the week comparison,
My pots and Minty's accessories."""

import app as sprout
from conftest import send_reading, signup

LAB = {"soil": 20, "temp": 24, "light": 500, "humidity": 50, "hour": 12, "profile": "pot", "lang": "ar"}


def count_readings():
    return sprout.db.execute("SELECT COUNT(*) FROM readings").fetchone()[0]


def test_lab_is_open_to_visitors_and_stores_nothing(client):
    before = count_readings()
    assert client.post("/api/lab/evaluate", json=LAB).status_code == 200   # the Explore missions work without an account
    signup(client)
    d = client.post("/api/lab/evaluate", json=LAB).get_json()
    assert d["explain"]["pot_face"] == "THIRSTY" and d["eval"]["state"] != "healthy"
    assert d["local"]["headline"]                         # Arabic text from lang.py
    assert count_readings() == before
    hot = client.post("/api/lab/evaluate", json={**LAB, "soil": 55, "temp": 35}).get_json()
    assert hot["explain"]["pot_face"] == "HOT"
    assert client.post("/api/lab/evaluate", json={"soil": "x"}).status_code == 400


def test_quiz_score_and_badge(client):
    signup(client)
    assert client.post("/api/quiz", json={"score": 11}).status_code == 400
    assert client.post("/api/quiz", json={"score": "10"}).status_code == 400
    assert client.post("/api/quiz", json={"score": 6}).get_json()["best"] == 6
    d = client.post("/api/quiz", json={"score": 10}).get_json()
    assert d["best"] == 10 and d["perfect"] is True
    badges = {b["key"]: b["earned"] for b in client.get("/api/achievements").get_json()["badges"]}
    assert badges["quiz_master"] is True and badges["challenger"] is False


def test_challenge_shape(client):
    signup(client)
    c = client.get("/api/challenge").get_json()
    assert c["key"] in ("no_thirst", "diary", "ask", "care") and 0 <= c["progress"] <= c["goal"]
    assert c["done"] is False and c["completed_weeks"] == 0


def test_compare_and_pots_use_real_readings(client):
    signup(client)
    assert client.get("/api/compare").get_json() == {"empty": True}
    assert client.get("/api/pots").get_json()["pots"] == []
    send_reading(client, soil_moisture=40)
    d = client.get("/api/compare").get_json()
    assert d["this"]["readings"] == 1 and d["last"] is None
    pots = client.get("/api/pots").get_json()["pots"]
    assert len(pots) == 1 and pots[0]["reading"]["soil"] == 40 and pots[0]["online"] is True


def test_minty_accessory_needs_badges(client):
    signup(client)
    assert client.post("/api/account", json={"minty_acc": "grad"}).status_code == 400
    assert client.post("/api/account", json={"minty_acc": "party"}).status_code == 400
    send_reading(client)                                  # earns the first-reading badge
    d = client.post("/api/account", json={"minty_acc": "cap"}).get_json()
    assert d["user"]["minty_acc"] == "cap"
    assert client.post("/api/account", json={"minty_acc": "none"}).get_json()["user"]["minty_acc"] == "none"


def test_honour_board(client):
    assert client.get("/api/honour").get_json()["top"] == []
    assert client.post("/api/honour", json={"nickname": "نعناع الذهبي", "score": 9}).status_code == 200
    assert client.post("/api/honour", json={"nickname": "Leaf_7", "score": 10}).status_code == 200
    assert client.post("/api/honour", json={"nickname": "<b>x</b>", "score": 5}).status_code == 400
    assert client.post("/api/honour", json={"nickname": "www.spam", "score": 5}).status_code == 400
    assert client.post("/api/honour", json={"nickname": "Ok name", "score": 11}).status_code == 400
    top = client.get("/api/honour").get_json()["top"]
    assert [t["nickname"] for t in top] == ["Leaf_7", "نعناع الذهبي"]
    assert client.post("/api/admin/honour/clear").status_code in (401, 403)
