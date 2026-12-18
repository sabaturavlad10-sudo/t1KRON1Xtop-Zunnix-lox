import { Access } from "./Access";
import { People } from "./Tracker";
import { ask } from "./Glass";
import { useEffect, useState } from "react";
import {
  Crown,
  UsersRound,
  Radio,
  ArrowLeft,
  ArrowUpRight,
  Search,
  Snowflake,
  ChevronRight,
} from "lucide-react";
import { Crest, Scenery } from "./Winter";
import { Forms } from "./RP";

const mission = {
  СБУ: "Безопасность и спецоперации",
  НПУ: "Патрулирование и охрана порядка",
  ДБР: "Расследование должностных преступлений",
  ДСНС: "Спасательные операции и тушение пожаров",
  СУД: "Слушания и вынесение решений",
  АДВОКАТ: "Защита интересов граждан",
  ПРОКУРАТУРА: "Надзор и поддержание обвинения",
};
const tint = [
  "#87ddec",
  "#7decc2",
  "#82caff",
  "#bea6ff",
  "#ffa584",
  "#ffda87",
  "#89f0ff",
  "#ffb4d7",
];
const pay = (n) =>
  (n / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " €";
export function Leaders({ f }) {
  return (
    <div className="heads">
      <Crown size={16} />{" "}
      <div>
        Лидер{f.leaders?.length > 1 ? "ы" : ""} ·{" "}
        {f.leaders?.length
          ? f.leaders.map((l) => (
              <a
                key={l.roblox}
                href={"https://www.roblox.com/users/" + l.roblox + "/profile"}
                target="_blank"
                rel="noopener noreferrer"
              >
                {l.nick} <ArrowUpRight size={15} />{" "}
              </a>
            ))
          : "не назначен"}
      </div>
    </div>
  );
}
export function Appoint({ f, d, send, busy }) {
  const candidates = (d.staff || []).filter(
    (s) => s.faction === f.id && s.role === "player",
  );
  return (
    <>
      <Leaders f={f} />
      {d.me.role === "owner" &&
        (candidates.length ? (
          <form
            key={candidates.map((x) => x.id).join("-")}
            onSubmit={async (e) => {
              e.preventDefault();
              const target = Number(
                new FormData(e.currentTarget).get("candidate"),
              );
              const person = candidates.find((c) => c.id === target);
              if (
                person &&
                (await ask(
                  "Назначить " +
                    person.nick +
                    " лидером " +
                    f.name +
                    "? Он сможет рассматривать заявки и управлять составом.",
                ))
              )
                send("access", { target, role: "leader" });
            }}
          >
            <label>
              Новый лидер
              <select name="candidate" required defaultValue="">
                <option disabled value="">
                  Выберите сотрудника
                </option>
                {candidates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nick}
                  </option>
                ))}
              </select>
            </label>
            <button className="soft" disabled={busy}>
              Назначить лидера
            </button>
          </form>
        ) : (
          <small>
            Для назначения лидера сначала добавьте игрока в состав через
            «Сотрудники».
          </small>
        ))}
    </>
  );
}
export function Factions({
  initialPage = 0,
  post,
  d,
  send,
  busy,
  children,
  manage,
}) {
  const [page, setPage] = useState(initialPage),
    [scope, setScope] = useState("all"),
    [search, filter] = useState(""),
    [selected, select] = useState(0);
  const synced = d.monitor?.health === "ok";
  const me = d.me,
    list = d.factions || [],
    mine = list.find((x) => x.id === me.faction),
    active = list.find((x) => x.id === selected);
  const pending = d.applications?.find(
    (a) => a.kind === "join" && a.status === "pending",
  );
  const match = list
    .filter(
      (f) =>
        scope === "all" ||
        (scope === "staff"
          ? f.total > 0
          : scope === "heads"
            ? f.leaders?.length
            : scope === "vacant"
              ? !f.leaders?.length
              : scope === "mine"
                ? f.id === me.faction
                : f.online > 0 && synced),
    )
    .filter((f) =>
      [f.name, mission[f.name], ...(f.leaders || []).map((l) => l.nick)]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.id === me.faction) - Number(a.id === me.faction));
  const change = (n) => {
    select(0);
    setPage(n);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    if (selected) window.scrollTo(0, 0);
  }, [selected]);
  const mayApply = !me.faction || me.role === "player";
  if (active && mayApply && !pending && me.faction !== selected)
    return (
      <section className="full enroll">
        <button className="back soft" onClick={() => select(0)}>
          <ArrowLeft size={17} /> Все фракции
        </button>
        <div className="line">
          <Crest id={active.id} />
          <h2>
            {mine ? "Перевод в " : "Вступление в "}
            {active.name}
          </h2>
        </div>
        <Leaders f={active} />
        {mine && (
          <p>
            До одобрения вы остаётесь в {mine.name}. После перевода получите
            новое удостоверение и звание «{active.ranks?.[0]}». Баланс и история
            сохранятся.
          </p>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            const contact = String(values.contact)
              .trim()
              .replace(/^@/, "https://t.me/");
            if (await send("apply", { ...values, contact, id: active.id }))
              change(1);
          }}
        >
          <label>
            Подтверждённый ник Roblox
            <input readOnly value={me.nick} />
            <small>Roblox ID · {me.roblox} · из подтверждённого профиля</small>
          </label>
          <label>
            Возраст в годах
            <input
              name="age"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              required
            />
          </label>
          <label>
            Опыт в RP
            <textarea
              name="experience"
              placeholder="Где играли и какие роли пробовали?"
              required
              minLength={2}
              maxLength={600}
            />
          </label>
          <label>
            Почему {active.name}?
            <textarea
              name="note"
              placeholder="Чем хотите заниматься в команде?"
              required
              minLength={5}
              maxLength={800}
            />
          </label>
          <label>
            Telegram или ссылка на Discord
            <input
              name="contact"
              autoCapitalize="none"
              required
              maxLength={100}
              pattern="(@|https://t[.]me/)[A-Za-z0-9_]{5,32}|https://discord[.]com/users/[0-9]{15,22}"
              title="@username, https://t.me/username или https://discord.com/users/ID"
              placeholder="@username"
            />
          </label>
          <small>
            Анкету увидят администрация и лидеры {active.name}. Не указывайте
            настоящее имя или адрес. Решение придёт в Telegram.
          </small>
          <button disabled={busy}>Отправить анкету</button>
        </form>
      </section>
    );
  return (
    <div className="full directory">
      <section className="deptHero">
        <Scenery />
        <div>
          <small>{mine ? "МОЯ ФРАКЦИЯ" : "СЛУЖБЫ ГОРОДА"}</small>
          <h2>{mine ? mine.name : "Выберите фракцию"}</h2>
          <div className="line">
            <UsersRound size={16} /> Сотрудников:{" "}
            {mine ? mine.total : list.reduce((s, f) => s + (f.total || 0), 0)}{" "}
            <Radio size={16} /> На смене:{" "}
            {synced
              ? mine
                ? mine.online
                : list.reduce((s, f) => s + (f.online || 0), 0)
              : "—"}
          </div>
        </div>
      </section>
      <div className="deptNav">
        {["Фракции", "Заявки", "Отчёты", "Поиск"].map((x, i) => (
          <button key={x} aria-pressed={page === i} onClick={() => change(i)}>
            {x}
            {i === 1 && pending ? " •" : ""}
          </button>
        ))}
      </div>
      {page === 3 ? (
        <People post={post} />
      ) : page === 1 ? (
        <Forms {...{ d, send, busy }} />
      ) : page === 2 ? (
        d.me.member ? (
          children
        ) : (
          <Access d={d} open={change} />
        )
      ) : (
        <>
          {!!d.pending?.length &&
            ["owner", "admin", "leader"].includes(me.role) && (
              <button className="soft" onClick={() => manage(0)}>
                На рассмотрении · {d.pending.length} →
              </button>
            )}
          {pending && (
            <button className="soft" onClick={() => change(1)}>
              На проверке · {list.find((f) => f.id === pending.faction)?.name} →
            </button>
          )}
          <div className="directorySearch">
            <label className="findDept">
              <Search size={18} />
              <input
                aria-label="Поиск фракции"
                type="search"
                value={search}
                onChange={(e) => filter(e.target.value)}
                placeholder="Название, задача или ник лидера"
              />
            </label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              aria-label="Фильтр фракций"
            >
              <option value="all">Все фракции</option>
              {mine && <option value="mine">Моя фракция</option>}
              <option value="heads">С лидером</option>
              <option value="vacant">Без лидера</option>
              <option value="staff">С сотрудниками</option>
              <option value="online" disabled={!synced}>
                На смене
              </option>
            </select>
          </div>
          {!match.length && (
            <button
              className="soft"
              onClick={() => {
                filter("");
                setScope("all");
              }}
            >
              Ничего не найдено · Сбросить поиск
            </button>
          )}
          <div className="deptGrid">
            {match.map((f) => {
              const own = me.faction === f.id;
              return (
                <section
                  key={f.id}
                  className={"dept" + (own ? " current" : "")}
                  style={{ "--tint": tint[f.id] || tint[0] } as any}
                >
                  <div className="bureau">
                    <Crest id={f.id} />
                    <div>
                      <small>ВЕДОМСТВО · {String(f.id).padStart(2, "0")}</small>
                      <h2>{f.name}</h2>
                    </div>
                  </div>
                  <div className="deptName">
                    <div>
                      <small>{mission[f.name] || "Городская служба"}</small>
                    </div>
                  </div>
                  <Leaders f={f} />
                  <div className="deptData">
                    <div>
                      Сотрудников<b>{f.total || 0}</b>
                    </div>
                    <div>
                      На смене<b>{synced ? f.online || 0 : "—"}</b>
                    </div>
                    <div>
                      За час
                      <b>
                        {pay(d.festive ? Math.round(f.rate * 1.5) : f.rate)}
                      </b>
                    </div>
                  </div>
                  {d.festive && (
                    <small className="line">
                      <Snowflake size={15} /> Зимний бонус ×1,5 включён
                    </small>
                  )}
                  <details>
                    <summary>Звания и рост</summary>
                    <ol>
                      {f.ranks?.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ol>
                  </details>
                  {own ? (
                    <>
                      <small>
                        Ваша фракция · {d.credential?.position || me.nick}
                      </small>
                      {me.role === "owner" && (
                        <button className="soft" onClick={() => manage(f.id)}>
                          Управление <ChevronRight size={16} />
                        </button>
                      )}
                      <button onClick={() => change(2)}>
                        Сдать отчёт <ChevronRight size={16} />
                      </button>
                    </>
                  ) : pending ? (
                    <button className="soft" onClick={() => change(1)}>
                      {pending.faction === f.id
                        ? "На проверке"
                        : "К текущей заявке"}
                    </button>
                  ) : mayApply ? (
                    <button onClick={() => select(f.id)}>
                      {mine ? "Запросить перевод" : "Подать заявку"}
                      <ChevronRight size={16} />
                    </button>
                  ) : me.role === "owner" ? (
                    <button className="soft" onClick={() => manage(f.id)}>
                      Управление <ChevronRight size={16} />
                    </button>
                  ) : (
                    <small>Для перевода обратитесь к владельцу</small>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
