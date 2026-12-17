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
import math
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

import assistant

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
# Latin words inside an Arabic line, written as an Arabic reader says them. A line such as "Sprout مجاني..."
# that starts with an English word could make the voice switch to English; with these, it sees only Arabic.
# (Only what is spoken changes; the words on the screen stay as they are.)
AR_SAY = [
    (r"Sprout", "سبراوت"), (r"Minty", "نعناع"), (r"ESP32", "إي إس بي اثنين وثلاثين"), (r"OLED", "أو ليد"),
    (r"DHT22", "دي إتش تي اثنين وعشرين"), (r"BH1750", "بي إتش ألف وسبعمئة وخمسين"), (r"D28", "دي ثمانية وعشرين"),
    (r"D32", "دي اثنين وثلاثين"), (r"D21", "دي واحد وعشرين"), (r"D22", "دي اثنين وعشرين"), (r"D4", "دي أربعة"),
    (r"I2C", "آي تو سي"), (r"Wi-?Fi", "واي فاي"), (r"Gemini", "جيميناي"), (r"Claude", "كلود"), (r"Safari", "سفاري"),
    (r"Chrome", "كروم"), (r"Edge", "إيدج"), (r"Android", "أندرويد"), (r"iPhone", "آيفون"), (r"iPad", "آيباد"),
    (r"WhatsApp", "واتساب"), (r"XP", "نقطة"), (r"AI", "الذكاء الاصطناعي"), (r"OK", "أوكي"),
    (r"HAPPY", "سعيد"), (r"THIRSTY", "عطشان"), (r"OVERWATERED", "غارق بالماء"), (r"HOT", "حرّان"), (r"COLD", "بردان"),
    (r"SLEEPY", "نعسان"), (r"lux", "لوكس"),
]
_AR_SAY = [(re.compile(r"(?<![A-Za-z0-9])" + w + r"(?![A-Za-z0-9])"), ar) for w, ar in AR_SAY]


def speakable(text, lang):
    """The text as the voice should say it: in an Arabic line, the known Latin words in Arabic letters."""
    if lang != "ar":
        return text
    for rx, ar in _AR_SAY:
        text = rx.sub(ar, text)
    text = text.replace("°C", " درجة").replace("%", " بالمئة")
    return re.sub(r"\s+", " ", text).strip()


_lock = threading.Lock()
_models = None
_no_lang_code = set()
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


EXPECTED_PER_CHAR = {"ar": .095, "en": .065}   # a calm pace, seconds per letter


def polish(pcm, rate, text="", lang="ar"):
    """Make the clip exactly the line, with clean ends.

    - Extra speech: sometimes the model says the line, pauses, and goes on talking (heard as a switch to English
      or a noise at the end). Once most of the line has been said, a pause of 0.6 s or more ends it.
    - The end: keep 120 ms after the last sound, so word endings (a final م or ن) are not cut while still loud,
      then fade out over 100 ms to silence (no breath, hiss or click after it).
    - The start: drop the silence before the first word, with a 10 ms fade in."""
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
    ref = sorted(levels)[int(len(levels) * .95)]   # the speech level
    sound = [v >= max(200, ref * .06) for v in levels]
    if not any(sound):
        return pcm
    first = sound.index(True)
    # the runs of sound, split by pauses
    runs, st, gap = [], None, 0
    for k, on in enumerate(sound + [False] * 70):
        if on:
            if st is None:
                st = k
            gap = 0
        elif st is not None:
            gap += 1
            if gap >= 6:
                runs.append([st, k - gap + 1])
                st, gap = None, 0
    expected = EXPECTED_PER_CHAR.get(lang, .095) * len(text) * 100 if text else None   # in 10 ms windows
    last = runs[-1][1]
    # Only a clip clearly longer than its line has extra speech in it (a calm line has natural pauses too, after
    # a full stop or a colon): then it ends at the first long pause once nearly all of the line has been said.
    if expected and (last - first) > expected * 1.45:
        for n in range(1, len(runs)):
            said, pause = runs[n - 1][1] - first, runs[n][0] - runs[n - 1][1]
            if pause >= 60 and said >= expected * .85:
                last = runs[n - 1][1]
                break
    start = max(0, (first - 3) * win)
    end = min(len(a), last * win + int(rate * .12))   # 120 ms after the last sound
    out = a[start:end]
    fade_in, fade_out = min(len(out), int(rate * .01)), min(len(out), int(rate * .10))
    for k in range(fade_in):
        out[k] = int(out[k] * k / fade_in)
    for k in range(fade_out):   # a smooth (cosine) fade to silence
        q = len(out) - fade_out + k
        out[q] = int(out[q] * (.5 + .5 * math.cos(math.pi * (k + 1) / fade_out)))
    if sys.byteorder != "little":
        out.byteswap()
    return out.tobytes()


