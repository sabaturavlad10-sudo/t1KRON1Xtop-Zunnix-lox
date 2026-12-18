import { useState } from "react";
import { Scale, TrendingUp, Wrench, Landmark } from "lucide-react";
import { ask } from "./Glass";

export function Cases({ rows, send, busy, review = false }) {
  return (
    <section className="full">
      <h2>
        <Scale size={19} /> {review ? "Апелляции" : "Взыскания и апелляции"}
      </h2>
      {!rows?.length && (
        <p>{review ? "Открытых обращений нет" : "Взысканий нет"}</p>
      )}
      {rows?.map((x) => (
        <article key={x.id}>
          <small>
            № {x.id} · {new Date(x.created).toLocaleDateString("ru-RU")}{" "}
            {x.nick}
          </small>
          <b>{x.note}</b>
          {review && <p>{x.body}</p>}
          {x.submitted ? (
            <p>
              {x.decision === "approved"
                ? "Взыскание отменено"
                : x.decision === "rejected"
                  ? "Отказ"
                  : "На рассмотрении"}{" "}
              {x.reply}
            </p>
          ) : review || x.eligible ? (
            <details>
              <summary>{review ? "Рассмотреть" : "Подать апелляцию"}</summary>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const decision = (
                    e.nativeEvent as SubmitEvent
                  ).submitter?.getAttribute("value");
                  const note = String(new FormData(form).get("reason")).trim();
                  if (note.length < 10) return;
                  if (
                    await ask(
                      review
                        ? decision === "approved"
                          ? "Отменить взыскание? Действующая блокировка по этому делу будет снята."
                          : "Оставить взыскание в силе?"
                        : "Отправить обращение владельцу? Повторная подача недоступна.",
                    )
                  ) {
                    await send(review ? "rule_appeal" : "appeal", {
                      id: x.id,
                      note,
                      ...(review ? { decision } : {}),
                    });
                  }
                }}
              >
                <label>
                  {review
                    ? "Обоснование решения"
                    : "Почему нужно пересмотреть решение"}
                  <textarea
                    required
                    minLength={10}
                    maxLength={800}
                    name="reason"
                    placeholder="От 10 до 800 символов"
                  />
                </label>
                <button value="approved" disabled={busy}>
                  {review ? "Отменить взыскание" : "Отправить обращение"}
                </button>
                {review && (
                  <button value="rejected" className="soft" disabled={busy}>
                    Оставить в силе
                  </button>
                )}
              </form>
            </details>
          ) : (
            <small>Закрыто</small>
          )}
        </article>
      ))}
    </section>
  );
}

export function Career({ c }) {
  if (!c) return null;
  const n = c.level,
    next = n && c.titles[n],
    hours = c.seconds / 3600;
  const need = [0, 5, 15, 30][n] || n * 10;
  return (
    <section>
      <small>Служебный путь</small>
      <h2>
        <TrendingUp size={18} /> {c.position}
      </h2>
      {next ? (
        <>
          <p>Следующее звание · {next}</p>
          <div className="row">
            Смены{" "}
            <b>
              {hours.toFixed(1)} / {need} ч
            </b>
          </div>
          <progress
            aria-label="Смены до повышения"
            max={need}
            value={Math.min(hours, need)}
          />
          <div className="row">
            Принятые отчёты{" "}
            <b>
              {c.reports} / {n * 2}
            </b>
          </div>
          <progress
            aria-label="Отчёты до повышения"
            max={n * 2}
            value={Math.min(c.reports, n * 2)}
          />
          <small>
            {hours >= need && c.reports >= n * 2
              ? "Можно обсудить повышение. "
              : ""}
            Ориентиры с даты зачисления. Решение принимает руководство.
          </small>
        </>
      ) : (
        <p>{n ? "Высшая ступень фракции" : "Индивидуальная должность"}</p>
      )}
    </section>
  );
}

export function Maintenance({ s, send, busy, update }) {
  const [text, set] = useState("");
  const verb = s.maintenance ? "Завершить техработы" : "Начать техработы";
  return (
    <section className="full">
      <h2>
        <Wrench size={18} /> Технические работы
      </h2>
      <p>
        {s.maintenance ? "Включены" : "Выключены"}. Для всех, кроме владельца,
        остаются просмотр, отметки о прочтении и апелляции. Работа сервера и
        расчёты продолжаются.
      </p>
      <label>
        Причина для журнала
        <input
          maxLength={200}
          value={text}
          onChange={(e) => set(e.target.value)}
          placeholder="Причина технических работ"
        />
      </label>
      <button
        className="soft"
        disabled={busy || text.trim().length < 5}
        onClick={async () => {
          if (await ask(verb + " для всего портала?")) {
            if (
              await send("maintenance", {
                id: s.revision,
                note: text.trim(),
                decision: s.maintenance ? "rejected" : "approved",
              })
            )
              set("");
            update();
          }
        }}
      >
        {verb}
      </button>
    </section>
  );
}

export function Treasury({ d, money }) {
  const f = d.flows,
    b = d.budget;
  if (!f || !b) return null;
  const shortage = Math.max(0, f.pending - b.free);
  return (
    <section className="full">
      <small>Финансы · текущий цикл</small>
      <h2>
        <Landmark size={19} /> Движение средств
      </h2>
      {[
        ["Зарплата за смены", f.wages],
        ["Премии за отчёты и задания", f.awards],
        ["Ручные премии", f.manual],
        ["Штрафы", f.fines],
        ["Резерв под одобренные выводы", b.cash - b.free],
        ["Ожидают одобрения", f.pending],
        ["Выдано в прошлом цикле", f.previous],
        ["Изменение выдач к прошлому циклу", (b.paid || 0) - f.previous],
      ].map(([k, v]) => (
        <article className="row" key={k}>
          {k}
          <b>{money(v)}</b>
        </article>
      ))}
      <p>
        {shortage
          ? "Для всех ожидающих заявок не хватает " + money(shortage)
          : "Свободной казны хватает на ожидающие заявки."}
      </p>
      <small>
        Сравниваем текущий неполный цикл с предыдущими 8 днями. Резерв и очередь
        показаны на данный момент.
      </small>
    </section>
  );
}
