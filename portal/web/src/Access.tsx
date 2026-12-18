import {
  ArrowRight,
  BadgeCheck,
  Clock3,
  Landmark,
  LockKeyhole,
} from "lucide-react";

export function Access({ d, open }) {
  const request = d.applications?.find((row) => row.kind === "join");
  const pending = request?.status === "pending";
  const declined = request?.status === "rejected";
  const unit = d.factions?.find((f) => f.id === request?.faction)?.name;
  return (
    <section className="full access">
      <div className="row">
        <h2>
          <LockKeyhole size={19} />
          Доступ сотрудника
        </h2>
        <span
          className={
            "record " + (pending ? "pending" : declined ? "rejected" : "")
          }
        >
          {pending
            ? "На рассмотрении"
            : declined
              ? "Заявка отклонена"
              : "Закрыт"}
        </span>
      </div>
      <div className="steps">
        <span className="complete">
          <BadgeCheck size={18} />
          Roblox подтверждён
        </span>
        <span>
          <Landmark size={18} />
          {pending ? unit || "Заявка подана" : "Зачисление во фракцию"}
        </span>
        <span>
          <Clock3 size={18} />
          Смены и выплаты
        </span>
      </div>
      <p>
        {pending
          ? "Заявка передана руководству. Решение придёт в Telegram."
          : "Выберите фракцию и заполните анкету."}{" "}
        Смены, отчёты, начисления и вывод станут доступны после зачисления.
      </p>
      {declined && request.reply && (
        <p className="reason">Причина отказа · {request.reply}</p>
      )}
      <button onClick={() => open(pending ? 1 : 0)}>
        {pending
          ? "Открыть заявку"
          : declined
            ? "Подать новую заявку"
            : "Выбрать фракцию"}{" "}
        <ArrowRight size={17} />
      </button>
    </section>
  );
}
