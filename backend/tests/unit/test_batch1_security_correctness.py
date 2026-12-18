"""Batch 1 regression tests — connector security, normalization, match
persistence, resolution responsiveness. Each test maps to a verified finding
from the Phase-0 forensic audit of commit 819bf0b.
"""
import time
import uuid

import pytest
from fastapi.testclient import TestClient


def _upload_conflict_records(client, tag):
    csv = (
        "rec_id,given_name,surname,email,phone,postcode\n"
        f"{tag}-1,Yara,Moon,yara.moon@a.com,9304001,8000\n"
        f"{tag}-2,Yara,Moon,yara.moon@b.com,9304001,8000\n"
    )
    up = client.post("/uploads", files={"file": (f"{tag}.csv", csv.encode(), "text/csv")})
    assert up.status_code == 201
    sid = up.json()["source_id"]
    key = f"b1-{tag}-{uuid.uuid4().hex[:8]}"
    r = client.post("/reconciliation", json={"source_ids": [sid], "idempotency_key": key},
                    headers={"Idempotency-Key": key})
    assert r.status_code == 202
    jid = r.json()["job_id"]
    confs = client.get(f"/conflicts?job_id={jid}&limit=20").json()
    assert confs, "expected live conflicts"
    return sid, jid, confs[0]["id"]


def _resolved(client, tag):
    _, _, cid = _upload_conflict_records(client, tag)
    assert client.post(f"/conflicts/{cid}/resolve", json={"action": "USE_SOURCE_A"}).status_code == 200
    rid = client.get(f"/conflicts/{cid}/resolutions").json()[0]["id"]
    return cid, rid


# ---------- Batch 1.3: normalization actually executes on the upload path ----------

def test_upload_normalizes_values():
    from backend.app.main import app
    with TestClient(app) as c:
        csv = ("rec_id,name,email,phone\n"
               "n1,john  doe,JOHN@Example.COM ,(555) 123-4567\n")
        up = c.post("/uploads", files={"file": ("norm.csv", csv.encode(), "text/csv")})
        assert up.status_code == 201
        sid = up.json()["source_id"]
        items = c.get(f"/records?source_id={sid}").json()["items"]
        assert len(items) == 1
        nd = items[0]["normalized_data"]
        assert nd is not None and nd != items[0]["data"]
        assert nd["name"] == "JOHN DOE"
        assert nd["email"] == "john@example.com"
        assert nd["phone"] == "+15551234567"


def test_normalization_failure_is_not_silently_stored(monkeypatch):
    """Batch 1.1: failure on the SECOND record must roll back the first too.

    Exercises the real upload loop past one successfully processed record,
    then verifies directly in the database that nothing from this upload
    was persisted (atomic rollback), not merely that the HTTP call failed.
    """
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    from backend.app.services.normalization import normalize_record as _real_normalize
    from backend.app.db.database import SessionLocal
    from backend.app.db.models import RecordModel

    tag = uuid.uuid4().hex[:8]
    rec_ids = [f"rb{tag}-1", f"rb{tag}-2"]
    calls = {"n": 0}

    def _fail_on_second(rec):
        calls["n"] += 1
        if calls["n"] == 2:
            raise RuntimeError("synthetic normalization failure")
        return _real_normalize(rec)

    monkeypatch.setattr(routes_mod, "normalize_record", _fail_on_second)
    with TestClient(app, raise_server_exceptions=False) as c:
        csv = ("rec_id,name,email,phone\n"
               f"{rec_ids[0]},john doe,john@example.com,5551234567\n"
               f"{rec_ids[1]},jane doe,jane@example.com,5551234568\n")
        up = c.post("/uploads", files={"file": ("boom.csv", csv.encode(), "text/csv")})
        assert up.status_code == 422
        # safe generic error: no internal exception text leaked
        assert "synthetic" not in up.text
        # the failure genuinely happened after the first record was processed
        assert calls["n"] == 2

    # Direct DB verification: neither record from the failed upload persisted.
    db = SessionLocal()
    try:
        persisted = db.query(RecordModel).filter(
            RecordModel.source_record_id.in_(rec_ids)).count()
    finally:
        db.close()
    assert persisted == 0


# ---------- Batch 1.4: complete match persistence (no [:100] truncation) ----------

