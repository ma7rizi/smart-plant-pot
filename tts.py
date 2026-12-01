"""Minty's voice: text to speech with Google Gemini, in the voice of a cheerful child of about 11.

Like VEX in the team's analog project: GET /api/tts?lang=ar&text=... returns audio/wav, made by Gemini's
text-to-speech model with the "Leda" voice and an instruction to read as a young child, in correct Arabic or
English. It uses the same GEMINI_API_KEY as the assistant (an environment variable, never in the repo).

Every line is kept in a small disk cache (TTS_CACHE_MB, oldest removed first), so a line Minty says again,
such as the "Meet Minty" tour, costs no request. Without a key, or when the free quota is used up, the
answer is an error and the page falls back to the browser's own voice.
"""

import base64
import hashlib
import json
import os
import re
import struct
import sys
from array import array
import threading
import time
import urllib.error
import urllib.request

from flask import Blueprint, jsonify, request, send_file, session

from webutil import limited, too_many

API = "https://generativelanguage.googleapis.com/v1beta"
VOICE = os.environ.get("TTS_VOICE", "Leda")   # a youthful prebuilt voice
MAX_TEXT = 400
STYLE = {
    "ar": "Read the following Arabic text aloud as a cheerful, curious 11-year-old child: a young, light, high voice, "
          "smiling and playful, never like an adult. Clear, correct Modern Standard Arabic pronunciation with full vowels, "
          "smooth and natural pace. Say only the text:",
    "en": "Read the following text aloud as a cheerful, curious 11-year-old child: a young, light, high voice, "
          "smiling and playful, never like an adult. Clear, correct English pronunciation, smooth and natural pace. "
          "Say only the text:",
}
_lock = threading.Lock()
_models = None
_resting = {}   # model -> time its free quota was found used up (skipped for ten minutes)


def cache_dir():
    return os.environ.get("SPROUT_TTS_DIR") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "tts_cache")


def _gem(path, body=None, key="", timeout=25):
    """One request to the Gemini API (GET without a body, POST with one). Returns (status, JSON or None)."""
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None,
                                 method="POST" if body is not None else "GET",
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return 0, None


def models(key):
    """The text-to-speech models the key can use, flash first (each has its own free quota)."""
    global _models
    if os.environ.get("TTS_MODEL"):
        return [os.environ["TTS_MODEL"]]
    if _models is None:
        status, j = _gem("/models?pageSize=1000", key=key, timeout=8)
        if status != 200 or not j:
            return []
        names = [m["name"].split("/", 1)[-1] for m in j.get("models", [])
                 if "tts" in m.get("name", "").lower() and "generateContent" in m.get("supportedGenerationMethods", [])]
        _models = sorted(names, key=lambda n: "pro" in n.lower())
    return _models


def polish(pcm, rate):
    """Trim the clip to the speech: the model leaves a little hiss and a breath after the last word (heard as a
    small noise at the end). Keep a short tail after the last spoken 10 ms, fade it out, and fade the start in."""
    a = array("h")
    a.frombytes(pcm[: len(pcm) // 2 * 2])
    if sys.byteorder != "little":
        a.byteswap()
    win = max(1, rate // 100)   # 10 ms
    levels = []
    for i in range(0, len(a), win):
        chunk = a[i:i + win]
        levels.append((sum(x * x for x in chunk) / len(chunk)) ** .5)
    if not levels or max(levels) < 1:
        return pcm
    loud = max(250, max(levels) * .04)   # speech, as opposed to hiss
    spoken = [i for i, v in enumerate(levels) if v >= loud]
    first, last = spoken[0], spoken[-1]
    start = max(0, (first - 2) * win)
    end = min(len(a), (last + 1) * win + int(rate * .06))   # 60 ms after the last word
    out = a[start:end]
    fade_in, fade_out = min(len(out), int(rate * .008)), min(len(out), int(rate * .05))
    for i in range(fade_in):
        out[i] = int(out[i] * i / fade_in)
    for i in range(fade_out):
        k = len(out) - fade_out + i
        out[k] = int(out[k] * (1 - (i + 1) / fade_out) ** 2)
    if sys.byteorder != "little":
        out.byteswap()
    return out.tobytes()


def wav(pcm, rate):
    """16-bit mono PCM to a WAV file."""
    return (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
            + b"data" + struct.pack("<I", len(pcm)) + pcm)


def speak(key, lang, text):
    """Ask Gemini for the line. Returns (wav bytes or None, error code)."""
    names = models(key)
    if not names:
        return None, "no_tts_model"
    busy = False
    for model in names:
        rest = _resting.get(model)
        if rest and time.time() - rest < 600:
            busy = True
            continue
        status, j = _gem(f"/models/{model}:generateContent", {
            "contents": [{"parts": [{"text": STYLE[lang] + "\n" + text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}},
        }, key=key)
        if status == 429:   # this model's quota is used up: try the next
            _resting[model] = time.time()
            busy = True
            continue
        if status != 200 or not j:
            continue
        parts = ((j.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
        part = next((p for p in parts if (p.get("inlineData") or {}).get("data")), None)
        if not part:
            continue
        m = re.search(r"rate=(\d+)", part["inlineData"].get("mimeType", ""))
        rate = int(m.group(1)) if m else 24000
        return wav(polish(base64.b64decode(part["inlineData"]["data"]), rate), rate), None
    return None, "busy" if busy else "no_audio"


def prune(folder, max_bytes):
    """Keep the cache under max_bytes: the oldest lines go first."""
    files = [os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".wav")]
    files.sort(key=os.path.getmtime)
    total = sum(os.path.getsize(f) for f in files)
    while files and total > max_bytes:
        f = files.pop(0)
        total -= os.path.getsize(f)
        os.unlink(f)


def make_api(core):
    bp = Blueprint("tts", __name__)

    def who():
        return session.get("uid") or request.headers.get("X-Real-IP") or request.remote_addr or "?"

    def clip(path):
        res = send_file(path, mimetype="audio/wav", max_age=7 * 86400)
        res.headers["X-TTS-Voice"] = VOICE
        return res

    @bp.get("/api/tts")
    def tts():
        key = os.environ.get("GEMINI_API_KEY", "")
        if not key:
            return jsonify(error="off"), 503
        ln = "ar" if request.args.get("lang") == "ar" else "en"
        text = re.sub(r"\s+", " ", request.args.get("text", "")).strip()[:MAX_TEXT]
        if not text:
            return jsonify(error="missing"), 400
        folder = cache_dir()
        name = hashlib.sha256(f"{VOICE}|v2|{ln}|{text}".encode()).hexdigest()[:40] + ".wav"
        path = os.path.join(folder, name)
        if os.path.exists(path):   # said before: no new request
            os.utime(path)
            return clip(path)
        if limited(f"tts:{who()}", 20, 60) or limited(f"tts-day:{who()}", 300, 86400):
            return too_many()
        audio, err = speak(key, ln, text)
        if audio is None:
            return jsonify(error=err), 429 if err == "busy" else 502
        with _lock:
            os.makedirs(folder, exist_ok=True)
            tmp = path + ".part"
            with open(tmp, "wb") as f:
                f.write(audio)
            os.replace(tmp, path)
            prune(folder, int(float(os.environ.get("TTS_CACHE_MB", 60)) * 1024 * 1024))
        return clip(path)

    return bp
