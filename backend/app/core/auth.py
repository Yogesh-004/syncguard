"""Single-operator session authentication (Batch 1 Phase 1).

Stateless signed session tokens using only stdlib HMAC-SHA256 keyed by
settings.SECRET_KEY. The browser credential is an HttpOnly cookie; the
shared API_KEY itself is never stored by the frontend. CSRF tokens are
derived from the session token so they rotate with each login and die
with it. No new dependencies.
"""
import base64
import hashlib
import hmac
import json
import time
from typing import Optional

from backend.app.core.config import settings

COOKIE_NAME = "sg_session"
_SESSION_PREFIX = "session-v1:"
_CSRF_PREFIX = "csrf-v1:"


def _secret_bytes() -> bytes:
    return (settings.SECRET_KEY or "").encode("utf-8")


def session_ttl_seconds() -> int:
    try:
        hours = int(getattr(settings, "SESSION_TTL_HOURS", 8) or 8)
    except (TypeError, ValueError):
        hours = 8
    return max(60, hours * 3600)


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64d(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def api_key_matches(presented: str) -> bool:
    """Timing-safe check against the configured API key.

    Returns False when no key is configured (dev-open mode is handled by
    the middleware, which never calls this in that case)."""
    configured = (settings.API_KEY or "").strip()
    if not configured:
        return False
    return hmac.compare_digest(presented or "", configured)


def make_session_token(ttl_seconds: Optional[int] = None) -> str:
    ttl = session_ttl_seconds() if ttl_seconds is None else int(ttl_seconds)
    payload = {"sub": "operator", "exp": int(time.time()) + ttl}
    body = _b64e(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    sig = hmac.new(_secret_bytes(), (_SESSION_PREFIX + body).encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64e(sig)}"


def verify_session_token(token: str) -> Optional[dict]:
    """Return claims for a valid, unexpired token, else None."""
    if not token or "." not in token:
        return None
    body, _, sig_b64 = token.rpartition(".")
    try:
        provided_sig = _b64d(sig_b64)
        payload_bytes = _b64d(body)
        payload = json.loads(payload_bytes.decode("utf-8"))
    except Exception:
        return None
    # Reject non-canonical encodings (padding/whitespace/alternate alphabet
    # variants): the presented segments must be exactly the canonical
    # re-encoding of their decoded bytes.
    if _b64e(payload_bytes) != body or _b64e(provided_sig) != sig_b64:
        return None
    expected_sig = hmac.new(_secret_bytes(), (_SESSION_PREFIX + body).encode("ascii"), hashlib.sha256).digest()
    if not hmac.compare_digest(provided_sig, expected_sig):
        return None
    if payload.get("sub") != "operator":
        return None
    try:
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
    except (TypeError, ValueError):
        return None
    return payload


def csrf_token_for(session_token: str) -> str:
    mac = hmac.new(_secret_bytes(), (_CSRF_PREFIX + (session_token or "")).encode("utf-8"), hashlib.sha256)
    return _b64e(mac.digest())


def verify_csrf(session_token: str, presented: str) -> bool:
    if not session_token or not presented:
        return False
    return hmac.compare_digest(csrf_token_for(session_token), presented)