def test_matches_beyond_100_are_persisted_and_counted():
    from backend.app.main import app
    with TestClient(app) as c:
        n = 25  # 25*24/2 = 300 candidate pairs, all identical -> all kept
        rows = "rec_id,name,email,phone\n" + "".join(
            f"{i},same person,same@example.com,5551234567\n" for i in range(n))
        up = c.post("/uploads", files={"file": ("dupes.csv", rows.encode(), "text/csv")})
        assert up.status_code == 201
        sid = up.json()["source_id"]
        key = f"b1-cap-{uuid.uuid4().hex[:8]}"
        r = c.post("/reconciliation", json={"source_ids": [sid], "idempotency_key": key},
                   headers={"Idempotency-Key": key})
        assert r.status_code == 202
        jid = r.json()["job_id"]
        res = c.get(f"/jobs/{jid}/results").json()
        assert res["status"] == "completed"
        # complete persisted set, not a 100-row slice
        assert res["matches_total"] == 300
        assert res["matches_found"] + res["possible_matches"] == 300
        assert res["matches_truncated"] is True
        assert res["matches_returned"] == 100
        assert len(res["matches"]) == 100
        # every record appears in a kept pair
        assert res["unmatched"] == 0
        # pagination is separate from persistence: paging does not change totals
        page1 = c.get("/matches", params={"job_id": jid, "limit": 5, "page": 1}).json()
        page2 = c.get("/matches", params={"job_id": jid, "limit": 5, "page": 2}).json()
        assert page1["total"] == 300 and page2["total"] == 300
        assert page1["items"][0]["id"] != page2["items"][0]["id"]
        res2 = c.get(f"/jobs/{jid}/results").json()
        assert res2["matches_total"] == 300
        assert res2["matches_found"] == res["matches_found"]


# ---------- Batch 1.5: resolution push must not block waiting for a dry run ----------

def test_push_without_dry_run_returns_409_fast():
    from backend.app.main import app
    with TestClient(app) as c:
        _, rid = _resolved(c, "nodry409")
        t0 = time.time()
        r = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        elapsed = time.time() - t0
        assert r.status_code == 409
        assert "Dry run must complete before push" in r.json()["detail"]
        assert elapsed < 5  # was a ~15s sleep-poll loop before Batch 1


def test_push_after_dry_run_and_repeated_push_idempotent():
    from backend.app.main import app
    with TestClient(app) as c:
        _, rid = _resolved(c, "pushok")
        assert c.post(f"/resolutions/{rid}/dry-run").status_code == 200
        r1 = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        assert r1.status_code == 200 and r1.json()["status"] == "SUCCESS"
        r2 = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        assert r2.status_code == 200
        assert "ALREADY_APPLIED" in r2.json()["result"]
        assert r2.json()["sync_job_id"] == r1.json()["sync_job_id"]


def test_concurrent_push_creates_no_duplicate():
    from backend.app.main import app
    import concurrent.futures
    with TestClient(app) as c:
        _, rid = _resolved(c, "conc409")
        assert c.post(f"/resolutions/{rid}/dry-run").status_code == 200
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
            rs = list(ex.map(lambda _: c.post(f"/resolutions/{rid}/push", json={"confirm": True}), range(2)))
        # Exactly one winner applies the write; the loser either observes the
        # completed idempotent result or gets a fast 409 (never a duplicate,
        # never a second sync job).
        job_ids = {r.json()["sync_job_id"] for r in rs if r.status_code == 200}
        assert len(job_ids) == 1
        assert any(r.status_code == 200 and r.json()["status"] == "SUCCESS" for r in rs)
        # retrying after a 409 is safe and lands on the same job
        retry = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        assert retry.status_code == 200
        assert retry.json()["sync_job_id"] in job_ids
        assert retry.json()["status"] == "SUCCESS"


