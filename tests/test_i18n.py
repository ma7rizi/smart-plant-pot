"""Every translation key used on the website exists in English and Arabic (needs Node.js; skipped without it)."""

import os
import shutil
import subprocess

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is not installed")
def test_every_key_has_english_and_arabic():
    r = subprocess.run(["node", os.path.join(HERE, "i18n_check.js"), os.path.join(HERE, "..", "static")],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
