import unittest
from unittest.mock import AsyncMock
import httpx
from cloud_observer import sync, Unavailable, classify, settings
from pathlib import Path
from tempfile import TemporaryDirectory


class Cloud(unittest.IsolatedAsyncioTestCase):
    async def test_sample(self):
        def fake(r):
            if r.url.host == "users.roblox.com":
                return httpx.Response(200, json={"id": 111})
            self.assertEqual(
                str(r.url), "https://presence.roblox.com/v1/presence/users"
            )
            return httpx.Response(
                200,
                json={
                    "userPresences": [
                        dict(
                            userId=2,
                            userPresenceType=2,
                            placeId=7711635737,
                            gameId="sample-instance",
                        ),
                        dict(userId=3, userPresenceType=2),
                    ]
                },
            )

        rpc = AsyncMock(return_value={"ids": [2, 3], "nonce": "sample"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as c:
            await sync(c, 111, rpc)
        args = rpc.await_args.args
        self.assertEqual(args[1], "cloud_sample")
        self.assertEqual(args[2]["signals"]["2"]["state"], "hamburg")
        self.assertEqual(args[2]["signals"]["3"]["state"], "hidden")
        self.assertNotIn("sample-instance", str(args))
        self.assertEqual(classify(dict(userPresenceType=0)), {"state": "away"})
        self.assertEqual(
            classify(dict(userPresenceType=2, universeId=1)), {"state": "away"}
        )

    async def test_auth_fail_closed(self):
        for status, reason in [
            (401, "auth"),
            (403, "auth"),
            (429, "limited"),
            (302, "error"),
            (500, "error"),
            (200, "wrong"),
        ]:
            rpc = AsyncMock()
            async with httpx.AsyncClient(
                transport=httpx.MockTransport(
                    lambda r: httpx.Response(status, json={"id": 999})
                )
            ) as c:
                with self.assertRaises(Unavailable) as e:
                    await sync(c, 111, rpc)
                self.assertEqual(e.exception.status, reason)
                rpc.assert_not_called()

    def test_setup(self):
        with TemporaryDirectory() as path:
            p = Path(path) / "observer.session"
            with self.assertRaises(Unavailable):
                settings(p)
            p.write_text("invalid")
            with self.assertRaises(Unavailable):
                settings(p)
