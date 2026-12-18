import unittest
from unittest.mock import AsyncMock
import httpx
from cloud_observer import sync, Unavailable, classify, settings, TRACKER_ID
from pathlib import Path
from tempfile import TemporaryDirectory


class Cloud(unittest.IsolatedAsyncioTestCase):
    async def test_sample(self):
        def fake(r):
            if r.url.host == "users.roblox.com":
                return httpx.Response(200, json={"id": TRACKER_ID})
            if r.url.host == "friends.roblox.com":
                return httpx.Response(
                    200,
                    json={
                        "data": [
                            {"id": 2, "status": 1},
                            {"id": 3, "status": "Friends"},
                            {"id": 4, "status": "RequestReceived"},
                        ]
                    },
                )
            self.assertNotIn(b"4", r.content)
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

        rpc = AsyncMock(return_value={"ids": [2, 3, 4], "nonce": "sample"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as c:
            await sync(c, TRACKER_ID, rpc)
        args = rpc.await_args.args
        self.assertEqual(args[1], "cloud_sample")
        self.assertEqual(args[2]["signals"]["2"]["state"], "hamburg")
        self.assertEqual(args[2]["signals"]["3"]["state"], "hidden")
        self.assertEqual(args[2]["signals"]["4"]["state"], "not_friends")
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
                    await sync(c, TRACKER_ID, rpc)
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

    async def test_empty_presence_is_not_offline(self):
        def fake(r):
            if r.url.host == "friends.roblox.com":
                return httpx.Response(200, json={"data": [{"id": 2, "status": 1}]})
            payload = (
                {"id": TRACKER_ID}
                if r.url.host == "users.roblox.com"
                else {"userPresences": []}
            )
            return httpx.Response(200, json=payload)

        rpc = AsyncMock(return_value={"ids": [2], "nonce": "sample"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as c:
            with self.assertRaises(Unavailable) as error:
                await sync(c, TRACKER_ID, rpc)
        self.assertEqual(error.exception.status, "error")
        rpc.assert_awaited_once_with(0, "cloud_roster")

    def test_only_dedicated_observer(self):
        with TemporaryDirectory() as path:
            p = Path(path) / "observer.session"
            p.write_text("123\n" + "x" * 60)
            with self.assertRaises(Unavailable) as error:
                settings(p)
            self.assertEqual(error.exception.status, "wrong")
            p.write_text(str(TRACKER_ID) + "\n" + "x" * 60)
            self.assertEqual(settings(p)[0], TRACKER_ID)

    async def test_only_incoming(self):
        from friend_links import read_relations

        for raw, expected in [
            (3, "incoming"),
            ("RequestReceived", "incoming"),
            (2, "other"),
            (1, "friends"),
            (True, None),
            (90, None),
        ]:
            async with httpx.AsyncClient(
                transport=httpx.MockTransport(
                    lambda req: httpx.Response(
                        200, json={"data": [{"id": 9, "status": raw}]}
                    )
                )
            ) as client:
                if expected:
                    self.assertEqual((await read_relations(client, [9]))[9], expected)
                else:
                    with self.assertRaises(Unavailable):
                        await read_relations(client, [9])
