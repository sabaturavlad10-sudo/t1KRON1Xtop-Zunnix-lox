import base64
import json
import time
import unittest
from unittest.mock import AsyncMock

import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from roster_source import config, sync_roster, Unavailable


class Snapshot(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.key = Ed25519PrivateKey.generate()
        self.env = dict(
            EH_ROSTER_URL="https://provider.test/players",
            EH_ROSTER_SERVER_ID="chernihiv",
            EH_ROSTER_PUBLIC_KEY=base64.b64encode(
                self.key.public_key().public_bytes_raw()
            ).decode(),
        )
        self.rpc = AsyncMock(return_value={"ids": [11, 22], "nonce": "internal"})

    async def run_sample(self, change=None, corrupt=False):
        def provider(req):
            self.assertEqual(str(req.url), self.env["EH_ROSTER_URL"])
            self.assertNotIn("cookie", req.headers)
            self.assertNotIn("internal", str(req.headers))
            doc = dict(
                nonce=req.headers["x-eh-nonce"],
                observedAt=int(time.time()),
                complete=True,
                universeId=2992873140,
                serverId="chernihiv",
                players=[22, 33],
            )
            doc.update(change or {})
            body = json.dumps(doc).encode()
            sig = base64.b64encode(self.key.sign(body)).decode()
            return httpx.Response(
                200,
                headers={"X-EH-Signature": sig},
                content=body + (b" " if corrupt else b""),
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as c:
            await sync_roster(c, self.rpc, self.env)

    async def test_only_staff(self):
        await self.run_sample()
        uid, op, p = self.rpc.await_args.args
        self.assertEqual(
            (uid, op, p["present"], p["nonce"]), (0, "roster_sample", [22], "internal")
        )
        self.assertNotIn("account", p)
        self.assertNotIn("chernihiv", str(p))
        await self.run_sample({"players": []})
        self.assertEqual(self.rpc.await_args.args[2]["present"], [])

    async def test_invalid_snapshots(self):
        for change in (
            dict(players=[True]),
            dict(players=[22, 22]),
            dict(players=["22"]),
            dict(complete=False),
            dict(nonce="old"),
            dict(serverId="foreign"),
            dict(universeId=1),
            dict(observedAt=0),
            dict(observedAt=int(time.time()) + 60),
        ):
            with self.subTest(change=change), self.assertRaises(Unavailable):
                await self.run_sample(change)
        with self.assertRaises(InvalidSignature):
            await self.run_sample(corrupt=True)
        self.assertTrue(
            all(c.args == (0, "cloud_roster") for c in self.rpc.await_args_list)
        )

    def test_bad_config(self):
        for url in (
            "http://provider.test",
            "https://user@provider.test",
            "https://provider.test/?token=abc",
        ):
            with self.assertRaises(Unavailable):
                config(dict(self.env, EH_ROSTER_URL=url))
