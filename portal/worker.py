import asyncio


from aiogram.types import (
    MenuButtonWebApp,
    WebAppInfo,
    LinkPreviewOptions,
)
from main import alert, bot, env, rpc


async def tick():
    data = await rpc(0, "tick")
    for j in data.get("jobs") or []:
        try:
            await bot.send_message(
                j["uid"],
                j["msg"][:4000],
                link_preview_options=LinkPreviewOptions(is_disabled=True),
            )
            await rpc(0, "sent", {"id": j["id"]})
        except Exception:
            await alert("Не удалось доставить уведомление")


def check_webhook(url):
    if not url or url == env["APP_URL"] + "/hook":
        return
    previous = "https://chernihiv-employee-portal.onrender.com/hook"
    if (
        env.get("MIGRATE_FROM_RENDER") == "1"
        and url == previous
        and env["APP_URL"].startswith("https://")
    ):
        return
    raise RuntimeError("Another webhook is registered")


async def configure_bot():
    if not env["APP_URL"].startswith("https://") or not env.get("WEBHOOK_SECRET"):
        raise RuntimeError("Missing webhook configuration")
    hook = await bot.get_webhook_info()
    check_webhook(hook.url)
    await bot.set_webhook(
        env["APP_URL"] + "/hook",
        secret_token=env["WEBHOOK_SECRET"],
        allowed_updates=["message"],
    )
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="Кабинет", web_app=WebAppInfo(url=env["APP_URL"])
        )
    )


async def jobs():
    while True:
        try:
            await tick()
        except Exception as e:
            await alert("Ошибка worker " + type(e).__name__)
        await asyncio.sleep(20)


async def run():
    from cloud_observer import observe
    from friend_links import watch_links

    async with asyncio.TaskGroup() as tasks:
        tasks.create_task(jobs())
        tasks.create_task(observe(rpc))
        tasks.create_task(watch_links(rpc))


async def standalone():
    await configure_bot()
    await run()


if __name__ == "__main__":
    asyncio.run(standalone())
