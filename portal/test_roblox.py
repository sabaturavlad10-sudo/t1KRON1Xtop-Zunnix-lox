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


class ShiftBot(unittest.IsolatedAsyncioTestCase):
    async def test_report_notice(self):
        import worker

        with (
            patch.object(worker, "bot") as messenger,
            patch.object(worker, "rpc", new_callable=AsyncMock) as rpc,
        ):
            messenger.send_message = AsyncMock()
            rpc.side_effect = [{"jobs": [dict(uid=1, id=5, msg="Заявка одобрена")]}, {}]
            await worker.tick()
            messenger.send_message.assert_awaited_once()
            self.assertEqual(rpc.await_args.args, (0, "sent", {"id": 5}))

    async def test_observer_privileges(self):
        import main
        import uuid
        from types import SimpleNamespace

        req = SimpleNamespace(headers={}, client=SimpleNamespace(host="local"))
        with (
            patch.object(main, "limit", AsyncMock()),
            patch.object(main, "identity", AsyncMock(return_value=4)),
            patch.object(main, "rpc", AsyncMock(return_value={})) as rpc,
        ):
            with self.assertRaises(HTTPException):
                await main.observer_roster(req)
            for op in [
                "start",
                "stop",
                "track",
                "sample",
                "enroll",
                "roster",
                "observe",
                "presence",
                "confirm_activity",
            ]:
                with self.assertRaises(HTTPException):
                    await main.api(op, req, main.Input(key=uuid.uuid4()))
            rpc.assert_not_called()
            data = await main.enroll(req, main.Enrollment(code="a" * 32))
            req.headers["authorization"] = "Bearer " + data["token"]
            await main.observer_roster(req)
            self.assertEqual(
                rpc.await_args.args[2]["device"], main.digest_credential(data["token"])
            )
            with self.assertRaises(ValueError):
                main.Observation(state="hamburg", seconds=3600)
