import { Portrait, ask } from "./Glass";
import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Brand, Scenery } from "./Winter";
const roles = {
  owner: "Владелец",
  admin: "Администратор",
  leader: "Руководитель",
  accountant: "Бухгалтер",
  player: "Игрок",
};
const date = (s) => new Date(s).toLocaleDateString("ru-RU");
export function Staff({ d, send, busy }) {
  const [search, S] = useState("");
  const [unit, filterUnit] = useState("all");
  const owner = d.me.role === "owner";
  return (
    <section className="full">
      <h2>Сотрудники · {d.staff?.length || 0}</h2>
      <input
        type="search"
        placeholder="Ник, Telegram ID или должность"
        value={search}
        onChange={(e) => S(e.target.value)}
      />
      <select
        aria-label="Состав фракции"
        value={unit}
        onChange={(e) => filterUnit(e.target.value)}
      >
        <option value="all">Все сотрудники</option>
        <option value="none">Без назначения</option>
        {d.factions.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {d.staff
        ?.filter(
          (x) =>
            unit === "all" ||
            (unit === "none" ? !x.faction : x.faction === Number(unit)),
        )
        .filter((x) =>
          [x.nick, x.id, x.position]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
        )
        .map((x) => {
          const target = x.id,
            other = target !== d.me.id && x.role !== "owner",
            edit = owner || (other && x.role === "player");
          return (
            <details key={[target, x.role, x.faction, x.position].join("/")}>
              <summary>
                {x.nick} ·{" "}
                {d.factions.find((f) => f.id === x.faction)?.name ||
                  "Без фракции"}
                <small>
                  {roles[x.role]} · ID {target}{" "}
                  {x.position && " · " + x.position}
                </small>
              </summary>
              {edit && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const p = new FormData(e.currentTarget);
                    if (
                      !x.faction ||
                      (await ask(
                        "Изменить назначение и перевыпустить удостоверение " +
                          x.nick +
                          "?",
                      ))
                    )
                      send("staff", {
                        target,
                        id: Number(p.get("id")),
                        note: String(p.get("note")).trim(),
                      });
                  }}
                >
                  <label>
                    Фракция
                    <select required name="id" defaultValue={x.faction || ""}>
                      <option value="" disabled>
                        Выберите фракцию
                      </option>
                      {d.factions.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Должность
                    <input
                      name="note"
                      required
                      maxLength={80}
                      defaultValue={x.position || "Сотрудник"}
                    />
                  </label>
                  <button disabled={busy}>Сохранить назначение</button>
                </form>
              )}
              {owner && other && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const role = String(
                      new FormData(e.currentTarget).get("role"),
                    );
                    if (
                      role !== x.role &&
                      (await ask(x.nick + " → " + roles[role] + "?"))
                    )
                      send("access", { target, role });
                  }}
                >
                  <select aria-label="Роль" name="role" defaultValue={x.role}>
                    {Object.keys(roles)
                      .slice(1)
                      .map((r) => (
                        <option key={r} value={r}>
                          {roles[r]}
                        </option>
                      ))}
                  </select>
                  <button className="soft" disabled={busy}>
                    Изменить права
                  </button>
                </form>
              )}
              {edit && other && (x.faction || x.role !== "player") && (
                <button
                  disabled={busy}
                  className="danger"
                  onClick={async () =>
                    (await ask(
                      "Уволить " +
                        x.nick +
                        "? Удостоверение и права будут отозваны. Баланс сохранится.",
                    )) && send("dismiss", { target })
                  }
                >
                  Уволить
                </button>
              )}
            </details>
          );
        })}
    </section>
  );
}
export function Mailing({ d, busy, send }) {
  const [body, B] = useState(""),
    [id, I] = useState("");
  const audience = id
    ? d.factions.find((f) => f.id === Number(id))?.name
    : "Все фракции";
  const count =
    d.staff?.filter((x) => x.faction && (!id || x.faction === Number(id)))
      .length || 0;
  return (
    <>
      <section>
        <h2>Объявление в Telegram</h2>
        <select
          aria-label="Получатели"
          value={id}
          onChange={(e) => I(e.target.value)}
        >
          <option value="">Все фракции</option>
          {d.factions.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <textarea
          maxLength={3000}
          placeholder="Текст объявления"
          value={body}
          onChange={(e) => B(e.target.value)}
        />
        <article>
          <small>
            Предпросмотр · {audience} · {count} чел.
          </small>
          <b>ChernihivRP · Объявление</b>
          <p style={{ whiteSpace: "pre-wrap" }}>{body.trim()}</p>
        </article>
        <button
          disabled={busy || !count || !body.trim()}
          onClick={async () => {
            if (
              await ask(
                "Отправить объявление в Telegram? Группа «" + audience + "»",
              )
            ) {
              if (
                await send("broadcast", {
                  note: body.trim(),
                  ...(id ? { id: Number(id) } : {}),
                })
              )
                B("");
            }
          }}
        >
          Отправить · {count}
        </button>
      </section>
      <section>
        <h2>Последние рассылки</h2>
        {!d.mailings?.length && "Рассылок ещё нет"}
        {d.mailings?.map((x) => (
          <article key={x.id}>
            <small>
              {date(x.created)} · Отправлено {x.delivered} из {x.recipients}
            </small>
            {x.body}
          </article>
        ))}
      </section>
    </>
  );
}
export function Slips({ d, money }) {
  return (
    <section className="full">
      <h2>Расчётные листы</h2>
      <small>По дате операции за последние 12 циклов с движением средств</small>
      {!d.slips?.length && <p>Здесь появятся начисления и списания.</p>}
      {d.slips?.map((x) => (
        <details key={x.c}>
          <summary>
            Цикл с {date(x.start)} · {money(x.delta)}
          </summary>
          {Object.entries({
            salary: "За смены",
            bonus: "Премии",
            penalties: "Штрафы",
            paid: "Вывод в игру",
          }).map(([k, label]) => (
            <div key={k} className="row">
              {label}
              <span>{money(x[k])}</span>
            </div>
          ))}
        </details>
      ))}
    </section>
  );
}
export function Stats({ d, money }) {
  const max = Math.max(1, ...d.chart.map((x) => x.total));
  return (
    <>
      <section>
        <small>Текущий цикл</small>
        <h2>Сводка за 8 дней</h2>
        {[
          [
            "Сотрудники на смене",
            d.monitor?.health === "ok" ? d.stats.online : "—",
          ],
          ["Подтверждённые аккаунты", d.stats.people],
          ["Начислено", money(d.stats.earned)],
          ["Балансы", money(d.budget.total)],
          ["Свободно в казне", money(d.budget.free)],
        ].map(([label, n]) => (
          <article key={label} className="row">
            {label}
            <span>{n}</span>
          </article>
        ))}
      </section>
      <section>
        <small>Выводы в игру по дням цикла</small>
        <h2>{money(d.budget.paid)}</h2>
        <div className="chart">
          {d.chart.map((x) => (
            <div key={x.day} className="bar" title={money(x.total)}>
              {(x.total / 100).toLocaleString("ru", { notation: "compact" })}
              <div style={{ height: 3 + (110 * x.total) / max }} />
              {x.day}
            </div>
          ))}
        </div>
        <details>
          <summary>Суммы по дням</summary>
          {d.chart.map((x) => (
            <div className="row" key={x.day}>
              День {x.day}
              <span>{money(x.total)}</span>
            </div>
          ))}
        </details>
      </section>
    </>
  );
}
export function Credential({ d, money }) {
  const [visible, toggle] = useState(false);
  const c = d.credential;
  return (
    <section>
      <h2>Служебное удостоверение</h2>
      {c ? (
        <>
          <div className="icePass">
            <div className="personHit">
              <Portrait x={d.me} />
              <div>
                <b>✓ Roblox · Подключено</b>
                <small>ID {d.me.roblox}</small>
              </div>
            </div>
            <div className="credential row">
              <div>
                <small>
                  CHERNIHIV RP /{" "}
                  {d.factions.find((x) => x.id === d.me.faction)?.name}
                </small>
                <h2>{d.me.nick}</h2>
                {c.position}
                <small>Выдано {date(c.issued)}</small>
              </div>
              <QRCodeSVG
                marginSize={4}
                size={116}
                value={location.origin + "/?card=" + c.token}
              />
            </div>
            <small>
              Трекер ·{" "}
              {d.monitor?.status === "not_friends"
                ? "нужна дружба"
                : d.monitor?.health === "ok"
                  ? "на связи"
                  : "нет сигнала"}
            </small>
            <button
              className="soft"
              aria-pressed={visible}
              onClick={() => toggle(!visible)}
            >
              {visible
                ? money(d.me.available) + " · Скрыть"
                : "Показать доступный баланс"}
            </button>
          </div>
          <small>По QR-коду видны ник, фракция, должность и дата выдачи.</small>
        </>
      ) : (
        <p>Появится после назначения во фракцию.</p>
      )}
    </section>
  );
}
export function CardCheck({ token }) {
  const [card, C] = useState<any>(null),
    [msg, M] = useState("Проверяем удостоверение…");
  useEffect(() => {
    fetch("/credential/" + encodeURIComponent(token))
      .then(async (r) => {
        if (r.ok) C(await r.json());
        else
          M(
            r.status === 404 || r.status === 422
              ? "Удостоверение недействительно"
              : "Проверка временно недоступна",
          );
      })
      .catch(() => M("Ошибка соединения"));
  }, [token]);
  return (
    <main>
      <Brand />
      <section className="welcome">
        <Scenery />
        {card ? (
          <>
            <span>✓ Удостоверение действительно</span>
            <h1>{card.nick}</h1>
            {card.faction} · {card.position}
            <small>Выдано {date(card.issued)}</small>
          </>
        ) : (
          msg
        )}
      </section>
    </main>
  );
}
