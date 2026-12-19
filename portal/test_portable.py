import os
import unittest
from unittest.mock import patch
from container_start import configure


class Portable(unittest.TestCase):
    def test_local(self):
        env = {"NF_HOSTS": "portal-123.code.run"}
        self.assertTrue(configure(env))
        self.assertEqual(env["APP_URL"], "https://portal-123.code.run")
        self.assertGreater(len(env["WEBHOOK_SECRET"]), 32)
        self.assertNotIn("BOT_TOKEN", env)
        self.assertNotIn("SUPABASE_SERVICE_ROLE_KEY", env)

    def test_external(self):
        env = {
            "APP_URL": "https://demo.example/",
            "REDIS_URL": "rediss://cache.example",
            "WEBHOOK_SECRET": "configured",
        }
        self.assertFalse(configure(env))
        self.assertEqual(env["WEBHOOK_SECRET"], "configured")
        self.assertEqual(env["APP_URL"], "https://demo.example")
        with self.assertRaises(SystemExit):
            configure({"APP_URL": "https://demo.example/hook"})

    def test_migration(self):
        with patch.dict(
            os.environ,
            APP_URL="https://demo.example",
            MIGRATE_FROM_RENDER="0",
            BOT_TOKEN="1:test",
            REDIS_URL="redis://localhost",
        ):
            from worker import check_webhook

            old = "https://chernihiv-employee-portal.onrender.com/hook"
            with self.assertRaises(RuntimeError):
                check_webhook(old)
            os.environ["MIGRATE_FROM_RENDER"] = "1"
            check_webhook(old)
            with self.assertRaises(RuntimeError):
                check_webhook("https://another.example/hook")
