"""Optional adapter for a trusted provider, not a public Emergency Hamburg API."""

import asyncio
import base64
import hashlib
import json
import re
import secrets
import time
from urllib.parse import urlsplit

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from cloud_observer import Unavailable


def config(env):
    try:
        url = env["EH_ROSTER_URL"]
        parsed = urlsplit(url)
        server = env["EH_ROSTER_SERVER_ID"]
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username is not None
            or parsed.port not in (443, None)
            or parsed.query
            or parsed.fragment
            or not re.fullmatch(r"[a-zA-Z0-9._-]{1,128}", server)
        ):
            raise ValueError
        key = Ed25519PublicKey.from_public_bytes(
            base64.b64decode(env["EH_ROSTER_PUBLIC_KEY"], validate=True)
        )
        return url, server, key
    except (ValueError, KeyError):
        raise Unavailable("setup") from None


async def sync_roster(client, rpc, env):
    url, server, key = config(env)
    roster = await rpc(0, "cloud_roster")
    challenge = secrets.token_hex(24)
    headers = {
        "X-EH-Nonce": challenge,
        "Cache-Control": "no-store",
        "Accept-Encoding": "identity",
    }
    client.cookies.clear()
    async with (
        asyncio.timeout(10),
        client.stream("GET", url, headers=headers, follow_redirects=False) as res,
    ):
        if res.status_code == 429:
            raise Unavailable("limited", 120)
        if (
            res.status_code != 200
            or res.headers.get("content-encoding", "identity") != "identity"
        ):
            raise Unavailable("error")
        buf = bytearray()
        async for part in res.aiter_bytes():
            if len(buf) + len(part) > 65536:
                raise Unavailable("error")
            buf.extend(part)
        signature = base64.b64decode(res.headers["X-EH-Signature"], validate=True)
    key.verify(signature, bytes(buf))
    doc = json.loads(buf)
    stamp = doc.get("observedAt")
    players = doc.get("players")
    if (
        doc.get("serverId") != server
        or doc.get("universeId") != 2992873140
        or doc.get("nonce") != challenge
        or doc.get("complete") is not True
        or type(stamp) is not int
        or not -5 <= time.time() - stamp <= 20
        or not isinstance(players, list)
        or len(players) > 1000
        or any(type(i) is not int or not 0 < i < 2**63 for i in players)
        or len(set(players)) != len(players)
    ):
        raise Unavailable("error")
    await rpc(
        0,
        "roster_sample",
        dict(
            nonce=roster["nonce"],
            stamp=stamp,
            instance=hashlib.sha256(server.encode()).hexdigest(),
            present=sorted(set(roster["ids"]).intersection(players)),
        ),
    )
