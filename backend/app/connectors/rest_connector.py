"""REST connector for data ingestion (READ-ONLY).

Write primitives were removed in Phase 7: an ingest connector must never offer
an unguarded synchronization path. Real writes go exclusively through the
approved resolution → dry-run → confirm → verify pipeline.
"""
from typing import Any, Dict, List, Optional, Iterator
import json
from urllib.request import urlopen, Request
from urllib.error import URLError
from backend.app.core.logging import logger


class RESTConnector:
    def __init__(self, connection_string: Optional[str] = None, timeout: int = 30):
        self.connection_string = connection_string
        self.timeout = timeout
        self.connector_type = "rest"
        self.headers = {"Accept": "application/json"}

    def set_header(self, key: str, value: str) -> None:
        self.headers[key] = value

    def _request(self, url: str) -> Any:
        req = Request(url, method="GET", headers=self.headers)
        try:
            with urlopen(req, timeout=self.timeout) as response:
                content = response.read().decode("utf-8")
                return json.loads(content) if content else None
        except URLError as e:
            logger.error("REST request failed", url=url, error=str(e))
            raise

    @staticmethod
    def records_from_data(data: Any) -> List[Dict[str, Any]]:
        """Flatten a decoded JSON payload into records (shared by read/validate)."""
        records: List[Dict[str, Any]] = []
        if data is None:
            return records
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict):
                    records.append(item)
                else:
                    records.append({"value": item})
        elif isinstance(data, dict):
            for key, value in data.items():
                if isinstance(value, list):
                    for item in value:
                        if isinstance(item, dict):
                            records.append({"_key": key, **item})
                        else:
                            records.append({"_key": key, "value": item})
                elif isinstance(value, dict):
                    records.append({"_key": key, **value})
                else:
                    records.append({"_key": key, "value": value})
        return records

    def read(self, endpoint: str, params: Optional[Dict[str, Any]] = None) -> Iterator[Dict[str, Any]]:
        url = endpoint
        if params:
            query = "&".join(f"{k}={v}" for k, v in params.items())
            url = f"{endpoint}?{query}"
        data = self._request(url)
        yield from self.records_from_data(data)
        logger.info("REST read complete", endpoint=endpoint)

    def read_all(self, endpoint: str, params: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        records = list(self.read(endpoint, params=params))
        logger.info("REST records loaded", count=len(records), endpoint=endpoint)
        return records

    def validate_data(self, data: Any, required_fields: Optional[List[str]] = None) -> Dict[str, Any]:
        """Validate an already-fetched payload. Batch 1: the HTTP layer fetches
        via its allowlist/IP-pinned path and passes decoded data here, so no
        second (unguarded) fetch occurs."""
        records = self.records_from_data(data)
        validation = {
            "valid": True,
            "record_count": len(records),
            "errors": [],
        }
        if not records:
            validation["valid"] = False
            validation["errors"].append("No records found")
            return validation
        if required_fields:
            for i, record in enumerate(records):
                for field in required_fields:
                    if field not in record:
                        validation["valid"] = False
                        validation["errors"].append(f"Record {i} missing field: {field}")
        return validation

    def validate(self, endpoint: str, required_fields: Optional[List[str]] = None) -> Dict[str, Any]:
        return self.validate_data(self._request(endpoint), required_fields)