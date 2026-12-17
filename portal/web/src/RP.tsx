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
  evidence: "Нужно доказательство",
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
const signal = {
  hamburg: "Emergency Hamburg обнаружена",
  other: "Другая игра",
  online: "В сети вне игры",
  offline: "Roblox показывает офлайн",
  unknown: "Статус недоступен",
  in_game: "Название игры скрыто",
};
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
export function ShiftList({ d, now }) {
  return (
    <section>
      <h2>Смены · текущий цикл</h2>
      {!d.shifts?.length && (
        <p>
          Смена появится здесь сразу после старта. Даже две минуты войдут в
          расчёт.
        </p>
      )}
      {d.shifts?.map((x) => {
        const start = Math.max(Date.parse(x.started), Date.parse(d.since) || 0),
          end = Math.min(
            Date.parse(x.ended) || now,
            Date.parse(x.started) + 43200000,
          );
        const seconds = Math.max(0, Math.floor((end - start) / 1000));
        return (
          <article key={x.id}>
            <div className="row">
              <b>
                {x.name} · №{x.id}
              </b>
              <span>{status[x.status]}</span>
            </div>
            <small>
              {stamp(x.started)} {x.ended && " — " + stamp(x.ended)} ·{" "}
              {x.automatic ? "Авто" : "Вручную"}
            </small>
            <p>
              {duration(seconds)} ·{" "}
              {x.status === "approved" ? "Заработано" : "Оценка"}{" "}
              {money(
                x.status === "rejected"
                  ? 0
                  : Math.round((seconds * x.rate) / 3600),
              )}
            </p>
            <small>
              {money(x.rate)}/ч {x.festive && " · ❄ ×1,5"}{" "}
              {x.signal && " · " + signal[x.signal]}
            </small>
            {x.note}
          </article>
        );
      })}
      <small>
        В расчёт идут одобренные секунды этого цикла. Баланс пополняется раз в 8
        дней.
      </small>
    </section>
  );
}
export function Tracking({ d, send, busy, go }) {
  const enabled = d.tracking?.enabled;
  const active = d.shifts?.some((x) => x.status === "active");
  const unavailable = ["auth", "unavailable"].includes(d.presence_health);
  const launch = () => {
    const url = "https://www.roblox.com/games/7711635737/Emergency-Hamburg";
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.initData) tg.openLink(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };
  return !d.me.faction ? (
    <>
      <p>Для смены нужно назначение во фракцию.</p>
      <button onClick={go}>Выбрать фракцию</button>
    </>
  ) : (
    <article>
      <div className="row">
        <b>Emergency Hamburg</b>
        <button
          className="soft compact"
          disabled={busy}
          onClick={async () => {
            if (active || (await send("start"))) launch();
          }}
        >
          {active ? "Открыть игру ↗" : "Начать смену и открыть игру ↗"}
        </button>
      </div>
      {unavailable && (
        <p>
          {d.presence_health === "auth"
            ? "Roblox требует авторизацию для проверки статуса."
            : "Roblox временно не отвечает."}{" "}
          {active
            ? "Таймер идёт. Завершите смену вручную."
            : "Запустите смену кнопкой выше."}
        </p>
      )}
      <div className="row">
        <small>Автостарт при доступном статусе</small>
        <button
          className="soft compact"
          disabled={busy || (!enabled && unavailable)}
          onClick={() =>
            send("track", { decision: enabled ? "rejected" : "approved" })
          }
        >
          {enabled ? "Выключить" : "Включить"}
        </button>
      </div>
      <p>
        {unavailable
          ? "Автостарт недоступен"
          : enabled
            ? signal[d.tracking.signal] || "Ожидаем статус Roblox"
            : "Автостарт выключен"}
      </p>
      <small>
        Если игра скрыта, начните вручную. При входе выберите сервер
        ChernihivRP. После выхода из игры приложите доказательство участия на
        нашем сервере. Отключение автостарта не завершает смену.
      </small>
    </article>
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
          <b>{mode === "hours" ? duration(x.seconds) : money(x.amount)}</b>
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
        <small>До полуночи по Киеву · после одобрения</small>
        {["Завершить смену от 30 минут", "Отправить отчёт"].map((name, i) => (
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
        ))}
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
