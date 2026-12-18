import os
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch, AsyncMock

os.environ.update(REDIS_URL="redis://localhost", BOT_TOKEN="1:localtest")
from main import private_key, authenticate, HTTPException
from worker import configure_bot


class Security(IsolatedAsyncioTestCase):
    def test_keys(self):
        value = "private-session-value"
        self.assertNotIn(value, private_key("session", value))
        with patch.dict(os.environ, BOT_TOKEN="1:before"):
            old = private_key("session", value)
        self.assertNotEqual(old, private_key("session", value))

    def test_duplicate(self):
        self.assertRaises(HTTPException, authenticate, "hash=a&hash=b", "test")

    async def test_menu(self):
        with (
            patch.dict(
                os.environ, APP_URL="https://example.org", WEBHOOK_SECRET="test"
            ),
            patch("worker.bot", new_callable=AsyncMock) as bot,
        ):
            bot.get_webhook_info.return_value = SimpleNamespace(
                url="https://example.net/hook"
            )
            with self.assertRaises(RuntimeError):
                await configure_bot()
            bot.set_webhook.assert_not_called()
            bot.get_webhook_info.return_value = SimpleNamespace(url="")
            await configure_bot()
            self.assertEqual(
                bot.set_chat_menu_button.call_args.kwargs["menu_button"].web_app.url,
                "https://example.org",
            )
            bot.set_webhook.assert_awaited_once()

    async def test_no_external_observer(self):
        from main import app

        self.assertFalse(
            any(getattr(r, "path", "").startswith("/observer") for r in app.routes)
        )

    async def test_decline_requires_reason(self):
        import uuid
        from main import api, Input

        data = Input(key=uuid.uuid4(), decision="rejected", id=4, note="   ")
        with (
            patch("main.identity", new_callable=AsyncMock, return_value=7),
            patch("main.rpc", new_callable=AsyncMock) as rpc,
        ):
            with self.assertRaises(HTTPException) as error:
                await api("decide", None, data)
            self.assertEqual(error.exception.status_code, 422)
            rpc.assert_not_called()

    def test_allowed_fields_and_amounts(self):
        from main import Input, validate_operation
        from uuid import uuid4

        for op, values in [
            ("withdraw", {"amount": 1499999}),
            ("cash", {"amount": 0, "note": "top up"}),
            ("bonus", {"amount": 1200}),
            ("withdraw", {"amount": 1500000, "target": 2}),
            (
                "report",
                {"minutes": 5, "note": "short", "proof": "https://example.org/image"},
            ),
            ("link_decide", {"decision": "approved", "id": 9, "target": 7}),
            ("review", {"decision": "approved", "amount": -1}),
            ("process", {"decision": "rejected", "note": " "}),
            ("cloud_sample", {}),
            ("link_poll", {}),
            ("link_check", {}),
            ("tick", {}),
            ("state", {"role": "admin"}),
        ]:
            with self.subTest(op=op), self.assertRaises(HTTPException):
                validate_operation(op, Input(key=uuid4(), **values))
        validate_operation("withdraw", Input(key=uuid4(), amount=1500000))

    async def test_api_boundary(self):
        from main import app
        import httpx, uuid

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://example.org"
        ) as client:
            with (
                patch.dict(os.environ, APP_URL="https://example.org"),
                patch("main.redis", new_callable=AsyncMock) as redis,
                patch("main.rpc", new_callable=AsyncMock) as rpc,
            ):
                redis.get.return_value = None
                payload = {"key": str(uuid.uuid4())}
                url = "/api/state"
                self.assertEqual(
                    (await client.post(url, json=payload)).status_code, 403
                )
                client.headers["origin"] = "https://example.org"
                self.assertEqual(
                    (await client.post(url, content=b"{}")).status_code, 415
                )
                self.assertEqual(
                    (await client.post(url, json=payload)).status_code, 401
                )
                invalid = await client.post(
                    url, json={**payload, "invalid": "sensitive-placeholder"}
                )
                self.assertEqual(invalid.status_code, 422)
                self.assertNotIn("sensitive-placeholder", invalid.text)
                self.assertEqual(invalid.headers["cache-control"], "no-store")
                self.assertEqual(
                    (
                        await client.post(url, json={**payload, "note": "a" * 70000})
                    ).status_code,
                    413,
                )
                rpc.assert_not_called()

    async def test_stale_friendship_denied(self):
        from main import api, Input
        from uuid import uuid4

        with (
            patch("main.identity", AsyncMock(return_value=4)),
            patch("main.limit", AsyncMock()),
            patch("main.rpc", AsyncMock(return_value={"rid": 15})) as rpc,
            patch("friend_links.relations", AsyncMock(return_value={15: "other"})),
        ):
            with self.assertRaises(HTTPException):
                await api(
                    "link_decide", None, Input(key=uuid4(), id=12, decision="approved")
                )
            rpc.assert_awaited_once_with(4, "link_check", {"id": 12})

    async def test_upload_requires_membership_before_reading_body(self):
        from main import upload

        req = AsyncMock()
        with (
            patch("main.identity", AsyncMock(return_value=301)),
            patch("main.limit", AsyncMock()),
            patch(
                "main.rpc",
                AsyncMock(return_value={"me": {"roblox": 3010, "member": False}}),
            ),
        ):
            with self.assertRaises(HTTPException) as result:
                await upload(req)
            self.assertEqual(result.exception.status_code, 403)
            req.body.assert_not_awaited()

    async def test_unconfirmed_proof(self):
        from main import api, Input
        from uuid import uuid4

        with (
            patch("main.identity", AsyncMock(return_value=5)),
            patch("main.redis", new_callable=AsyncMock) as redis,
            patch("main.rpc", new_callable=AsyncMock) as rpc,
        ):
            redis.exists.return_value = False
            for uid in (5, 8):
                with self.assertRaises(HTTPException):
                    await api(
                        "report",
                        None,
                        Input(
                            key=uuid4(),
                            minutes=5,
                            note="Report from the event",
                            proof=f"https://evidence.invalid/{uid}/"
                            + "a" * 36
                            + ".jpg",
                        ),
                    )
            rpc.assert_not_called()

    async def test_only_owner_can_probe_own_id(self):
        from main import api, Input
        from uuid import uuid4

        with (
            patch("main.identity", AsyncMock(return_value=4)),
            patch("main.limit", AsyncMock()),
            patch(
                "main.rpc",
                AsyncMock(return_value={"me": {"role": "admin", "roblox": 43}}),
            ) as rpc,
            patch(
                "friend_links.diagnose", AsyncMock(return_value={"presence": "setup"})
            ) as diagnose,
        ):
            with self.assertRaises(HTTPException):
                await api("tracker_check", None, Input(key=uuid4()))
            diagnose.assert_not_called()
            rpc.return_value = {"me": {"role": "owner", "roblox": 12}}
            with self.assertRaises(HTTPException):
                await api("tracker_check", None, Input(key=uuid4(), target=3))
            self.assertEqual(
                await api("tracker_check", None, Input(key=uuid4())),
                {"presence": "setup"},
            )
            diagnose.assert_awaited_once_with(12)
            self.assertTrue(all(c.args[1] == "state" for c in rpc.await_args_list))

    async def test_short_burst(self):
        from main import identity

        req = SimpleNamespace(headers={}, cookies={"__Host-session": "x" * 43})
        with (
            patch("main.redis", new_callable=AsyncMock) as cache,
            patch("main.alert", AsyncMock()) as alert,
        ):
            cache.get.return_value = "4"
            cache.eval.return_value = 11
            with self.assertRaises(HTTPException) as result:
                await identity(req)
            self.assertEqual(result.exception.status_code, 429)
            self.assertEqual(result.exception.headers["Retry-After"], "4")
            alert.assert_awaited_once()
            req.cookies.clear()
            with self.assertRaises(HTTPException):
                await identity(req)
            cache.get.assert_awaited_once()

    async def test_review_fields(self):
        from main import api, Input
        from uuid import uuid4

        with (
            patch("main.identity", AsyncMock(return_value=4)),
            patch("main.rpc", AsyncMock()) as rpc,
        ):
            for op, data in [
                ("appeal", dict(id=4, note="test")),
                ("appeal", dict(id=4, note="test appeal", target=9)),
                ("rule_appeal", dict(id=4, note="test appeal", decision="paid")),
                ("maintenance", dict(id=1, note="empty")),
                ("seen", {}),
            ]:
                with self.assertRaises(HTTPException):
                    await api(op, None, Input(key=uuid4(), **data))
            rpc.assert_not_called()
