"""Phase 1 auth — single-operator session cookie + API-key header.

Covers the investigation matrix: anonymous 401s (reads + writes), public
health routes, gated docs, login success/failure with cookie attributes,
tampered/expired sessions, logout, CSRF + Origin enforcement on
cookie-authenticated mutations, X-API-Key still working without CSRF,
and dev-open behavior when API_KEY is unset.
"""
KEY = "test-operator-key-1234567890"
SECRET = "test-signing-secret-1234567890"


def _configure(monkeypatch, key=KEY):
    from backend.app.core import config as cfg
    monkeypatch.setattr(cfg.settings, "API_KEY", key)
    monkeypatch.setattr(cfg.settings, "SECRET_KEY", SECRET)


def _login(c, key=KEY):
    return c.post("/auth/login", json={"api_key": key})


def test_anonymous_sensitive_reads_401(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        for path in ("/records?limit=1", "/sources", "/matches?limit=1",
                     "/conflicts?limit=1", "/audit-logs?limit=1", "/jobs",
                     "/presence/observations?limit=1", "/stats/summary",
                     "/schemas"):
            assert c.get(path).status_code == 401, path


def test_anonymous_writes_401(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        assert c.post("/sources", json={"name": "x", "source_type": "csv"}).status_code == 401
        assert c.delete("/sources/1").status_code == 401
        assert c.post("/reconciliation", json={}).status_code == 401
        assert c.post("/resolutions/1/push", json={"confirm": True}).status_code == 401
        assert c.post("/uploads", files={"file": ("x.csv", b"a,b\n1,2\n", "text/csv")}).status_code == 401


def test_public_routes_stay_open(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        assert c.get("/").status_code == 200
        assert c.get("/health").status_code == 200
        assert c.get("/readyz").status_code == 200
        me = c.get("/auth/me")
        assert me.status_code == 200
        assert me.json() == {"authenticated": False}


def test_docs_gated_when_key_configured(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        assert c.get("/docs").status_code == 401
        assert c.get("/openapi.json").status_code == 401
        assert c.get("/docs", headers={"X-API-Key": KEY}).status_code == 200
        assert c.get("/openapi.json", headers={"X-API-Key": KEY}).status_code == 200


def test_invalid_login_generic_401_no_cookie(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        r = _login(c, "wrong-key")
        assert r.status_code == 401
        assert r.json() == {"detail": "Unauthorized"}
        assert "sg_session" not in c.cookies


def test_valid_login_cookie_attributes_and_session_reads(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        r = _login(c)
        assert r.status_code == 200
        body = r.json()
        assert body["authenticated"] is True
        assert body["csrf_token"]
        set_cookie = r.headers.get_list("set-cookie")[0].lower()
        assert "sg_session=" in set_cookie
        assert "httponly" in set_cookie
        assert "secure" in set_cookie
        assert "samesite=none" in set_cookie
        assert c.get("/sources").status_code == 200
        me = c.get("/auth/me").json()
        assert me["authenticated"] is True and me["csrf_token"] == body["csrf_token"]


def test_tampered_session_401(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        _login(c)
        token = c.cookies.get("sg_session")
        mid = len(token) // 2
        tampered = token[:mid] + ("A" if token[mid] != "A" else "B") + token[mid + 1:]
        r = c.get("/sources", headers={"Cookie": f"sg_session={tampered}"})
        assert r.status_code == 401


def test_expired_session_401(monkeypatch):
    _configure(monkeypatch)
    from backend.app.core import auth as authmod
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        c.cookies.set("sg_session", authmod.make_session_token(ttl_seconds=-10))
        assert c.get("/sources").status_code == 401


def test_logout_invalidates_browser_session(monkeypatch):
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        csrf = _login(c).json()["csrf_token"]
        hdrs = {"X-CSRF-Token": csrf, "Origin": "https://app.example"}
        # logout itself is a cookie-authenticated mutation: CSRF required
        assert c.post("/auth/logout", headers={"Origin": "https://app.example"}).status_code == 403
        r = c.post("/auth/logout", headers=hdrs)
        assert r.status_code == 200
        assert c.get("/sources").status_code == 401


def test_cookie_mutation_requires_csrf(monkeypatch):
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        csrf = _login(c).json()["csrf_token"]
        payload = {"name": "csrf-check", "source_type": "csv"}
        origin = {"Origin": "https://app.example"}
        assert c.post("/sources", json=payload, headers=origin).status_code == 403
        ok = c.post("/sources", json=payload, headers={**origin, "X-CSRF-Token": csrf})
        assert ok.status_code == 201


def test_cookie_mutation_missing_origin_403(monkeypatch):
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        csrf = _login(c).json()["csrf_token"]
        # Valid CSRF token but no Origin header at all: still rejected.
        r = c.post("/sources", json={"name": "no-origin", "source_type": "csv"},
                   headers={"X-CSRF-Token": csrf})
        assert r.status_code == 403


def test_cookie_mutation_disallowed_origin_403(monkeypatch):
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        csrf = _login(c).json()["csrf_token"]
        payload = {"name": "origin-check", "source_type": "csv"}
        bad = c.post("/sources", json=payload,
                     headers={"X-CSRF-Token": csrf, "Origin": "https://evil.example.com"})
        assert bad.status_code == 403
        good = c.post("/sources", json={"name": "origin-ok", "source_type": "csv"},
                      headers={"X-CSRF-Token": csrf, "Origin": "https://app.example"})
        assert good.status_code == 201


def test_options_preflight_not_blocked_by_auth(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        r = c.options("/records", headers={
            "Origin": "https://app.example",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-csrf-token",
        })
        # Preflight is answered by CORS (200) or rejected by CORS policy
        # (400) — crucially it must not be stopped by the auth middleware.
        assert r.status_code != 401


def test_noncanonical_session_token_rejected(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        _login(c)
        token = c.cookies.get("sg_session")
        # Padded (non-canonical) re-encoding of the same token bytes.
        r = c.get("/sources", headers={"Cookie": f"sg_session={token}="})
        assert r.status_code == 401


def test_api_key_header_mutation_without_csrf(monkeypatch):
    _configure(monkeypatch)
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        r = c.post("/sources", json={"name": "header-check", "source_type": "csv"},
                   headers={"X-API-Key": KEY})
        assert r.status_code == 201
        assert c.get("/records?limit=1", headers={"X-API-Key": "wrong"}).status_code == 401


def test_401_carries_cors_headers_for_allowlisted_origin(monkeypatch):
    """Regression: auth rejections must carry CORS headers, otherwise
    browsers block the response and report a CORS error instead of 401."""
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        r = c.get("/records?limit=1", headers={"Origin": "https://app.example"})
        assert r.status_code == 401
        assert r.headers.get("access-control-allow-origin") == "https://app.example"
        assert r.headers.get("access-control-allow-credentials") == "true"
        # Disallowed origins are never reflected back.
        r2 = c.get("/records?limit=1", headers={"Origin": "https://evil.example.com"})
        assert r2.status_code == 401
        assert r2.headers.get("access-control-allow-origin") != "https://evil.example.com"
        # No Origin header (non-browser client): still a clean 401.
        r3 = c.get("/records?limit=1")
        assert r3.status_code == 401


def test_403_csrf_rejection_carries_cors_headers(monkeypatch):
    _configure(monkeypatch)
    import backend.app.main as main_mod
    monkeypatch.setattr(main_mod, "origins", ["https://app.example"])
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        _login(c)
        r = c.post("/sources", json={"name": "cors-403", "source_type": "csv"},
                   headers={"Origin": "https://app.example"})
        assert r.status_code == 403
        assert r.headers.get("access-control-allow-origin") == "https://app.example"
        assert r.headers.get("access-control-allow-credentials") == "true"


def test_dev_open_when_key_unset(monkeypatch):
    _configure(monkeypatch, key="")
    from backend.app.main import app
    from fastapi.testclient import TestClient
    with TestClient(app, base_url="https://testserver") as c:
        assert c.get("/sources").status_code == 200
        me = c.get("/auth/me").json()
        assert me == {"authenticated": True, "dev_open": True}
        assert c.post("/auth/login", json={"api_key": "anything"}).json().get("dev_open") is True
