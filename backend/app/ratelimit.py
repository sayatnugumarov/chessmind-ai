"""A small in-memory sliding-window limiter, per visitor.

Protects the shared LLM key on a public deployment: each visitor gets at most
`limit` new AI explanations per `window` seconds. limit=0 turns it off
(the default, for local use). In memory only, so it resets on restart.
"""

import threading
import time
from collections import deque


class RateLimiter:
    def __init__(self, limit: int, window: float = 3600.0, clock=time.monotonic):
        self.limit, self.window, self._clock = limit, window, clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        """Record a hit for `key` and return False if it is over the limit."""
        if self.limit <= 0:
            return True
        now = self._clock()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return False
            hits.append(now)
            return True


def client_key(request, trust_proxy: bool) -> str:
    """The visitor's address. Behind a hosting proxy the real one is in X-Forwarded-For."""
    if trust_proxy:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
