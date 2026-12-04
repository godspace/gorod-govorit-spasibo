"use client";

import { CheckCircle2, ClipboardList, Coins, Gift, Globe, HandHeart, LayoutGrid, ListFilter, Map as MapIcon, MapPin, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { districts, evidenceLabels, personas, reviewLabels, types, type Evidence, type Persona, type Report, type Reward, type Role, type Task, type View } from "../lib/platform";
import type { Action } from "../lib/workspace";
import MapView from "./map-view";
import { ModeratorPanel, OrganizerPanel, type Submit } from "./panels";
import { Dialog, Empty, FileField, FormError, photoPath, Points, RolePicker, TaskCard, type PhotoForm } from "./widgets";

type PageName = "tasks" | "shop" | "profile" | "desk";
type Filter = "library" | "map" | "online";
const proofPhotos = ["photo", "before", "after", "ticket"] as Evidence[];

function requestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return hex.slice(0, 4).join("") + "-" + hex.slice(4, 6).join("") + "-" + hex.slice(6, 8).join("") +
    "-" + hex.slice(8, 10).join("") + "-" + hex.slice(10, 16).join("");
}
const statusLabel = { approved: "Подтверждён", rejected: "Отклонён", returned: "На доработке", review: "На проверке" };
const rewardKinds = { merch: "Мерч", certificate: "Сертификаты", tour: "Экскурсии" };

function Details({ task, report, busy, onClose, submit, organizerPhotos }: {
  task: Task; report?: Report; busy: boolean; onClose: () => void; submit: Submit; organizerPhotos: number;
}) {
  const [files, setFiles] = useState<PhotoForm>({});
  const [showReport, setShowReport] = useState(Boolean(report?.status === "returned"));
  const slots = task.evidence.filter((slot) => proofPhotos.includes(slot) && (task.photoBy === "resident" || slot === "ticket"));
  const requiredOrganizer = task.photoBy === "organizer" ? task.evidence.filter((slot) => proofPhotos.includes(slot) && slot !== "ticket").length : 0;
  const waitingForPhotos = requiredOrganizer > organizerPhotos;
  const expired = Boolean(task.deadline && task.deadline < new Date().toISOString().slice(0, 10));
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const success = await submit({ type: "report", taskId: task.id, text: String(form.get("text") ?? ""), answer: String(form.get("answer") ?? "") }, files);
    if (success) setShowReport(false);
  }

  return <Dialog title={task.title} onClose={onClose}>
    <div className="form">
      <div className="detail-meta"><span className={"pill " + types[task.kind].color}>{types[task.kind].title}</span><Points value={task.points} /></div>
      <p className="task-address">{task.online ? <Globe size={17} /> : <MapPin size={17} />}
        {task.online ? "Онлайн" : task.district + " район · " + task.address}
      </p>
      {task.deadline && <p className="form-hint">До {new Date(task.deadline + "T12:00:00").toLocaleDateString("ru-RU")}</p>}
      <p className="long-text">{task.description}</p>
      <div className="callout"><strong>Как подтвердить выполнение</strong><p>{task.criteria}</p>
        <div className="marks">{task.evidence.map((slot) => <span key={slot}>{evidenceLabels[slot]}</span>)}</div>
        <small>Проверка · {reviewLabels[task.mode]}</small>
        {requiredOrganizer > 0 && <small>Фото от организатора · {organizerPhotos} из {requiredOrganizer}</small>}
      </div>
      {report && <div className={"result " + report.status}>
        <strong>{statusLabel[report.status]}</strong><p>{report.reason}</p>
      </div>}
      {expired && <p className="form-hint">Срок задания закончился.</p>}
      {(!report || report.status === "returned") && !expired && (
        showReport
          ? <form className="form proof-form" onSubmit={send}>
            {task.evidence.includes("answer") && <label>{task.question || "Ваш ответ"}<select name="answer" defaultValue={report?.answer || ""} required>
              <option value="" disabled>Выберите ответ</option><option>Да</option><option>Нет</option><option>Не могу оценить</option>
            </select></label>}
            {task.evidence.includes("text") && <label>Расскажите о результате<textarea name="text" defaultValue={report?.text} required maxLength={1800} rows={4} /></label>}
            {slots.map((slot) => <FileField slot={slot} key={slot} value={files[slot]} onChange={(file) => setFiles((state) => ({ ...state, [slot]: file }))} />)}
            <button type="submit" className="btn primary" disabled={busy || waitingForPhotos}>{busy ? "Проверяем отчёт…" : "Отправить результат"}</button>
          </form>
          : <button className="btn primary" onClick={() => setShowReport(true)} disabled={waitingForPhotos}>Отправить результат</button>
      )}
    </div>
  </Dialog>;
}