def test_push_after_failed_push_guides_to_retry():
    """Batch 1.1: a failed push must be distinguishable from a missing dry
    run, return actionable retry guidance, and the retry endpoint (which
    re-verifies before any second write) must succeed on the SAME job."""
    from backend.app.main import app
    with TestClient(app) as c:
        _, rid = _resolved(c, "failguid")
        assert c.post(f"/resolutions/{rid}/dry-run").status_code == 200
        failed = c.post(f"/resolutions/{rid}/push", json={"confirm": True, "simulate_error": 500})
        assert failed.status_code == 200 and failed.json()["status"] == "FAILED"
        jid = failed.json()["sync_job_id"]

        again = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        assert again.status_code == 409
        detail = again.json()["detail"]
        assert "Previous push failed" in detail
        assert f"/sync-jobs/{jid}/retry" in detail
        assert "Dry run must complete" not in detail

        # verify-before-retry path: retry executes on the same job, no duplicate
        retried = c.post(f"/sync-jobs/{jid}/retry", json={})
        assert retried.status_code == 200
        assert retried.json()["status"] == "SUCCESS"


def test_push_after_nonretryable_failure_requires_review():
    from backend.app.main import app
    with TestClient(app) as c:
        _, rid = _resolved(c, "failnoret")
        assert c.post(f"/resolutions/{rid}/dry-run").status_code == 200
        failed = c.post(f"/resolutions/{rid}/push", json={"confirm": True, "simulate_error": 400})
        assert failed.json()["status"] == "FAILED"
        again = c.post(f"/resolutions/{rid}/push", json={"confirm": True})
        assert again.status_code == 409
        assert "not retryable" in again.json()["detail"]
        assert "human review" in again.json()["detail"]


# ---------- Batch 1.2: connector validation hardening ----------

def test_csv_validate_disabled_without_configured_dir(tmp_path, monkeypatch):
    from backend.app.main import app
    monkeypatch.delenv("CONNECTOR_FILE_DIR", raising=False)
    secret = tmp_path / "secret.csv"
    secret.write_text("token\nTOPSECRETVALUE\n", encoding="utf-8")
    with TestClient(app) as c:
        r = c.get("/connectors/csv/validate", params={"source": str(secret)})
        assert r.status_code == 403
        assert "TOPSECRETVALUE" not in r.text
        assert str(tmp_path) not in r.text
        assert "record_count" not in r.text


def test_json_validate_disabled_without_configured_dir(tmp_path, monkeypatch):
    from backend.app.main import app
    monkeypatch.delenv("CONNECTOR_FILE_DIR", raising=False)
    secret = tmp_path / "secret.json"
    secret.write_text('[{"token": "TOPSECRETVALUE"}]', encoding="utf-8")
    with TestClient(app) as c:
        r = c.get("/connectors/json/validate", params={"source": str(secret)})
        assert r.status_code == 403
        assert "TOPSECRETVALUE" not in r.text


def test_csv_validate_only_inside_configured_dir(tmp_path, monkeypatch):
    from backend.app.main import app
    monkeypatch.setenv("CONNECTOR_FILE_DIR", str(tmp_path))
    (tmp_path / "ok.csv").write_text("a,b\n1,2\n3,4\n", encoding="utf-8")
    outside = tmp_path.parent / "outside-secret.csv"
    with TestClient(app) as c:
        ok = c.get("/connectors/csv/validate", params={"source": "ok.csv"})
        assert ok.status_code == 200
        assert ok.json()["record_count"] == 2
        # traversal, absolute paths, URLs, wrong suffix: all rejected generically
        for bad in ("../outside-secret.csv", str(tmp_path / "ok.csv"),
                    "http://127.0.0.1:1/x.csv", "ok.json", "..\\ok.csv"):
            r = c.get("/connectors/csv/validate", params={"source": bad})
            assert r.status_code == 400, bad
        assert str(outside) not in c.get(
            "/connectors/csv/validate", params={"source": "../outside-secret.csv"}).text


def test_csv_validate_symlink_escape_rejected(tmp_path, monkeypatch):
    from backend.app.main import app
    monkeypatch.setenv("CONNECTOR_FILE_DIR", str(tmp_path))
    target = tmp_path.parent / "link-target.csv"
    target.write_text("a\nSECRET\n", encoding="utf-8")
    link = tmp_path / "link.csv"
    try:
        link.symlink_to(target)
    except OSError:
        pytest.skip("symlink creation not permitted on this platform")
    with TestClient(app) as c:
        r = c.get("/connectors/csv/validate", params={"source": "link.csv"})
        assert r.status_code == 400
        assert "SECRET" not in r.text


