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

    async def test_observer_http(self):
        from io import BytesIO
        from zipfile import ZipFile
        from main import app
        import httpx
        import uuid

        ext = {"origin": "chrome-extension://" + "a" * 32}
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test.local"
        ) as c:
            r = await c.get("/observer.zip")
            self.assertEqual(r.status_code, 200)
            self.assertEqual(len(ZipFile(BytesIO(r.content)).namelist()), 6)
            with (
                patch("main.limit", AsyncMock()),
                patch("main.rpc", AsyncMock(return_value={"ok": True})) as rpc,
            ):
                self.assertEqual(
                    (
                        await c.post("/observer/roster", json={}, headers=ext)
                    ).status_code,
                    401,
                )
                self.assertEqual(
                    (
                        await c.post(
                            "/observer/roster",
                            json={},
                            headers={"origin": "https://example.com"},
                        )
                    ).status_code,
                    403,
                )
                r = await c.post(
                    "/observer/enroll", json={"code": "a" * 32}, headers=ext
                )
                self.assertEqual(r.status_code, 200)
                ext["Authorization"] = "Bearer " + r.json()["token"]
                r = await c.post("/observer/roster", json={}, headers=ext)
                self.assertEqual(r.status_code, 200)
                sample = dict(
                    nonce=str(uuid.uuid4()),
                    signals={"1234": {"state": "hamburg"}},
                    health="ok",
                )
                self.assertEqual(
                    (
                        await c.post("/observer/sample", json=sample, headers=ext)
                    ).status_code,
                    200,
                )
                sample["seconds"] = 100
                self.assertEqual(
                    (
                        await c.post("/observer/sample", json=sample, headers=ext)
                    ).status_code,
                    422,
                )
