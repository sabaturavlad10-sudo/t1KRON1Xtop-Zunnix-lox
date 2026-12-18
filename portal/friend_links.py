"""Server-only Roblox relations. No approval from cached samples."""

import asyncio
import logging
import os

import httpx
from cloud_observer import (
    ACCOUNT_URL,
    SECRET,
    TRACKER_ID,
    Unavailable,
    decode,
    settings,
)

URL = f"https://friends.roblox.com/v1/users/{TRACKER_ID}/friends/statuses"


async def read_relations(client, ids):
    result = {}
    for start in range(0, len(ids), 40):
        batch = ids[start : start + 40]
        rows = decode(
            await client.get(URL, params={"userIds": ",".join(map(str, batch))})
        ).get("data")
        if not isinstance(rows, list):
            raise Unavailable("error")
        for row in rows:
            if not isinstance(row, dict):
                raise Unavailable("error")
            rid, status = row.get("id"), row.get("status")
            if type(rid) is not int or rid not in batch or rid in result:
                raise Unavailable("error")
            if type(status) not in (int, str):
                raise Unavailable("error")
            result[rid] = {
                3: "incoming",
                "RequestReceived": "incoming",
                1: "friends",
                "Friends": "friends",
                0: "other",
                2: "other",
                "NotFriends": "other",
                "RequestSent": "other",
            }.get(status, "unknown")
        if any(result.get(i, "unknown") == "unknown" for i in batch):
            raise Unavailable("error")
    return result


async def relations(ids):
    async with httpx.AsyncClient(
        timeout=7, trust_env=False, follow_redirects=False
    ) as client:
        key = os.getenv("ROBLOX_FRIENDS_KEY")
        if key:
            client.headers["x-api-key"] = key
        else:
            account, secret = settings(SECRET)
            client.cookies.set(".ROBLOSECURITY", secret, domain=".roblox.com", path="/")
            if decode(await client.get(ACCOUNT_URL)).get("id") != account:
                raise Unavailable("wrong", 900)
        return await read_relations(client, ids)


async def watch_links(rpc):
    while True:
        delay, health, rows = 30, "setup", []
        try:
            pending = (await rpc(0, "link_poll"))["pending"]
            if pending:
                found = await relations([x["rid"] for x in pending])
                rows = [dict(x, relation=found[x["rid"]]) for x in pending]
                health = "ok"
            else:
                if not os.getenv("ROBLOX_FRIENDS_KEY"):
                    settings(SECRET)
                health = "waiting"
        except Unavailable as e:
            health, delay = e.status, e.delay
        except Exception:
            health, delay = "error", 60
        try:
            await rpc(0, "link_sample", {"health": health, "rows": rows})
        except Exception:
            logging.getLogger("uvicorn.error").warning("Link heartbeat failed")
        await asyncio.sleep(delay)


async def diagnose(rid):
    """Owner self-test. Never write attendance or return raw upstream data."""
    result = {"friendship": "unknown", "presence": "unknown"}
    try:
        result["friendship"] = (await relations([rid]))[rid]
    except Unavailable as e:
        result["friendship"] = e.status
    except Exception:
        result["friendship"] = "error"
    try:
        from cloud_observer import read_presence

        account, secret = settings(SECRET)
        async with httpx.AsyncClient(
            timeout=5, trust_env=False, follow_redirects=False
        ) as client:
            client.cookies.set(".ROBLOSECURITY", secret, domain=".roblox.com", path="/")
            if decode(await client.get(ACCOUNT_URL)).get("id") != account:
                raise Unavailable("wrong", 900)
            if result["friendship"] != "friends":
                result["presence"] = "waiting"
            else:
                result["presence"] = (await read_presence(client, [rid]))[str(rid)][
                    "state"
                ]
    except Unavailable as e:
        result["presence"] = e.status
    except Exception:
        result["presence"] = "error"
    return result
