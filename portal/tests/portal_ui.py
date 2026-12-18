"""Offline regression suite. Build web/dist, install Playwright + Chromium and run from portal/."""

import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path("web/dist").resolve()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    p = b.new_page(has_touch=True, is_mobile=True)
    p.set_default_timeout(3700)
    me = dict(
        id=12345,
        nick="Officer",
        member=True,
        role="owner",
        available=1750000,
        balance=1750000,
        faction=2,
        roblox=555,
    )
    d = dict(
        me=me,
        notices=[dict(id=4, msg="Test notice", posted="2026-12-17T10:00Z")],
        appeals=[
            dict(
                id=1,
                nick="Officer",
                created="2026-12-17T10:00Z",
                note="Выговор",
                body="Разберите обращение",
            )
        ],
        discipline=[
            dict(id=1, eligible=True, created="2026-12-17T10:00Z", note="Выговор")
        ],
        flows=dict(wages=200, awards=100, manual=0, fines=0, pending=100, previous=100),
        career=dict(
            level=1,
            titles=["Кадет", "Инспектор"],
            seconds=7200,
            reports=1,
            position="Кадет",
        ),
        now="2026-12-17T10:00Z",
        end="2026-12-22T21:40Z",
        factions=[
            dict(
                id=i + 1,
                name=f,
                rate=150000,
                total=14,
                online=3,
                leaders=[dict(nick="Leader", roblox=456)],
            )
            for i, f in enumerate(
                ["СБУ", "НПУ", "ДБР", "ДСНС", "СУД", "АДВОКАТ", "ПРОКУРАТУРА"]
            )
        ],
        staff=[me, dict(id=11, nick="Test", role="player", faction=2)],
        credential=dict(token="test", position="Начальник", issued="2026-12-15"),
        budget=dict(total=7000, cash=12000, free=4000, paid=999999),
        stats=dict(online=1, people=3, earned=45000),
        chart=[dict(day=i, total=1000 * i) for i in range(1, 9)],
    )
    board = [
        dict(
            nick="Player" + str(i),
            faction="НПУ",
            badges=["🦉 Ночная сова"],
            seconds=(12 - i) * 3600 + 121,
            amount=4150000,
            position="Капитан",
            hours_rank=i,
            money_rank=11 - i,
            lifetime=49999,
        )
        for i in range(1, 11)
    ]
    d.update(
        ranking=dict(
            mine=dict(board[0], nick="Officer", hours_rank=12),
            hours=board,
            money=board[::-1],
        ),
        roster=[dict(id=11, nick="Test", faction=1, trend=[1, 2, 3, 4, 0, 0, 0, 0])],
        pending=[
            dict(
                id=1,
                nick="Player",
                kind="join",
                faction=1,
                created=d["now"],
                age=17,
                experience="Работа",
                reason="Работа",
                contact="https://t.me/username",
            )
        ],
        shifts=[
            dict(
                id=1,
                name="НПУ",
                started="2026-12-17T09:58Z",
                status="approved",
                ended=d["now"],
                rate=150000,
                seconds=120,
                earned=5000,
                automatic=True,
            )
        ],
        history=[dict(id=1, amount=50000, reason="Премия за патруль", ts=d["now"])],
        requests=[dict(id=1, amount=1500000, status="paid", ts="2026-12-16T12:00Z")],
    )
    for f in d["factions"]:
        f.update(ranks=["Кадет", "Сержант", "Командир"])
    d.update(
        monitor=dict(status="setup", health="setup"),
        forecast=5000,
        friendHealth="ok",
        links=[
            dict(id=11, rid=5050, nick="Snow50", stage="review", relation="incoming")
        ],
        queue=[dict(id=47, uid=11, nick="Test", status="pending", amount=1500000)],
        inbox=[
            dict(
                id=33,
                uid=11,
                nick="Test",
                description="Отчёт",
                minutes=40,
                status="pending",
            )
        ],
    )
    calls = []
    errors = []
    expired = False

    def handle(route):
        url = route.request.url
        if url.startswith("https://telegram.org/"):
            return route.fulfill(
                body="window.Telegram={WebApp:{ready(){},initData:'test'}}",
                content_type="text/javascript",
            )
        if not url.startswith("https://portal.test/"):
            return route.abort()
        name = url.split("portal.test/")[1]
        if name == "live/rank":
            return route.fulfill(
                body=json.dumps(d["ranking"]) + "\n",
                content_type="application/x-ndjson",
            )
        if name == "api/tracker_check":
            return route.fulfill(json={"friendship": "friends", "presence": "setup"})
        if name == "api/security":
            return route.fulfill(
                json=dict(
                    revision=1, paused=False, snapshots=2, waiting=1, stuck=1, oldJobs=0
                )
            )
        if name == "api/state":
            return route.fulfill(json=d)
        if name == "api/search_people":
            return route.fulfill(
                json={
                    "people": [
                        dict(
                            nick="Snow50",
                            roblox=5050,
                            position="Кадет",
                            status="staff",
                            faction="ДСНС",
                        )
                    ]
                }
            )
        if name.startswith("api/"):
            if name == "api/seen":
                d["notices"][0]["seen_at"] = d["now"]
            calls.append((name, route.request.post_data_json))
            return route.fulfill(json={}, status=401 if expired else 200)
        path = (root / (name or "index.html")).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            return route.abort()
        route.fulfill(path=path)

    p.route("**/*", handle)
    p.on("pageerror", lambda e: errors.append(str(e)))

    def check(label):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            w,
            label,
        )
        assert not errors, errors

    def click(label):
        p.get_by_text(label, exact=True).first.click()

    def panel(label):
        if w <= 810:
            p.locator(".mobileMenu").click()
        p.locator(
            ("dialog " if w <= 810 else ".management ") + ".adminList button"
        ).filter(has_text=label).click()
        check(label)

    for w in [390, 1280, 320, 768]:
        d["notices"][0].pop("seen_at", None)
        p.set_viewport_size(dict(width=w, height=850))
        p.goto("https://portal.test/")
        nav = p.locator("nav button")
        nav.first.wait_for()
        for i in range(6):
            nav.nth(i).click()
            p.wait_for_timeout(240)
            check(i)
            assert p.evaluate("""[...document.querySelectorAll('button')].every(b=>{
                const s=getComputedStyle(b);
                return s.backdropFilter==='none' && (s.backgroundImage!=='none' || !s.backgroundColor.startsWith('rgba('))
            })"""), (w, i, "unexpected transparent control")
            if os.getenv("UI_SHOTS"):
                p.screenshot(path=f"/tmp/tab{w}-{i}.png")
            if i == 0:
                p.locator(".pass").click()
                p.locator("dialog").wait_for()
                check("QR")
                click("Показать доступный баланс")
                p.get_by_label("Закрыть").click()
                if p.get_by_label("Показать сумму").count():
                    p.get_by_label("Показать сумму").click()
                click("Вывести в игру")
                click("Отмена")
                p.get_by_label("Уведомления").click()
                click("Прочитать все")
                p.get_by_text("Прочитать все", exact=True).wait_for(state="hidden")
                assert calls[-1][0] == "api/seen"
                p.keyboard.press("Escape")
                p.get_by_label("Оформление").click()
                click("Падающий снег")
                p.keyboard.press("Escape")
                if os.getenv("UI_SHOTS"):
                    p.screenshot(path=f"/tmp/profile{w}.png")
            if i == 1:
                click("Как учитывается время")
                p.get_by_text("Ожидаем подключения Roblox").first.wait_for()
            if i == 2:
                p.locator(".directorySearch select").select_option("vacant")
                assert not p.locator(".dept").count()
                p.get_by_text("Ничего не найдено", exact=False).click()
                assert p.locator(".dept").count() == 7
                click("Поиск")
                p.get_by_placeholder("Ник в Roblox").fill("snow50")
                p.get_by_text("Точное совпадение").wait_for()
                check("search")
                click("Заявки")
                click("Запросить отпуск")
                click("Отчёты")
                p.locator("[name=minutes]").fill("35")
                p.locator("textarea").fill("Отчёт за дежурство")
                p.locator("[name=proof]").fill("https://example.org/report")
                click("Отправить")
                p.get_by_text("Готово", exact=True).wait_for()
                assert calls[-1][0] == "api/report"
            if i == 3:
                click("По деньгам")
                p.locator(".score button").first.click()
                p.get_by_text("Скопировать ник").wait_for()
                p.get_by_label("Закрыть").click()
                a = p.locator(".personal").bounding_box()
                if w < 811:
                    assert a["y"] + a["height"] < p.locator("nav").bounding_box()["y"]
            if i == 4:
                for label in ["Счёт", "Смены", "Заявки", "Все", "Вывод"]:
                    p.locator(".timeline .seg").get_by_text(label, exact=True).click()
                assert p.locator(".event").count() == 1
            if i == 5:
                for label in [
                    "Сотрудники",
                    "Фракции",
                    "Состав",
                    "Рассылки",
                    "Аудит",
                    "Автоучёт",
                    "Безопасность",
                    "Апелляции",
                    "Проверки",
                    "Финансы",
                    "Заявки",
                    "Обзор",
                ]:
                    panel(label)
                    if label == "Апелляции":
                        click("Рассмотреть")
                        p.locator("textarea[name=reason]").fill("Проверили обращение")
                        click("Оставить в силе")
                        click("Отмена")
                    if label == "Безопасность":
                        assert p.get_by_text(
                            "Начать техработы", exact=True
                        ).is_disabled()
                        p.get_by_text("Центр безопасности").wait_for()
                        assert p.get_by_text(
                            "Приостановить операции", exact=True
                        ).is_disabled()
                        p.get_by_placeholder("Не менее 5 символов").fill(
                            "Тестовая пауза"
                        )
                        click("Приостановить операции")
                        click("Отмена")
                        check("security")
                    if label == "Автоучёт":
                        click("Как проверить доступ к данным сервера")
                        check("source instructions")
                        click("Проверить подключение")
                        p.get_by_text(
                            "Игра · нет авторизации Presence", exact=True
                        ).wait_for()
                        click("Проверить и привязать")
                        click("Отмена")
                    if label in ["Проверки", "Финансы"]:
                        click("Одобрить")
                        click("Отмена")
                    if label == "Заявки":
                        p.locator("[value=rejected]").first.click()
                        assert not p.locator("dialog").count()
                        p.locator("input[name=note]").first.fill("Проверьте опыт")
                        p.locator("[value=rejected]").first.click()
                        click("Отмена")
        print(w, "ok", flush=True)
    d["monitor"].update(mode="roster", health="error", status="error")
    p.reload()
    nav.nth(5).click()
    panel("Автоучёт")
    p.get_by_text("Список игроков сервера", exact=True).wait_for()
    assert not p.get_by_text("Проверить подключение", exact=True).count()
    d["monitor"].update(mode="cloud", health="setup", status="setup")
    d.update(ownerReview=True, friendHealth="setup")
    w = 320
    p.set_viewport_size(dict(width=w, height=760))
    p.reload()
    nav.nth(5).click()
    panel("Автоучёт")
    check("owner first")
    p.get_by_placeholder("ID игрока").fill("1111")
    assert p.get_by_text("Вижу входящий запрос", exact=True).is_disabled()
    p.get_by_placeholder("ID игрока").fill("5050")
    click("Вижу входящий запрос")
    d["links"][0]["ownerSeen"] = d["now"]
    click("Подтвердить")
    p.get_by_text("Подтвердить дружбу и привязать", exact=True).wait_for()
    assert calls[-1][0] == "api/owner_received"
    assert not p.get_by_placeholder("ID игрока").input_value()
    p.get_by_placeholder("ID игрока").fill("5050")
    click("Подтвердить дружбу и привязать")
    click("Подтвердить")
    p.wait_for_function(
        "document.querySelector('main').getAttribute('aria-busy')==='false'"
    )
    assert calls[-1][0] == "api/owner_connect"
    check("owner second")
    saved = d["shifts"]
    d["monitor"].update(mode="cloud", status="hamburg", health="ok", checked=d["now"])
    d["shifts"] = [
        dict(
            saved[0],
            status="active",
            checked=d["now"],
            ended=None,
            started="2026-12-16T22:29Z",
        )
    ]
    p.reload()
    nav.nth(1).click()
    p.get_by_text("В 12 ч смена закроется", exact=False).wait_for()
    check("automatic shift warning")
    d["monitor"].update(status="setup", health="setup")
    d["shifts"] = saved
    me.update(role="admin")
    p.reload()
    nav.nth(5).click()
    panel("Автоучёт")
    assert not p.locator(".ownerStep").count()
    me.update(faction=None, role="player", member=False)
    d.update(applications=[])
    p.reload()
    p.get_by_text("Доступ сотрудника").wait_for()
    assert not p.get_by_text("Вывести в игру").count()
    click("Выбрать фракцию")
    click("Отчёты")
    assert not p.locator("[name=minutes]").count()
    click("Выбрать фракцию")
    click("Подать заявку")
    p.locator("[name=age]").fill("18")
    p.locator("[name=contact]").fill("@username")
    p.locator("[name=experience]").fill("2 года")
    p.locator("[name=note]").first.fill("Хочу работать в команде")
    click("Отправить анкету")
    p.get_by_text("Готово", exact=True).wait_for()
    assert calls[-1][0] == "api/apply"
    d.update(applications=[dict(kind="join", status="pending", faction=2, id=5)])
    p.reload()
    click("Открыть заявку")
    p.get_by_text("Отозвать заявку").wait_for()
    d["applications"][0].update(status="rejected", reply="Дополните анкету")
    p.reload()
    p.get_by_text("Причина отказа · Дополните анкету").wait_for()
    me.update(member=True, faction=2)
    d["applications"][0].update(status="approved")
    p.reload()
    nav.first.click()
    expired = True
    click("Вывести в игру")
    click("Подтвердить")
    p.get_by_text("Сеанс завершён", exact=True).wait_for()
    assert calls[-1][0] == "api/withdraw" and calls[-1][1]["amount"] == 1500000
    assert not p.locator("nav").count()
    d.clear()
    d.update(
        verify=True,
        friendHealth="setup",
        link=dict(
            stage="waiting", id=11, rid=5050, nick="Snow50", created="2026-12-18T07:00Z"
        ),
    )
    p.reload()
    p.get_by_text("Ожидает заявку в друзья").wait_for()
    d["link"]["stage"] = "review"
    p.reload()
    p.get_by_text("На проверке у админа").wait_for()
    check("review")
    print("roles, forms, session expiry, binding OK")