def wav(pcm, rate):
    """16-bit mono PCM to a WAV file."""
    return (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
            + b"data" + struct.pack("<I", len(pcm)) + pcm)


SECONDS_PER_CHAR = {"ar": .15, "en": .11}   # normal speech is about .10 (Arabic) and .07 (English) seconds a letter


def plausible(seconds, lang, text):
    """Is a clip of this length the line itself? (A clip far longer than the text has extra speech in it.)"""
    return seconds <= .8 + SECONDS_PER_CHAR.get(lang, .15) * len(text)


def wav_seconds(path):
    with open(path, "rb") as f:
        head = f.read(44)
    rate = struct.unpack("<I", head[24:28])[0] or 24000
    return (os.path.getsize(path) - 44) / 2 / rate


SPEAK_BUDGET = 12   # seconds for all the tries of one line together


def speak(key, lang, text):
    """Ask Gemini for the line. Returns (wav bytes or None, error code)."""
    names = models(key)
    if not names:
        return None, "no_tts_model"
    busy = bad = False
    # The website has a single worker: every other request waits while a voice is made, so all the tries
    # together get at most SPEAK_BUDGET seconds (the page speaks with the browser's voice meanwhile).
    deadline = time.monotonic() + SPEAK_BUDGET
    for model in [n for n in names for _ in (0, 1)]:   # each model twice: a clip with extra speech is asked for again
        if time.monotonic() > deadline - 2:
            busy = True
            break
        rest = _resting.get(model)
        if rest and time.time() - rest < 600:
            busy = True
            continue
        speech = {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}
        if lang == "ar" and model not in _no_lang_code:
            speech["languageCode"] = "ar-EG"   # Arabic, so the model does not guess the language
        req = {"contents": [{"parts": [{"text": STYLE[lang] + "\n" + speakable(text, lang)}]}],
               "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": speech}}
        left = lambda: max(2, deadline - time.monotonic())
        status, j = _gem(f"/models/{model}:generateContent", req, key=key, timeout=left())
        if status == 400 and "languageCode" in speech:   # a model that does not take the language code
            _no_lang_code.add(model)
            del speech["languageCode"]
            status, j = _gem(f"/models/{model}:generateContent", req, key=key, timeout=left())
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
        pcm = polish(base64.b64decode(part["inlineData"]["data"]), rate, text, lang)
        if not plausible(len(pcm) / 2 / rate, lang, text):
            bad = True
            continue
        return wav(pcm, rate), None
    return None, "busy" if busy else "bad_audio" if bad else "no_audio"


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
        name = hashlib.sha256(f"{VOICE}|v5|{ln}|{text}".encode()).hexdigest()[:40] + ".wav"
        path = os.path.join(folder, name)
        if os.path.exists(path):   # said before: no new request
            if plausible(wav_seconds(path), ln, text):
                os.utime(path)
                return clip(path)
            os.unlink(path)   # it had extra speech in it: make it again
        if limited(f"tts:{who()}", 20, 60) or limited(f"tts-day:{who()}", 300, 86400):
            return too_many()
        audio, err = speak(key, ln, text)
        assistant.log_use(core, session.get("uid"), "voice", "gemini", audio is None)   # made now (or not: quota used up)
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
