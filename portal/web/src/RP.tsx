import { ask } from "./Glass";
import { useEffect, useState, useLayoutEffect, useRef } from "react";
import { Portrait, Sheet, Segments, Empty } from "./Glass";
import {
  Clock3,
  ArrowUpRight,
  Trophy,
  Crown,
  Copy,
  ChevronRight,
  Gift,
  Medal,
} from "lucide-react";

const money = (n) =>
  (n / 100).toLocaleString("ru-RU", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
const duration = (s) =>
  [
    s >= 3600 ? Math.floor(s / 3600) + " ч" : "",
    (Math.floor(s / 60) % 60) + " мин",
    s % 60 ? (s % 60) + " с" : "",
  ]
    .filter(Boolean)
    .join(" ");
const status = {
  cancelled: "Отозвана",
  pending: "На проверке",
  approved: "Одобрено",
  rejected: "Отклонено",
  active: "На смене",
};

const stamp = (s) =>
  new Date(s).toLocaleString("ru", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const faction = (d, id) => d.factions.find((f) => f.id === id);
const kind = (a) =>
  a.origin ? "Перевод" : a.kind === "join" ? "Вступление" : "Отпуск";
export function Forms({ d, send, busy }) {
  return (
    <section>
      <h2>Мои заявки</h2>
      {!d.applications?.length && (
        <p>Здесь появятся решения по анкетам и отпускам.</p>
      )}
      {d.applications?.map((a) => (
        <article key={a.id}>
          <b>
            {faction(d, a.faction)?.name} · {kind(a)}
          </b>
          <small>
            {a.first_day
              ? a.first_day + " — " + a.last_day
              : a.created && stamp(a.created)}{" "}
            <span className={"record " + a.status}>
              {
                {
                  pending: "На рассмотрении",
                  approved: "Одобрена",
                  rejected: "Отклонена",
                  cancelled: "Отозвана",
                }[a.status]
              }
            </span>
          </small>
          {a.reply}
          {a.status === "pending" && (
            <button
              disabled={busy}
              className="soft"
              onClick={async () =>
                (await ask("Отозвать заявку?")) &&
                send("cancel_form", { id: a.id })
              }
            >
              Отозвать заявку
            </button>
          )}
        </article>
      ))}
      {d.me.faction &&
        !d.applications?.some(
          (a) => a.kind === "leave" && a.status === "pending",
        ) && (
          <details>
            <summary>Запросить отпуск</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const source = e.currentTarget;
                send(
                  "vacation",
                  {
                    ...Object.fromEntries(new FormData(source)),
                    id: d.me.faction,
                  },
                  e.currentTarget,
                );
              }}
            >
              <label>
                С<input type="date" name="first_day" min={d.today} required />
              </label>
              <label>
                По включительно
                <input type="date" name="last_day" min={d.today} required />
              </label>
              <input
                name="note"
                placeholder="Причина"
                required
                minLength={5}
                maxLength={800}
              />
              <button disabled={busy}>Подать заявку на отпуск</button>
            </form>
          </details>
        )}
    </section>
  );
}
export function Review({ d, send, busy }) {
  return (
    <section className="full">
      <h2>Заявки · {d.pending?.length || 0}</h2>
      {!d.pending?.length && "Новых заявок нет"}
      {d.pending?.map((a) => (
        <article key={a.id}>
          <small>
            {stamp(a.created)} · {faction(d, a.faction)?.name}
          </small>
          <h2>
            {a.nick} · {kind(a)}
            {a.origin && " из " + faction(d, a.origin)?.name}
          </h2>
          {a.roblox && (
            <a
              href={"https://www.roblox.com/users/" + a.roblox + "/profile"}
              target="_blank"
              rel="noreferrer"
            >
              Roblox ID · {a.roblox} ↗
            </a>
          )}
          {a.kind === "join" ? (
            <>
              <p>
                Возраст · {a.age}
                <br />
                Опыт · {a.experience}
              </p>
              <a href={a.contact} target="_blank" rel="noreferrer">
                Профиль для связи <ArrowUpRight size={15} />
              </a>
            </>
          ) : (
            <p>
              {a.first_day} — {a.last_day}
            </p>
          )}
          <p>{a.reason}</p>
          {a.self ? (
            "Собственную заявку рассматривает другой руководитель"
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const source = e.currentTarget;
                let decision = (
                  e.nativeEvent as SubmitEvent
                ).submitter?.getAttribute("value");
                const reason = e.currentTarget.elements.namedItem(
                  "note",
                ) as HTMLInputElement;
                if (decision === "rejected" && !reason.value.trim()) {
                  reason.setCustomValidity("Укажите причину отказа");
                  reason.reportValidity();
                  return;
                }
                if (
                  decision &&
                  (await ask(
                    (decision === "approved" ? "Одобрить" : "Отклонить") +
                      " заявку " +
                      a.nick +
                      "?",
                  ))
                )
                  send("decide", {
                    ...Object.fromEntries(new FormData(source)),
                    id: a.id,
                    decision,
                  });
              }}
            >
              <label>
                Комментарий к решению
                <input
                  name="note"
                  onInput={(e) => e.currentTarget.setCustomValidity("")}
                  maxLength={500}
                  placeholder="Для отказа укажите причину"
                />
              </label>
              <div className="flex">
                <button disabled={busy} value="approved" formNoValidate>
                  Одобрить
                </button>
                <button disabled={busy} className="danger" value="rejected">
                  Отклонить
                </button>
              </div>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
const signals = {
  rest: "Пауза после 12 часов",
  not_friends: "Трекер не видит дружбу",
  setup: "Ожидаем подключения Roblox",
  wrong: "ID наблюдателя не совпадает",
  waiting: "Ожидаем первую проверку",
  disconnected: "Наблюдатель не в сети",
  auth: "Roblox не подтвердил сессию наблюдателя",
  limited: "Roblox ограничил частоту запросов",
  error: "Roblox временно недоступен",
  unknown: "Нет данных от Roblox",
  unassigned: "Нет назначения во фракцию",
  vacation: "Отпуск · учёт приостановлен",
  hidden: "Roblox скрывает игру или сервер",
  hamburg: "В игре · Emergency Hamburg",
  away: "Вне настроенного сервера",
};
const rosterSignals = {
  ...signals,
  setup: "Источник списка игроков не настроен",
  unknown: "Нет данных сервера",
  error: "Список игроков не прошёл проверку или недоступен",
  limited: "Источник временно ограничил запросы",
  away: "Вас нет в списке игроков ChernihivRP",
  hamburg: "На сервере ChernihivRP",
};
function statusOf(d) {
  if (
    ["hamburg", "away"].includes(d.monitor?.status) &&
    (!Number.isFinite(Date.parse(d.monitor.checked)) ||
      Date.now() + d.offset - Date.parse(d.monitor.checked) > 85000)
  )
    return "disconnected";
  return !d.me.faction ? "unassigned" : d.monitor?.status || "waiting";
}
function useSessionClock(d) {
  const [, tick] = useState(0);
  const running = ["hamburg", "away"].includes(d.monitor?.status);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
}
function liveClock(d, shift) {
  if (
    !shift?.automatic ||
    shift.status !== "active" ||
    statusOf(d) !== "hamburg"
  )
    return null;
  const now = Date.now() + d.offset,
    checked = Date.parse(shift.checked),
    started = Date.parse(shift.started);
  if (!Number.isFinite(now + checked + started) || now - checked > 85000)
    return null;
  const seconds = Math.max(
    0,
    Math.min(43200, Math.floor((now - started) / 1000)),
  );
  return new Date(seconds * 1000).toISOString().slice(11, 19);
}
export function SessionSummary({ d }) {
  useSessionClock(d);
  const mode = statusOf(d),
    on = mode === "hamburg",
    clock = liveClock(
      d,
      d.shifts?.find((x) => x.status === "active"),
    ),
    seconds = d.ranking?.mine?.seconds || 0;
  const history = d.shifts?.some(
    (s) => s.status === "approved" || s.status === "active",
  );
  return (
    <>
      <div className="metrics">
        <div>
          <small>За цикл</small>
          <b>{history ? duration(seconds) : "—"}</b>
        </div>
        <div>
          <small>Прогноз зарплаты</small>
          <b>{history ? money(d.forecast) : "—"}</b>
        </div>
      </div>
      <div
        className={
          "monitor " + (on ? "online" : mode === "away" ? "idle" : "paused")
        }
        role="status"
      >
        <span className="dot" />
        {d.monitor?.mode === "roster"
          ? rosterSignals[mode] || rosterSignals.unknown
          : signals[mode] || signals.unknown}
      </div>
      {clock && (
        <p style={{ fontVariantNumeric: "tabular-nums" }}>
          В смене · <b>{clock}</b>
          {clock >= "11:30:00" && (
            <small className="limitHint">
              {clock === "12:00:00"
                ? "Лимит 12 ч достигнут. Ожидаем закрытия смены."
                : "В 12 ч смена закроется автоматически. Для новой смены выйдите из игры и дождитесь отметки о выходе."}
            </small>
          )}
          <small>В расчёт входят только подтверждённые интервалы.</small>
        </p>
      )}
      {d.monitor?.checked && (
        <small>Последняя проверка · {stamp(d.monitor.checked)}</small>
      )}
    </>
  );
}
export function Tracking({ d, go, setup }) {
  const mode = statusOf(d),
    roster = d.monitor?.mode === "roster";
  return (
    <>
      <SessionSummary d={d} />
      <article>
        {mode === "hamburg" ? (
          <p>
            Время и прогноз обновляются с каждой подтверждённой отметкой. Сессия
            закроется автоматически.
          </p>
        ) : mode === "away" && roster ? (
          <p>
            После входа на ChernihivRP дождитесь следующей проверки списка
            игроков.
          </p>
        ) : mode === "away" ? (
          <p>
            Учёт включён. Если вы уже играете, проверьте, кому виден ваш статус
            Roblox.
          </p>
        ) : mode === "rest" ? (
          <p>
            Выйдите из игры и дождитесь подтверждённого выхода. Следующий вход
            начнёт новую смену.
          </p>
        ) : mode === "not_friends" ? (
          <p>
            Проверьте дружбу с{" "}
            <a
              target="_blank"
              rel="noreferrer"
              href="https://www.roblox.com/users/12214958913/profile"
            >
              ChernihivRP_Tracker ↗
            </a>
            . Пока дружба не подтверждена, время не начисляется.
          </p>
        ) : mode === "hidden" ? (
          <p>
            Для автоучёта наблюдатель должен видеть название игры в Roblox.
            Скрытые интервалы не оплачиваются.
          </p>
        ) : mode === "unassigned" ? (
          <button onClick={go}>Выбрать фракцию</button>
        ) : mode === "vacation" ? (
          <p>Учёт возобновится после отпуска.</p>
        ) : (
          <p>Учёт приостановлен. Уже подтверждённое время сохранено.</p>
        )}
        <details>
          <summary>Как учитывается время</summary>
          <small>
            {roster ? (
              "Считаем присутствие по подписанному списку игроков ChernihivRP. Перерывы в связи не оплачиваются."
            ) : (
              <>
                Считаем только присутствие в настроенном экземпляре Emergency
                Hamburg. Если Roblox скрывает сервер, время не начисляется.
                Статус не подтверждает активность за клавиатурой.
              </>
            )}
          </small>
        </details>
      </article>
      {d.me.role === "owner" && (
        <button className="soft" onClick={setup}>
          Настройки автоучёта →
        </button>
      )}
    </>
  );
}
export function Observer({ d, post }) {
  const [probe, update] = useState<any>(null);
  async function checkTracker() {
    update({ loading: true });
    try {
      const data = await post("tracker_check");
      update({ ...data, at: new Date().toLocaleTimeString("ru") });
    } catch (error) {
      update({ error: error.message });
    }
  }
  const { health = "setup", last, account } = d.monitor || {};
  if (d.monitor?.mode === "roster")
    return (
      <section>
        <small>CHERNIHIV RP · RENDER</small>
        <h2>Список игроков сервера</h2>
        <div
          role="status"
          className={"monitor " + (health === "ok" ? "online" : "paused")}
        >
          <span className="dot" />
          {health === "ok"
            ? "Подпись и сервер подтверждены"
            : rosterSignals[health] || rosterSignals.unknown}
        </div>
        {last && <small>Связь с сервисом · {stamp(last)}</small>}
        <p>
          Проверяем полный список примерно каждые 30 секунд. Учитывается
          присутствие на сервере, активность за клавиатурой неизвестна.
        </p>
        <p>
          Если данные устарели, подпись неверна или сервер не совпал, расчёт
          остановится на последней подтверждённой отметке.
        </p>
        <small>
          Проверка дружбы для привязки аккаунта выполняется отдельно.
        </small>
      </section>
    );
  return (
    <>
      <section>
        <small>CHERNIHIV RP · RENDER</small>
        <h2>Облачный наблюдатель</h2>
        {d.monitor?.instanceConfigured === false && (
          <p>
            Не задан ID сервера ChernihivRP. Для учёта через Presence нужны
            авторизация и проверенный JobId в EH_INSTANCE_ID. После перезапуска
            игрового сервера проверьте ID заново.
          </p>
        )}
        <div
          role="status"
          className={"monitor " + (health === "ok" ? "online" : "paused")}
        >
          <span className="dot" />
          {health === "ok"
            ? "Roblox подключён"
            : signals[health] || signals.waiting}
        </div>
        <p>
          <a
            href="https://www.roblox.com/users/12214958913/profile"
            target="_blank"
            rel="noopener noreferrer"
          >
            ChernihivRP_Tracker <ArrowUpRight size={15} />
          </a>
        </p>
        <small>
          {account
            ? "Подтверждённый ID · " + account
            : "Ожидаемый ID · 12214958913"}
        </small>
        <article>
          <small>Личная проверка · {d.me.nick}</small>
          <button
            type="button"
            disabled={probe?.loading}
            onClick={checkTracker}
          >
            {probe?.loading ? "Проверяем…" : "Проверить подключение"}
          </button>
          <div role="status">
            {probe?.error}
            {probe?.at && (
              <>
                {probe.observer && (
                  <p>
                    Наблюдатель ·{" "}
                    {probe.observer === "ok"
                      ? "ID подтверждён"
                      : probe.configuration === "missing"
                        ? "файл подключения отсутствует"
                        : probe.configuration === "invalid"
                          ? "файл подключения не распознан"
                          : signals[probe.observer] || signals.unknown}
                  </p>
                )}
                <p>
                  Дружба ·{" "}
                  {{
                    friends: "подтверждена",
                    incoming: "ожидает принятия",
                    other: "не подтверждена",
                    setup: "нет ключа или сессии",
                    auth: "отказ в доступе",
                  }[probe.friendship] ||
                    signals[probe.friendship] ||
                    signals.unknown}
                </p>
                <p>
                  Игра ·{" "}
                  {probe.presence === "waiting"
                    ? "нужно подтверждение дружбы"
                    : probe.presence === "setup"
                      ? "нет авторизации Presence"
                      : signals[probe.presence] || signals.unknown}
                </p>
                {probe.source === "key" && (
                  <small>
                    Очередь проверена через API-ключ.{" "}
                    {probe.observerFriend === "friends"
                      ? "Трекер тоже видит дружбу."
                      : probe.observerFriend
                        ? "Дружбу со стороны трекера подтвердить не удалось."
                        : "Для учёта нужна отдельная авторизация."}
                  </small>
                )}
                <small>
                  Проверено в {probe.at} · проверка видимости игры без
                  подтверждения конкретного сервера и записи смены
                </small>
              </>
            )}
          </div>
        </article>
        {health !== "ok" && (
          <article>
            <b>Смены на паузе</b>
            <p>
              Подтверждение дружбы привязывает профиль. Для начисления времени
              нужны данные об игре. Ключ Creator Hub не открывает Roblox
              Presence.
            </p>
            <details className="trackerGuide">
              <summary>Как проверить доступ к данным сервера</summary>
              <ol>
                <li>
                  В Discord откройте интеграции сервера. Проверьте, есть ли бот
                  с поимённым списком игроков ChernihivRP и их Roblox ID.
                  Счётчика и журнала наказаний недостаточно.
                </li>
                <li>
                  Уточните у разработчиков{" "}
                  <a
                    href="https://discord.gg/emh"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Emergency Hamburg ↗
                  </a>
                  , доступен ли владельцам приватных серверов API списка игроков
                  или события входа и выхода.
                </li>
                <li>
                  Для подключения нужны документация и проверяемый источник. Не
                  отправляйте пароли, cookie и ключи в чат.
                </li>
              </ol>
            </details>
          </article>
        )}
        {health === "wrong" && (
          <p>
            Подключение остановлено. Разрешён только выделенный аккаунт
            наблюдателя.
          </p>
        )}
        {health === "auth" && (
          <p>
            Roblox отклонил сессию. Проверьте её состояние в настройках
            безопасности аккаунта. Не отключайте защиту сессий.
          </p>
        )}
        {health === "limited" && (
          <p>Опрос возобновится автоматически после паузы.</p>
        )}
        {last && <small>Связь с сервисом · {stamp(last)}</small>}
        <p>
          Проверка примерно каждые 30 секунд, пока сервис работает. Игрокам и
          владельцу не нужны расширения или включённый компьютер.
        </p>
        {health !== "ok" && (
          <small>
            Доступ настраивает владелец сервиса в Render. Никогда не вводите
            пароль или данные сессии на этом портале.
          </small>
        )}
      </section>
      <section>
        <h2>Что учитывается</h2>
        <p>
          Наблюдатель проверяет видимый статус сотрудников, назначенных во
          фракции. Уведомите их об учёте времени.
        </p>
        <p>
          Roblox должен показывать название игры аккаунту наблюдателя. Скрытые
          периоды и перерывы в связи не оплачиваются. При отключении сервиса
          более чем на 85 секунд расчёт завершается по последней отметке.
        </p>
        <small>
          Учитывается Emergency Hamburg на любом сервере. Приватный сервер и
          активность за клавиатурой не определяются.
        </small>
      </section>
    </>
  );
}
export function ShiftList({ d }) {
  useSessionClock(d);
  return (
    <section>
      <h2>
        <Clock3 size={20} />
        Сессии за цикл
      </h2>
      {!d.shifts?.length && (
        <Empty>Здесь появятся смены после первого подтверждённого входа</Empty>
      )}
      {d.shifts?.map((x) => (
        <article className="session" key={x.id}>
          <div className="row">
            <b>
              {x.name} · №{x.id}
            </b>
            <span>{x.status === "approved" ? "Учтено" : status[x.status]}</span>
          </div>
          <small>
            {stamp(x.started)} —{" "}
            {x.ended ? stamp(x.ended) : liveClock(d, x) || "ожидаем проверку"}
            {!x.automatic && " · до обновления"}
          </small>
          {x.status === "approved" || x.status === "active" ? (
            <>
              <p>
                {duration(x.seconds)} ·{" "}
                {x.status === "active" ? "Прогноз" : "Заработано"}{" "}
                {money(x.earned)}
              </p>
              <small>
                {money(x.rate)}/ч {x.festive && " · ❄ ×1,5"}
              </small>
            </>
          ) : (
            <p>{duration(x.seconds)} · Не входит в расчёт</p>
          )}
          {x.note && <small className="sessionNote">{x.note}</small>}
        </article>
      ))}
      <small>
        Учитываются секунды в пределах текущего цикла. Зарплата поступает на
        баланс раз в 8 дней.
      </small>
    </section>
  );
}
export function Ranking({ d }) {
  const [rank, R] = useState(d.ranking),
    [mode, H] = useState("hours"),
    [selected, S] = useState(""),
    [copied, C] = useState("");
  useEffect(() => {
    R(d.ranking);
  }, [d.ranking]);
  useEffect(() => {
    const ctrl = new AbortController();
    let timer;
    async function live() {
      try {
        const r = await fetch("/live/rank", {
          method: "POST",
          headers: {
            "X-Telegram": (window as any).Telegram?.WebApp?.initData || "",
          },
          body: "{}",
          signal: ctrl.signal,
        });
        if (r.status === 401) {
          window.dispatchEvent(new Event("portal-expired"));
          return;
        }
        if (!r.ok) throw Error();
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        while (!ctrl.signal.aborted) {
          const part = await reader.read();
          if (part.done) break;
          const lines = (buf + part.value).split("\n");
          buf = lines.pop();
          for (const line of lines) if (line) R(JSON.parse(line));
        }
      } catch {}
      if (!ctrl.signal.aborted) timer = setTimeout(live, 3500);
    }
    live();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, []);
  const list = useRef<HTMLDivElement>(null),
    positions = useRef(new Map());
  const rows = rank?.[mode] || [];
  useLayoutEffect(() => {
    const next = new Map();
    list.current
      ?.querySelectorAll<HTMLElement>("[data-player]")
      .forEach((node) => {
        const key = node.dataset.player,
          x = node.offsetLeft,
          y = node.offsetTop,
          old = positions.current.get(key);
        if (
          old &&
          (old.x !== x || old.y !== y) &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          node.animate(
            [
              {
                transform:
                  "translate(" + (old.x - x) + "px," + (old.y - y) + "px)",
              },
              { transform: "translate(0,0)" },
            ],
            { duration: 420, easing: "cubic-bezier(.22,.74,.15,1)" },
          );
        next.set(key, { x, y });
      });
    positions.current = next;
  }, [rank, mode]);
  const current =
    selected === "_self" ? rank?.mine : rows.find((x) => x.nick === selected);
  function row(x, mine = false) {
    const place = mode === "hours" ? x.hours_rank : x.money_rank;
    const score = mode === "hours" ? duration(x.seconds || 0) : money(x.amount);
    return (
      <div
        key={x.nick}
        data-player={x.nick}
        className={(mine ? "personal" : "score") + " place" + place}
      >
        <button
          className="rankrow"
          onClick={() => {
            S(mine ? "_self" : x.nick);
            C("");
          }}
        >
          <span className="place">
            {place <= 3 && <Crown size={18} />} {place}
          </span>
          <Portrait x={x} />
          <div>
            <b>{mine ? "Твоё место" : x.nick}</b>
            <small>
              {x.faction || "Без фракции"}{" "}
              {x.badges?.map((v) => v.split(" ")[0]).join(" ")}
            </small>
          </div>
          <b>{score}</b>
          <ChevronRight size={15} />
        </button>
      </div>
    );
  }
  return (
    <div className="full leaders">
      <div className="row">
        <h1>
          <Trophy size={25} /> Топ-10
        </h1>
        <Segments
          labels={["По часам", "По деньгам"]}
          value={mode === "hours" ? 0 : 1}
          choose={(i) => H(i ? "money" : "hours")}
        />
      </div>
      <p>
        {mode === "hours"
          ? "Подтверждённое время за текущий цикл"
          : "Текущий баланс в евро"}
      </p>
      <div className="board" ref={list}>
        {rows.map((x) => row(x))}
      </div>
      {!rows.length && <Empty>Пока нет участников</Empty>}
      {rank?.mine && row(rank.mine, true)}
      {current && (
        <Sheet title="Карточка сотрудника" close={() => S("")}>
          <article className="line">
            <Portrait x={current} />
            <div>
              <b>{current.nick}</b>
              <small>
                {current.faction || "Без фракции"} ·{" "}
                {current.position || "Нет должности"}
              </small>
            </div>
          </article>
          <div className="metrics">
            <div>
              <small>За цикл</small>
              <b>{duration(current.seconds || 0)}</b>
            </div>
            <div>
              <small>За всё время</small>
              <b>{duration(current.lifetime || 0)}</b>
            </div>
          </div>
          {current.badges?.map((v) => (
            <p key={v}>{v}</p>
          ))}
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(current.nick);
                C("Ник скопирован");
              } catch {
                C("Выделите ник вручную");
              }
            }}
          >
            <Copy size={17} />
            {copied || "Скопировать ник"}
          </button>
        </Sheet>
      )}
    </div>
  );
}
export function Club({ d, send, busy }) {
  return (
    <>
      <section>
        <h2>
          <Medal size={19} /> Достижения
        </h2>
        <div className="flex">
          {[
            "🦉 Ночная сова",
            "⚒ Трудоголик 10ч",
            "💎 Богатей",
            "🎖 Ветеран фракции",
          ].map((name, i) => (
            <div
              key={name}
              className={
                "award " +
                (d.ranking?.mine?.badges?.includes(name) ? "earned" : "")
              }
            >
              {name}
              <small>
                {
                  [
                    "Начать одобренную смену с 00 до 06",
                    "10 часов работы",
                    "15 000 € на балансе",
                    "30 дней во фракции",
                  ][i]
                }
              </small>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2>
          <Gift size={18} /> Задания дня
        </h2>
        <small>До полуночи по Киеву · после учёта</small>
        {["Провести в игре от 30 минут за сессию", "Отправить отчёт"].map(
          (name, i) => (
            <article className="row" key={name}>
              {name}
              <button
                disabled={busy || !d.tasks?.[i] || d.claimed?.includes(i + 1)}
                className="compact"
                onClick={() => send("claim", { id: i + 1 })}
              >
                {d.claimed?.includes(i + 1) ? "✓ Получено" : "+50 €"}
              </button>
            </article>
          ),
        )}
      </section>
    </>
  );
}
export function Department({ d, busy, send }) {
  return (
    <section className="full">
      <h2>Состав и дисциплина</h2>
      {!d.roster?.length && "Других сотрудников пока нет"}
      {d.roster?.map((x) => {
        const target = x.id,
          f = faction(d, x.faction);
        return (
          <details key={x.id}>
            <summary>
              {x.nick} ·{" "}
              {x.blocked ? "В чёрном списке" : x.position || "Нет должности"} ·{" "}
              {f?.name || "Без фракции"}
            </summary>
            <small>Подтверждённое время по дням цикла · часы</small>
            <div className="chart">
              {x.trend.map((s, i) => (
                <div key={i} className="bar">
                  {(s / 3600).toFixed(1)}
                  <div
                    style={{ height: 3 + (75 * s) / Math.max(...x.trend, 1) }}
                  />
                  {i + 1}
                </div>
              ))}
            </div>
            {x.warnings?.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
            {!x.blocked && (
              <>
                {f && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const source = e.currentTarget;
                      if (await ask("Изменить звание " + x.nick + "?"))
                        send("rankup", {
                          target,
                          id: Number(
                            Object.fromEntries(new FormData(source)).id,
                          ),
                        });
                    }}
                  >
                    <select aria-label="Звание" name="id">
                      {f.ranks.map((v, i) => (
                        <option key={i} value={i + 1}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button disabled={busy}>Присвоить звание</button>
                  </form>
                )}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const source = e.currentTarget;
                    const op = (
                      e.nativeEvent as SubmitEvent
                    ).submitter?.getAttribute("value");
                    if (
                      op &&
                      (await ask(
                        (op === "ban"
                          ? "Закрыть доступ и снять права у "
                          : "Вынести выговор ") +
                          x.nick +
                          "?",
                      ))
                    )
                      send(
                        op,
                        { ...Object.fromEntries(new FormData(source)), target },
                        source,
                      );
                  }}
                >
                  <input
                    name="note"
                    minLength={3}
                    maxLength={500}
                    required
                    placeholder="Причина"
                  />
                  <div className="flex">
                    <button disabled={busy} className="soft" value="warn">
                      Выговор
                    </button>
                    {d.me.role === "owner" && (
                      <button value="ban" disabled={busy} className="danger">
                        В чёрный список
                      </button>
                    )}
                  </div>
                </form>
              </>
            )}
            {x.blocked && (
              <button
                disabled={busy}
                onClick={async () =>
                  (await ask("Открыть доступ " + x.nick + "?")) &&
                  send("unban", { target })
                }
              >
                Разблокировать
              </button>
            )}
          </details>
        );
      })}
    </section>
  );
}
