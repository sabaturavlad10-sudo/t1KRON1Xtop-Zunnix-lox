import os, hashlib, unittest
from unittest.mock import patch, AsyncMock

os.environ.update(REDIS_URL="redis://localhost", BOT_TOKEN="1:localtest")
from main import ownership_proof, HTTPException


class Proof(unittest.IsolatedAsyncioTestCase):
    async def test_proof(self):
        code = "EH-ABCDEFGHJKLM"
        challenge = dict(rid=10, digest=hashlib.sha256(code.encode()).hexdigest())
        profile = dict(id=10, name="tester")
        match = dict(name=code, isEditable=True)
        with (
            patch.dict(os.environ, ROBLOX_OPEN_CLOUD_KEY=""),
            patch("main.roblox", new_callable=AsyncMock) as api,
        ):
            for c in [None, {}, {"rid": 10}]:
                with self.assertRaises(HTTPException):
                    await ownership_proof(c)
            for user, rows in [
                ({**profile, "id": 11}, [match]),
                (profile, []),
                ({**profile, "description": None}, [dict(match, isEditable=False)]),
                (profile, [dict(match, name="unrelated")]),
            ]:
                api.side_effect = [user, dict(data=rows)]
                with self.assertRaises(HTTPException):
                    await ownership_proof(challenge)
            api.side_effect = [
                profile,
                dict(data=[], paginationToken="p"),
                dict(data=[match]),
            ]
            self.assertEqual(await ownership_proof(challenge), profile)
            self.assertIn("/10/outfits", api.await_args.args[0])
            api.side_effect = [dict(profile, description="test " + code)]
            self.assertEqual((await ownership_proof(challenge))["id"], 10)


class Presence(unittest.TestCase):
    def test_signals(self):
        from worker import game_status

        for fields, expected in [
            ({}, "in_game"),
            ({"placeId": 7711635737}, "hamburg"),
            ({"rootPlaceId": 7711635737}, "hamburg"),
            ({"universeId": 2992873140}, "hamburg"),
            ({"rootPlaceId": 123}, "other"),
        ]:
            self.assertEqual(game_status({"userPresenceType": 2, **fields}), expected)
        self.assertEqual(game_status({}), "unknown")
        self.assertEqual(game_status({"userPresenceType": 0}), "offline")


class ShiftBot(unittest.IsolatedAsyncioTestCase):
    async def test_activity_button_and_notice(self):
        import worker

        with (
            patch.object(worker, "bot") as messenger,
            patch.object(worker, "rpc", new_callable=AsyncMock) as rpc,
        ):
            messenger.send_message = AsyncMock()
            rpc.side_effect = [
                {
                    "jobs": [
                        dict(uid=1, id=4, prompt=9, msg="Проверка"),
                        dict(uid=1, id=5, msg="Заявка одобрена"),
                    ]
                },
                {},
                {},
            ]
            await worker.tick()
            first, second = messenger.send_message.await_args_list
            self.assertEqual(
                first.kwargs["reply_markup"].inline_keyboard[0][0].callback_data,
                "active:9",
            )
            self.assertIsNone(second.kwargs["reply_markup"])
            self.assertEqual(rpc.await_args.args, (0, "sent", {"id": 5}))

    async def test_unavailable_presence(self):
        import worker

        with (
            patch.object(worker, "presence_health", {"state": "unknown", "retry": 0}),
            patch.object(worker, "http") as client,
            patch.object(worker, "rpc", new_callable=AsyncMock) as rpc,
        ):
            import httpx

            client.post = AsyncMock(
                return_value=httpx.Response(
                    401,
                    request=httpx.Request(
                        "POST", "https://presence.roblox.com/v1/presence/users"
                    ),
                )
            )
            rpc.return_value = {"watch": [{"uid": 1, "roblox": 22}]}
            await worker.tick()
            await worker.tick()
            self.assertEqual(worker.presence_health["state"], "auth")
            self.assertEqual(client.post.await_count, 1)
            self.assertEqual(
                rpc.await_args.args, (0, "observe", {"target": 1, "note": "unknown"})
            )