function Shop({ view, onOrder }: { view: View; onOrder: (reward: Reward) => void }) {
  const [kind, setKind] = useState<"all" | Reward["kind"]>("all");
  const rewards = view.rewards.filter((item) => kind === "all" || item.kind === kind);
  return <div className="page-admin shop">
    <div className="page-heading"><div><p className="eyebrow"><Gift size={17} /> Награды</p><h1>Магазин</h1>
      <p>Обменивайте баллы на мерч, сертификаты и экскурсии.</p></div></div>
    <div className="tabs"><button className={kind === "all" ? "active" : ""} onClick={() => setKind("all")}>Всё</button>
      {(Object.keys(rewardKinds) as Reward["kind"][]).map((key) => <button key={key} className={kind === key ? "active" : ""} onClick={() => setKind(key)}>{rewardKinds[key]}</button>)}
    </div>
    <div className="cards">{rewards.map((reward) => {
      const missing = reward.price - view.balance;
      return <article className="task-card" key={reward.id}>
        <div className="cover-wrap"><div className="task-photo"><img loading="lazy" src={photoPath(reward.image)} alt="" /></div>
          <span className="pill cover-tag green">{rewardKinds[reward.kind]}</span></div>
        <div className="card-copy"><h3>{reward.title}</h3><p>{reward.description}</p>
          <div className="reward-stock">{reward.stock > 0 ? "Осталось " + reward.stock + " шт." : "Предложение закончилось"}</div>
          <div className="card-foot"><Points value={reward.price} />
            <button className="btn quiet" onClick={() => onOrder(reward)} disabled={reward.stock === 0}>
              {reward.stock === 0 ? "Закончилось" : missing > 0 ? "Не хватает " + missing : "Выбрать"}
            </button>
          </div></div>
      </article>;
    })}</div>
  </div>;
}

function Checkout({ reward, balance, busy, submit, onClose }: { reward: Reward; balance: number; busy: boolean; submit: Submit; onClose: () => void }) {
  return <Dialog title={reward.title} onClose={onClose}><form className="form" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await submit({ type: "order", id: reward.id, address: String(form.get("address") ?? "") })) onClose();
  }}>
    <img className="checkout-photo" src={photoPath(reward.image)} alt="" />
    <p>{reward.description}</p>
    <div className="detail-meta"><span>Стоимость</span><Points value={reward.price} /></div>
    {reward.kind === "merch" && <label>Адрес доставки<input name="address" placeholder="Казань, улица, дом, квартира" minLength={8} maxLength={260} required /></label>}
    {balance < reward.price
      ? <p className="form-hint">Не хватает {reward.price - balance} баллов.</p>
      : <p className="form-hint">После обмена останется {balance - reward.price} баллов.</p>}
    <label className="inline-check"><input name="confirm" type="checkbox" required /> Подтверждаю списание {reward.price} баллов</label>
    <button className="btn primary" disabled={busy || balance < reward.price || reward.stock === 0} type="submit">
      <ShoppingBag size={17} />{busy ? "Оформляем…" : "Оформить за баллы"}
    </button>
  </form></Dialog>;
}

type ProfileTab = "reports" | "orders" | "balance";

