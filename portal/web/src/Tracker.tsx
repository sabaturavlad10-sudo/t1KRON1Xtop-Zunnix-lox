import { useEffect, useRef, useState } from "react";
import { ask, Portrait } from "./Glass";
const profile = (id) => "https://www.roblox.com/users/" + id + "/profile";
function Health({ value }) {
  return (
    <small role="status">
      Дружба ·{" "}
      {{
        setup: "нет подключения к Roblox",
        auth: "доступ отклонён",
        limited: "пауза по лимиту Roblox",
        wrong: "другой аккаунт",
        ok: "связь установлена",
        waiting: "ожидание заявок",
      }[value] || "проверка недоступна"}
    </small>
  );
}
export function Binding({ d, send, busy, children }) {
  const x = d.link;
  if (!["waiting", "review"].includes(x?.stage))
    return (
      <>
        <Health value={d.friendHealth} />
        {x?.stage === "rejected" && <p>Отказ · {x.reply}</p>}
        {x?.stage === "expired" && (
          <p>Срок заявки истёк. Подтвердите аккаунт повторно.</p>
        )}
        <h3>01 · Владение аккаунтом</h3>
        <small>
          Затем отправьте запрос в друзья трекеру и дождитесь решения
          администратора.
        </small>
        {children}
      </>
    );
  return (
    <div className="binding">
      <small>
        02 / 02 · {x.nick} · #{x.rid}
      </small>
      <h2>
        {x.stage === "waiting" && !x.ownerSeen
          ? "Ожидает заявку в друзья"
          : "На проверке у админа"}
      </h2>
      <Health value={d.friendHealth} />
      <p>
        {x.ownerSeen
          ? "Владелец увидел запрос. Ожидайте подтверждения дружбы в Telegram."
          : x.stage === "review"
            ? "Входящий запрос зафиксирован. После решения придёт сообщение в Telegram."
            : x.relation === "friends"
              ? "Вы уже друзья. Администратор должен увидеть новый входящий запрос. Согласуйте повторное добавление с ним."
              : "Откройте профиль ChernihivRP_Tracker под указанным ником и отправьте запрос в друзья. Разрешите друзьям видеть игру."}
      </p>
      <a href={profile(12214958913)} target="_blank" rel="noreferrer">
        Чернигов Трекер ↗
      </a>
      <small>
        Заявка до{" "}
        {new Date(Date.parse(x.created) + 48 * 3600000).toLocaleString("ru")}
      </small>
      <button
        className="soft"
        disabled={busy}
        onClick={async () =>
          (await ask("Отменить привязку?")) && send("link_cancel", { id: x.id })
        }
      >
        Отменить заявку
      </button>
    </div>
  );
}
function OwnerStep({ x, send, busy }) {
  const second = !!x.ownerSeen;
  const [id, setId] = useState("");
  const match = id === String(x.rid);
  return (
    <form
      className="ownerStep"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!match || busy) return;
        const question = second
          ? "Подтверждаете, что " +
            x.nick +
            " уже в друзьях у трекера? Аккаунт будет привязан без возможности самостоятельной замены."
          : "Подтверждаете входящую заявку от " +
            x.nick +
            " на аккаунте трекера?";
        if (await ask(question))
          await send(second ? "owner_connect" : "owner_received", {
            id: x.id,
            note: id,
          });
      }}
    >
      <small>ПРОВЕРКА ВЛАДЕЛЬЦА · {second ? "2 / 2" : "1 / 2"}</small>
      <b>{second ? "Проверьте дружбу" : "Проверьте входящий запрос"}</b>
      <p>
        {second
          ? "Примите запрос в Roblox под ChernihivRP_Tracker и проверьте, что игрок появился среди друзей."
          : "Под ChernihivRP_Tracker откройте входящие заявки. Сверьте ник и ID до принятия запроса."}
      </p>
      <a
        href="https://www.roblox.com/users/friends#!/friend-requests"
        target="_blank"
        rel="noreferrer"
      >
        Заявки в Roblox ↗
      </a>
      <label>
        Числовой ID игрока из ссылки Roblox
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          required
          value={id}
          onChange={(e) => setId(e.target.value.trim())}
          placeholder="ID игрока"
        />
      </label>
      {id && !match && <small role="status">ID не совпадает с заявкой</small>}
      <button type="submit" disabled={!match || busy}>
        {second ? "Подтвердить дружбу и привязать" : "Вижу входящий запрос"}
      </button>
      <small>Действие попадёт в аудит. Часы не начисляются.</small>
    </form>
  );
}
export function LinkQueue({ d, busy, send }) {
  const manual = d.me.role === "owner" && d.ownerReview === true;
  return (
    <section>
      <small>ROBLOX · CHERNIHIVRP_TRACKER</small>
      <h2>Привязки · {d.links?.length || 0}</h2>
      <Health value={d.friendHealth} />
      <p>
        {manual
          ? "Автопроверка недоступна. Здесь появятся игроки, которые уже подтвердили владение профилем кодом. Сверьте запрос и дружбу в Roblox."
          : "Дождитесь отметки «На проверке». Под трекером сверьте ID и примите запрос в Roblox. Затем подтвердите дружбу здесь."}
      </p>
      {!d.links?.length && <small>Новых заявок из портала нет</small>}
      {d.links?.map((x) => (
        <article key={x.id} className="binding">
          <a href={profile(x.rid)} target="_blank" rel="noreferrer">
            {x.nick} · #{x.rid} ↗
          </a>
          <b>
            {x.ownerSeen
              ? "Запрос отмечен владельцем"
              : x.stage === "review"
                ? x.relation === "friends"
                  ? "Дружба обнаружена"
                  : "На проверке · запрос получен"
                : "Ожидает заявку в друзья"}
          </b>
          {x.checked && (
            <small>Проверено {new Date(x.checked).toLocaleString("ru")}</small>
          )}
          {x.stage === "waiting" && x.relation === "friends" && (
            <small>Дружба без входящего запроса. Нужен повторный запрос.</small>
          )}
          {manual ? (
            <OwnerStep key={String(x.ownerSeen)} {...{ x, busy, send }} />
          ) : (
            <button
              disabled={busy || x.stage !== "review"}
              onClick={async () =>
                (await ask("Проверить дружбу и привязать " + x.nick + "?")) &&
                send("link_decide", { id: x.id, decision: "approved" })
              }
            >
              Проверить и привязать
            </button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const note = String(
                new FormData(e.currentTarget).get("note"),
              ).trim();
              if (note && (await ask("Отклонить заявку " + x.nick + "?")))
                send("link_decide", { id: x.id, decision: "rejected", note });
            }}
          >
            <input
              name="note"
              placeholder="Причина отказа"
              required
              maxLength={500}
            />
            <button className="soft" disabled={busy}>
              Отклонить
            </button>
          </form>
        </article>
      ))}
    </section>
  );
}
export function People({ post }) {
  const [q, Q] = useState(""),
    [data, set] = useState<any>(null);
  const term = q.trim().toLowerCase(),
    valid = /^[a-z0-9_]{2,20}$/.test(term);
  useEffect(() => {
    let alive = true;
    set(null);
    if (!valid) return;
    const t = setTimeout(
      () =>
        post("search_people", { note: term })
          .then((x) => {
            if (alive) set(x);
          })
          .catch((e) => {
            if (alive) set({ error: e.message });
          }),
      320,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term, post]);
  return (
    <section className="full">
      <h2>Поиск сотрудников</h2>
      <input
        type="search"
        placeholder="Ник в Roblox"
        value={q}
        maxLength={20}
        onChange={(e) => Q(e.target.value)}
      />
      <small role="status">
        {!valid
          ? "Введите от 2 до 20 символов"
          : !data
            ? "Ищем…"
            : data.error ||
              (!data.people?.length
                ? "Ник не найден"
                : data.people[0].nick.toLowerCase() === term
                  ? "Точное совпадение"
                  : "Похожие ники · до 15 результатов")}
      </small>
      {data?.people?.map((x) => (
        <article className="personHit" key={x.roblox}>
          <Portrait x={x} />
          <div>
            <a href={profile(x.roblox)} target="_blank" rel="noreferrer">
              {x.nick} ↗
            </a>
            <small>
              {[
                x.faction || "Без фракции",
                x.leader ? "Лидер" : "",
                x.faction && x.position,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {
              {
                active: "На смене",
                vacation: "В отпуске",
                staff: "В штате",
                free: "Не в штате",
              }[x.status]
            }
          </div>
        </article>
      ))}
    </section>
  );
}
export function Ridge() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      navigator.hardwareConcurrency <= 4
    )
      return;
    let frame = 0,
      last = 0;
    function move(now) {
      if (now - last < 40) {
        frame = requestAnimationFrame(move);
        return;
      }
      last = now;
      frame = 0;
      if (ref.current)
        ref.current.style.transform =
          "translate3d(0," + -Math.min(52, scrollY * 0.055) + "px,0)";
    }
    function start() {
      if (!frame) frame = requestAnimationFrame(move);
    }
    window.addEventListener("scroll", start, { passive: true });
    return () => {
      window.removeEventListener("scroll", start);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <div aria-hidden className="ridge" ref={ref} />;
}