def test_rest_validate_disabled_without_allowlist(monkeypatch):
    from backend.app.main import app
    monkeypatch.delenv("CONNECTOR_REST_ALLOWED_HOSTS", raising=False)
    with TestClient(app) as c:
        r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/data.json"})
        assert r.status_code == 403


def test_rest_validate_rejects_non_public_and_non_allowlisted(monkeypatch):
    from backend.app.main import app
    monkeypatch.setenv(
        "CONNECTOR_REST_ALLOWED_HOSTS",
        "127.0.0.1,169.254.169.254,localhost,10.0.0.5,example.com")
    with TestClient(app) as c:
        for url in (
            "http://127.0.0.1/admin",                       # loopback
            "http://169.254.169.254/latest/meta-data/",     # link-local metadata
            "http://10.0.0.5/internal",                     # private
            "http://localhost/internal",                    # loopback by resolution
            "file:///etc/passwd",                           # non-http scheme
            "http://127.0.0.1:8080/internal",               # non-default port
            "http://not-allowlisted.example/data.json",     # host not allowlisted
            "http://user@example.com/data.json",            # userinfo
        ):
            r = c.get("/connectors/rest/validate", params={"endpoint": url})
            assert r.status_code == 400, url
            assert "169.254" not in r.text and "meta-data" not in r.text


def test_suite_is_hermetic_wrt_api_key():
    # conftest forces API_KEY="" before settings import, so a developer .env
    # cannot turn the whole suite into 401s (Batch 1 CI/test correctness).
    from backend.app.core.config import settings
    assert (settings.API_KEY or "").strip() == ""


def test_rest_validate_redirect_to_private_rejected(monkeypatch):
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    monkeypatch.setenv("CONNECTOR_REST_ALLOWED_HOSTS", "example.com,127.0.0.1")

    def _fake_resolve(host, port):
        return ["93.184.216.34"] if host == "example.com" else ["127.0.0.1"]

    def _fake_pinned(scheme, host, port, path_q, ips):
        # first hop redirects to a loopback target; fetcher must re-validate
        return 302, "http://127.0.0.1/secret", b""

    monkeypatch.setattr(routes_mod, "_resolve_public_ips", _fake_resolve)
    monkeypatch.setattr(routes_mod, "_pinned_get", _fake_pinned)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/start"})
        assert r.status_code == 400


# ---------- Batch 1.1: REST IP-pinning / TLS / DNS-policy tests ----------
# Local ephemeral servers only; socket.create_connection is redirected to
# 127.0.0.1:<ephemeral> so no real internal or metadata endpoint is contacted.
# "Public" IPs below are fake validated addresses handed to _pinned_get; the
# actual TCP connection always lands on the local ephemeral listener.

