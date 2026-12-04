"use client";

import { Check, CheckCircle2, ChevronDown, ClipboardList, Coins, Gift, Globe, HandHeart, LayoutGrid, Map as MapIcon, MapPin, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type TouchEvent } from "react";
import { districts, evidenceLabels, personas, reviewLabels, types, type Evidence, type Persona, type Report, type Reward, type Role, type Task, type View } from "../lib/platform";
import type { Action } from "../lib/workspace";
import MapView from "./map-view";
import { ModeratorPanel, OrganizerPanel, type Submit } from "./panels";
import { Dialog, Empty, FileField, FormError, photoPath, Points, RolePicker, TaskCard, type PhotoForm } from "./widgets";

const residentLinks = [
  { key: "tasks", label: "Задания", icon: LayoutGrid },
  { key: "map", label: "Карта", icon: MapIcon },
  { key: "shop", label: "Магазин", icon: Gift },
  { key: "profile", label: "Профиль", icon: UserRound },
] as const;
type PageName = (typeof residentLinks)[number]["key"] | "balance" | "online" | "desk";
type ProfileTab = "reports" | "orders" | "balance";

function residentPage(hash: string, home: "map" | "tasks"): Exclude<PageName, "desk"> {
  if (hash === "#balance") return "balance";
  if (hash === "#online") return "online";
  return residentLinks.find(({ key }) => hash === "#" + key)?.key ?? home;
}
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

const welcomeKey = "civic.mobile-tutorial-seen";
const welcomeSteps = [
  {
    theme: "map", icon: MapIcon, marker: MapPin, title: "Найди задание",
    description: "Нажми на метку на карте и выбери, что сделать в городе.",
  },
  {
    theme: "task", icon: ClipboardList, marker: CheckCircle2, title: "Заработай баллы",
    description: "Выполни задание и отправь результат. Баллы начислят после подтверждения.",
  },
  {
    theme: "prize", icon: Gift, marker: Coins, title: "Забери приз",
    description: "Обменяй баллы на мерч, сертификат или экскурсию в магазине.",
  },
];

function MobileWelcome({ onClose, onMap }: { onClose: () => void; onMap: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const slidesRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const lastStep = step === welcomeSteps.length - 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function goToStep(next: number) {
    const slides = slidesRef.current;
    slides?.scrollTo({ left: next * slides.clientWidth });
  }

  return <dialog ref={dialogRef} className="dialog tutorial" aria-label="Как играть"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="tutorial-layout">
      <header className="tutorial-header">
        <span><HandHeart size={20} aria-hidden="true" /> Как играть</span>
        <button type="button" className="tutorial-skip" onClick={onClose}>Пропустить</button>
      </header>
      <div className="tutorial-slides" ref={slidesRef} onScroll={(event) => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setStep(Math.max(0, Math.min(welcomeSteps.length - 1, Math.round(scrollLeft / clientWidth))));
      }}>
        {welcomeSteps.map(({ theme, icon: Icon, marker: Marker, title, description }, index) =>
          <section className="tutorial-slide" key={theme} aria-hidden={step !== index}>
            <div className={"tutorial-art tutorial-art-" + theme} aria-hidden="true">
              <div className="tutorial-tile"><Icon strokeWidth={1.5} /></div>
              <div className="tutorial-marker"><Marker strokeWidth={2} /></div>
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
          </section>)}
      </div>
      <footer className="tutorial-footer">
        <div className="tutorial-progress" role="progressbar" aria-label="Шаг знакомства"
          aria-valuemin={0} aria-valuemax={welcomeSteps.length} aria-valuenow={step + 1}
          aria-valuetext={`Шаг ${step + 1} из ${welcomeSteps.length}`}>
          {welcomeSteps.map(({ theme }, index) => <span key={theme} className={index <= step ? "filled" : undefined} />)}
        </div>
        <div className="tutorial-actions">
          <button type="button" className="btn quiet" onClick={() => goToStep(step - 1)} disabled={step === 0}>Назад</button>
          <button type="button" className="btn primary" onClick={lastStep ? onMap : () => goToStep(step + 1)}>
            {lastStep ? "Открыть карту" : "Дальше"}
          </button>
        </div>
      </footer>
    </div>
  </dialog>;
}

function DistrictPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="district-trigger" aria-haspopup="dialog" aria-expanded={open}
      aria-label={value ? "Район: " + value : "Район: все районы"} data-selected={Boolean(value)}
      onClick={() => setOpen(true)}>
      <MapPin size={17} aria-hidden="true" />
      <span>{value || "Все районы"}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <Dialog title="Выберите район" onClose={() => setOpen(false)}>
      <div className="district-options" role="group" aria-label="Районы Казани">
        {["", ...Object.keys(districts)].map((name) =>
          <button type="button" key={name} aria-pressed={name === value} onClick={() => {
            onChange(name);
            setOpen(false);
          }}>
            <span>{name || "Все районы"}</span>
            {name === value && <Check size={19} aria-hidden="true" />}
          </button>)}
      </div>
    </Dialog>}
  </>;
}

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
    <div className="page-heading"><div><h1>Магазин</h1>
      <p>Обменивайте баллы на мерч, сертификаты и экскурсии.</p></div><Points value={view.balance} /></div>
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

function Profile({ view, person, initialTab, onOpen, onShop, onTasks }: {
  view: View; person: Persona; initialTab: ProfileTab; onOpen: (task: Task) => void; onShop: () => void; onTasks: () => void;
}) {
  const [tab, setTab] = useState(initialTab);
  return <div className="page-admin">
    <div className="page-heading"><div><p className="eyebrow"><UserRound size={17} /> Профиль жителя</p>
      <h1>{personas[person]}</h1><p>Ваши задания, баллы и награды.</p></div>
      <div className="profile-actions"><Points value={view.balance} /><button className="btn primary" onClick={onShop}>Выбрать награду</button></div></div>
    <div className="tabs">
      <button className={tab === "reports" ? "active" : ""} aria-pressed={tab === "reports"} onClick={() => setTab("reports")}>Мои задания</button>
      <button className={tab === "orders" ? "active" : ""} aria-pressed={tab === "orders"} onClick={() => setTab("orders")}>Заказы</button>
      <button className={tab === "balance" ? "active" : ""} aria-pressed={tab === "balance"} onClick={() => setTab("balance")}>История баллов</button>
    </div>
    {tab === "reports" && (view.reports.length ? <div className="queue-list">{view.reports.map((report) => {
      const task = view.tasks.find((candidate) => candidate.id === report.taskId);
      return <article className="record" key={report.id}><div>
        <span className={"pill " + (report.status === "approved" ? "green" : "peach")}>{statusLabel[report.status]}</span>
        <h3>{task?.title ?? "Городское задание"}</h3><p>{report.reason}</p></div>
        {task && <button className="btn quiet" onClick={() => onOpen(task)}>Открыть отчёт</button>}
      </article>;
    })}</div> : <div><Empty title="Здесь появятся ваши отчёты" detail="Выберите задание, выполните его и отправьте результат." /><button className="btn primary empty-action" onClick={onTasks}>Найти задание</button></div>)}
    {tab === "orders" && (view.orders.length ? <div className="queue-list">{view.orders.map((order) => <article className="record" key={order.id}>
      <div><h3>{order.title}</h3><p>{order.result}</p>{order.delivery && <small>{order.delivery}</small>}</div><Points value={order.price} />
    </article>)}</div> : <div><Empty title="Заказов пока нет" detail="Выберите награду и обменяйте на неё баллы." /><button className="btn primary empty-action" onClick={onShop}>Посмотреть награды</button></div>)}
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
  const [district, setDistrict] = useState("");
  const [placeQuery, setPlaceQuery] = useState("");
  const [onlineQuery, setOnlineQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const [task, setTask] = useState<Task>();
  const [reward, setReward] = useState<Reward>();

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(undefined), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  const [isMobile, setIsMobile] = useState(false);
  const [welcomeSeen, setWelcomeSeen] = useState(true);
  const taskSwipe = useRef<{ x: number; y: number } | null>(null);
  const residentHome = isMobile ? "map" : "tasks";

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 820px)");
    const syncViewport = () => setIsMobile(mobile.matches);
    try {
      setWelcomeSeen(localStorage.getItem(welcomeKey) === "1");
    } catch {
      setWelcomeSeen(false);
    }
    syncViewport();
    mobile.addEventListener("change", syncViewport);
    return () => mobile.removeEventListener("change", syncViewport);
  }, []);

  function dismissWelcome() {
    setWelcomeSeen(true);
    try {
      localStorage.setItem(welcomeKey, "1");
    } catch {
      // The welcome stays dismissed for this visit when storage is disabled.
    }
  }

  useEffect(() => {
    if (role !== "resident") return;
    function syncPage() {
      setPage(residentPage(window.location.hash, residentHome));
      setTask(undefined);
      setReward(undefined);
    }
    syncPage();
    function onHashChange() {
      syncPage();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [role, residentHome]);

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
      const url = new URL(window.location.href);
      url.hash = "";
      window.history.replaceState(null, "", url);
      setPage(next === "resident" ? residentHome : "desk");
      window.scrollTo({ top: 0, behavior: "instant" });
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

  function navigate(next: PageName, preserveFocus = false) {
    if (role === "resident") {
      const url = new URL(window.location.href);
      // Keep explicit sections addressable even when the viewport changes.
      url.hash = next;
      if (url.href !== window.location.href) window.history.pushState(null, "", url);
    }
    setPage(next);
    setTask(undefined);
    setReward(undefined);
    if (!preserveFocus) document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function startTaskSwipe(event: TouchEvent<HTMLElement>) {
    taskSwipe.current = null;
    if (!isMobile || page === "map" || event.touches.length !== 1) return;
    if (event.target instanceof Element && event.target.closest("input, select, button, a")) return;
    const touch = event.touches[0];
    taskSwipe.current = { x: touch.clientX, y: touch.clientY };
  }

  function endTaskSwipe(event: TouchEvent<HTMLElement>) {
    const start = taskSwipe.current;
    taskSwipe.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (page === "tasks" && dx < 0) navigate("online");
    if (page === "online" && dx > 0) navigate("tasks");
  }

  const isMap = page === "map";
  const isOnline = page === "online";
  const query = isOnline ? onlineQuery : placeQuery;
  const setQuery = isOnline ? setOnlineQuery : setPlaceQuery;

  const allTasks = view.tasks.filter((entry) => entry.status === "published");
  const filtered = allTasks.filter((entry) => {
    const matchesTab = entry.online === isOnline;
    return matchesTab && (!district || isOnline || entry.district === district) &&
      (!query || [entry.title, entry.description, entry.district, entry.address].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  });
  const activeTask = task ? view.tasks.find((entry) => entry.id === task.id) ?? task : undefined;
  const reportFor = (taskId: string) => view.reports.find((entry) => entry.taskId === taskId && entry.person === person);
  const groups = [...new Set(filtered.map((item) => item.district))]
    .sort((a, b) => a.localeCompare(b, "ru"));
  const headerLinks = role === "resident"
    ? residentLinks
    : [{ key: "desk" as const, label: "Кабинет", icon: ClipboardList }];
  const activeSection = page === "balance" ? "profile" : isOnline ? "tasks" : page;

  function renderNavigation(className: string) {
    return <nav className={className} aria-label="Основная навигация">
      {headerLinks.map(({ key, label, icon: Icon }) => <button key={key} aria-current={activeSection === key ? "page" : undefined} onClick={() => navigate(key)}>
        <Icon size={20} aria-hidden="true" />{label}
      </button>)}
    </nav>;
  }

  return <FormError.Provider value={message?.error ? message.text : undefined}>
    <header className="site-header"><div className="container header-row">
      <button className="brand" onClick={() => navigate(role === "resident" ? residentHome : "desk")} aria-label="Город говорит спасибо, главная">
        <span className="brand-mark"><HandHeart size={25} strokeWidth={2} /></span><span>Город говорит<br />спасибо</span>
      </button>
      {renderNavigation("top-nav")}
      <div className="header-end">
        {role === "resident" && <button className="balance" onClick={() => navigate("balance")} aria-label={"История баллов · " + view.balance + " баллов"}><Coins size={18} /><b>{view.balance}</b><span>баллов</span></button>}
        <RolePicker role={role} person={person} onChange={(next, name) => void changeRole(next, name)} />
      </div>
    </div></header>
    <main className={isMap ? "container main-content map-content" : "container main-content"} id="main-content" tabIndex={-1}>
      {(page === "tasks" || isMap || isOnline) && role === "resident" && <>
        {page === "tasks" && !isMobile && <section className="hero tasks-hero">
          <div className="hero-content">
            <div className="city"><MapPin size={16} /> Казань</div>
            <h1>Город говорит<br />спасибо</h1>
            <p>Выполняйте городские задания, получайте баллы и обменивайте их на награды.</p>
            <a className="btn lime" href="#task-list" onClick={(event) => {
              event.preventDefault();
              const list = document.getElementById("task-list");
              list?.focus({ preventScroll: true });
              list?.scrollIntoView();
            }}><LayoutGrid size={18} /> Выбрать задание</a>
          </div>
        </section>}
        <section className={isMap ? "task-list map-page" : isOnline ? "task-list online-page" : "task-list"} id="task-list" tabIndex={-1}
          onTouchStart={startTaskSwipe} onTouchEnd={endTaskSwipe} onTouchCancel={() => { taskSwipe.current = null; }}>
          <div className={isMap ? "map-stage" : undefined}>
            <div className={isMap ? "map-toolbar" : undefined}>
              <div className="section-title">
                {isMap && <h1>Задания на карте</h1>}
                {isOnline && <h1><span className="online-title-prefix">Онлайн-</span><span className="online-title-word">задания</span></h1>}
                {page === "tasks" && <h2>Задания</h2>}
                {isMap && <p>Нажмите на метку, чтобы открыть задание.</p>}
              </div>
              <div className="task-filters">
                {!isMap && <div className="segmented" role="group" aria-label="Формат заданий">
                  <button onClick={() => navigate("tasks", true)} aria-pressed={!isOnline}><MapPin size={18} /> В городе</button>
                  <a href="#online" aria-current={isOnline ? "page" : undefined}><Globe size={18} /> Онлайн</a>
                </div>}
                <div className="filter-fields">
                  {!isOnline && <DistrictPicker value={district} onChange={setDistrict} />}
                  <label className="search"><Search size={18} /><input type="search" aria-label="Найти задание" placeholder="Поиск заданий" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
                </div>
              </div>
              <div className="list-meta">
                <span>{filtered.length} {filtered.length === 1 ? "задание" : filtered.length > 1 && filtered.length < 5 ? "задания" : "заданий"}</span>
                {isMap && <div className="map-actions">
                  <a className="btn quiet" href="#online">Онлайн-задания</a>
                  <button className="btn quiet" type="button" onClick={() => {
                    const results = document.getElementById("map-task-list");
                    results?.focus({ preventScroll: true });
                    results?.scrollIntoView();
                  }}>К списку заданий</button>
                </div>}
              </div>
            </div>
            {isMap && <MapView key={district} tasks={filtered} district={district} onOpen={setTask} />}
          </div>
          {isMap && <h2 className="map-task-list" id="map-task-list" tabIndex={-1}>Задания с карты</h2>}
          <div className={isMap ? undefined : "task-swipe-viewport"}>
            <div key={page} className={isMap ? undefined : isOnline ? "task-swipe-pane from-right" : "task-swipe-pane from-left"}>
              {filtered.length > 0 ? !isMap && !isOnline && !district
                ? <div className="district-groups">{groups.map((name) => <section key={name}>
                  <h3 className="district-heading">{name} район</h3>
                  <div className="cards">{filtered.filter((entry) => entry.district === name).map((entry) =>
                    <TaskCard task={entry} report={reportFor(entry.id)} key={entry.id} onOpen={() => setTask(entry)} />)}</div>
                </section>)}</div>
                : <div className={"cards" + (isMap ? " map-results" : "")}>{filtered.map((entry) =>
                  <TaskCard task={entry} report={reportFor(entry.id)} key={entry.id} compact={isMap} onOpen={() => setTask(entry)} />)}</div>
                : <Empty title="Заданий не найдено" detail={isOnline ? "Измените поисковый запрос." : "Измените поисковый запрос или район."} />}
            </div>
          </div>
        </section>
      </>}
      {page === "shop" && role === "resident" && <Shop view={view} onOrder={setReward} />}
      {(page === "profile" || page === "balance") && role === "resident" && <Profile key={page} view={view} person={person}
        initialTab={page === "balance" ? "balance" : "reports"} onOpen={setTask} onShop={() => navigate("shop")} onTasks={() => navigate("tasks")} />}
      {page === "desk" && role === "organizer" && <OrganizerPanel view={view} busy={busy} submit={submit} role={role} />}
      {page === "desk" && role === "moderator" && <ModeratorPanel view={view} busy={busy} submit={submit} role={role} />}
    </main>
    <footer className="site-footer"><div className="container"><span><HandHeart size={18} /> Город говорит спасибо</span><small>Демонстрационный проект · Казань</small></div></footer>
    {renderNavigation("mobile-nav")}
    {isMobile && !welcomeSeen && role === "resident" && !activeTask && !reward &&
      <MobileWelcome onClose={dismissWelcome} onMap={() => {
        dismissWelcome();
        window.requestAnimationFrame(() => navigate("map"));
      }} />}
    {activeTask && <Details task={activeTask} report={reportFor(activeTask.id)}
      organizerPhotos={view.attachmentCounts[activeTask.id + ":" + person] ?? 0}
      busy={busy} onClose={() => setTask(undefined)} submit={submit} />}
    {reward && <Checkout reward={view.rewards.find((item) => item.id === reward.id) ?? reward} balance={view.balance} busy={busy}
      onClose={() => setReward(undefined)} submit={submit} />}
    {message && <div className={"toast " + (message.error ? "error" : "")} role={message.error ? "alert" : "status"}>
      {!message.error && <CheckCircle2 size={20} />}<span>{message.text}</span><button aria-label="Закрыть уведомление" onClick={() => setMessage(undefined)}><X size={18}/></button>
    </div>}
  </FormError.Provider>;
}
