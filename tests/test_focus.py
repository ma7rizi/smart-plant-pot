"""Focus mode (the default on the live site) and the fixes made with it."""

import os

import pytest

import app as sprout
import rules
from conftest import signup


@pytest.fixture
def focus(monkeypatch):
    monkeypatch.setattr(sprout, "FOCUS", True)


@pytest.mark.parametrize("path", ["/api/diary", "/api/family", "/api/achievements", "/api/challenge", "/api/pots",
                                  "/api/honour", "/api/forest", "/api/water/saved"])
def test_extras_are_switched_off_on_the_server(client, focus, path):
    signup(client)
    assert client.get(path).status_code == 404


@pytest.mark.parametrize("path", ["/api/diary", "/api/family/invite", "/api/family/remove", "/api/quiz",
                                  "/api/lab/evaluate", "/api/forest/plant", "/api/ai/identify", "/api/admin/honour/clear"])
def test_extras_cannot_be_written_either(client, focus, path):
    signup(client)
    assert client.post(path, json={}).status_code == 404


def test_the_plant_monitoring_still_works(client, focus):
    assert client.get("/api/live").status_code == 401          # still asks for a sign-in, not "not found"
    signup(client)
    for path in ("/api/live", "/api/history", "/api/care", "/api/library", "/api/report", "/api/forecast", "/api/plant"):
        assert client.get(path).status_code == 200, path


def test_full_mode_keeps_everything(client):
    signup(client)
    assert client.get("/api/achievements").status_code == 200   # the other tests run with SPROUT_FULL=1


def test_the_page_loads_focus_mode_first():
    html = open(os.path.join(sprout.app.static_folder, "index.html"), encoding="utf-8").read()
    assert html.index('src="js/focus.js"') < html.index('src="js/app.js"')


@pytest.mark.parametrize("soil,state,lo,hi", [(24, "normal", 50, 74), (20, "normal", 50, 74), (2, "normal", 50, 74),
                                              (30, "healthy", 75, 100), (55, "healthy", 75, 100), (93, "unhealthy", 0, 49)])
def test_score_matches_status(soil, state, lo, hi):
    """24% soil used to show THIRSTY in yellow with 99 points; the score now stays inside its colour."""
    e = rules.evaluate({"soil": soil, "temp": 25, "humidity": 56, "light": 300}, "pot", 12)
    assert e["state"] == state and lo <= e["score"] <= hi
