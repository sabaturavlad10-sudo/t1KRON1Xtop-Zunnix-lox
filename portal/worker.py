import asyncio
import time
import logging

from aiogram.types import (
    MenuButtonWebApp,
    WebAppInfo,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    LinkPreviewOptions,
)
from main import alert, bot, env, http, rpc, presence_health


def game_status(x):
    if x.get("userPresenceType") != 2:
        return {0: "offline", 1: "online", 3: "other"}.get(
            x.get("userPresenceType"), "unknown"
        )
    if (
        7711635737 in (x.get("rootPlaceId"), x.get("placeId"))
        or x.get("universeId") == 2992873140
    ):
        return "hamburg"
    return "other" if x.get("rootPlaceId") or x.get("universeId") else "in_game"


async def tick():
    data = await rpc(0, "tick")
    for j in data.get("jobs") or []:
        try:
            markup = None
            if j.get("prompt"):
                markup = InlineKeyboardMarkup(
                    inline_keyboard=[
                        [
                            InlineKeyboardButton(
                                text="Я на смене", callback_data=f"active:{j['prompt']}"
                            )
                        ]
                    ]
                )
            await bot.send_message(
                j["uid"],
                j["msg"][:4000],
                reply_markup=markup,
                link_preview_options=LinkPreviewOptions(is_disabled=True),
            )
            await rpc(0, "sent", {"id": j["id"]})
        except Exception:
            await alert("Не удалось доставить уведомление")
    rows = data.get("online") or []
    watch = data.get("watch") or []
    ids = list({a["roblox"] for a in rows + watch})
    statuses = {}
    for pos in range(0, len(ids), 50):
        if time.monotonic() < presence_health["retry"]:
            break
        r = None
        try:
            r = await http.post(
                "https://presence.roblox.com/v1/presence/users",
                json={"userIds": ids[pos : pos + 50]},
            )
            r.raise_for_status()
            statuses.update(
                {x["userId"]: game_status(x) for x in r.json()["userPresences"]}
            )
            presence_health.update(state="available", retry=0)
        except Exception:
            status = r.status_code if r is not None else 0
            auth = status in (401, 403)
            delay = 3600 if auth else 60
            if status == 429 and r.headers.get("retry-after", "").isdigit():
                delay = max(delay, int(r.headers["retry-after"]))
            presence_health.update(
                state="auth" if auth else "unavailable", retry=time.monotonic() + delay
            )
            logging.getLogger("uvicorn.error").warning(
                "Roblox Presence HTTP %d. Manual shifts remain active", status
            )
            break

    async def observe(a):
        await rpc(
            0,
            "observe",
            {"target": a["uid"], "note": statuses.get(a["roblox"], "unknown")},
        )

    for pos in range(0, len(watch), 5):
        results = await asyncio.gather(
            *(observe(a) for a in watch[pos : pos + 5]), return_exceptions=True
        )
        if any(isinstance(x, Exception) for x in results):
            await alert("Ошибка автоматического трекинга")
    for a in rows:
        await rpc(
            0, "presence", {"id": a["id"], "note": statuses.get(a["roblox"], "unknown")}
        )


async def configure_bot():
    if not env["APP_URL"].startswith("https://") or not env.get("WEBHOOK_SECRET"):
        raise RuntimeError("Missing webhook configuration")
    hook = await bot.get_webhook_info()
    if hook.url and hook.url != env["APP_URL"] + "/hook":
        raise RuntimeError("Another webhook is registered")
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="Кабинет", web_app=WebAppInfo(url=env["APP_URL"])
        )
    )
    await bot.set_webhook(
        env["APP_URL"] + "/hook",
        secret_token=env["WEBHOOK_SECRET"],
        allowed_updates=["message", "callback_query"],
    )


async def run():
    await configure_bot()
    while True:
        try:
            await tick()
        except Exception as e:
            await alert("Ошибка worker " + type(e).__name__)
        await asyncio.sleep(20)


if __name__ == "__main__":
    asyncio.run(run())
