import {
  Factions,
  Forms,
  Review,
  Tracking,
  ShiftList,
  Ranking,
  Club,
  Department,
} from "./RP";
import { createElement } from "react";
import { Snowflake } from "lucide-react";
import { Brand, Scenery, Crest, navIcons } from "./Winter";
import { Staff, Mailing, Credential, CardCheck, Slips, Stats } from "./Tools";
import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
const tg = (window as any).Telegram?.WebApp;
tg?.ready();
const money = (n = 0) =>
  ((n || 0) / 100).toLocaleString("ru-RU", {
    style: "currency",
    currency: "EUR",
  });
const status = {
  pending: "На проверке",
  approved: "Одобрено",
  rejected: "Отклонено",
  paid: "Выплачено",
  evidence: "Нужно доказательство",
  active: "На смене",
};
const clock = (ms) => new Date(Math.max(ms, 0)).toISOString().slice(11, 19);
const dt = (s) => new Date(s).toLocaleString("ru-RU");
const snow = Array.from({ length: 44 }, (_, i) => (
  <i
    key={i}
    style={{
      left: ((i * 37) % 100) + "%",
      animationDuration: 10 + (i % 13) + "s",
      animationDelay: -i + "s",
    }}
  />
));
async function post(op, p: any = {}) {
  const login = op === "login";
  const r = await fetch(login ? "/login" : "/api/" + op, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Telegram": tg?.initData || "",
      "X-Pin": p.pin || "",
    },
    body: JSON.stringify({ key: crypto.randomUUID(), ...p }),
  });
  if (r.status === 401 && !tg?.initData && !login) return post("login");
  const data = await r.json();
  if (!r.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Проверьте заполнение полей",
    );
  return data;
}
function App() {
  const [winter, W] = useState(localStorage.getItem("theme") !== "plain"),
    [snowing, Snow] = useState(true),
    [panel, P] = useState("");
  const [d, set] = useState<any>({}),
    [tab, T] = useState(0),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [time, tick] = useState(Date.now()),
    [code, C] = useState("");
  useEffect(() => {
    document.body.classList.toggle("plain", !winter);
    localStorage.setItem("theme", winter ? "winter" : "plain");
  }, [winter]);
  async function load() {
    let x = await post("state");
    set({ ...x, offset: Date.parse(x.now) - Date.now() });
  }
  useEffect(() => {
    load().catch((e) => M(e.message));
    const a = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(a);
  }, []);
  useEffect(() => {
    if (!d.me) return;
    const a = setInterval(
      () => {
        if (!document.hidden && !busy) load().catch((e) => M(e.message));
      },
      tab === 1 || tab === 2 ? 6000 : 30000,
    );
    const refresh = () => {
      if (!document.hidden && !busy) load().catch((e) => M(e.message));
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(a);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [!!d.me, busy, tab]);
  async function send(op, p: any = {}, form = null) {
    if (busy) return;
    B(true);
    M("");
    try {
      if (p.file?.size) {
        if (p.file.size > 8388608)
          throw Error("Максимальный размер файла 8 МБ");
        const r = await fetch("/upload", {
          method: "POST",
          headers: { "X-Telegram": tg?.initData || "" },
          body: p.file,
        });
        if (!r.ok) throw Error("Не удалось загрузить изображение");
        p.proof = (await r.json()).proof;
      }
      delete p.file;
      if (["stop", "report"].includes(op) && !p.proof)
        throw Error("Добавьте скриншот или ссылку");
      const x = await post(op, p);
      if (op === "challenge") C(x.code);
      else {
        await load();
        form?.reset();
        M(
          op === "broadcast"
            ? "Поставлено в очередь · " + x.recipients
            : "Готово",
        );
        return true;
      }
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  const form = (op, label, fields, extra = {}) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p: any = Object.fromEntries(new FormData(e.currentTarget));
        if (p.amount) p.amount = Math.round(Number(p.amount) * 100);
        else delete p.amount;
        if (
          ["cash", "bonus"].includes(op) &&
          !confirm(
            (p.target ? "ID " + p.target : "Казна") +
              " · " +
              money(p.amount) +
              " · " +
              p.note +
              "?",
          )
        )
          return;
        send(op, { ...extra, ...p }, e.currentTarget);
      }}
    >
      {fields}
      <button disabled={busy}>{label}</button>
    </form>
  );
  const input = (name, placeholder, type = "text", value: any = undefined) => (
    <input
      required
      name={name}
      type={type}
      step={name === "amount" ? ".01" : "1"}
      placeholder={placeholder}
      aria-label={placeholder}
      defaultValue={value}
    />
  );
  const proof = (
      <>
        <label>
          Скриншот до 8 МБ
          <input
            type="file"
            name="file"
            accept="image/png,image/jpeg,image/webp"
          />
        </label>
        <input name="proof" type="url" placeholder="или ссылка https://…" />
      </>
    ),
    note = input("note", "Комментарий"),
    amount = input("amount", "Сумма в €", "number"),
    target = input("target", "Telegram ID", "number");
  const me = d.me || {},
    f = d.factions || [],
    sh = d.shifts || [],
    active = sh.find((x) => x.status === "active"),
    now = time + d.offset,
    left = Math.max(Date.parse(d.end) - now, 0),
    budget = d.budget,
    admin = ["admin", "owner"].includes(me.role);
  const panels = [
    ...(budget ? ["Обзор", "Финансы"] : []),
    ...(me.role !== "accountant" ? ["Проверки"] : []),
    ...(["owner", "leader"].includes(me.role) ? ["Заявки", "Состав"] : []),
    ...(admin ? ["Сотрудники", "Фракции", "Аудит"] : []),
    ...(me.role === "owner" ? ["Рассылки"] : []),
  ];
  const view = panels.includes(panel) ? panel : panels[0];
  const queue = (name, rows = [], op) => (
    <section>
      <h2>
        {name} · {rows?.length || 0}
      </h2>
      {rows?.map((x) => (
        <article key={x.id}>
          <b>
            {x.nick} · №{x.id}
          </b>
          <p>
            {x.repeated && "Проверьте повторное доказательство · "}
            {x.description || ""} {x.minutes && x.minutes + " мин"}{" "}
            {x.amount && money(x.amount)}{" "}
            {x.started &&
              dt(x.started) +
                " — " +
                dt(x.ended) +
                " · офлайн " +
                x.offline +
                " · Пропуски проверки: " +
                (x.missed || 0)}
          </p>
          {x.proof?.startsWith("https://evidence.invalid/") ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  let r = await post("evidence", { proof: x.proof });
                  if (tg?.initData) tg.openLink(r.url);
                  else location.assign(r.url);
                } catch (e) {
                  M(e.message);
                }
              }}
            >
              Смотреть скриншот ↗
            </button>
          ) : (
            x.proof && (
              <a href={x.proof} target="_blank" rel="noreferrer">
                Доказательство ↗
              </a>
            )
          )}
          {x.status === "approved" ? (
            <button
              disabled={busy || me.id !== x.operator}
              onClick={() =>
                confirm("Деньги уже выданы в игре?") &&
                send(op, { id: x.id, decision: "paid" })
              }
            >
              Подтвердить выдачу
            </button>
          ) : (
            form(
              op,
              "Одобрить",
              op === "review" && admin ? (
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step=".01"
                  placeholder="Премия, €"
                />
              ) : null,
              { id: x.id, decision: "approved" },
            )
          )}
          {form(op, "Отклонить", note, { id: x.id, decision: "rejected" })}
        </article>
      ))}
    </section>
  );
  const history = (rows) =>
    rows?.map((x) => (
      <article key={x.id}>
        <b>{x.reason || x.description || "№" + x.id}</b>{" "}
        {x.amount && money(x.amount)}{" "}
        <small>
          {status[x.status]} {dt(x.ts || x.started)}
        </small>
        {x.note}
      </article>
    ));
  return (
    <>
      {winter && <div className="lights" aria-hidden="true" />}
      {winter && snowing && snow}
      <main>
        <header>
          <Brand />
          <div className="line">
            <button className="compact soft" onClick={() => W(!winter)}>
              {winter ? "Зима ❄" : "Обычная"}
            </button>
            <button
              className="switch soft"
              disabled={!winter}
              aria-label="Снег"
              aria-pressed={snowing}
              onClick={() => Snow(!snowing)}
            >
              <Snowflake size={20} opacity={snowing ? 1 : 0.4} />
            </button>
          </div>
          {d.me && (
            <small>
              До расчёта · {Math.floor(left / 86400000)} д {clock(left)}
            </small>
          )}
        </header>
        {d.prompt && Date.parse(d.prompt.until) > now && (
          <section className="row">
            Проверка активности · {clock(Date.parse(d.prompt.until) - now)}
            <button
              disabled={busy}
              onClick={() => send("confirm_activity", { id: d.prompt.id })}
            >
              Я на смене
            </button>
          </section>
        )}
        {msg && <aside onClick={() => M("")}>{msg}　×</aside>}
        {!d.me ? (
          <section className="welcome">
            <Scenery />
            <small>EMERGENCY HAMBURG　/　КАДРЫ</small>
            <h1>Кабинет сотрудника</h1>
            {d.bot ? (
              <>
                <p>
                  Откройте бота, нажмите «Старт» и введите полученный код здесь.
                </p>
                <a
                  href={"https://t.me/" + d.bot + "?start=login_" + d.code}
                  target="_blank"
                  rel="noreferrer"
                >
                  Войти через Telegram ↗
                </a>
                {form("login", "Продолжить", input("pin", "Код из Telegram"))}
              </>
            ) : d.verify ? (
              <>
                <p>
                  Подтвердите аккаунт через название сохранённого образа Roblox.
                  Код действует 15 минут.
                </p>
                {form(
                  "challenge",
                  code ? "Заменить код" : "Получить код",
                  input("note", "Roblox Username"),
                )}
                {code && (
                  <>
                    <small>Название нового образа</small>
                    <h2 style={{ userSelect: "all" }}>{code}</h2>
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(code);
                          M("Код скопирован");
                        } catch {
                          M("Выделите и скопируйте код вручную");
                        }
                      }}
                    >
                      Скопировать код
                    </button>
                  </>
                )}
                <ol>
                  <li>
                    Откройте{" "}
                    <a
                      href="https://www.roblox.com/my/avatar"
                      target="_blank"
                      rel="noreferrer"
                    >
                      редактор аватара Roblox ↗
                    </a>
                    .
                  </li>
                  <li>
                    В Characters → Creations сохраните текущий образ под именем
                    из кода. Покупки не нужны.
                  </li>
                  <li>
                    Вернитесь сюда и нажмите «Проверить». После привязки можно
                    удалить образ.
                  </li>
                </ol>
                <small>
                  Если уже получили код, используйте его до истечения срока.
                  Новый код отменяет предыдущий. Одного About может не хватить.
                </small>
                <button disabled={busy} onClick={() => send("verify")}>
                  Проверить
                </button>
              </>
            ) : (
              <button onClick={() => location.reload()}>Обновить</button>
            )}
          </section>
        ) : (
          <>
            <nav>
              {[
                "Профиль",
                "Смены",
                "Фракции",
                "Рейтинг",
                "История",
                ...(me.role === "player" ? [] : ["Управление"]),
              ].map((x, i) => (
                <button
                  key={x}
                  className={tab === i ? "on" : ""}
                  onClick={() => {
                    T(i);
                    window.scrollTo(0, 0);
                    M("");
                  }}
                >
                  {createElement(navIcons[i], { size: 18 })}
                  {i === 5 ? <span className="manage">Управление</span> : x}
                </button>
              ))}
            </nav>
            <div className="grid" key={tab}>
              {tab === 0 && (
                <>
                  <section className="hero">
                    <Scenery />
                    <div className="user">
                      {me.avatar && <img src={me.avatar} />}
                      <div>
                        <b>
                          {me.nick} <span>✓</span>
                        </b>
                        <small>
                          {f.find((x) => x.id === me.faction)?.name ||
                            "Ожидает назначения"}{" "}
                          · ID {me.id}
                        </small>
                      </div>
                    </div>
                    <small>Доступно для вывода</small>
                    <h1 className="sum" key={me.available}>
                      {money(me.available)}
                    </h1>
                    <progress value={me.available} max={1500000} />
                    <p>
                      {me.available < 1500000
                        ? "Накопите ещё " + money(1500000 - me.available)
                        : "Минимум 15 000 € достигнут"}
                    </p>
                    {me.available < 1500000 || me.available < me.balance ? (
                      <button disabled>
                        {me.balance > me.available
                          ? "В резерве " + money(me.balance - me.available)
                          : "Вывести в игру"}
                      </button>
                    ) : (
                      form(
                        "withdraw",
                        "Вывести в игру",
                        input("amount", "Сумма в €", "number", 15000),
                      )
                    )}
                  </section>
                  <section>
                    <small>Текущий цикл · 8 дней</small>
                    <h1>
                      {((d.ranking?.mine?.seconds || 0) / 3600).toFixed(2)} ч
                    </h1>
                    <p>Подтверждено за период · прогноз {money(d.forecast)}</p>
                    <h2>
                      {active
                        ? "В смене: " +
                          clock(
                            Math.min(
                              43200000,
                              now - Date.parse(active.started),
                            ),
                          )
                        : "Вне смены"}
                    </h2>
                    <button onClick={() => T(1)}>Перейти к сменам →</button>
                  </section>
                  <section>
                    <h2>Последние операции</h2>
                    {d.history?.length ? (
                      history(d.history.slice(0, 4))
                    ) : (
                      <p>Операций пока нет</p>
                    )}
                    <button className="soft" onClick={() => T(4)}>
                      Расчётные листы →
                    </button>
                  </section>
                  <Credential d={d} />
                  <Club {...{ d, send, busy }} />
                </>
              )}
              {tab === 1 && (
                <>
                  <section>
                    <small>Лимит смены · 12 часов</small>
                    {(active ? active.festive : d.festive) && (
                      <span>❄ Зимний бонус ×1,5</span>
                    )}
                    <h1>
                      {active
                        ? "В смене: " +
                          clock(
                            Math.min(
                              43200000,
                              now - Date.parse(active.started),
                            ),
                          )
                        : "Вне смены"}
                    </h1>
                    <Tracking {...{ d, send, busy }} go={() => T(2)} />
                    {!active && (
                      <button
                        disabled={busy || !me.faction}
                        onClick={() => send("start")}
                      >
                        Начать смену
                      </button>
                    )}
                    {sh
                      .filter((x) => ["active", "evidence"].includes(x.status))
                      .map((x) => (
                        <article key={x.id}>
                          {dt(x.started)}
                          {form(
                            "stop",
                            x.ended
                              ? "Отправить доказательство"
                              : "Завершить смену",
                            proof,
                            { id: x.id },
                          )}
                        </article>
                      ))}
                  </section>
                  <ShiftList d={d} now={now} />
                </>
              )}
              {tab === 2 && (
                <>
                  <Factions {...{ d, send, busy }} />
                  <div className="stack">
                    <Forms {...{ d, send, busy }} />
                    <section>
                      <h2>Отчёт своей фракции</h2>
                      {me.faction
                        ? form(
                            "report",
                            "Отправить",
                            <>
                              <textarea
                                required
                                minLength={10}
                                name="note"
                                placeholder="Что сделано за смену?"
                              />
                              {input(
                                "minutes",
                                "Продолжительность в минутах",
                                "number",
                              )}
                              {proof}
                            </>,
                          )
                        : "Сначала вступите во фракцию"}
                      {history(d.reports)}
                    </section>
                  </div>
                </>
              )}
              {tab === 3 && <Ranking d={d} />}
              {tab === 4 && (
                <>
                  {" "}
                  <Slips d={d} money={money} />
                  <section>
                    <h2>Операции</h2>
                    {history(d.history)}
                  </section>
                  <section>
                    <h2>Заявки</h2>
                    {history(d.requests)}
                  </section>
                </>
              )}
              {tab === 5 && (
                <>
                  <div className="tabs">
                    {panels.map((n) => (
                      <button
                        key={n}
                        className={view === n ? "on" : ""}
                        onClick={() => P(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  {view === "Заявки" && <Review {...{ d, send, busy }} />}
                  {view === "Состав" && <Department {...{ d, send, busy }} />}
                  {view === "Финансы" && me.role === "owner" && (
                    <section className="row full">
                      <div>
                        ❄ Зимняя ставка ×1,5 ·{" "}
                        {d.festive ? "включена" : "выключена"}
                        <small>Только для новых смен</small>
                      </div>
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm("Изменить ставку для новых смен?") &&
                          send("festive", {
                            decision: d.festive ? "rejected" : "approved",
                          })
                        }
                      >
                        {d.festive ? "Выключить" : "Включить"}
                      </button>
                    </section>
                  )}
                  {view === "Обзор" && d.stats && <Stats d={d} money={money} />}
                  {view === "Сотрудники" && (
                    <Staff d={d} send={send} busy={busy} />
                  )}
                  {view === "Рассылки" && (
                    <Mailing d={d} send={send} busy={busy} />
                  )}
                  {view === "Финансы" && budget && (
                    <>
                      <section>
                        <small>Казна · свободно {money(budget.free)}</small>
                        <h2>{money(budget.cash)}</h2>
                        <p>
                          Балансы {money(budget.total)} · Выплаты{" "}
                          {money(budget.paid)}
                        </p>
                        {me.role === "owner" &&
                          form(
                            "cash",
                            "Изменить казну",
                            <>
                              {amount}
                              {note}
                            </>,
                          )}
                        <h2>Премия или штраф (−)</h2>
                        {form(
                          "bonus",
                          "Провести",
                          <>
                            {target}
                            {amount}
                            {note}
                          </>,
                        )}
                      </section>
                      {queue("Выводы", d.queue, "process")}
                    </>
                  )}
                  {view === "Проверки" && (
                    <>
                      {queue("Смены", d.work, "check")}
                      {queue("Отчёты", d.inbox, "review")}
                    </>
                  )}
                  {admin && (
                    <>
                      {view === "Фракции" && (
                        <section className="full">
                          <h2>Новая фракция</h2>
                          {form(
                            "faction",
                            "Создать",
                            <>
                              {input("note", "Название")}
                              {amount}
                            </>,
                          )}
                          {f.map((x) => (
                            <article key={x.id}>
                              {form(
                                "faction",
                                "Сохранить",
                                <>
                                  {input("note", "Название", "text", x.name)}
                                  {input(
                                    "amount",
                                    "Ставка",
                                    "number",
                                    x.rate / 100,
                                  )}
                                </>,
                                { id: x.id },
                              )}
                              <button
                                onClick={() =>
                                  confirm("В архив?") &&
                                  send("faction", {
                                    id: x.id,
                                    note: x.name,
                                    amount: x.rate,
                                    decision: "archive",
                                  })
                                }
                              >
                                В архив
                              </button>
                            </article>
                          ))}
                        </section>
                      )}
                      {view === "Аудит" && (
                        <section className="full">
                          <h2>Журнал действий</h2>
                          {d.audit?.map((x) => (
                            <article key={x.id}>
                              <small>
                                {dt(x.ts)} · {x.actor}
                              </small>
                              <b>{x.action}</b>{" "}
                              {Object.entries(x.data || {})
                                .filter(([k]) => k !== "key")
                                .map(
                                  ([k, v]) =>
                                    k +
                                    " · " +
                                    (k === "amount"
                                      ? money(Number(v))
                                      : String(v)),
                                )
                                .join(" / ")}
                            </article>
                          ))}
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
const token = new URLSearchParams(location.search).get("card");
createRoot(document.getElementById("root")!).render(
  token ? <CardCheck token={token} /> : <App />,
);