def _ephemeral_server(monkeypatch, response_bytes, tls_context=None, sni_seen=None):
    import socket as _socket
    import ssl as _ssl
    import threading

    srv = _socket.socket(_socket.AF_INET, _socket.SOCK_STREAM)
    srv.setsockopt(_socket.SOL_SOCKET, _socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", 0))
    srv.listen(5)
    srv.settimeout(15)
    port = srv.getsockname()[1]
    seen = []

    def serve():
        try:
            while True:
                conn, _ = srv.accept()
                try:
                    if tls_context is not None:
                        conn = tls_context.wrap_socket(conn, server_side=True)
                    with conn:
                        conn.settimeout(5)
                        data = conn.recv(65536)
                        seen.append(data.decode("utf-8", "replace"))
                        conn.sendall(response_bytes)
                except (OSError, _ssl.SSLError):
                    continue
        except (OSError, _socket.timeout):
            pass
        finally:
            try:
                srv.close()
            except OSError:
                pass

    thread = threading.Thread(target=serve, daemon=True)
    thread.start()

    real_connect = _socket.create_connection

    def _redirect(addr, timeout=None, *args, **kwargs):
        return real_connect(("127.0.0.1", port), timeout=timeout)

    monkeypatch.setattr(_socket, "create_connection", _redirect)
    return port, seen, srv


def _http_response(body: bytes, status: str = "200 OK") -> bytes:
    return (f"HTTP/1.1 {status}\r\nContent-Type: application/json\r\n"
            f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode() + body


def test_pinned_http_uses_validated_ip_and_original_host_header(monkeypatch):
    import backend.app.api.routes as routes_mod
    body = b'[{"a": 1}, {"a": 2}]'
    _, seen, srv = _ephemeral_server(monkeypatch, _http_response(body))
    try:
        status, _loc, got = routes_mod._pinned_get(
            "http", "example.com", 80, "/data.json?x=1", ["93.184.216.34"])
        assert status == 200 and got == body
        assert seen and "GET /data.json?x=1" in seen[0]
        assert "Host: example.com" in seen[0]
    finally:
        srv.close()


def test_rest_validate_end_to_end_via_pinned_ip(monkeypatch):
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    monkeypatch.setenv("CONNECTOR_REST_ALLOWED_HOSTS", "example.com")
    monkeypatch.setattr(routes_mod, "_resolve_public_ips", lambda h, p: ["93.184.216.34"])
    _, _seen, srv = _ephemeral_server(monkeypatch, _http_response(b'[{"a": 1}, {"a": 2}, {"a": 3}]'))
    try:
        with TestClient(app) as c:
            r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/data.json"})
            assert r.status_code == 200
            assert r.json()["record_count"] == 3
    finally:
        srv.close()


def _make_self_signed_cert(tmp_path, dns_name):
    """Self-signed cert for dns_name; returns (cert_path, key_path)."""
    import datetime as _dt
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, dns_name)])
    now = _dt.datetime.now(_dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - _dt.timedelta(days=1))
        .not_valid_after(now + _dt.timedelta(days=1))
        .add_extension(x509.SubjectAlternativeName([x509.DNSName(dns_name)]), critical=False)
        .sign(key, hashes.SHA256())
    )
    cert_path = tmp_path / f"{dns_name}.pem"
    key_path = tmp_path / f"{dns_name}.key.pem"
    cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption()))
    return str(cert_path), str(key_path)


def _tls_server_context(cert_path, key_path, sni_seen):
    import ssl as _ssl
    ctx = _ssl.SSLContext(_ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert_path, key_path)
    ctx.sni_callback = lambda sslobj, server_name, initial: sni_seen.append(server_name)
    return ctx


def test_pinned_https_verifies_sni_and_hostname(monkeypatch, tmp_path):
    """Positive TLS: cert for example.com, SNI==example.com, hostname verified
    against the cert SAN while TCP lands on the (fake) validated IP."""
    import ssl as _ssl
    import backend.app.api.routes as routes_mod
    cert_path, key_path = _make_self_signed_cert(tmp_path, "example.com")
    sni_seen = []
    body = b'[{"a": 1}]'
    _, seen, srv = _ephemeral_server(
        monkeypatch, _http_response(body),
        tls_context=_tls_server_context(cert_path, key_path, sni_seen))
    try:
        _real_cdc = _ssl.create_default_context
        monkeypatch.setattr(
            _ssl, "create_default_context",
            lambda *a, **k: _real_cdc(cafile=cert_path))
        status, _loc, got = routes_mod._pinned_get(
            "https", "example.com", 443, "/data.json", ["93.184.216.34"])
        assert status == 200 and got == body
        assert "example.com" in sni_seen
        assert seen and "Host: example.com" in seen[0]
    finally:
        srv.close()


def test_pinned_https_rejects_wrong_hostname_cert(monkeypatch, tmp_path):
    """Negative TLS: cert issued for a different hostname must fail
    verification (generic 422 from _pinned_get), never return the body."""
    import ssl as _ssl
    import backend.app.api.routes as routes_mod
    from fastapi import HTTPException
    cert_path, key_path = _make_self_signed_cert(tmp_path, "other.example")
    sni_seen = []
    _, _seen, srv = _ephemeral_server(
        monkeypatch, _http_response(b'[{"a": 1}]'),
        tls_context=_tls_server_context(cert_path, key_path, sni_seen))
    try:
        _real_cdc = _ssl.create_default_context
        monkeypatch.setattr(
            _ssl, "create_default_context",
            lambda *a, **k: _real_cdc(cafile=cert_path))
        with pytest.raises(HTTPException) as ei:
            routes_mod._pinned_get("https", "example.com", 443, "/data.json", ["93.184.216.34"])
        assert ei.value.status_code == 422
    finally:
        srv.close()


