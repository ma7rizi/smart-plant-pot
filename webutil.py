"""Small helpers shared by the feature blueprints: request bodies, rate limits and a same-origin check."""

import threading
import time
from urllib.parse import urlparse

from flask import jsonify, request

_hits, _hits_lock = {}, threading.Lock()


def body():
    return request.get_json(silent=True) or {}


def limited(key, limit, window):
    """True when `key` has already been used `limit` times in the last `window` seconds (then this try is not counted)."""
    now = time.time()
    with _hits_lock:
        recent = [t for t in _hits.get(key, []) if now - t < window]
        if len(recent) >= limit:
            _hits[key] = recent
            return True
        _hits[key] = recent + [now]
        if len(_hits) > 5000:   # forget old keys so the dictionary stays small
            for k in [k for k, v in _hits.items() if not v or now - v[-1] > 3600]:
                _hits.pop(k, None)
        return False


def too_many():
    return jsonify(error="Too many requests. Wait a minute and try again."), 429


def check_origin():
    """CSRF guard for the new state-changing endpoints: a browser always sends Origin on a cross-site POST,
    so a POST whose Origin is another site is refused. (The session cookie is also SameSite=Lax.)"""
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = request.headers.get("Origin")
        if origin and urlparse(origin).netloc != request.host:
            return jsonify(error="Cross-site request refused."), 403
        if request.content_length and request.content_length > 2_000_000:
            return jsonify(error="That's too big to upload."), 413
    return None


def clean(text, limit):
    """User text: stripped, length-limited, without control characters (it is escaped again by the page)."""
    text = "".join(ch for ch in str(text or "") if ch in "\n\t" or ch >= " ").strip()
    return text[:limit]
