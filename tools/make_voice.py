"""Record Minty's fixed lines once, so the site plays them at once and without internet.

Reads the list from tools/voice_lines.js, asks the site's own /api/tts for each line (the same child's voice,
already trimmed), saves it as a small MP3 in static/voice/ and writes static/voice/index.json, which maps
"lang|text" to the file. Lines already recorded are skipped, so it can be run again after a text changes.

Usage: node tools/voice_lines.js static > lines.json
       python3 tools/make_voice.py lines.json https://<the site>
Needs ffmpeg with an MP3 encoder.
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "static", "voice")
VOICE_V = 5   # the clip address version the page uses (minty.js VOICE_V)


def file_for(lang, text):
    return hashlib.sha1(f"{lang}|{text}".encode()).hexdigest()[:16] + ".mp3"


def fetch(site, lang, text):
    url = f"{site}/api/tts?v={VOICE_V}&lang={lang}&text={urllib.parse.quote(text)}"
    for attempt in range(8):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                if "audio" in r.headers.get("Content-Type", ""):
                    return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503):
                raise
            print(f"  busy ({e.code}), waiting...", flush=True)
            time.sleep(30 + attempt * 15)
        except (urllib.error.URLError, TimeoutError):
            time.sleep(10)
    return None


def main(lines_path, site):
    os.makedirs(OUT, exist_ok=True)
    index_path = os.path.join(OUT, "index.json")
    index = json.load(open(index_path)) if os.path.exists(index_path) else {}
    lines = json.load(open(lines_path))
    want = {f"{x['lang']}|{x['text']}" for x in lines}
    for x in lines:
        key, name = f"{x['lang']}|{x['text']}", file_for(x["lang"], x["text"])
        if index.get(key) == name and os.path.exists(os.path.join(OUT, name)):
            continue
        print(x["key"], x["lang"], flush=True)
        audio = fetch(site.rstrip("/"), x["lang"], x["text"])
        if not audio:
            print("  not recorded (try again later)")
            continue
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(audio)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k",
                        os.path.join(OUT, name)], check=True)
        os.unlink(tmp.name)
        index[key] = name
        json.dump(index, open(index_path, "w"), ensure_ascii=False, indent=0, sort_keys=True)
        time.sleep(3.5)   # the site allows 20 new lines a minute
    # forget lines whose text changed (their files are no longer listed)
    index = {k: v for k, v in index.items() if k in want}
    json.dump(index, open(index_path, "w"), ensure_ascii=False, indent=0, sort_keys=True)
    keep = set(index.values()) | {"index.json"}
    stale = [f for f in os.listdir(OUT) if f not in keep]
    print(f"{len(index)} lines recorded; {len(stale)} old files no longer listed: {stale[:5]}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