function Profile({ view, person, tab, onTab, onOpen, onShop }: {
  view: View; person: Persona; tab: ProfileTab; onTab: (tab: ProfileTab) => void;
  onOpen: (task: Task) => void; onShop: () => void;
}) {
  return <div className="page-admin">
    <div className="page-heading"><div><p className="eyebrow"><UserRound size={17} /> Профиль жителя</p>
      <h1>{personas[person]}</h1><p>Ваши задания, баллы и награды.</p></div>
      <button className="btn primary" onClick={onShop}><Coins size={18} /> Потратить баллы</button></div>
    <div className="tabs">
      <button className={tab === "reports" ? "active" : ""} onClick={() => onTab("reports")}>Мои задания</button>
      <button className={tab === "orders" ? "active" : ""} onClick={() => onTab("orders")}>Заказы</button>
      <button className={tab === "balance" ? "active" : ""} onClick={() => onTab("balance")}>История баллов</button>
    </div>
    {tab === "reports" && (view.reports.length ? <div className="queue-list">{view.reports.map((report) => {
      const task = view.tasks.find((candidate) => candidate.id === report.taskId);
      return <article className="record" key={report.id}><div>
        <span className={"pill " + (report.status === "approved" ? "green" : "peach")}>{statusLabel[report.status]}</span>
        <h3>{task?.title ?? "Городское задание"}</h3><p>{report.reason}</p></div>
        {task && <button className="btn quiet" onClick={() => onOpen(task)}>Открыть отчёт</button>}
      </article>;
    })}</div> : <Empty title="Здесь появятся ваши отчёты" detail="Выберите задание, выполните его и отправьте результат." />)}
    {tab === "orders" && (view.orders.length ? <div className="queue-list">{view.orders.map((order) => <article className="record" key={order.id}>
      <div><h3>{order.title}</h3><p>{order.result}</p>{order.delivery && <small>{order.delivery}</small>}</div><Points value={order.price} />
    </article>)}</div> : <Empty title="Заказов пока нет" detail="Выберите награду в магазине и обменяйте её на баллы." />)}
    {tab === "balance" && <div className="queue-list">{view.history.map((payment) => <article className="record" key={payment.id}><div>
      <h3>{payment.label}</h3><p>{new Date(payment.created).toLocaleDateString("ru-RU")}</p></div>
      <strong className={payment.amount > 0 ? "amount plus" : "amount"}>{payment.amount > 0 ? "+" : "−"}{Math.abs(payment.amount)}</strong>
    </article>)}</div>}
  </div>;
}

