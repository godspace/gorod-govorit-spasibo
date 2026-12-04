"use client";

import { Camera, Check, ClipboardList, Layers, MapPin, Plus, SlidersHorizontal, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { districts, evidenceLabels, personas, reviewLabels, stepLabels, stepsFor, types, type Evidence, type Kind, type Persona, type Report, type Role, type Step, type Task, type Template, type Tool, type View } from "../lib/platform";
import type { Action } from "../lib/workspace";
import { Dialog, Empty, FileField, Points, type PhotoForm } from "./widgets";

export type Submit = (action: Action, files?: PhotoForm) => Promise<boolean>;
type Shared = { view: View; busy: boolean; submit: Submit; role: Role };

function value(form: FormData, key: string) { return String(form.get(key) ?? "").trim(); }
const imageProof = ["photo", "before", "after"] as Evidence[];
const statusLabel = { pending: "На модерации", published: "Опубликовано", returned: "На доработке" };

function FieldCheck({ selected, onChange }: { selected: Evidence[]; onChange: (items: Evidence[]) => void }) {
  return <div className="check-list">{(Object.keys(evidenceLabels) as Evidence[]).map((slot) => (
    <label key={slot} className="check-chip"><input type="checkbox" checked={selected.includes(slot)}
      onChange={(event) => onChange(event.target.checked ? [...selected, slot] : selected.filter((item) => item !== slot))} />
      {evidenceLabels[slot]}
    </label>
  ))}</div>;
}

function TaskForm({ view, submit, busy, onClose, task }: Shared & { onClose: () => void; task?: Task }) {
  const [kind, setKind] = useState<Kind>(task?.kind ?? "cleanup");
  const [selected, setSelected] = useState<Evidence[]>(task?.evidence ?? view.templates.find((entry) => entry.kind === "cleanup")?.evidence ?? ["before", "after"]);
  const [online, setOnline] = useState(task?.online ?? false);
  const [source, setSource] = useState(task?.photoBy ?? "resident");
  const template = view.templates.find((entry) => entry.kind === kind);
  const [criteria, setCriteria] = useState(task?.criteria ?? template?.criteria ?? "");
  const hasImages = selected.some((item) => imageProof.includes(item));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const photoBy = hasImages ? source : "resident";
    const saved = await submit({
      type: "task", editId: task?.id,
      values: {
        title: value(data, "title"), description: value(data, "description"), kind, criteria,
        address: value(data, "address"), district: value(data, "district"), online,
        points: Number(value(data, "points")), deadline: value(data, "deadline"),
        evidence: selected, mode: value(data, "mode") as Task["mode"], publish: value(data, "publish") as Task["publish"],
        photoBy, riskAccepted: !hasImages || photoBy === "organizer" || data.get("risk") === "on", question: value(data, "question"),
        lat: value(data, "lat") ? Number(value(data, "lat")) : undefined,
        lng: value(data, "lng") ? Number(value(data, "lng")) : undefined,
      },
    });
    if (saved) onClose();
  }

  return <Dialog title={task ? "Доработать задание" : "Новое задание"} onClose={onClose}>
    <form className="form" onSubmit={save}>
      <label>Тип задания<select value={kind} onChange={(event) => {
        const next = event.target.value as Kind;
        const chosen = view.templates.find((entry) => entry.kind === next);
        setKind(next); setCriteria(chosen?.criteria ?? ""); setSelected(chosen?.evidence ?? ["text"]); setOnline(next === "survey");
      }}>{Object.entries(types).map(([key, info]) => <option key={key} value={key}>{info.title}</option>)}</select></label>
      <p className="form-hint"><Layers size={15} />{template ? "Шаблон «" + template.title + "»" : "Агент создаст общий шаблон для этого типа."}</p>
      <label>Название<input name="title" defaultValue={task?.title} placeholder="Например, субботник у озера" required minLength={4} maxLength={100} /></label>
      <label>Что нужно сделать<textarea name="description" rows={3} defaultValue={task?.description} placeholder="Опишите действие и результат" required minLength={10} maxLength={1600} /></label>
      <label className="inline-check"><input type="checkbox" checked={online} onChange={(event) => setOnline(event.target.checked)} /> Онлайн-задание</label>
      {!online && <>
        <div className="form-grid">
          <label>Район<select name="district" defaultValue={task?.district || "Вахитовский"}>{Object.keys(districts).map((district) => <option key={district}>{district}</option>)}</select></label>
          <label>Место выполнения<input name="address" defaultValue={task?.address} placeholder="Улица, дом или ориентир" required maxLength={180} /></label>
        </div>
        <details className="coords"><summary>Уточнить точку на карте</summary><div className="form-grid">
          <label>Широта<input name="lat" defaultValue={task?.lat} type="number" step="any" min={55.60} max={56.03} placeholder="55.7917" /></label>
          <label>Долгота<input name="lng" defaultValue={task?.lng} type="number" step="any" min={48.80} max={49.50} placeholder="49.1282" /></label>
        </div><p className="form-hint">По умолчанию метка ставится в центре выбранного района.</p></details>
      </>}
      <div className="form-grid">
        <label>Баллы<input name="points" type="number" required min={1} max={1000} defaultValue={task?.points ?? 40} /></label>
        <label>Срок<input name="deadline" type="date" defaultValue={task?.deadline} /></label>
      </div>
      <fieldset><legend>Подтверждение выполнения</legend><FieldCheck selected={selected} onChange={setSelected} /></fieldset>
      {selected.includes("answer") && <label>Вопрос для жителя<input name="question" defaultValue={task?.question} required maxLength={180} /></label>}
      <label>Критерии проверки<textarea rows={2} value={criteria} onChange={(event) => setCriteria(event.target.value)} required minLength={4} maxLength={1000} /></label>
      {hasImages && <>
        <label>Кто делает фото<select value={source} onChange={(event) => setSource(event.target.value as Task["photoBy"])}>
          <option value="resident">Житель</option><option value="organizer">Организатор</option>
        </select></label>
        {source === "resident" && <label className="inline-check"><input name="risk" type="checkbox" required defaultChecked={task?.riskAccepted} /> Принимаю фото жителя с учётом риска подмены</label>}
      </>}
      <div className="form-grid">
        <label>Публикация<select name="publish" defaultValue={task?.publish ?? "auto"}>
          <option value="auto">Автоматически после ИИ</option><option value="manual">Подтверждает модератор</option>
        </select></label>
        <label>Проверка отчёта<select name="mode" defaultValue={task?.mode ?? "ai"}>
          {Object.entries(reviewLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select></label>
      </div>
      <button type="submit" className="btn primary" disabled={busy || !selected.length}><Sparkles size={17} />{busy ? "Подготавливаем карточку…" : "Отправить на модерацию"}</button>
    </form>
  </Dialog>;
}

function CampaignForm({ submit, busy, onClose }: Pick<Shared, "submit" | "busy"> & { onClose: () => void }) {
  return <Dialog title="Новая кампания" onClose={onClose}>
    <form className="form" onSubmit={async (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      if (await submit({ type: "campaign", title: value(f, "title"), goal: value(f, "goal"), question: value(f, "question"),
        addresses: value(f, "addresses").split("\n").map((line) => line.trim()).filter(Boolean), district: value(f, "district"),
        points: Number(value(f, "points")), mode: value(f, "mode") as Task["mode"], publish: value(f, "publish") as Task["publish"], })) onClose();
    }}>
      <label>Название<input name="title" required minLength={4} maxLength={100} /></label>
      <label>Цель<textarea name="goal" rows={2} required minLength={6} maxLength={1200} /></label>
      <label>Проверяемый вопрос<input name="question" required minLength={4} maxLength={160} placeholder="Есть ли указатель к входу?" /></label>
      <label>Адреса, по одному на строку<textarea name="addresses" rows={4} required placeholder="ул. Пушкина, 86" /></label>
      <div className="form-grid">
        <label>Район<select name="district">{Object.keys(districts).map((district) => <option key={district}>{district}</option>)}</select></label>
        <label>Баллы за наблюдение<input name="points" type="number" min={1} max={1000} required defaultValue={40} /></label>
      </div>
      <div className="form-grid">
        <label>Публикация<select name="publish"><option value="auto">Автоматически после ИИ</option><option value="manual">Подтверждает модератор</option></select></label>
        <label>Проверка отчёта<select name="mode">{Object.entries(reviewLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      </div>
      <button type="submit" className="btn primary" disabled={busy}>{busy ? "Формируем карточки…" : "Создать пакет заданий"}</button>
    </form>
  </Dialog>;
}

function OrganizerPhotoForm({ task, busy, submit, onClose }: { task: Task; busy: boolean; submit: Submit; onClose: () => void }) {
  const [files, setFiles] = useState<PhotoForm>({});
  return <Dialog title="Фото организатора" onClose={onClose}>
    <form className="form" onSubmit={async (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      if (await submit({ type: "organizerPhotos", id: task.id, person: value(data, "person") as Persona }, files)) onClose();
    }}>
      <p className="form-hint">{task.title}</p>
      <label>Участник<select name="person">{Object.entries(personas).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      {task.evidence.filter((slot) => imageProof.includes(slot)).map((slot) =>
        <FileField key={slot} slot={slot} value={files[slot]} onChange={(file) => setFiles((prev) => ({ ...prev, [slot]: file }))} />)}
      <button className="btn primary" type="submit" disabled={busy}>Сохранить фото</button>
    </form>
  </Dialog>;
}

export function OrganizerPanel(props: Shared) {
  const [tab, setTab] = useState<"tasks" | "reports" | "campaigns">("tasks");
  const [modal, setModal] = useState<"task" | "campaign" | "photo">();
  const [selected, setSelected] = useState<Task>();
  const [decision, setDecision] = useState<Report>();
  const reports = props.view.reports.filter((report) => report.status === "review");
  function open(next: "task" | "campaign" | "photo", task?: Task) { setSelected(task); setModal(next); }
  return <div className="page-admin">
    <div className="page-heading"><div><p className="eyebrow"><ClipboardList size={17} /> Организатор</p><h1>Задания и отчёты</h1>
      <p>Создавайте задания, проверяйте отчёты и публикуйте результаты.</p></div>
      {tab !== "reports" && <button className="btn primary" onClick={() => open(tab === "tasks" ? "task" : "campaign")}><Plus size={19} />{tab === "tasks" ? "Создать задание" : "Создать кампанию"}</button>}
    </div>
    <div className="tabs"><button className={tab === "tasks" ? "active" : ""} onClick={() => setTab("tasks")}>Задания</button>
      <button className={tab === "reports" ? "active" : ""} onClick={() => setTab("reports")}>Отчёты {reports.length > 0 && <span>{reports.length}</span>}</button>
      <button className={tab === "campaigns" ? "active" : ""} onClick={() => setTab("campaigns")}>Кампании</button></div>
    {tab === "tasks" && <div className="queue-list">{props.view.tasks.map((task) => <article key={task.id} className="record">
      <div><span className={"pill " + (task.status === "published" ? "green" : "peach")}>{statusLabel[task.status]}</span>
        <h3>{task.title}</h3><p>{task.online ? "Онлайн" : task.address} · {reviewLabels[task.mode]}</p>
        {task.note && <small>{task.note}</small>}</div>
      {task.status === "returned" && <button className="btn quiet" onClick={() => open("task", task)}>Доработать</button>}
      {task.status === "published" && task.photoBy === "organizer" && task.evidence.some((slot) => imageProof.includes(slot)) &&
        <button className="btn quiet" onClick={() => open("photo", task)}><Camera size={17} /> Добавить фото</button>}
    </article>)}</div>}
    {tab === "reports" && (reports.length ? <div className="queue-list">{reports.map((report) => <article key={report.id} className="record">
      <div><h3>{props.view.tasks.find((task) => task.id === report.taskId)?.title || "Отчёт"}</h3>
        <p>{personas[report.person]} · {report.reason}</p></div>
      <button className="btn quiet" onClick={() => setDecision(report)}>Проверить</button>
    </article>)}</div> : <Empty title="Нет отчётов на проверке" detail="Здесь появятся отчёты по вашим заданиям." />)}
    {tab === "campaigns" && <div className="queue-list">{props.view.campaigns.map((campaign) => <article key={campaign.id} className="record vertical">
      <h3>{campaign.title}</h3><p>{campaign.goal}</p>
      <div className="outcomes">{props.view.tasks.filter((task) => task.campaignId === campaign.id && !task.recheckFor).map((task) => {
        const result = props.view.outcomes[task.id];
        return <div key={task.id}><span><MapPin size={16} /> {task.address}</span>
          <strong>{result?.result || (result?.recheck ? "Перепроверка" : "Сбор наблюдений")}</strong><small>{result?.count || 0} отч.</small></div>;
      })}</div>
    </article>)}</div>}
    {modal === "task" && <TaskForm {...props} task={selected} onClose={() => setModal(undefined)} />}
    {modal === "campaign" && <CampaignForm {...props} onClose={() => setModal(undefined)} />}
    {modal === "photo" && selected && <OrganizerPhotoForm {...props} task={selected} onClose={() => setModal(undefined)} />}
    {decision && <DecisionForm item={decision} task={props.view.tasks.find((task) => task.id === decision.taskId)}
      submit={props.submit} busy={props.busy} role={props.role} onClose={() => setDecision(undefined)} />}
  </div>;
}

function DecisionForm({ item, task, busy, submit, role, onClose }: Pick<Shared, "busy" | "submit" | "role"> & { item: Task | Report; task?: Task; onClose: () => void }) {
  const report = "taskId" in item ? item : undefined;
  const [note, setNote] = useState("");
  async function send(decision: "approved" | "returned" | "rejected") {
    const action: Action = report ? { type: "reportDecision", id: item.id, status: decision, note }
      : { type: "taskDecision", id: item.id, approve: decision === "approved", note };
    if (await submit(action)) onClose();
  }
  return <Dialog title={report ? "Проверка отчёта" : "Модерация заявки"} onClose={onClose}>
    <div className="form">
      <h3>{task?.title}</h3><p className="form-hint">{task?.description}</p>
      <div className="callout"><strong>Критерии задания</strong><p>{task?.criteria}</p></div>
      {report ? <>
        <p><strong>{personas[report.person]}</strong>{report.answer && " · " + report.answer}</p>
        {report.text && <p className="long-text">{report.text}</p>}
        {report.files.length > 0 && <div className="report-photos">{report.files.map((file) => <a key={file.id} target="_blank" rel="noreferrer" href={"/api/photo?role=" + role + "&id=" + encodeURIComponent(file.id)}>
          <img alt={evidenceLabels[file.slot]} src={"/api/photo?role=" + role + "&id=" + encodeURIComponent(file.id)} /><span>{evidenceLabels[file.slot]}</span>
        </a>)}</div>}
        <div className="callout"><strong>{report.newTool ? "В отчёте использован новый инструмент" : "Результат проверки"}</strong>
          <p>{report.reason}</p><small>{report.provider}</small></div>
      </> : <div className="callout"><strong>Вывод первого этапа</strong><p>{task?.note}</p><small>{task?.template.title} · версия {task?.template.version}</small></div>}
      <label>Комментарий к решению<textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Обязателен при возврате или отклонении" /></label>
      <div className="actions">
        <button className="btn primary" disabled={busy} onClick={() => send("approved")}><Check size={17} />{report ? "Подтвердить" : "Опубликовать"}</button>
        <button className="btn quiet" disabled={busy} onClick={() => send("returned")}>На доработку</button>
        {report && <button className="btn danger" disabled={busy} onClick={() => send("rejected")}>Отклонить</button>}
      </div>
    </div>
  </Dialog>;
}

function ConfigForm({ entry, busy, submit, onClose }: Pick<Shared, "busy" | "submit"> & { entry: Template | Tool; onClose: () => void }) {
  const template = "kind" in entry ? entry : undefined;
  const tool = "steps" in entry ? entry : undefined;
  const [selected, setSelected] = useState<Evidence[]>(template?.evidence ?? []);
  return <Dialog title={template ? "Настроить спецификацию" : "Настроить инструмент"} onClose={onClose}>
    <form className="form" onSubmit={async (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      const title = value(f, "title");
      const action: Action = template
        ? { type: "template", id: entry.id, title, summary: value(f, "summary"), criteria: value(f, "criteria"), evidence: selected }
        : { type: "tool", id: entry.id, title, notes: value(f, "notes"), steps: f.getAll("step") as Step[] };
      if (await submit(action)) onClose();
    }}>
      <label>Название<input name="title" defaultValue={entry.title} required minLength={4} maxLength={100} /></label>
      {template && <>
        <label>Описание<textarea name="summary" defaultValue={template.summary} required rows={2} /></label>
        <label>Критерии<textarea name="criteria" defaultValue={template.criteria} required rows={3} /></label>
        <fieldset><legend>Материалы по умолчанию</legend><FieldCheck selected={selected} onChange={setSelected} /></fieldset>
      </>}
      {tool && <>
        <label>Пояснение к проверке<textarea name="notes" defaultValue={tool.notes} rows={3} maxLength={1000} /></label>
        <fieldset><legend>Операции проверки</legend>
          <input type="hidden" name="step" value="required" />
          <div className="check-list">{stepsFor(tool.compatible.split(":") as Evidence[]).map((step) =>
          <label className="check-chip" key={step}><input type="checkbox" name="step" value={step} disabled={step === "required"} defaultChecked={tool.steps.includes(step)} />{stepLabels[step]}</label>
        )}</div></fieldset>
      </>}
      <button className="btn primary" type="submit" disabled={busy}>Сохранить</button>
    </form>
  </Dialog>;
}

function ToolForm({ view, submit, busy, onClose }: Shared & { onClose: () => void }) {
  const [templateId, setTemplateId] = useState(view.templates[0]?.id ?? "");
  const [selected, setSelected] = useState<Evidence[]>(view.templates[0]?.evidence ?? []);
  return <Dialog title="Создать инструмент" onClose={onClose}>
    <form className="form" onSubmit={async (event) => {
      event.preventDefault();
      if (await submit({ type: "generateTool", templateId, evidence: selected })) onClose();
    }}>
      <label>Спецификация<select value={templateId} onChange={(event) => {
        setTemplateId(event.target.value);
        setSelected(view.templates.find((entry) => entry.id === event.target.value)?.evidence ?? []);
      }}>{view.templates.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}</select></label>
      <fieldset><legend>Материалы для проверки</legend><FieldCheck selected={selected} onChange={setSelected} /></fieldset>
      <button type="submit" className="btn primary" disabled={!templateId || !selected.length || busy}><Sparkles size={17} />{busy ? "Генерация…" : "Сгенерировать инструмент"}</button>
    </form>
  </Dialog>;
}

type ModerationTab = "tasks" | "reports" | "templates" | "tools";
export function ModeratorPanel(props: Shared) {
  const [tab, setTab] = useState<ModerationTab>("tasks");
  const [decision, setDecision] = useState<Task | Report>();
  const [settings, setSettings] = useState<Template | Tool>();
  const [newTool, setNewTool] = useState(false);
  const { view } = props;
  const tasks = view.tasks.filter((task) => task.status === "pending");
  const reports = view.reports.filter((report) => report.status === "review");
  const names: Record<ModerationTab, string> = { tasks: "Публикации", reports: "Отчёты", templates: "Спецификации", tools: "Инструменты" };
  return <div className="page-admin">
    <div className="page-heading"><div><p className="eyebrow"><SlidersHorizontal size={17} /> Модератор</p>
      <h1>Очередь проверки</h1><p>Заявки на публикацию, отчёты жителей и общие правила проверки.</p></div>
      {tab === "tools" ? <button className="btn primary" onClick={() => setNewTool(true)}><Plus size={19} /> Создать инструмент</button>
        : <div className="moderator-tools">
          <span className="status-source">Текст · {view.providers.text}<br />Фото · {view.providers.vision}</span>
          <button className="btn quiet" disabled={props.busy} onClick={() => {
            if (window.confirm("Сбросить демо-данные? Все задания, отчёты и баллы вернутся к исходным.")) void props.submit({ type: "reset" });
          }}>Сбросить демо</button>
        </div>}
    </div>
    <div className="tabs">{(Object.keys(names) as ModerationTab[]).map((key) => <button key={key} className={key === tab ? "active" : ""} onClick={() => setTab(key)}>
      {names[key]} {key === "tasks" && tasks.length > 0 && <span>{tasks.length}</span>}{key === "reports" && reports.length > 0 && <span>{reports.length}</span>}
    </button>)}</div>
    {tab === "tasks" && (tasks.length ? <div className="queue-list">{tasks.map((task) => <article className="record" key={task.id}>
      <div><h3>{task.title}</h3><p>{task.note}</p></div><button className="btn quiet" onClick={() => setDecision(task)}>Рассмотреть</button></article>)}</div>
      : <Empty title="Заявок на проверку пока нет" detail="Здесь появятся задания, переданные модератору." />)}
    {tab === "reports" && (reports.length ? <div className="queue-list">{reports.map((report) => <article className="record" key={report.id}>
      <div>{report.newTool && <span className="pill peach">Новый инструмент</span>}
        <h3>{view.tasks.find((task) => task.id === report.taskId)?.title || "Отчёт"}</h3><p>{personas[report.person]} · {report.reason}</p></div>
      <button className="btn quiet" onClick={() => setDecision(report)}>Проверить</button>
    </article>)}</div> : <Empty title="Нет отчётов на проверке" detail="Спорные отчёты и результаты новых инструментов появятся здесь." />)}
    {tab === "templates" && <div className="queue-list">{view.templates.map((entry) => <article className="record" key={entry.id}>
      <div><h3>{entry.title}</h3><p>{entry.summary}</p><small>Версия {entry.version}</small></div>
      <button className="btn quiet" onClick={() => setSettings(entry)}>Редактировать</button></article>)}</div>}
    {tab === "tools" && <div className="queue-list">{view.tools.map((entry) => <article className="record" key={entry.id}>
      <div><span className={"pill " + (entry.status === "verified" ? "green" : "peach")}>{entry.status === "verified" ? "Проверен" : "Новый"}</span>
        <h3>{entry.title}</h3><p>{entry.steps.map((step) => stepLabels[step]).join(" · ")}</p></div>
      <button className="btn quiet" onClick={() => setSettings(entry)}>Настроить</button></article>)}</div>}
    {decision && <DecisionForm item={decision} task={"taskId" in decision ? view.tasks.find((task) => task.id === decision.taskId) : decision}
      submit={props.submit} busy={props.busy} role={props.role} onClose={() => setDecision(undefined)} />}
    {settings && <ConfigForm entry={settings} submit={props.submit} busy={props.busy} onClose={() => setSettings(undefined)} />}
    {newTool && <ToolForm {...props} onClose={() => setNewTool(false)} />}
  </div>;
}