def _fake_getaddrinfo(ip_list):
    import socket as _socket

    def _fake(host, port, proto=0, *args, **kwargs):
        out = []
        for ip in ip_list:
            fam = _socket.AF_INET6 if ":" in ip else _socket.AF_INET
            out.append((fam, _socket.SOCK_STREAM, 6, "", (ip, port)))
        return out

    return _fake


@pytest.mark.parametrize("ip", [
    "127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1",
    "169.254.169.254", "0.0.0.0", "224.0.0.1", "240.0.0.1",
    "::1", "fe80::1", "fd00::1",
])
def test_resolve_public_ips_rejects_prohibited_addresses(monkeypatch, ip):
    import socket as _socket
    import backend.app.api.routes as routes_mod
    from fastapi import HTTPException
    monkeypatch.setattr(_socket, "getaddrinfo", _fake_getaddrinfo([ip]))
    with pytest.raises(HTTPException) as ei:
        routes_mod._resolve_public_ips("example.com", 443)
    assert ei.value.status_code == 400


def test_resolve_public_ips_accepts_public_address(monkeypatch):
    import socket as _socket
    import backend.app.api.routes as routes_mod
    monkeypatch.setattr(_socket, "getaddrinfo", _fake_getaddrinfo(["93.184.216.34"]))
    assert routes_mod._resolve_public_ips("example.com", 443) == ["93.184.216.34"]


@pytest.mark.parametrize("ips", [
    ["93.184.216.34", "10.0.0.1"],          # public v4 + private v4
    ["93.184.216.34", "::1"],               # public v4 + loopback v6
    ["10.0.0.1", "93.184.216.34"],          # private first, public second
])
def test_resolve_public_ips_rejects_mixed_public_and_private(monkeypatch, ips):
    """Fail closed: ANY non-global answer poisons the whole resolution."""
    import socket as _socket
    import backend.app.api.routes as routes_mod
    from fastapi import HTTPException
    monkeypatch.setattr(_socket, "getaddrinfo", _fake_getaddrinfo(ips))
    with pytest.raises(HTTPException) as ei:
        routes_mod._resolve_public_ips("example.com", 443)
    assert ei.value.status_code == 400


def test_rest_validate_follows_validated_relative_redirect(monkeypatch):
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    monkeypatch.setenv("CONNECTOR_REST_ALLOWED_HOSTS", "example.com")
    monkeypatch.setattr(routes_mod, "_resolve_public_ips", lambda h, p: ["93.184.216.34"])
    seen_paths = []

    def _fake_pinned(scheme, host, port, path_q, ips):
        seen_paths.append(path_q)
        if path_q.startswith("/start"):
            return 302, "/data.json", b""
        return 200, None, b'[{"a": 1}]'

    monkeypatch.setattr(routes_mod, "_pinned_get", _fake_pinned)
    with TestClient(app) as c:
        r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/start"})
        assert r.status_code == 200
        assert r.json()["record_count"] == 1
    assert seen_paths == ["/start", "/data.json"]


def test_rest_validate_redirect_loop_is_rejected(monkeypatch):
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    monkeypatch.setenv("CONNECTOR_REST_ALLOWED_HOSTS", "example.com")
    monkeypatch.setattr(routes_mod, "_resolve_public_ips", lambda h, p: ["93.184.216.34"])
    calls = {"n": 0}

    def _looping(scheme, host, port, path_q, ips):
        calls["n"] += 1
        return 302, "/loop", b""

    monkeypatch.setattr(routes_mod, "_pinned_get", _looping)
    with TestClient(app) as c:
        r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/loop"})
        assert r.status_code == 400
    assert calls["n"] == 4  # initial + 3 redirects, then refused


def test_rest_validate_redirect_to_file_scheme_rejected(monkeypatch):
    from backend.app.main import app
    import backend.app.api.routes as routes_mod
    monkeypatch.setenv("CONNECTOR_REST_ALLOWED_HOSTS", "example.com")
    monkeypatch.setattr(routes_mod, "_resolve_public_ips", lambda h, p: ["93.184.216.34"])
    monkeypatch.setattr(
        routes_mod, "_pinned_get",
        lambda *a, **k: (302, "file:///etc/passwd", b""))
    with TestClient(app) as c:
        r = c.get("/connectors/rest/validate", params={"endpoint": "http://example.com/start"})
        assert r.status_code == 400