export default function CivicApp({ initial }: { initial: View }) {
  const [view, setView] = useState(initial);
  const [page, setPage] = useState<PageName>("tasks");
  const [role, setRole] = useState<Role>("resident");
  const [person, setPerson] = useState<Persona>("anna");
  const [filter, setFilter] = useState<Filter>("library");
  const [district, setDistrict] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const [task, setTask] = useState<Task>();
  const [reward, setReward] = useState<Reward>();
  const [profileTab, setProfileTab] = useState<ProfileTab>("reports");

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(undefined), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  function notify(text: string, error = false) { setMessage({ text, error }); }

  async function changeRole(next: Role, name: Persona) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/platform?role=" + next + "&person=" + name, { cache: "no-store" });
      if (!res.ok) throw new Error("Не удалось открыть кабинет.");
      setView(await res.json() as View);
      setRole(next);
      setPerson(name);
      setPage(next === "resident" ? "tasks" : "desk");
      setTask(undefined);
      setReward(undefined);
      setMessage(undefined);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Не удалось открыть кабинет.", true);
    } finally { setBusy(false); }
  }

  const submit: Submit = async (action: Action, files = {}) => {
    if (busy) return false;
    setBusy(true);
    setMessage(undefined);
    try {
      const payload = JSON.stringify({ id: requestId(), role, person, action });
      const attached = Object.entries(files).filter((entry): entry is [string, File] => Boolean(entry[1]));
      if (attached.some(([, file]) => file.size > 2_500_000)) throw new Error("Размер каждого фото должен быть до 2,5 МБ.");
      const form = new FormData();
      form.set("payload", payload);
      for (const [name, file] of attached) form.set("file:" + name, file);
      const response = await fetch("/api/platform", attached.length
        ? { method: "POST", body: form }
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: payload });
      const data = await response.json() as View & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Действие не выполнено.");
      setView(data);
      const messages: Partial<Record<Action["type"], string>> = {
        report: "Отчёт отправлен.", order: "Награда оформлена.", task: "Заявка обработана.", campaign: "Кампания создана.",
        reportDecision: "Решение по отчёту сохранено.", taskDecision: "Решение по заявке сохранено.", reset: "Демо-данные сброшены.",
      };
      notify(messages[action.type] ?? "Изменения сохранены.");
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Действие не выполнено.", true);
      return false;
    } finally { setBusy(false); }
  };

  function navigate(next: PageName) {
    setPage(next);
    setTask(undefined);
    setReward(undefined);
    window.scrollTo({ top: 0 });
  }

  function openPage(next: PageName) {
    if (next === "profile") setProfileTab("reports");
    navigate(next);
  }

  function goMap() {
    setFilter("map");
    window.requestAnimationFrame(() => document.getElementById("task-list")?.scrollIntoView({ behavior: "smooth" }));
  }

  const allTasks = view.tasks.filter((entry) => entry.status === "published");
  const filtered = allTasks.filter((entry) => {
    const matchesTab = filter === "online" ? entry.online : !entry.online;
    return matchesTab && (!district || filter === "online" || entry.district === district) &&
      (!query || [entry.title, entry.description, entry.district, entry.address].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  });
  const activeTask = task ? view.tasks.find((entry) => entry.id === task.id) ?? task : undefined;
  const reportFor = (taskId: string) => view.reports.find((entry) => entry.taskId === taskId && entry.person === person);
  const groups = [...new Set(filtered.map((item) => item.district))]
    .sort((a, b) => a.localeCompare(b, "ru"));
  const headerLinks = role === "resident"
    ? [{ key: "tasks" as const, label: "Задания", icon: LayoutGrid }, { key: "shop" as const, label: "Магазин", icon: Gift }, { key: "profile" as const, label: "Профиль", icon: UserRound }]
    : [{ key: "desk" as const, label: "Кабинет", icon: ClipboardList }];

  return <FormError.Provider value={message?.error ? message.text : undefined}>
    <header className="site-header"><div className="container header-row">
      <button className="brand" onClick={() => navigate(role === "resident" ? "tasks" : "desk")} aria-label="Город говорит спасибо, главная">
        <span className="brand-mark"><HandHeart size={25} strokeWidth={2} /></span><span>Город говорит<br />спасибо<span className="period">.</span></span>
      </button>
      <nav className="top-nav" aria-label="Основная навигация">{headerLinks.map(({ key, label }) => <button className={page === key ? "active" : ""} aria-current={page === key ? "page" : undefined} onClick={() => openPage(key)} key={key}>{label}</button>)}</nav>
      <div className="header-end">
        {role === "resident" && <button className="balance" onClick={() => { setProfileTab("balance"); navigate("profile"); }} aria-label={"Баланс " + view.balance + " баллов"}><Coins size={18} /><b>{view.balance}</b><span>баллов</span></button>}
        <RolePicker role={role} person={person} onChange={(next, name) => void changeRole(next, name)} />
      </div>
    </div></header>
    <main className="container main-content">
      {page === "tasks" && role === "resident" && <>
        <section className="hero">
          <div className="hero-content">
            <div className="city"><MapPin size={16} /> Казань</div>
            <h1>Город говорит<br />спасибо<span>.</span></h1>
            <p>Выполняйте городские задания, получайте баллы и обменивайте их на награды.</p>
            <button className="btn lime" onClick={goMap}><MapIcon size={18} /> Задания на карте</button>
          </div>
        </section>
        <section className="task-list" id="task-list">
          <div className="section-title"><h2>Задания</h2><p>{filter === "online" ? "Участвуйте онлайн" : "Найдите дело рядом с собой"}</p></div>
          <div className="task-filters">
            <div className="segmented" aria-label="Вид заданий">
              <button onClick={() => setFilter("library")} aria-pressed={filter === "library"}><LayoutGrid size={18} /> Библиотека</button>
              <button onClick={() => setFilter("map")} aria-pressed={filter === "map"}><MapIcon size={18} /> Карта</button>
              <button onClick={() => setFilter("online")} aria-pressed={filter === "online"}><Globe size={18} /> Интернет</button>
            </div>
            <div className="filter-fields">
              {filter !== "online" && <label className="district-select"><ListFilter size={17} /><select aria-label="Район" value={district} onChange={(event) => setDistrict(event.target.value)}>
                <option value="">Все районы</option>{Object.keys(districts).map((name) => <option key={name}>{name}</option>)}
              </select></label>}
              <label className="search"><Search size={18} /><input type="search" aria-label="Найти задание" placeholder="Поиск заданий" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            </div>
          </div>
          <div className="list-meta">{filtered.length} {filtered.length === 1 ? "задание" : filtered.length > 1 && filtered.length < 5 ? "задания" : "заданий"}</div>
          {filter === "map" && <MapView tasks={filtered} onOpen={setTask} />}
          {filtered.length > 0 ? filter === "library" && !district
            ? <div className="district-groups">{groups.map((name) => <section key={name}>
              <h3 className="district-heading">{name} район</h3>
              <div className="cards">{filtered.filter((entry) => entry.district === name).map((entry) =>
                <TaskCard task={entry} report={reportFor(entry.id)} key={entry.id} onOpen={() => setTask(entry)} />)}</div>
            </section>)}</div>
            : <div className={"cards" + (filter === "map" ? " map-results" : "")}>{filtered.map((entry) =>
              <TaskCard task={entry} report={reportFor(entry.id)} key={entry.id} compact={filter === "map"} onOpen={() => setTask(entry)} />)}</div>
            : <Empty title="Заданий не найдено" detail="Измените поисковый запрос или район." />}
        </section>
      </>}
      {page === "shop" && role === "resident" && <Shop view={view} onOrder={setReward} />}
      {page === "profile" && role === "resident" && <Profile view={view} person={person} tab={profileTab} onTab={setProfileTab} onOpen={setTask} onShop={() => openPage("shop")} />}
      {page === "desk" && role === "organizer" && <OrganizerPanel view={view} busy={busy} submit={submit} role={role} />}
      {page === "desk" && role === "moderator" && <ModeratorPanel view={view} busy={busy} submit={submit} role={role} />}
    </main>
    <footer className="site-footer"><div className="container"><span><HandHeart size={18} /> Город говорит спасибо</span><small>Демонстрационный проект · Казань</small></div></footer>
    <nav className="mobile-nav" aria-label="Мобильная навигация">
      {headerLinks.map(({ key, label, icon: Icon }) => <button key={key} className={page === key ? "active" : ""} aria-current={page === key ? "page" : undefined} onClick={() => openPage(key)}><Icon size={21} />{label}</button>)}
    </nav>
    {activeTask && <Details task={activeTask} report={view.reports.find((item) => item.taskId === activeTask.id && item.person === person)}
      organizerPhotos={view.attachmentCounts[activeTask.id + ":" + person] ?? 0}
      busy={busy} onClose={() => setTask(undefined)} submit={submit} />}
    {reward && <Checkout reward={view.rewards.find((item) => item.id === reward.id) ?? reward} balance={view.balance} busy={busy}
      onClose={() => setReward(undefined)} submit={submit} />}
    {message && <div className={"toast " + (message.error ? "error" : "")} role={message.error ? "alert" : "status"}>
      {!message.error && <CheckCircle2 size={20} />}<span>{message.text}</span><button aria-label="Закрыть уведомление" onClick={() => setMessage(undefined)}><X size={18}/></button>
    </div>}
  </FormError.Provider>;
}
