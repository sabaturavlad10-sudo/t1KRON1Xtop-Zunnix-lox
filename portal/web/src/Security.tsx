import { Maintenance } from "./Operations";
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  DatabaseBackup,
  RefreshCw,
  CircleCheck,
  TriangleAlert,
  LockKeyhole,
  History,
} from "lucide-react";
import { ask } from "./Glass";

const stamp = (time) =>
  time
    ? new Date(time).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "нет данных";
const actions = {
  pause: "Пауза",
  resume: "Возобновление",
  process: "Заявка на вывод",
  access: "Права доступа",
  cash: "Казна",
  review: "Проверка отчёта",
  bonus: "Изменение баланса",
};
function Line({ ok, label, value }) {
  const Icon = ok ? CircleCheck : TriangleAlert;
  return (
    <div className="guardLine">
      <Icon size={17} color={ok ? "var(--mint)" : "var(--gold)"} />
      <div>
        {label}
        <small>{value}</small>
      </div>
    </div>
  );
}

export function Security({ post, send, busy, paused }) {
  const [s, set] = useState<any>(null),
    [error, fail] = useState(""),
    [version, reload] = useState(0),
    [note, edit] = useState("");
  useEffect(() => {
    let active = true;
    fail("");
    set(null);
    post("security")
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [version, paused]);
  const update = () => reload((v) => v + 1);
  if (!s)
    return (
      <section className="full" role="status">
        {error || "Сверяем журнал операций…"}
        {error && <button onClick={update}>Повторить</button>}
      </section>
    );
  const recent = s.intact && Date.now() - Date.parse(s.snapshot) < 36 * 3600000;
  const observer = s.observer || {};
  const alive = Date.now() - Date.parse(observer.last) < 120000;
  const action = s.paused ? "Возобновить операции" : "Приостановить операции";
  return (
    <>
      <section className="full row">
        <div>
          <h2>
            <ShieldCheck size={21} /> Центр безопасности
          </h2>
          <small>Только для владельца · данные на момент проверки</small>
        </div>
        <button
          className="soft compact"
          aria-label="Обновить проверки"
          onClick={update}
          disabled={busy}
        >
          <RefreshCw size={17} />
        </button>
      </section>
      <section>
        <h2>
          <LockKeyhole size={19} /> Экономика
        </h2>
        <Line
          ok={!s.paused}
          label={s.paused ? "Операции приостановлены" : "Операции разрешены"}
          value={"Изменено " + stamp(s.changed)}
        />
        <Line
          ok={!s.errors}
          label="Балансы и журнал"
          value={s.errors ? "Расхождений: " + s.errors : "Суммы совпадают"}
        />
        <Line
          ok={!s.stuck}
          label={"В очереди на вывод · " + s.waiting}
          value={
            s.stuck
              ? "Нужен другой исполнитель для заявок: " + s.stuck
              : "Нет заявок без исполнителя"
          }
        />
        <p>
          Лимит премий за отчёты для каждого руководителя — 15 000 € в сутки.
          Сброс в 00:00 UTC.
        </p>
        <p>
          Пауза блокирует выплаты, изменение ставок и начисления. Смены
          продолжаются. После снятия паузы расчёт зарплат продолжится
          автоматически.
        </p>
        <label>
          Причина для аудита
          <input
            maxLength={200}
            value={note}
            onChange={(e) => edit(e.target.value)}
            placeholder="Не менее 5 символов"
          />
        </label>
        <button
          className={s.paused ? "" : "danger"}
          disabled={busy || note.trim().length < 5}
          onClick={async () => {
            if (await ask(action + " для всех сотрудников?")) {
              if (
                await send(s.paused ? "resume" : "pause", {
                  id: s.revision,
                  note: note.trim(),
                })
              )
                edit("");
              update();
            }
          }}
        >
          {action}
        </button>
      </section>
      <section>
        <h2>
          <DatabaseBackup size={19} /> Данные и доступ
        </h2>
        <Line
          ok={recent}
          label={"Снимки в базе · " + s.snapshots}
          value={
            stamp(s.snapshot) +
            (recent
              ? " · сумма SHA-256 совпала"
              : " · проверьте дату и целостность")
          }
        />
        <p>
          Хранятся 7 дней внутри Supabase. Для восстановления при потере проекта
          нужна отдельная копия базы и файлов.
        </p>
        <Line
          ok={!s.rlsIssues}
          label="Таблицы портала"
          value={
            s.rlsIssues
              ? "Проверьте права: " + s.rlsIssues
              : "RLS включена, прямая запись закрыта"
          }
        />
        <Line
          ok={s.private}
          label="Хранилище доказательств"
          value={s.private ? "Закрытый доступ" : "Проверьте доступ"}
        />
        <Line
          ok={!s.oldJobs}
          label="Очередь Telegram"
          value={"Ждут более 10 мин: " + s.oldJobs}
        />
        <Line
          ok={alive}
          label="Облачный наблюдатель"
          value={"Последний сигнал · " + stamp(observer.last)}
        />
        <Line
          ok={
            alive &&
            observer.health === "ok" &&
            (observer.linked || observer.roster)
          }
          label="Источник смен"
          value={
            !observer.linked && !observer.roster
              ? "Нет подключения к Roblox или списку сервера"
              : alive && observer.health === "ok"
                ? "Получаем данные"
                : "Проверьте автоучёт"
          }
        />
      </section>
      <Maintenance {...{ s, send, busy, update }} />
      <section className="full">
        <h2>
          <History size={19} /> Последние действия
        </h2>
        {s.lastActions?.map((a, i) => (
          <div className="guardLine" key={i}>
            <div>
              {actions[a.action] || a.action}
              <small>
                {stamp(a.ts)} · ID {a.actor}
              </small>
            </div>
          </div>
        )) || <p>Записей пока нет</p>}
      </section>
    </>
  );
}
