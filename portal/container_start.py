"""Portable single-instance deployment. No persistent data on the host."""

import os
import re
import secrets
import signal
import subprocess
import sys
import time


def configure(env):
    url = env.get("APP_URL", "").strip().rstrip("/")
    if not url:
        host = env.get("NF_HOSTS", "").strip()
        if re.fullmatch(r"[a-z0-9.-]+\.code\.run", host):
            url = "https://" + host
    if url and not re.fullmatch(r"https://[A-Za-z0-9.-]+", url):
        raise SystemExit("Set APP_URL to the HTTPS origin only")
    env["APP_URL"] = url
    env.setdefault("SUPABASE_URL", "https://umlrvqmaflwpjsunshoz.supabase.co")
    env.setdefault("ADMIN_CHAT_ID", "6351659342")
    if not env.get("WEBHOOK_SECRET"):
        env["WEBHOOK_SECRET"] = secrets.token_urlsafe(36)
    env.setdefault("REDIS_URL", "redis://127.0.0.1:6379/0")
    return env["REDIS_URL"] == "redis://127.0.0.1:6379/0"


def run():
    processes = []

    def shutdown(*_):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    try:
        if configure(os.environ):
            cache = subprocess.Popen(
                [
                    "/usr/bin/redis-server",
                    "--bind",
                    "127.0.0.1",
                    "--port",
                    "6379",
                    "--dir",
                    "/tmp",
                    "--save",
                    "",
                    "--appendonly",
                    "no",
                    "--maxmemory",
                    "32mb",
                    "--maxmemory-policy",
                    "noeviction",
                ],
                env={"PATH": "/usr/bin:/bin"},
            )
            processes.append(cache)
            for _ in range(50):
                if cache.poll() is not None:
                    raise SystemExit("Private cache stopped")
                if (
                    subprocess.run(
                        ["/usr/bin/redis-cli", "ping"],
                        capture_output=True,
                        env={"PATH": "/usr/bin:/bin"},
                    ).stdout.strip()
                    == b"PONG"
                ):
                    break
                time.sleep(0.1)
            else:
                raise SystemExit("Private cache unavailable")
        processes.append(
            subprocess.Popen(
                [
                    sys.executable,
                    "-m",
                    "uvicorn",
                    "preview:app",
                    "--host",
                    "0.0.0.0",
                    "--port",
                    str(int(os.getenv("PORT", "8080"))),
                    "--no-access-log",
                    "--workers",
                    "1",
                ]
            )
        )
        while all(child.poll() is None for child in processes):
            time.sleep(0.5)
        raise SystemExit(1)
    finally:
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        for child in reversed(processes):
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=7)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()


if __name__ == "__main__":
    run()
