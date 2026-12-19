"""One private Render integration. Only normalized game status reaches the portal."""

import asyncio
import hashlib
import logging
import os
import re
from pathlib import Path
import httpx

TRACKER_ID = 12214958913  # Public user ID of ChernihivRP_Tracker
SECRET = Path("/etc/secrets/observer.session")
ACCOUNT_URL = "https://users.roblox.com/v1/users/authenticated"
PRESENCE_URL = "https://presence.roblox.com/v1/presence/users"
logger = logging.getLogger("uvicorn.error")


def pinned_instance():
    # A JobId changes when the private game instance restarts.
    value = os.getenv("EH_INSTANCE_ID", "").strip().lower()
    if not re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", value):
        return None
    return hashlib.sha256(value.encode()).hexdigest()


def match_server(signals, expected):
    if not expected:
        raise Unavailable("setup")
    for rid, row in signals.items():
        if row.get("state") == "hamburg":
            if not row.get("instance"):
                signals[rid] = {"state": "hidden"}
            elif row["instance"] != expected:
                signals[rid] = {"state": "away"}
    return signals


def classify(row):
    state = row.get("userPresenceType")
    if type(state) is not int:
        return {"state": "unknown"}
    if state in (0, 1, 3):
        return {"state": "away"}
    if state != 2:
        return {"state": "unknown"}
    if row.get("universeId") != 2992873140 and 7711635737 not in (
        row.get("rootPlaceId"),
        row.get("placeId"),
    ):
        return {
            "state": "away"
            if row.get("rootPlaceId") or row.get("universeId")
            else "hidden"
        }
    signal = {"state": "hamburg"}
    instance = row.get("gameId")
    if isinstance(instance, str) and instance:
        signal["instance"] = hashlib.sha256(instance.lower().encode()).hexdigest()
    return signal


class Unavailable(Exception):
    def __init__(self, status, delay=60):
        self.status = status
        self.delay = delay
        super().__init__(status)


def settings(path):
    try:
        account, secret = path.read_text(encoding="ascii").strip().splitlines()
    except (ValueError, OSError):
        raise Unavailable("setup") from None
    if (
        not re.fullmatch(r"[1-9][0-9]{0,15}", account)
        or not re.fullmatch(r"[!-~]{40,8192}", secret)
        or any(x in secret for x in (";", ",", '"', "\\"))
        or secret.startswith(".ROBLOSECURITY=")
    ):
        raise Unavailable("setup")
    if int(account) != TRACKER_ID:
        raise Unavailable("wrong", 900)
    return TRACKER_ID, secret


def decode(response):
    if response.status_code in (401, 403):
        raise Unavailable("auth", 900)
    if response.status_code == 429:
        delay = response.headers.get("retry-after", "")
        seconds = int(delay) if re.fullmatch(r"[0-9]{1,7}", delay) else 120
        raise Unavailable("limited", max(60, seconds))
    if response.status_code != 200:
        raise Unavailable("error")
    obj = response.json()
    if not isinstance(obj, dict):
        raise Unavailable("error")
    return obj


async def read_presence(client, ids):
    signals = {}
    for pos in range(0, len(ids), 50):
        block = ids[pos : pos + 50]
        payload = {"userIds": block}
        response = await client.post(PRESENCE_URL, json=payload)
        if response.status_code == 403 and response.headers.get("x-csrf-token"):
            response = await client.post(
                PRESENCE_URL,
                json=payload,
                headers={"x-csrf-token": response.headers["x-csrf-token"]},
            )
        rows = decode(response).get("userPresences")
        if not isinstance(rows, list):
            raise Unavailable("error")
        for row in rows:
            if not isinstance(row, dict) or type(row.get("userId")) is not int:
                raise Unavailable("error")
            rid = row["userId"]
            if rid not in block or str(rid) in signals:
                raise Unavailable("error")
            signals[str(rid)] = classify(row)
    if ids and not signals:
        # Empty responses cannot establish either attendance or absence.
        raise Unavailable("error")
    for rid in ids:
        signals.setdefault(str(rid), {"state": "unknown"})
    return signals


async def sync(client, account, rpc):
    if account != TRACKER_ID:
        raise Unavailable("wrong", 900)
    verified = decode(await client.get(ACCOUNT_URL))
    if verified.get("id") != account:
        raise Unavailable("wrong", 900)
    roster = await rpc(0, "cloud_roster")
    async with asyncio.timeout(35):
        from friend_links import read_relations

        friends = await read_relations(client, roster["ids"], partial=True)
        signals = await read_presence(
            client, [i for i in friends if friends[i] == "friends"]
        )
        for rid, relation in friends.items():
            if relation == "unknown":
                signals[str(rid)] = {"state": "unknown"}
            elif relation != "friends":
                signals[str(rid)] = {"state": "not_friends"}
    await rpc(
        0,
        "cloud_sample",
        {
            "nonce": roster["nonce"],
            "health": "ok",
            "account": account,
            "signals": match_server(signals, pinned_instance()),
        },
    )


async def observe(rpc):
    # This client must never be reused for Telegram, Supabase or user-provided URLs.
    async with httpx.AsyncClient(
        timeout=7, trust_env=False, follow_redirects=False
    ) as client:
        source = os.getenv("ATTENDANCE_SOURCE", "presence")
        account = None
        last = None
        retry_at = 0.0
        loop = asyncio.get_running_loop()
        while True:
            delay = 30
            try:
                if loop.time() < retry_at:
                    # Maintain the database heartbeat during Roblox backoff.
                    raise Unavailable(last, retry_at - loop.time())
                if source == "roster":
                    from roster_source import sync_roster

                    await sync_roster(client, rpc, os.environ)
                elif source == "presence":
                    if not pinned_instance():
                        raise Unavailable("setup")
                    if account is None:
                        account, secret = settings(SECRET)
                        client.cookies.set(
                            ".ROBLOSECURITY", secret, domain=".roblox.com", path="/"
                        )
                        del secret
                    await sync(client, account, rpc)
                else:
                    raise Unavailable("setup")
                status = "ok"
            except Unavailable as e:
                status, delay = e.status, e.delay
                retry_at = loop.time() + delay
                delay = min(delay, 60)
            except Exception:
                status, delay = "error", 60
            if last != status:
                logger.info("Cloud observer state %s", status)
                last = status
            if status != "ok":
                try:
                    await rpc(0, "cloud_status", {"health": status})
                except Exception:
                    logger.warning("Cloud observer status update unavailable")
            await asyncio.sleep(delay)
