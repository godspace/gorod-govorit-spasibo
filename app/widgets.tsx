"use client";

import { Activity, Check, ChevronDown, Coins, Globe, MapPin, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { evidenceLabels, personas, types, type Evidence, type Persona, type Report, type ReportStatus, type Role, type Task } from "../lib/platform";

export const roles: Record<Role, string> = { resident: "Житель", organizer: "Организатор", moderator: "Модератор" };
export type PhotoForm = Partial<Record<Evidence, File>>;
export const FormError = createContext<string | undefined>(undefined);

const reportStatus: Record<ReportStatus, { label: string; tone: string }> = {
  approved: { label: "Выполнено", tone: "green" },
  review: { label: "На проверке", tone: "peach" },
  returned: { label: "На доработке", tone: "peach" },
  rejected: { label: "Отклонено", tone: "red" },
};

export function photoPath(image: string) { return "/photos/" + image + ".webp"; }

export function Points({ value }: { value: number }) {
  return <span className="points"><Coins size={16} aria-hidden /> {value}<span> баллов</span></span>;
}

export function TaskCover({ task }: { task: Task }) {
  if (task.online) return <div className="task-photo survey-photo"><Globe size={118} strokeWidth={1} aria-hidden /></div>;
  return <div className="task-photo"><img loading="lazy" src={photoPath(types[task.kind].image)} alt="" /></div>;
}

export function TaskCard({ task, report, onOpen, compact = false }: { task: Task; report?: Report; onOpen: () => void; compact?: boolean }) {
  const style = types[task.kind];
  return <article className={compact ? "task-card compact" : "task-card"}>
    {!compact && <div className="cover-wrap">
      <TaskCover task={task} />
      <span className={"pill cover-tag " + style.color}>{style.title}</span>
    </div>}
    <div className="card-copy">
      {report && <span className={"pill " + reportStatus[report.status].tone}>{reportStatus[report.status].label}</span>}
      <div className="task-address">{task.online ? <Globe size={15} /> : <MapPin size={15} />}
        {task.online ? "Онлайн" : task.address || task.district + " район"}
      </div>
      <h3><button type="button" className="card-title" onClick={onOpen}>{task.title}</button></h3>
      {!compact && <p>{task.description}</p>}
      <div className="card-foot"><Points value={task.points} />
        <button type="button" className="btn quiet" onClick={onOpen}>{report ? "Отчёт" : "Открыть"} <span className="sr-only">{task.title}</span></button>
      </div>
    </div>
  </article>;
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dirty, setDirty] = useState(false);
  const error = useContext(FormError);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const markDirty = () => setDirty(true);
    dialog.addEventListener("input", markDirty);
    dialog.addEventListener("change", markDirty);
    return () => {
      dialog.removeEventListener("input", markDirty);
      dialog.removeEventListener("change", markDirty);
      dialog.close();
    };
  }, []);
  function requestClose() {
    const dialog = ref.current;
    if (dirty && dialog?.querySelector("form") && !window.confirm("Закрыть форму? Введённые данные будут потеряны.")) return;
    onClose();
  }
  return <dialog ref={ref} className="dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); requestClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) requestClose(); }}>
    <section className="dialog-inner">
      <div className="dialog-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Закрыть" onClick={requestClose}><X size={20} /></button></div>
      <div className="dialog-content" tabIndex={0} role="region" aria-label="Содержимое">
        {error && <div className="result rejected dialog-error" role="alert">{error}</div>}
        {children}
      </div>
    </section>
  </dialog>;
}

export function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="empty"><Activity size={24} aria-hidden /><h3>{title}</h3><p>{detail}</p></div>;
}

export function FileField({ slot, onChange, value }: { slot: Evidence; onChange: (file?: File) => void; value?: File }) {
  return <label className="upload">
    <strong>{evidenceLabels[slot]}</strong><span>{value?.name || "JPEG, PNG или WebP до 2,5 МБ"}</span>
    <input required={!value} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => onChange(event.target.files?.[0])} />
  </label>;
}

export function RolePicker({ role, person, onChange }: { role: Role; person: Persona; onChange: (role: Role, person: Persona) => void }) {
  return <details className="role-picker">
    <summary className="role-summary" aria-label={"Переключить роль · " + (role === "resident" ? personas[person] : roles[role])}><span className="avatar">{(role === "resident" ? personas[person] : roles[role])[0]}</span>
      <span className="role-label">{role === "resident" ? personas[person] : roles[role]}</span><span className="role-short-label">{role === "resident" ? "Роль" : roles[role]}</span><ChevronDown size={15} /></summary>
    <div className="role-menu">
      <span>Роль в демо</span>
      {(Object.keys(personas) as Persona[]).map((key) => <button key={key} type="button" onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); onChange("resident", key); }}>
        Житель · {personas[key]} {role === "resident" && person === key && <Check size={16} />}
      </button>)}
      {(["organizer", "moderator"] as const).map((key) => <button key={key} type="button" onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); onChange(key, person); }}>
        {roles[key]} {role === key && <Check size={16} />}
      </button>)}
    </div>
  </details>;
}
