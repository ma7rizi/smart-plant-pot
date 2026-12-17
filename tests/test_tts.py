"""Minty's voice: Gemini text to speech, a child's voice, cached on disk."""

import base64

import tts

PCM = b"\x00\x01" * 2400   # a tenth of a second of sound at 24 kHz


def fake_gem(monkeypatch, calls, status=200):
    def gem(path, body=None, key="", timeout=25):
        calls.append((path, body))
        if path.startswith("/models?"):
            return 200, {"models": [{"name": "models/gemini-x-pro-tts", "supportedGenerationMethods": ["generateContent"]},
                                    {"name": "models/gemini-x-flash-tts", "supportedGenerationMethods": ["generateContent"]},
                                    {"name": "models/gemini-x-flash", "supportedGenerationMethods": ["generateContent"]}]}
        if status != 200:
            return status, None
        return 200, {"candidates": [{"content": {"parts": [{"inlineData": {"mimeType": "audio/L16;codec=pcm;rate=24000",
                                                                              "data": base64.b64encode(PCM).decode()}}]}}]}
    monkeypatch.setattr(tts, "_gem", gem)
    monkeypatch.setattr(tts, "_models", None)
    monkeypatch.setattr(tts, "_resting", {})


def test_tts_is_off_without_a_key(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert client.get("/api/tts?lang=en&text=Hello").status_code == 503


def test_tts_speaks_as_a_child_and_caches_the_line(client, monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    calls = []
    fake_gem(monkeypatch, calls)
    r = client.get("/api/tts?lang=ar&text=مرحبا! أنا نعناع")
    assert r.status_code == 200 and r.mimetype == "audio/wav"
    assert r.data[:4] == b"RIFF" and r.data[8:12] == b"WAVE"
    gen = [c for c in calls if c[1] is not None]
    assert gen[0][0] == "/models/gemini-x-flash-tts:generateContent"   # flash before pro, and only TTS models
    prompt = gen[0][1]["contents"][0]["parts"][0]["text"]
    assert "11-year-old child" in prompt and "Arabic" in prompt and prompt.endswith("مرحبا! أنا نعناع")
    assert gen[0][1]["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Leda"
    # the same line again comes from the cache: no new request
    n = len(calls)
    assert client.get("/api/tts?lang=ar&text=مرحبا!   أنا نعناع").status_code == 200
    assert len(calls) == n


def test_tts_tries_the_next_model_when_one_is_used_up(client, monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    calls = []
    fake_gem(monkeypatch, calls, status=429)
    r = client.get("/api/tts?lang=en&text=Hello")
    assert r.status_code == 429 and r.get_json()["error"] == "busy"
    assert [c[0] for c in calls if c[1] is not None] == ["/models/gemini-x-flash-tts:generateContent", "/models/gemini-x-pro-tts:generateContent"]


def test_tts_checks_the_text_and_limits_requests(client, monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    fake_gem(monkeypatch, [])
    assert client.get("/api/tts?lang=en&text=%20%20").status_code == 400
    codes = [client.get(f"/api/tts?lang=en&text=Line {i}").status_code for i in range(22)]
    assert codes[:20] == [200] * 20 and codes[-1] == 429


def test_tts_cache_keeps_under_its_size(tmp_path):
    for i in range(5):
        (tmp_path / f"{i}.wav").write_bytes(b"x" * 1000)
    tts.prune(str(tmp_path), 2500)
    assert len(list(tmp_path.glob("*.wav"))) == 2


def test_csp_allows_the_voice_clips(client):
    assert "media-src 'self' blob:" in client.get("/").headers["Content-Security-Policy"]


def test_clip_is_trimmed_to_the_speech_and_faded():
    import math
    import struct
    rate = 24000
    speech = [int(8000 * math.sin(i / 8)) for i in range(rate // 2)]          # half a second of "speech"
    hiss = [(-1) ** i * 20 for i in range(rate // 5)]                          # 200 ms of faint hiss
    breath = [int(160 * math.sin(i / 3)) for i in range(rate // 50)]           # a small breath after it
    pcm = struct.pack("<%dh" % (len(speech) + len(hiss) + len(breath) + len(hiss)), *(speech + hiss + breath + hiss))
    out = struct.unpack("<%dh" % (len(tts.polish(pcm, rate)) // 2), tts.polish(pcm, rate))
    assert len(out) < len(speech) + rate * .14          # the hiss and the breath after the speech are cut (120 ms kept)
    assert abs(out[-1]) < 5 and abs(out[0]) < 5         # it fades in and out: no click at either end
    assert max(abs(x) for x in out[: len(speech) // 2]) > 7000   # the speech itself is kept


def test_arabic_lines_are_spoken_all_in_arabic(client, monkeypatch, tmp_path):
    assert tts.speakable("Sprout مجاني، ويعمل بالعربية", "ar") == "سبراوت مجاني، ويعمل بالعربية"
    assert tts.speakable("داخل الأصيص لوحة ESP32 وأربعة حساسات", "ar") == "داخل الأصيص لوحة إي إس بي اثنين وثلاثين وأربعة حساسات"
    assert tts.speakable("Sprout is free", "en") == "Sprout is free"      # English lines are left alone
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    calls = []
    fake_gem(monkeypatch, calls)
    assert client.get("/api/tts?lang=ar&text=Sprout مجاني").status_code == 200
    req = [c[1] for c in calls if c[1] is not None][0]
    assert req["contents"][0]["parts"][0]["text"].endswith("سبراوت مجاني") and "11-year-old child" in req["contents"][0]["parts"][0]["text"]
    assert req["generationConfig"]["speechConfig"]["languageCode"] == "ar-EG"


def test_a_model_without_the_language_code_is_asked_again_without_it(client, monkeypatch, tmp_path):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    calls = []
    fake_gem(monkeypatch, calls)
    ok = tts._gem

    def gem(path, body=None, key="", timeout=25):
        if body is not None and "languageCode" in body["generationConfig"]["speechConfig"]:
            calls.append((path, "with-code"))
            return 400, None
        return ok(path, body, key, timeout)
    monkeypatch.setattr(tts, "_gem", gem)
    assert client.get("/api/tts?lang=ar&text=مرحبا").status_code == 200
    assert ("/models/gemini-x-flash-tts:generateContent", "with-code") in calls


def test_a_clip_with_extra_speech_is_refused_and_asked_again(client, monkeypatch, tmp_path):
    import base64
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("SPROUT_TTS_DIR", str(tmp_path))
    calls = []
    fake_gem(monkeypatch, calls)
    ok, n = tts._gem, {"gen": 0}
    long_pcm = b"\x00\x40" * 24000 * 30   # 30 seconds of sound for a 5-letter line: the model went on talking

    def gem(path, body=None, key="", timeout=25):
        if body is None:
            return ok(path, body, key, timeout)
        n["gen"] += 1
        data = long_pcm if n["gen"] == 1 else b"\x00\x40" * 12000
        return 200, {"candidates": [{"content": {"parts": [{"inlineData": {"mimeType": "audio/L16;rate=24000", "data": base64.b64encode(data).decode()}}]}}]}
    monkeypatch.setattr(tts, "_gem", gem)
    r = client.get("/api/tts?lang=ar&text=مرحبا")
    assert r.status_code == 200 and n["gen"] == 2 and len(r.data) < 24000 * 2 * 2   # the second, normal clip
    assert tts.plausible(6, "ar", "x" * 54) and not tts.plausible(36, "ar", "x" * 54)


def test_extra_speech_after_a_long_pause_is_cut_and_word_endings_kept():
    import math
    import struct
    rate = 24000
    tone = lambda secs, amp: [int(amp * math.sin(i / 6)) for i in range(int(rate * secs))]
    quiet = lambda secs: [0] * int(rate * secs)
    # a 40-letter line said in about 4 s, a 1.5 s pause, then 3 s the model added
    line = tone(1.8, 9000) + quiet(.2) + tone(2.0, 9000) + tone(.15, 1500)   # ends on a soft sound (a final م)
    pcm = struct.pack("<%dh" % len(line + quiet(1.5) + tone(3, 9000)), *(line + quiet(1.5) + tone(3, 9000)))
    out = tts.polish(pcm, rate, "x" * 40, "ar")
    secs = len(out) / 2 / rate
    assert 4.0 < secs < 4.5   # the added speech is gone, the soft ending is kept
    s = struct.unpack("<%dh" % (len(out) // 2), out)
    assert abs(s[-1]) < 5 and max(abs(x) for x in s[-240:]) < 300   # it fades to silence


def test_a_natural_pause_between_sentences_is_kept():
    import math
    import struct
    rate = 24000
    tone = lambda secs: [int(9000 * math.sin(i / 6)) for i in range(int(rate * secs))]
    quiet = lambda secs: [0] * int(rate * secs)
    # two sentences of a 60-letter line (about 5.7 s), with a 0.8 s pause after the full stop: nothing is cut
    line = tone(2.6) + quiet(.8) + tone(2.6)
    out = tts.polish(struct.pack("<%dh" % len(line), *line), rate, "x" * 60, "ar")
    assert len(out) / 2 / rate > 5.9


def test_a_slow_voice_service_does_not_hold_the_website_long(monkeypatch):
    # The website has one worker: all the tries of one line together stop at SPEAK_BUDGET seconds.
    import time
    monkeypatch.setattr(tts, "SPEAK_BUDGET", 3)
    monkeypatch.setattr(tts, "models", lambda key: ["models/a-tts", "models/b-tts"])
    timeouts = []

    def slow(path, body=None, key="", timeout=25):
        timeouts.append(timeout)
        time.sleep(min(timeout, 1.2))
        return 0, None
    monkeypatch.setattr(tts, "_gem", slow)
    t0 = time.monotonic()
    audio, err = tts.speak("k", "en", "Hello there, how is my plant today?")
    assert audio is None
    assert time.monotonic() - t0 < 4
    assert all(t <= 3 for t in timeouts)
