import { ShieldCheck, Scale } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Clock3,
  Building2,
  FileText,
  Users,
  Wallet,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  UserRoundCheck,
  SlidersHorizontal,
  BellRing,
  Radio,
  BookOpen,
  LayoutDashboard,
  Inbox,
} from "lucide-react";
const tg = (window as any).Telegram?.WebApp;
export function tap() {
  try {
    if (tg?.isVersionAtLeast?.("6.1")) tg.HapticFeedback?.selectionChanged();
  } catch {}
}
export function Sheet({ title, close, children }) {
  const ref = useRef<HTMLDialogElement>(null),
    done = useRef(close);
  done.current = close;
  useEffect(() => {
    const dialog = ref.current,
      back = () => done.current();
    dialog.showModal();
    const supported = tg?.isVersionAtLeast?.("6.1");
    if (supported) {
      tg.BackButton?.show();
      tg.BackButton?.onClick(back);
    }
    return () => {
      dialog.close();
      if (supported) {
        tg.BackButton?.offClick(back);
        tg.BackButton?.hide();
      }
    };
  }, []);
  return createPortal(
    <dialog
      aria-label={title}
      ref={ref}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="sheet">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Закрыть" className="round soft" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
export function ask(message: string): Promise<boolean> {
  return new Promise((resolve) =>
    window.dispatchEvent(
      new CustomEvent("portal-confirm", { detail: { message, resolve } }),
    ),
  );
}
export function Confirmation() {
  const [action, set] = useState<any>(null);
  useEffect(() => {
    const open = (e: any) => set(e.detail);
    const clear = () => set(null);
    window.addEventListener("portal-expired", clear);
    window.addEventListener("portal-confirm", open);
    return () => {
      window.removeEventListener("portal-confirm", open);
      window.removeEventListener("portal-expired", clear);
    };
  }, []);
  if (!action) return null;
  const finish = (yes) => {
    set(null);
    action.resolve(yes);
  };
  return (
    <Sheet title="Подтвердите действие" close={() => finish(false)}>
      <p className="question">{action.message}</p>
      <div className="flex">
        <button autoFocus className="soft" onClick={() => finish(false)}>
          Отмена
        </button>
        <button onClick={() => finish(true)}>Подтвердить</button>
      </div>
    </Sheet>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={24} />
      {children}
    </div>
  );
}
export function Skeleton() {
  return (
    <div
      className="grid loading"
      aria-busy="true"
      aria-label="Загружаем кабинет"
    >
      {[1, 2, 3].map((i) => (
        <section key={i} className={i === 1 ? "full" : ""}>
          <div />
          <div />
          <div />
        </section>
      ))}
    </div>
  );
}
export function Segments({ labels, value, choose }) {
  return (
    <div className="seg">
      {labels.map((n, i) => (
        <button
          key={n}
          aria-pressed={i === value}
          onClick={() => {
            tap();
            choose(i);
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
export function Portrait({ x }) {
  const [failed, set] = useState(false);
  return x?.avatar && !failed ? (
    <img className="face" alt="" src={x.avatar} onError={() => set(true)} />
  ) : (
    <span className="face">{x?.nick?.slice(0, 2).toUpperCase() || "RP"}</span>
  );
}
const displayDate = (s) =>
  new Date(s).toLocaleDateString("ru", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const at = (s) =>
  new Date(s).toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
const statuses = {
  approved: "Одобрено",
  active: "На смене",
  rejected: "Отклонено",
  pending: "На проверке",
  paid: "Выплачено",
  cancelled: "Отозвана",
  evidence: "В архиве",
};
export function Timeline({ d, money, preview = false }) {
  const [filter, F] = useState(0);
  const map = (arr, group, name, date, detail, amount = (_x: any) => "") =>
    (arr || []).map((x) => ({
      group,
      key: group + "-" + x.id,
      name: name(x),
      date: date(x),
      detail: detail(x),
      amount: amount(x),
      state: statuses[x.status],
      negative: x.amount < 0,
    }));
  const items = [
    ...map(
      d.history,
      1,
      (x) => x.reason,
      (x) => x.ts,
      () => "",
      (x) => (x.amount > 0 ? "+" : "") + money(x.amount),
    ),
    ...map(
      d.shifts,
      2,
      (x) => x.name + " · смена №" + x.id,
      (x) => x.started,
      (x) =>
        [
          Math.floor(x.seconds / 60) + " мин " + (x.seconds % 60) + " с",
          x.status === "approved" ? "Учтено" : statuses[x.status],
          x.note,
        ]
          .filter(Boolean)
          .join(" · "),
      (x) => (["active", "approved"].includes(x.status) ? money(x.earned) : ""),
    ),
    ...map(
      d.requests,
      3,
      (x) => "Вывод №" + x.id,
      (x) => x.ts,
      (x) => [statuses[x.status], x.note].filter(Boolean).join(" · "),
      (x) => money(x.amount),
    ),
    ...map(
      d.applications,
      4,
      (x) =>
        (x.kind === "leave" ? "Отпуск" : x.origin ? "Перевод" : "Вступление") +
        " · " +
        (d.factions.find((f) => f.id === x.faction)?.name || "Архив"),
      (x) => x.created,
      (x) => [statuses[x.status], x.reply].filter(Boolean).join(" · "),
    ),
    ...map(
      d.reports,
      4,
      (x) => "Отчёт №" + x.id,
      (x) => x.ts,
      (x) =>
        [statuses[x.status], x.description, x.note].filter(Boolean).join(" · "),
    ),
  ]
    .filter((x) => !filter || x.group === filter)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return (
    <>
      {!preview && (
        <Segments
          labels={["Все", "Счёт", "Смены", "Вывод", "Заявки"]}
          value={filter}
          choose={F}
        />
      )}
      {!items.length && <Empty>Здесь появятся ваши операции</Empty>}
      {items.slice(0, preview ? 3 : items.length).map((x, i) => {
        const Icon = [
          Clock3,
          x.negative ? ArrowUpRight : ArrowDownLeft,
          Clock3,
          Wallet,
          FileText,
        ][x.group];
        const date = displayDate(x.date);
        return (
          <div key={x.key}>
            {!preview && (!i || date !== displayDate(items[i - 1].date)) && (
              <h3 className="day">{date}</h3>
            )}
            <article className="event">
              <i className={"tile t" + x.group}>
                <Icon size={19} />
              </i>
              <div>
                <b>{x.name}</b>
                <small>
                  {preview ? date + " · " : ""}
                  {at(x.date)}
                  {x.detail && " · " + x.detail}
                </small>
              </div>
              <b className={x.negative ? "pink" : x.group === 1 ? "mint" : ""}>
                {x.amount}
              </b>
            </article>
          </div>
        );
      })}
    </>
  );
}
const adminIcons = {
  Безопасность: ShieldCheck,
  Апелляции: Scale,
  Обзор: LayoutDashboard,
  Финансы: Wallet,
  Проверки: ClipboardList,
  Заявки: UserRoundCheck,
  Состав: Users,
  Сотрудники: Users,
  Фракции: Building2,
  Аудит: BookOpen,
  Автоучёт: Radio,
  Рассылки: BellRing,
};
export function Management({ panels, view, choose, d }) {
  const [open, set] = useState(false);
  const jump = (n) => {
    tap();
    choose(n);
    set(false);
    window.scrollTo(0, 0);
  };
  const counts = {
    Автоучёт: d.ownerReview
      ? d.links?.length
      : d.links?.filter((x) => x.stage === "review").length,
    Апелляции: d.appeals?.length,
    Заявки: d.pending?.length,
    Проверки: (d.work?.length || 0) + (d.inbox?.length || 0),
    Финансы: d.queue?.length,
  };
  const menu = (
    <div className="adminList">
      {panels.map((n) => {
        const Icon = adminIcons[n] || SlidersHorizontal;
        return (
          <button
            key={n}
            className={view === n ? "on" : "soft"}
            onClick={() => jump(n)}
          >
            <Icon size={18} />
            {n}
            {!!counts[n] && <span>{counts[n]}</span>}
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="full management">
      <div className="row">
        <h1>Управление</h1>
        <button className="soft compact mobileMenu" onClick={() => set(true)}>
          {view}
          <ChevronDown size={16} />
        </button>
      </div>
      {menu}
      {open && (
        <Sheet title="Разделы управления" close={() => set(false)}>
          {menu}
        </Sheet>
      )}
      {view === "Обзор" && (
        <div className="quick">
          {["Заявки", "Проверки", "Финансы", "Сотрудники"]
            .filter((n) => panels.includes(n))
            .map((n) => {
              const Icon = adminIcons[n];
              return (
                <button className="soft" key={n} onClick={() => jump(n)}>
                  <Icon size={20} />
                  <div>
                    {n}
                    <small>
                      {n === "Сотрудники"
                        ? "Назначения"
                        : (counts[n] || 0) + " в очереди"}
                    </small>
                  </div>
                  <ChevronRight size={15} />
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
export function Audit({ d, money }) {
  const [q, Q] = useState("");
  const names = {
    owner_received: "Владелец подтвердил входящий запрос",
    owner_connect: "Владелец подтвердил дружбу и привязку",
    link_request: "Заявка на привязку",
    link_decide: "Решение по привязке",
    link_cancel: "Отзыв привязки",
    verify: "Верификация",
    apply: "Заявка",
    cancel_form: "Отзыв заявки",
    decide: "Решение",
    review: "Проверка отчёта",
    staff: "Назначение",
    withdraw: "Запрос выплаты",
    maintenance: "Технические работы",
    appeal: "Обращение",
    rule_appeal: "Решение по апелляции",
    pause: "Приостановка экономики",
    resume: "Возобновление экономики",
    dismiss: "Увольнение",
    access: "Права",
    faction: "Фракция",
    bonus: "Корректировка",
    cash: "Казна",
    festive: "Зимний бонус",
    process: "Выплата",
    rankup: "Звание",
    ban: "Блокировка",
    unban: "Разблокировка",
    warn: "Предупреждение",
    broadcast: "Объявление",
    report: "Отчёт",
    vacation: "Отпуск",
  };
  const rows = (d.audit || []).filter((x) =>
    [
      x.actor,
      x.action,
      names[x.action],
      x.data?.target,
      x.data?.roblox,
      x.data?.nick,
      x.data?.note,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase().trim()),
  );
  return (
    <section className="full">
      <h2>Журнал действий</h2>
      <input
        type="search"
        placeholder="Действие, ID или комментарий"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      {!rows.length && <Empty>Нет записей</Empty>}
      {rows.map((x) => (
        <article className="audit" key={x.id}>
          <small>
            {displayDate(x.ts)} · {at(x.ts)}
          </small>
          <b>{names[x.action] || x.action}</b>
          <small>Автор · {x.actor || "Система"}</small>
          <div>
            {Object.entries(x.data || {})
              .filter(([k, v]) => k !== "key" && v != null)
              .map(([k, v]) => (
                <small key={k}>
                  {{
                    target: "Получатель",
                    note: "Комментарий",
                    amount: "Сумма",
                    decision: "Решение",
                    record: "Запись",
                    role: "Роль",
                    roblox: "ID Roblox",
                    tracker: "ID трекера",
                    nick: "Игрок",
                    id: "ID",
                  }[k] || k}{" "}
                  ·{" "}
                  {k === "amount"
                    ? money(Number(v))
                    : statuses[String(v)] || String(v)}
                </small>
              ))}
          </div>
        </article>
      ))}
    </section>
  );
}
