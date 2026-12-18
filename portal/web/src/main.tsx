import { Cases, Career, Treasury } from "./Operations";
import { Security } from "./Security";
import { Access } from "./Access";
import { Ridge, Binding, LinkQueue } from "./Tracker";
import {
  Review,
  Tracking,
  SessionSummary,
  Observer,
  ShiftList,
  Ranking,
  Club,
  Department,
} from "./RP";
import { Factions, Appoint } from "./Directory";
import { createElement, useRef } from "react";
import {
  Confirmation,
  Sheet,
  Skeleton,
  Empty,
  ask,
  Timeline,
  Portrait,
  tap,
  Management,
  Audit,
} from "./Glass";
import {
  Snowflake,
  SlidersHorizontal,
  CalendarClock,
  BadgeCheck,
  Crown,
  ShieldCheck,
  Wallet,
  Clock3,
  ChevronRight,
  IdCard,
  ArrowUpRight,
  History,
  X,
  Bell,
  Eye,
  EyeOff,
} from "lucide-react";
import { Brand, Scenery, Crest, navIcons } from "./Winter";
import { Staff, Mailing, Credential, CardCheck, Slips, Stats } from "./Tools";
import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
const tg = (window as any).Telegram?.WebApp;
tg?.ready();
tg?.expand?.();
if (tg?.isVersionAtLeast?.("6.1")) {
  tg.setHeaderColor?.("#101722");
  tg.setBackgroundColor?.("#101722");
}
if (tg?.isVersionAtLeast?.("7.10")) tg.setBottomBarColor?.("#101722");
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

  active: "На смене",
};
const clock = (ms) => new Date(Math.max(ms, 0)).toISOString().slice(11, 19);
const dt = (s) => new Date(s).toLocaleString("ru-RU");
const snow = Array.from({ length: 22 }, (_, i) => (
  <i
    key={i}
    style={{
      opacity: 0.14 + (i % 5) * 0.1,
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
  if (r.status === 401 && !login) {
    if (!tg?.initData && op === "state") return post("login");
    window.dispatchEvent(new Event("portal-expired"));
    throw Error("Сеанс завершён. Войдите заново.");
  }
  const data = await r.json().catch(() => {
    throw Error(
      "Сервис временно недоступен. Проверьте историю перед повтором.",
    );
  });
  if (!r.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Проверьте заполнение полей",
    );
  return data;
}
function Countdown({ d }) {
  const [time, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) tick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(Date.parse(d.end) - time - d.offset, 0);
  return (
    <div className="countdown">
      <CalendarClock size={17} />
      <span>До расчёта</span> {Math.floor(left / 86400000)} д {clock(left)}
    </div>
  );
}
function App() {
  const [winter, W] = useState(localStorage.getItem("theme") !== "plain"),
    [snowing, Snow] = useState(localStorage.getItem("snow") !== "off"),
    [sheet, show] = useState(""),
    [privateMode, hide] = useState(
      localStorage.getItem("balanceVisible") !== "yes",
    ),
    [waiting, wait] = useState(true),
    [panel, P] = useState("");
  const [d, set] = useState<any>({}),
    [tab, T] = useState(0),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [code, C] = useState("");
  useEffect(() => {
    document.body.classList.toggle("plain", !winter);
    localStorage.setItem("theme", winter ? "winter" : "plain");
  }, [winter]);
  useEffect(() => {
    localStorage.setItem("snow", snowing ? "on" : "off");
  }, [snowing]);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => M(""), 6500);
    return () => clearTimeout(id);
  }, [msg]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  const latest = useRef(0),
    locked = useRef(false);
  useEffect(() => {
    function expire() {
      ++latest.current;
      show("");
      T(0);
      P("");
      C("");
      hide(true);
      set({ expired: true });
    }
    window.addEventListener("portal-expired", expire);
    return () => window.removeEventListener("portal-expired", expire);
  }, []);
  useEffect(() => {
    if (tab === 5 && d.me?.role === "player") T(0);
  }, [tab, d.me?.role]);
  async function load() {
    const request = ++latest.current;
    let x = await post("state");
    if (request === latest.current) {
      if (!x.me) {
        show("");
        T(0);
        P("");
      }
      set({ ...x, offset: x.now ? Date.parse(x.now) - Date.now() : 0 });
    }
  }
  useEffect(() => {
    load()
      .catch((e) => M(e.message))
      .finally(() => wait(false));
  }, []);
  useEffect(() => {
    if (!d.me && !d.verify && !d.restricted) return;
    const a = setInterval(
      () => {
        if (!document.hidden && !busy) load().catch((e) => M(e.message));
      },
      [0, 1, 2, 3].includes(tab) || ["Автоучёт", "Заявки"].includes(panel)
        ? 6000
        : 30000,
    );
    const refresh = () => {
      if (!document.hidden && !busy) load().catch((e) => M(e.message));
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(a);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [!!d.me, !!d.verify, busy, tab, panel]);
  async function send(op, p: any = {}, form = null) {
    if (busy || locked.current) return;
    locked.current = true;
    ++latest.current;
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
        if (r.status === 401) window.dispatchEvent(new Event("portal-expired"));
        if (!r.ok) throw Error("Не удалось загрузить изображение");
        p.proof = (await r.json()).proof;
      }
      delete p.file;
      if (op === "report" && !p.proof)
        throw Error("Добавьте скриншот или ссылку");
      const x = await post(op, p);
      if (op === "login" && !x.ok) {
        set(x);
        throw Error("Код истёк. Получите новый у бота.");
      }
      if (op === "verify") C("");
      if (op === "challenge") C(x.code);
      else {
        form?.reset();
        try {
          await load();
        } catch {
          M(
            "Действие принято. Данные не обновились, проверьте историю перед повтором.",
          );
          return true;
        }
        if (op !== "seen")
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
      locked.current = false;
      B(false);
    }
  }
  const form = (op, label, fields, extra = {}) => (
    <form
      onSubmit={async (e) => {
        const source = e.currentTarget;
        e.preventDefault();
        const p: any = Object.fromEntries(new FormData(e.currentTarget));
        if (p.amount) p.amount = Math.round(Number(p.amount) * 100);
        else delete p.amount;
        if (
          ["cash", "bonus", "withdraw", "process", "check", "review"].includes(
            op,
          ) &&
          !(await ask(
            op === "withdraw"
              ? "Зарезервировать " + money(p.amount) + " для выдачи в игре?"
              : ["review", "process", "check"].includes(op)
                ? ((extra as any).decision === "approved"
                    ? "Одобрить"
                    : "Отклонить") +
                  " заявку №" +
                  (extra as any).id +
                  (p.amount ? " · премия " + money(p.amount) : "") +
                  (p.note ? " · " + p.note : "") +
                  "?"
                : (p.target ? "ID " + p.target : "Казна") +
                  " · " +
                  money(p.amount) +
                  " · " +
                  p.note +
                  "?",
          ))
        )
          return;
        send(op, { ...extra, ...p }, source);
      }}
    >
      {fields}
      <button
        className={(extra as any).decision === "rejected" ? "danger" : ""}
        disabled={busy}
      >
        {label}
      </button>
    </form>
  );
  const input = (name, placeholder, type = "text", value: any = undefined) => (
    <input
      required
      name={name}
      type={type}
      step={name === "amount" ? ".01" : "1"}
      min={name === "minutes" || name === "target" ? 1 : undefined}
      max={name === "minutes" ? 11520 : undefined}
      placeholder={placeholder}
      aria-label={placeholder}
      defaultValue={value}
    />
  );
  const proof = (
      <>
        <label>
          Скриншот к отчёту до 8 МБ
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
    budget = d.budget,
    admin = ["admin", "owner"].includes(me.role);
  const [directoryStart, setDirectoryStart] = useState(0);
  const member = me.member === true;
  function openDirectory(page = 0) {
    setDirectoryStart(page);
    T(2);
    window.scrollTo(0, 0);
  }
  const panels = [
    ...(budget ? ["Обзор", "Финансы"] : []),
    ...(me.role !== "accountant" ? ["Проверки"] : []),
    ...(["owner", "leader"].includes(me.role)
      ? ["Заявки", "Состав"]
      : me.role === "admin"
        ? ["Заявки"]
        : []),
    ...(admin ? ["Сотрудники", "Фракции", "Аудит"] : []),
    ...(admin ? ["Автоучёт"] : []),
    ...(me.role === "owner" ? ["Апелляции", "Безопасность", "Рассылки"] : []),
  ];
  const view = panels.includes(panel) ? panel : panels[0];
  const queue = (name, rows = [], op) => (
    <section>
      <h2>
        {name} · {rows?.length || 0}
      </h2>
      {!rows?.length && <Empty>Очередь пуста</Empty>}
      {rows?.map((x) => (
        <article key={x.id}>
          <b>
            {x.nick} · №{x.id}{" "}
            {x.faction &&
              " · " + (f.find((v) => v.id === x.faction)?.name || "Архив")}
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
              Смотреть скриншот <ArrowUpRight size={15} />
            </button>
          ) : (
            x.proof && (
              <a href={x.proof} target="_blank" rel="noreferrer">
                Доказательство <ArrowUpRight size={15} />
              </a>
            )
          )}
          {x.uid === me.id ? (
            <small>Свою заявку рассматривает другой сотрудник.</small>
          ) : op === "process" &&
            x.status === "approved" &&
            x.operator !== me.id ? (
            <small>Заявку уже принял другой сотрудник.</small>
          ) : (
            <>
              {x.status === "approved" ? (
                <button
                  disabled={busy || me.id !== x.operator}
                  onClick={async () =>
                    (await ask("Деньги уже выданы в игре?")) &&
                    send(op, { id: x.id, decision: "paid" })
                  }
                >
                  Подтвердить выдачу
                </button>
              ) : (
                form(
                  op,
                  "Одобрить",
                  op === "review" && (admin || me.role === "leader") ? (
                    <label>
                      Премия за отчёт, €
                      <input
                        name="amount"
                        type="number"
                        min="0"
                        step=".01"
                        placeholder="Без премии"
                        max={
                          me.role === "leader"
                            ? Math.round(
                                ((f.find((v) => v.id === x.faction)?.rate ||
                                  0) *
                                  x.minutes) /
                                  60,
                              ) / 100
                            : undefined
                        }
                      />
                      {me.role === "leader" && (
                        <small>
                          До{" "}
                          {money(
                            Math.round(
                              ((f.find((v) => v.id === x.faction)?.rate || 0) *
                                x.minutes) /
                                60,
                            ),
                          )}{" "}
                          по ставке фракции
                        </small>
                      )}
                    </label>
                  ) : null,
                  { id: x.id, decision: "approved" },
                )
              )}
              {form(op, "Отклонить", note, { id: x.id, decision: "rejected" })}
            </>
          )}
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
          <span className={"record " + x.status}>{status[x.status]}</span>{" "}
          {dt(x.ts || x.started)}
        </small>
        {x.note}
      </article>
    ));
  return (
    <>
      <Confirmation />
      {winter && <Ridge />}
      {winter && snowing && (
        <div className="flurry" aria-hidden="true">
          {snow}
        </div>
      )}
      <main aria-busy={busy}>
        <header>
          <Brand />
          {d.me && <Countdown d={d} />}
          <div className="line">
            {d.me && (
              <button
                className="soft round"
                aria-label="Уведомления"
                onClick={() => show("Уведомления")}
              >
                <Bell size={18} />
                {d.notices?.some((x) => !x.seen_at) && (
                  <span className="noticeDot" aria-label="Есть непрочитанные" />
                )}
              </button>
            )}
            <button
              className="soft round"
              aria-label="Оформление"
              onClick={() => show("Оформление")}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>
        </header>
        {sheet && (
          <Sheet title={sheet} close={() => show("")}>
            {sheet === "Оформление" ? (
              <>
                <button
                  className="toggle soft"
                  role="switch"
                  aria-checked={winter}
                  onClick={() => W(!winter)}
                >
                  <Snowflake size={20} />
                  Зимняя тема
                  <i />
                </button>
                <button
                  className="toggle soft"
                  role="switch"
                  aria-checked={snowing && winter}
                  disabled={!winter}
                  onClick={() => Snow(!snowing)}
                >
                  Падающий снег
                  <i />
                </button>
              </>
            ) : sheet === "Уведомления" ? (
              d.notices?.length ? (
                <>
                  {d.notices.some((x) => !x.seen_at) && (
                    <button
                      disabled={busy}
                      onClick={() => send("seen", { target: d.notices[0].id })}
                    >
                      Прочитать все
                    </button>
                  )}
                  {d.notices.map((x) => (
                    <article key={x.id}>
                      <small>
                        {!x.seen_at && "● Новое · "}
                        {dt(x.posted)}
                      </small>
                      {x.msg}
                    </article>
                  ))}
                </>
              ) : (
                <Empty>Новых уведомлений нет</Empty>
              )
            ) : (
              <>
                <Credential d={d} money={money} />
                <small>Telegram ID · {d.me.id}</small>
              </>
            )}
          </Sheet>
        )}
        {busy && (
          <div className="busy" role="progressbar" aria-label="Сохраняем" />
        )}
        {msg && (
          <aside role="status" onClick={() => M("")}>
            {msg}
            <X size={16} />
          </aside>
        )}
        {d.maintenance && (
          <section role="status">
            Технические работы · доступны просмотр и апелляции. Владелец
            сохраняет доступ к управлению.
          </section>
        )}
        {waiting ? (
          <Skeleton />
        ) : d.restricted ? (
          <>
            <h1>Доступ ограничен</h1>
            <Cases rows={d.discipline} {...{ send, busy }} />
          </>
        ) : !d.me ? (
          <section className="welcome">
            <Scenery />
            <small>EMERGENCY HAMBURG　 /　 CHERNIHIV RP</small>
            <h1>Кабинет сотрудника</h1>
            {d.expired ? (
              <>
                <h2>Сеанс завершён</h2>
                <p>
                  {tg?.initData
                    ? "Закройте приложение и откройте кабинет заново через бота."
                    : "Подтвердите новый вход через Telegram."}
                </p>
                <button
                  onClick={() =>
                    tg?.initData ? tg.close() : location.reload()
                  }
                >
                  {tg?.initData ? "Закрыть приложение" : "Войти заново"}
                </button>
              </>
            ) : d.bot ? (
              <>
                <p>
                  Откройте бота, нажмите «Старт» и введите полученный код здесь.
                </p>
                <a
                  href={"https://t.me/" + d.bot + "?start=login_" + d.code}
                  target="_blank"
                  rel="noreferrer"
                >
                  Войти через Telegram <ArrowUpRight size={15} />
                </a>
                {form("login", "Продолжить", input("pin", "Код из Telegram"))}
              </>
            ) : d.verify ? (
              <>
                {" "}
                <p className="verificationInfo">
                  Для доступа к отчётам и выплатам подтвердите Roblox и вступите
                  во фракцию.
                </p>
                <Binding {...{ d, send, busy }}>
                  <p>
                    Подтвердите аккаунт через название сохранённого образа
                    Roblox. Код действует 15 минут.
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
                        редактор аватара Roblox <ArrowUpRight size={15} />
                      </a>
                      .
                    </li>
                    <li>
                      В Characters → Creations сохраните текущий образ под
                      именем из кода. Покупки не нужны.
                    </li>
                    <li>
                      Вернитесь сюда и нажмите «Проверить». После привязки можно
                      удалить образ.
                    </li>
                  </ol>
                  <small>
                    Если уже получили код, используйте его до истечения срока.
                    Новый код отменяет предыдущий. Одного About может не
                    хватить.
                  </small>
                  <button disabled={busy} onClick={() => send("verify")}>
                    Проверить
                  </button>
                </Binding>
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
                  aria-current={tab === i ? "page" : undefined}
                  className={tab === i ? "on" : ""}
                  onClick={() => {
                    tap();
                    setDirectoryStart(0);
                    T(i);
                    window.scrollTo(0, 0);
                    M("");
                  }}
                >
                  {createElement(navIcons[i], {
                    size: 20,
                    strokeWidth: 1.9,
                    "aria-hidden": true,
                  })}
                  {i === 5 ? <span className="manage">Управление</span> : x}
                </button>
              ))}
            </nav>
            <div className={"grid page" + tab} key={tab}>
              {d.paused && (
                <section role="status" className="full">
                  Выплаты и начисления приостановлены. Баланс и резервы
                  сохранены.
                </section>
              )}
              {tab === 0 && (
                <>
                  <section
                    className={
                      "hero full" + (me.nick?.length > 10 ? " longNick" : "")
                    }
                  >
                    <Scenery />
                    <div className="identity">
                      <Portrait x={me} />
                      <div>
                        <small className="eyebrow roleLabel">
                          {me.role === "owner" ? (
                            <Crown size={13} />
                          ) : (
                            <ShieldCheck size={13} />
                          )}
                          {{
                            owner: "Владелец",
                            admin: "Администратор",
                            accountant: "Бухгалтер",
                            leader: "Лидер фракции",
                          }[me.role] || (me.faction ? "Сотрудник" : "Игрок")}
                        </small>
                        <h1>
                          {me.nick}
                          <BadgeCheck size={23} aria-label="Подтверждён" />
                        </h1>
                        <div className="unit">
                          {me.faction && <Crest id={me.faction} />}
                          {f.find((x) => x.id === me.faction)?.name ||
                            "Без фракции"}
                          {d.credential?.position &&
                            " · " + d.credential.position}
                        </div>
                      </div>
                    </div>
                    {member && (
                      <button
                        className="compact soft pass"
                        onClick={() => show("Мой документ")}
                      >
                        <IdCard size={18} />
                        Удостоверение
                        <ChevronRight size={15} />
                      </button>
                    )}
                  </section>
                  {!member ? (
                    <Access d={d} open={openDirectory} />
                  ) : (
                    <>
                      <section className="wallet">
                        <div className="row">
                          <h2>
                            <i className="tile">
                              <Wallet size={19} />
                            </i>{" "}
                            Баланс
                          </h2>
                          <button
                            className="round soft"
                            aria-label={
                              privateMode ? "Показать сумму" : "Скрыть сумму"
                            }
                            aria-pressed={privateMode}
                            onClick={() => {
                              localStorage.setItem(
                                "balanceVisible",
                                privateMode ? "yes" : "no",
                              );
                              hide(!privateMode);
                            }}
                          >
                            {privateMode ? (
                              <EyeOff size={17} />
                            ) : (
                              <Eye size={17} />
                            )}
                          </button>
                        </div>
                        <h1 className="sum" key={me.available}>
                          {privateMode ? "•••• €" : money(me.available)}
                        </h1>
                        <div className="row">
                          <small>Доступно для вывода</small>
                          <small>
                            {privateMode
                              ? ""
                              : Math.min(
                                  100,
                                  Math.floor(me.available / 15000),
                                ) + "%"}
                          </small>
                        </div>
                        <progress
                          aria-label="До вывода"
                          value={privateMode ? 0 : me.available}
                          max={1500000}
                        />
                        <p>
                          {privateMode
                            ? "Откройте баланс для вывода от 15 000 €"
                            : me.available < 1500000
                              ? "Накопите ещё " + money(1500000 - me.available)
                              : "Минимум 15 000 € достигнут"}
                        </p>
                        {d.paused ||
                        privateMode ||
                        me.available < 1500000 ||
                        me.available < me.balance ? (
                          <button disabled>
                            {!privateMode && me.balance > me.available
                              ? "В резерве " + money(me.balance - me.available)
                              : "Вывести в игру"}
                          </button>
                        ) : (
                          form(
                            "withdraw",
                            "Вывести в игру",
                            <label>
                              Сумма в евро
                              <input
                                type="number"
                                name="amount"
                                min={15000}
                                max={me.available / 100}
                                defaultValue={15000}
                                step=".01"
                                required
                              />
                            </label>,
                          )
                        )}
                      </section>
                      <section className="activity">
                        <div className="row">
                          <h2>
                            <i className="tile t2">
                              <Clock3 size={19} />
                            </i>
                            Смены
                          </h2>
                          <span className="tag">
                            {d.festive ? "Бонус ×1,5" : "8 дней"}
                          </span>
                        </div>
                        <SessionSummary d={d} />
                        <button className="soft" onClick={() => T(1)}>
                          Мои смены <ChevronRight size={17} />
                        </button>
                      </section>
                    </>
                  )}
                  <section className="full recent">
                    <div className="row">
                      <h2>
                        <History size={21} />
                        Последние события
                      </h2>
                      <button className="compact subtle" onClick={() => T(4)}>
                        История <ArrowUpRight size={15} />
                      </button>
                    </div>
                    <Timeline d={d} money={money} preview />
                  </section>
                  {member && <Career c={d.career} />}
                  {member && <Club {...{ d, send, busy }} />}
                </>
              )}
              {tab === 1 && !member && <Access d={d} open={openDirectory} />}
              {tab === 1 && member && (
                <>
                  <section className="activity shift">
                    <h2>
                      <i className="tile t2">
                        <Clock3 size={19} />
                      </i>
                      Мои смены
                    </h2>
                    {d.festive && <span>❄ Новые сессии ×1,5</span>}
                    <Tracking
                      d={d}
                      go={() => T(2)}
                      setup={() => {
                        P("Автоучёт");
                        T(5);
                      }}
                    />
                  </section>
                  <ShiftList d={d} />
                </>
              )}
              {tab === 2 && (
                <>
                  <Factions
                    initialPage={directoryStart}
                    post={post}
                    {...{ d, send, busy }}
                    manage={(id) => {
                      T(5);
                      if (!id) {
                        P("Заявки");
                        window.scrollTo(0, 0);
                        return;
                      }
                      P("Фракции");
                      requestAnimationFrame(() =>
                        document
                          .getElementById("edit-" + id)
                          ?.scrollIntoView({ block: "start" }),
                      );
                    }}
                  >
                    <section>
                      <h2>Отчёт своей фракции</h2>
                      {member
                        ? form(
                            "report",
                            "Отправить",
                            <>
                              <label>
                                Выполненная работа
                                <textarea
                                  required
                                  minLength={10}
                                  name="note"
                                  placeholder="Что сделано за смену?"
                                />
                              </label>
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
                  </Factions>
                </>
              )}
              {tab === 3 && <Ranking d={d} />}
              {tab === 4 && (
                <>
                  <section className="full timeline">
                    <h1>История</h1>
                    <Timeline d={d} money={money} />
                  </section>
                  <Cases rows={d.discipline} {...{ send, busy }} />
                  <Slips d={d} money={money} />
                </>
              )}
              {tab === 5 && me.role !== "player" && (
                <>
                  <Management panels={panels} view={view} choose={P} d={d} />
                  {view === "Апелляции" && me.role === "owner" && (
                    <Cases rows={d.appeals} review {...{ send, busy }} />
                  )}
                  {view === "Обзор" && <Treasury d={d} money={money} />}
                  {view === "Безопасность" && me.role === "owner" && (
                    <Security {...{ post, send, busy, paused: d.paused }} />
                  )}
                  {view === "Автоучёт" && admin && (
                    <LinkQueue {...{ d, send, busy }} />
                  )}
                  {view === "Автоучёт" && me.role === "owner" && (
                    <Observer d={d} post={post} />
                  )}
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
                        onClick={async () =>
                          (await ask("Изменить ставку для новых смен?")) &&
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
                      {!!d.work?.length &&
                        queue("Архив до автоучёта", d.work, "check")}
                      {queue("Отчёты", d.inbox, "review")}
                    </>
                  )}
                  {admin && (
                    <>
                      {view === "Фракции" && (
                        <section className="full">
                          <details>
                            <summary>Создать фракцию</summary>
                            {form(
                              "faction",
                              "Создать",
                              <>
                                {input("note", "Название")}
                                {amount}
                              </>,
                            )}
                          </details>
                          <div className="editGrid">
                            {f.map((x) => (
                              <article id={"edit-" + x.id} key={x.id}>
                                <h2>
                                  {x.name} · {x.total} чел.
                                </h2>
                                <Appoint {...{ d, send, busy, f: x }} />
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
                                  className="danger"
                                  onClick={async () =>
                                    (await ask(
                                      "Отправить " + x.name + " в архив?",
                                    )) &&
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
                          </div>
                        </section>
                      )}
                      {view === "Аудит" && <Audit d={d} money={money} />}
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
