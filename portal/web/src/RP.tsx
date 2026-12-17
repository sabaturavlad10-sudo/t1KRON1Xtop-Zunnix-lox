import { useEffect, useState } from "react";
import {
  Crown,
  Copy,
  UsersRound,
  ChevronRight,
  Gift,
  Medal,
} from "lucide-react";
import { Crest } from "./Winter";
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
  pending: "На проверке",
  approved: "Одобрено",
  rejected: "Отклонено",
  active: "На смене",
};
const fieldData = (e) => Object.fromEntries(new FormData(e.currentTarget));
const stamp = (s) =>
  new Date(s).toLocaleString("ru", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const faction = (d, id) => d.factions.find((f) => f.id === id);
export function Factions({ d, send, busy }) {
  const [open, O] = useState(0);
  const applied = d.applications?.find(
    (a) => a.kind === "join" && a.status === "pending",
  );
  return (
    <section>
      <h2>Фракции</h2>
      <small>На смене / всего сотрудников</small>
      {d.factions.map((f) => (
        <article key={f.id}>
          <div className="row">
            <div className="line">
              <Crest id={f.id} />
              <div>
                <b>{f.name}</b>
                <small>
                  {money(f.rate)}/ч {d.festive && " · ×1,5"}
                </small>
              </div>
            </div>
            <span className="line">
              <UsersRound size={15} />
              {f.online || 0} / {f.total || 0}
            </span>
          </div>
          <small className="ladder">{f.ranks?.join("  ·  ")}</small>
          {d.me.faction === f.id ? (
            <span>✓ Ваша фракция</span>
          ) : (
            <button
              className="soft compact"
              disabled={!!applied || !!d.me.faction}
              onClick={() => O(open === f.id ? 0 : f.id)}
            >
              {applied?.faction === f.id
                ? "На проверке"
                : d.me.faction
                  ? "Перевод через администрацию"
                  : open === f.id
                    ? "Свернуть"
                    : "Подать заявку"}
            </button>
          )}
          {open === f.id && !d.me.faction && !applied && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await send("apply", { ...fieldData(e), id: f.id })) O(0);
              }}
            >
              <label>
                Подтверждённый ник Roblox
                <input readOnly value={d.me.nick} />
              </label>
              <label>
                Возраст в годах
                <input name="age" type="number" min={1} max={100} required />
              </label>
              <textarea
                name="experience"
                required
                minLength={2}
                maxLength={600}
                placeholder="Опыт в RP"
              />
              <textarea
                name="note"
                required
                minLength={5}
                maxLength={800}
                placeholder="Почему выбрали эту фракцию?"
              />
              <label>
                Ссылка на профиль Telegram или Discord
                <input
                  type="url"
                  required
                  name="contact"
                  pattern="https://(t[.]me/[A-Za-z0-9_]{5,32}|discord[.]com/users/[0-9]{15,22})"
                  placeholder="https://t.me/username"
                />
              </label>
              <small>
                Подойдёт и https://discord.com/users/ID. Анкету увидят владелец
                и лидер фракции. Не указывайте настоящее имя или адрес.
              </small>
              <button disabled={busy}>Отправить анкету</button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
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
            {faction(d, a.faction)?.name} ·{" "}
            {a.kind === "join" ? "Вступление" : "Отпуск"}
          </b>
          <small>
            {a.first_day && a.first_day + " — " + a.last_day} ·{" "}
            {status[a.status]}
          </small>
          {a.reply}
        </article>
      ))}
      {d.me.faction &&
        !d.applications?.some(
          (a) => a.kind === "leave" && a.status === "pending",
        ) && (
          <details>
            <summary>Запросить отпуск</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(
                  "vacation",
                  { ...fieldData(e), id: d.me.faction },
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
            {a.nick} · {a.kind === "join" ? "Вступление" : "Отпуск"}
          </h2>
          {a.kind === "join" ? (
            <>
              <p>
                Возраст · {a.age}
                <br />
                Опыт · {a.experience}
              </p>
              <a href={a.contact} target="_blank" rel="noreferrer">
                Профиль для связи ↗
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
              onSubmit={(e) => {
                e.preventDefault();
                let decision = (
                  e.nativeEvent as SubmitEvent
                ).submitter.getAttribute("value");
                if (
                  decision &&
                  confirm(
                    (decision === "approved" ? "Одобрить" : "Отклонить") +
                      " заявку " +
                      a.nick +
                      "?",
                  )
                )
                  send("decide", { ...fieldData(e), id: a.id, decision });
              }}
            >
              <input
                name="note"
                maxLength={500}
                placeholder="Комментарий к решению"
              />
              <div className="flex">
                <button disabled={busy} value="approved">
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
  unpaired: "Наблюдатель не подключён",
  waiting: "Ожидаем первую проверку",
  disconnected: "Наблюдатель не в сети",
  auth: "Нужен вход в Roblox на устройстве наблюдателя",
  limited: "Roblox ограничил частоту запросов",
  error: "Roblox временно недоступен",
  unknown: "Нет данных от Roblox",
  unassigned: "Нет назначения во фракцию",
  vacation: "Отпуск · учёт приостановлен",
  hidden: "Roblox скрывает название игры",
  hamburg: "В игре · Emergency Hamburg",
  away: "Emergency Hamburg не обнаружена",
};
function statusOf(d) {
  return !d.me.faction ? "unassigned" : d.monitor?.status || "waiting";
}
export function SessionSummary({ d }) {
  const mode = statusOf(d),
    on = mode === "hamburg",
    seconds = d.ranking?.mine?.seconds || 0;
  const history = d.shifts?.some(
    (s) => s.status === "approved" || s.status === "active",
  );
  return (
    <>
      <small>Текущий цикл · 8 дней</small>
      <h1 className="hours">
        {history ? duration(seconds) : "Нет учтённых сессий"}
      </h1>
      <p>
        Прогноз зарплаты · <b>{history ? money(d.forecast) : "—"}</b>
      </p>
      <div
        className={
          "monitor " + (on ? "online" : mode === "away" ? "idle" : "paused")
        }
        role="status"
      >
        <span className="dot" />
        {signals[mode] || signals.unknown}
      </div>
      {d.monitor?.checked && (
        <small>Последняя проверка · {stamp(d.monitor.checked)}</small>
      )}
    </>
  );
}
export function Tracking({ d, go, setup }) {
  const mode = statusOf(d);
  return (
    <>
      <SessionSummary d={d} />
      <article>
        {mode === "hamburg" ? (
          <p>
            Время и прогноз обновляются с каждой отметкой Roblox. Сессия
            закроется автоматически.
          </p>
        ) : mode === "away" ? (
          <p>
            Учёт включён. Если вы уже играете, проверьте, кому виден ваш статус
            Roblox.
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
          <p>
            Ожидаем данные от наблюдателя сервера. Уже учтённое время сохранено.
          </p>
        )}
        <small>
          Считаем присутствие в Emergency Hamburg по видимому статусу Roblox. Он
          не подтверждает конкретный приватный сервер или активность за
          клавиатурой.
        </small>
      </article>
      {d.me.role === "owner" && (
        <button className="soft" onClick={setup}>
          Настройки автоучёта →
        </button>
      )}
    </>
  );
}
export function Observer({ d, post, load }) {
  const [code, C] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => C(""), 300000);
    return () => clearTimeout(t);
  }, [code]);
  async function change(op) {
    B(true);
    M("");
    try {
      const x = await post(op);
      C(x.code || "");
      await load();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <>
      <section>
        <small>ТОЛЬКО ВЛАДЕЛЕЦ</small>
        <h2>Подключение наблюдателя</h2>
        <p>
          {d.monitor?.paired
            ? "Устройство привязано"
            : "Нет привязанного устройства"}
        </p>
        {d.monitor?.last && (
          <small>Последний пакет · {stamp(d.monitor.last)}</small>
        )}
        <ol>
          <li>
            С компьютера скачайте и распакуйте{" "}
            <a href="/observer.zip" download>
              расширение ChernihivRP
            </a>
            .
          </li>
          <li>
            В Chrome откройте <b>chrome://extensions</b>. Включите режим
            разработчика и нажмите «Загрузить распакованное расширение».
            Выберите папку с manifest.json.
          </li>
          <li>
            В этом же профиле браузера войдите на roblox.com. Откройте
            расширение и вставьте код ниже.
          </li>
        </ol>
        <button disabled={busy} onClick={() => change("pair_device")}>
          Получить код на 5 минут
        </button>
        {code && (
          <article>
            <small>Только для вашего расширения. Не пересылайте код.</small>
            <p className="paircode">{code}</p>
            <button
              className="soft"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  M("Скопировано");
                } catch {
                  M("Выделите код и скопируйте вручную");
                }
              }}
            >
              Скопировать код
            </button>
          </article>
        )}
        {msg && <p>{msg}</p>}
        {(code || d.monitor?.paired) && (
          <button
            disabled={busy}
            className="danger"
            onClick={() =>
              confirm(
                "Отключить наблюдателя и закрыть сессии по последней отметке?",
              ) && change("revoke_device")
            }
          >
            Отозвать доступ и код
          </button>
        )}
      </section>
      <section>
        <h2>Как ведётся учёт</h2>
        <p>
          Оставьте Chrome запущенным. Расширение проверяет назначенных
          сотрудников примерно раз в 30 секунд. Устанавливать его игрокам не
          нужно.
        </p>
        <p>
          Если браузер отключён более 85 секунд, учёт останавливается по
          последней отметке. Невидимый статус или ошибки Roblox не дают
          оплачиваемого времени.
        </p>
        <p>
          Связать можно один доверенный браузер. Новая привязка заменит старую.
          Пароль и cookie Roblox не отправляются на портал.
        </p>
        <small>
          Расширение передаёт Roblox ID, статус игры и хеш игрового сервера.
          Предупредите участников об учёте. Видимость игры зависит от их
          настроек приватности.
        </small>
      </section>
    </>
  );
}
export function ShiftList({ d }) {
  return (
    <section>
      <h2>Сессии за цикл</h2>
      {!d.shifts?.length && (
        <p>После первого обнаруженного входа здесь появится сессия.</p>
      )}
      {d.shifts?.map((x) => (
        <article key={x.id}>
          <div className="row">
            <b>
              {x.name} · №{x.id}
            </b>
            <span>{x.status === "approved" ? "Учтено" : status[x.status]}</span>
          </div>
          <small>
            {stamp(x.started)} — {x.ended ? stamp(x.ended) : "сейчас"}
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
          {x.note}
        </article>
      ))}
      <small>
        Учитываются секунды в пределах текущего цикла. Зарплата поступает на
        баланс раз в 8 дней.
      </small>
    </section>
  );
}
function Avatar({ x }) {
  return x.avatar ? (
    <img className="face" alt="" src={x.avatar} />
  ) : (
    <span className="face">{x.nick?.slice(0, 1)}</span>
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
  const row = (x, mine = false) => {
    const place = mode === "hours" ? x.hours_rank : x.money_rank,
      active = selected === (mine ? "me" : x.nick);
    return (
      <div className={mine ? "personal" : "score"} key={x.nick}>
        <button
          className={"rankrow place" + place}
          onClick={() => {
            S(active ? "" : mine ? "me" : x.nick);
            C("");
          }}
        >
          <span className="place">
            {place <= 3 ? <Crown size={19} /> : null}
            {place}
          </span>
          <Avatar x={x} />
          <div>
            <b>{mine ? "Твоё место" : x.nick}</b>
            <small>
              {x.faction || "Без фракции"}{" "}
              {x.badges?.map((v) => v.split(" ")[0]).join(" ")}
            </small>
          </div>
          <b>
            {mode === "hours"
              ? x.seconds
                ? duration(x.seconds)
                : "—"
              : money(x.amount)}
          </b>
          <ChevronRight size={15} />
        </button>
        {active && (
          <article>
            <b>
              {x.nick} · {x.position || "Нет должности"}
            </b>
            <p>
              {x.faction} · За всё время {duration(x.lifetime)}
            </p>
            <p>{x.badges?.join(" · ")}</p>
            <button
              className="soft compact"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(x.nick);
                  C("Ник скопирован");
                } catch {
                  C("Выделите ник для копирования");
                }
              }}
            >
              <Copy size={14} /> {copied || "Скопировать ник"}
            </button>
          </article>
        )}
      </div>
    );
  };
  return (
    <section className="full leaders">
      <div className="row">
        <h2>Топ-10</h2>
        <div className="tabs">
          <button
            className={mode === "hours" ? "on" : ""}
            onClick={() => H("hours")}
          >
            По часам
          </button>
          <button
            className={mode === "money" ? "on" : ""}
            onClick={() => H("money")}
          >
            По деньгам
          </button>
        </div>
      </div>
      <p>
        {mode === "hours"
          ? "Подтверждённое время · текущие 8 дней"
          : "Текущий баланс · €"}
      </p>
      {rank?.[mode]?.map((x) => row(x))}
      {rank?.mine && row(rank.mine, true)}
    </section>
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
      <section className="full">
        <details>
          <summary>Уведомления · {d.notices?.length || 0}</summary>
          {d.notices?.map((x) => (
            <article key={x.id}>
              <small>{stamp(x.posted)}</small>
              {x.msg}
            </article>
          ))}
        </details>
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
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (confirm("Изменить звание " + x.nick + "?"))
                        send("rankup", { target, id: Number(fieldData(e).id) });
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
                  onSubmit={(e) => {
                    e.preventDefault();
                    const op = (
                      e.nativeEvent as SubmitEvent
                    ).submitter.getAttribute("value");
                    if (
                      op &&
                      confirm(
                        (op === "ban"
                          ? "Закрыть доступ и снять права у "
                          : "Вынести выговор ") +
                          x.nick +
                          "?",
                      )
                    )
                      send(op, { ...fieldData(e), target }, e.currentTarget);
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
                onClick={() =>
                  confirm("Открыть доступ " + x.nick + "?") &&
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
