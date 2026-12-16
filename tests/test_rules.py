"""The face rules must not change: rules.py must give exactly the results recorded from the
original version (tests/rules_expected.json was made with rules.py from main). The only planned change
since then is the health score, which now stays inside its status colour (see test_score_matches_status)."""

import json
import os

import insights
import rules

HERE = os.path.dirname(os.path.abspath(__file__))


def test_rules_results_unchanged():
    rows = json.load(open(os.path.join(HERE, "rules_expected.json")))
    assert len(rows) == 2400
    for soil, temp, light, hum, hour, pid, state, mood, score, display, headline, levels in rows:
        e = rules.evaluate({"soil": soil, "temp": temp, "light": light, "humidity": hum}, pid, hour)
        got = [e["state"], e["mood"], e["score"], e["display"], e["headline"], "".join(e["levels"][s]["level"][0] for s in rules.SENSORS)]
        assert got == [state, mood, score, display, headline, levels], (soil, temp, light, hum, hour, pid)


def test_face_order_and_names_unchanged():
    assert [r[0] for r in rules.POT_RULES] == ["SLEEPY", "THIRSTY", "OVERWATERED", "HOT", "COLD"]
    assert rules.DEFAULT_PROFILE == "pot"


def test_explainer_thresholds_match_the_pot_rules():
    """insights.POT_THRESHOLDS (used by "Why this face?") must say exactly what the rule tests do."""
    assert [t[0] for t in insights.POT_THRESHOLDS] == [r[0] for r in rules.POT_RULES]
    base = {"soil": 50, "temp": 22, "light": 5000, "humidity": 50}
    for (face, sensor, op, limit), rule in zip(insights.POT_THRESHOLDS, rules.POT_RULES):
        test = rule[5]
        inside = limit - 0.01 if op == "<" else limit + 0.01
        outside = limit if op == "<" else limit
        assert test({**base, sensor: inside}), face
        assert not test({**base, sensor: outside}), face


def test_pot_face_follows_the_rule_order():
    # dark AND dry: SLEEPY wins because it is checked first
    assert insights.pot_face({"soil": 10, "temp": 22, "light": 3, "humidity": 50}) == "SLEEPY"
    assert insights.pot_face({"soil": 10, "temp": 35, "light": 500, "humidity": 50}) == "THIRSTY"
    assert insights.pot_face({"soil": 50, "temp": 35, "light": 500, "humidity": 50}) == "HOT"
    assert insights.pot_face({"soil": 50, "temp": 22, "light": 500, "humidity": 50}) == "HAPPY"
