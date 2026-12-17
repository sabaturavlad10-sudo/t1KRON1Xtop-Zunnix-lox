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
