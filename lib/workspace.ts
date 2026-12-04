import { env } from "cloudflare:workers";
import { z } from "zod";
import { assess, generateSteps, moderate, providers } from "./ai";
import {
  balanceOf, compatibleWith, districts, evidenceLabels, matchesPerson, personas, placeIn,
  seedPlatform, stepsFor, types,
  type Attachment, type Evidence, type Persona, type Platform, type Report, type Role,
  type Task, type Template, type Tool, type View, type Step,
} from "./platform";

export class InputError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}

const field = (max: number, min = 0) => z.string().trim().min(min).max(max);
const evidence = z.array(z.enum(["text", "photo", "before", "after", "ticket", "answer"])).min(1).max(5);
const roleValues = ["resident", "organizer", "moderator"] as const;
const personValues = ["anna", "amir", "leila"] as const;
const fieldSchema = z.object({
  title: field(100, 4), description: field(1600, 10), criteria: field(1000, 4),
  kind: z.enum(["cleanup", "observation", "tour", "survey", "custom"]),
  district: field(60), address: field(180), online: z.boolean(),
  lat: z.number().min(55.60).max(56.03).optional(), lng: z.number().min(48.80).max(49.50).optional(),
  deadline: field(12).refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value)),
  points: z.number().int().min(1).max(1000), evidence,
  mode: z.enum(["ai", "both", "human"]), publish: z.enum(["auto", "manual"]),
  photoBy: z.enum(["resident", "organizer"]), riskAccepted: z.boolean(), question: field(180).optional(),
});
const actions = z.discriminatedUnion("type", [
  z.object({ type: z.literal("task"), values: fieldSchema, editId: field(95).optional() }),
  z.object({ type: z.literal("taskDecision"), id: field(95, 1), approve: z.boolean(), note: field(700) }),
  z.object({ type: z.literal("report"), taskId: field(95, 1), text: field(1800), answer: field(160) }),
  z.object({ type: z.literal("reportDecision"), id: field(95, 1), status: z.enum(["approved", "returned", "rejected"]), note: field(700) }),
  z.object({ type: z.literal("organizerPhotos"), id: field(95, 1), person: z.enum(personValues) }),
  z.object({ type: z.literal("template"), id: field(95, 1), title: field(100, 4), summary: field(1000, 4), criteria: field(1000, 4), evidence }),
  z.object({ type: z.literal("tool"), id: field(95, 1), title: field(100, 4), notes: field(1000), steps: z.array(z.enum(["required", "visual", "compare", "criteria", "answer"])).min(1) }),
  z.object({ type: z.literal("generateTool"), templateId: field(95, 1), evidence }),
  z.object({ type: z.literal("campaign"), title: field(100, 4), goal: field(1200, 6), addresses: z.array(field(180, 5)).min(2).max(12), district: field(60, 2), question: field(160, 4), points: z.number().int().min(1).max(1000), mode: z.enum(["ai", "both", "human"]), publish: z.enum(["auto", "manual"]) }),
  z.object({ type: z.literal("order"), id: field(95, 1), address: field(260) }),
  z.object({ type: z.literal("reset") }),
]);
export type Action = z.infer<typeof actions>;
export type Draft = z.infer<typeof fieldSchema>;
export const envelope = z.object({ id: z.string().uuid(), role: z.enum(roleValues), person: z.enum(personValues), action: actions });

export function identity(role?: string | null, person?: string | null): { role: Role; person: Persona } {
  return {
    role: roleValues.includes(role as Role) ? role as Role : "resident",
    person: personValues.includes(person as Persona) ? person as Persona : "anna",
  };
}

function db() {
  if (!env.DB) throw new Error("D1 is not configured");
  return env.DB;
}

export async function readWorkspace(owner: string): Promise<{ state: Platform; revision: number }> {
  let row = await db().prepare("SELECT revision, document FROM demo_workspaces WHERE owner = ?").bind(owner)
    .first<{ revision: number; document: string }>();
  if (!row) {
    await db().prepare("INSERT OR IGNORE INTO demo_workspaces (owner, document) VALUES (?, ?)")
      .bind(owner, JSON.stringify(seedPlatform())).run();
    row = await db().prepare("SELECT revision, document FROM demo_workspaces WHERE owner = ?").bind(owner)
      .first<{ revision: number; document: string }>();
  }
  if (!row) throw new Error("Demo workspace unavailable");
  return { state: JSON.parse(row.document), revision: row.revision };
}

export async function mutateWorkspace(owner: string, id: string, change: (state: Platform) => Promise<void>) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { state, revision } = await readWorkspace(owner);
    if (state.recentActions.includes(id) || state.payments.some((p) => p.id === "order-" + id) ||
        state.reports.some((report) => report.id === id)) return state;
    await change(state);
    state.recentActions = [...state.recentActions.slice(-255), id];
    const result = await db().prepare("UPDATE demo_workspaces SET document = ?, revision = revision + 1 WHERE owner = ? AND revision = ?")
      .bind(JSON.stringify(state), owner, revision).run();
    if (result.meta.changes === 1) return state;
  }
  throw new InputError("Данные обновились одновременно. Повторите действие.", 409);
}

export function reviewerOf(state: Pick<Platform, "tasks">, report: Report): "organizer" | "moderator" {
  if (report.reviewer) return report.reviewer;
  return state.tasks.find((task) => task.id === report.taskId)?.mode === "human" ? "organizer" : "moderator";
}

export function projectView(state: Platform, role: Role, person: Persona): View {
  const personal = role === "resident";
  const organizerReports = role === "organizer"
    ? state.reports.filter((report) => reviewerOf(state, report) === "organizer") : [];
  const moderatorReports = role === "moderator"
    ? state.reports.filter((report) => reviewerOf(state, report) === "moderator") : [];
  return {
    tasks: personal ? state.tasks.filter((task) => task.status === "published" && matchesPerson(task, state.reports, person)) : state.tasks,
    campaigns: state.campaigns,
    tools: personal ? [] : state.tools,
    templates: personal ? [] : state.templates,
    reports: personal ? state.reports.filter((report) => report.person === person) : role === "moderator" ? moderatorReports : organizerReports,
    rewards: state.rewards,
    orders: personal ? state.orders.filter((order) => order.person === person) : [],
    history: state.payments.filter((entry) => entry.person === person),
    balance: balanceOf(state, person),
    attachmentCounts: Object.fromEntries(Object.entries(state.organizerPhotos).map(([k, v]) => [k, v.length])),
    queue: {
      tasks: state.tasks.filter((t) => t.status === "pending").length,
      reports: (role === "moderator" ? moderatorReports : organizerReports).filter((report) => report.status === "review").length,
    },
    providers: providers(),
    outcomes: personal ? {} : Object.fromEntries(state.tasks.filter((task) => task.campaignId && !task.recheckFor)
      .map((task) => [task.id, campaignResult(state, task.id)])),
  };
}

export type Uploaded = { entry: Attachment; blob: Blob };

export async function storeImage(owner: string, id: string, blob: Blob) {
  if (!env.BUCKET) throw new Error("R2 is not configured");
  await env.BUCKET.put(owner + "/" + id, blob.stream(), { httpMetadata: { contentType: blob.type } });
}

export async function getImage(owner: string, id: string) {
  return env.BUCKET?.get(owner + "/" + id);
}

const photoSlots = ["photo", "before", "after", "ticket"];
const photoRequired = ["photo", "before", "after"];
const textError = "Укажите причину решения.";

function requireRole(role: Role, allowed: Role) {
  if (role !== allowed) throw new InputError("Для этого действия нужна другая роль.", 403);
}

function getTask(state: Platform, id: string) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) throw new InputError("Задание не найдено.", 404);
  return task;
}

function upsertTemplate(state: Platform, draft: Draft): Template {
  const selected = state.templates.find((template) => template.kind === draft.kind);
  if (selected) return selected;
  const template = {
    id: crypto.randomUUID(), kind: draft.kind, title: types[draft.kind].title,
    summary: "Общие поля и материалы для заданий этого типа.",
    evidence: [...new Set(draft.evidence)], criteria: "Проверить требования конкретного задания.", version: 1,
  };
  state.templates.push(template);
  return template;
}

function taskFromDraft(state: Platform, d: Draft, id: string) {
  const proof = [...new Set(d.evidence)];
  if (!d.online && (!(d.district in districts) || !d.address)) throw new InputError("Укажите район и место выполнения.");
  if (proof.includes("answer") && !d.question) throw new InputError("Добавьте вопрос для жителя.");
  if (d.photoBy === "resident" && proof.some((item) => photoRequired.includes(item)) && !d.riskAccepted) {
    throw new InputError("Подтвердите выбранный источник фотографий.");
  }
  const template = upsertTemplate(state, d);
  const position = placeIn(d.district);
  return {
    ...d, id, lat: d.lat ?? position[0], lng: d.lng ?? position[1], evidence: proof, status: "pending",
    template: { id: template.id, title: template.title, version: template.version },
  } satisfies Task;
}

async function ensureTool(state: Platform, task: Task, derive: (task: Task) => ReturnType<typeof generateSteps>) {
  if (task.mode === "human") return;
  const compatible = compatibleWith(task);
  let tool = state.tools.find((entry) => entry.id === task.toolId && entry.compatible === compatible)
    ?? state.tools.find((entry) => entry.compatible === compatible);
  if (!tool) {
    tool = { id: crypto.randomUUID(), compatible, status: "new", ...(await derive(task)) };
    state.tools.push(tool);
  }
  task.toolId = tool.id;
  return tool;
}

export function campaignResult(state: Pick<Platform, "tasks" | "reports">, taskId: string) {
  const related = state.tasks.filter((entry) => entry.recheckFor === taskId);
  const accepted = state.reports.filter((entry) =>
    entry.status === "approved" && (entry.taskId === taskId || related.some((check) => check.id === entry.taskId)));
  const votes = accepted.map((item) => item.answer).filter((answer) => answer === "Да" || answer === "Нет");
  const yes = votes.filter((answer) => answer === "Да").length;
  const no = votes.length - yes;
  const result = yes >= 2 && yes > no ? "Да" : no >= 2 && no > yes ? "Нет" : "";
  return { count: accepted.length, conflict: yes > 0 && no > 0, result, recheck: related.length > 0 };
}

function acceptReport(state: Platform, report: Report) {
  report.status = "approved";
  const task = getTask(state, report.taskId);
  const key = "task-" + task.id + "-" + report.person;
  if (!state.payments.some((entry) => entry.id === key)) {
    state.payments.unshift({ id: key, person: report.person, label: task.title, amount: task.points, created: new Date().toISOString() });
  }
  if (task.campaignId && !task.recheckFor) {
    const outcome = campaignResult(state, task.id);
    if (outcome.conflict && !outcome.result && !outcome.recheck) {
      state.tasks.unshift({
        ...task, id: "recheck-" + task.id, title: "Перепроверка · " + task.address,
        description: "Проверьте признак на месте и отправьте собственное наблюдение.",
        recheckFor: task.id, evidence: ["answer"], toolId: "tool-observe",
      });
    }
  }
}

export function createActionRunner(owner: string, id: string, role: Role, person: Persona, action: Action, uploads: Uploaded[]) {
  let moderation: ReturnType<typeof moderate> | undefined;
  let generation: ReturnType<typeof generateSteps> | undefined;
  let assessment: ReturnType<typeof assess> | undefined;
  let saved: Promise<void> | undefined;
  const derive = (task: Task) => generation ??= generateSteps(task, stepsFor(task.evidence));
  function save() {
    return saved ??= Promise.all(uploads.map((file) => storeImage(owner, file.entry.id, file.blob))).then(() => undefined);
  }

  return async (state: Platform) => {
    switch (action.type) {
      case "task": {
        requireRole(role, "organizer");
        const old = action.editId ? getTask(state, action.editId) : undefined;
        if (old && old.status !== "returned") throw new InputError("Редактировать можно возвращённое задание.");
        const task: Task = taskFromDraft(state, action.values, old?.id ?? id);
        await ensureTool(state, task, derive);
        const decision = await (moderation ??= moderate(task));
        task.status = task.publish === "auto" && decision.decision === "pass" ? "published" : "pending";
        task.note = decision.explanation;
        state.tasks = [task, ...state.tasks.filter((item) => item.id !== task.id)];
        return;
      }
      case "taskDecision": {
        requireRole(role, "moderator");
        const task = getTask(state, action.id);
        if (task.status !== "pending") throw new InputError("По этой заявке уже принято решение.", 409);
        if (!action.approve && !action.note) throw new InputError(textError);
        task.status = action.approve ? "published" : "returned";
        task.note = action.note || "Задание опубликовано модератором.";
        return;
      }
      case "report": {
        requireRole(role, "resident");
        const task = getTask(state, action.taskId);
        if (task.status !== "published" || !matchesPerson(task, state.reports, person)) {
          throw new InputError("Это задание недоступно для выбранного участника.", 403);
        }
        if (task.deadline && task.deadline < new Date().toISOString().slice(0, 10)) throw new InputError("Срок задания закончился.");
        const previous = state.reports.find((report) => report.taskId === task.id && report.person === person);
        if (previous && previous.status !== "returned") throw new InputError("По этому заданию уже есть отчёт.", 409);
        const org = task.photoBy === "organizer" ? state.organizerPhotos[task.id + ":" + person] ?? [] : [];
        const wanted = task.evidence.filter((slot) => photoSlots.includes(slot));
        if (uploads.some((file) => !wanted.includes(file.entry.slot) || (task.photoBy === "organizer" && photoRequired.includes(file.entry.slot)))) {
          throw new InputError("В отчёте есть незапрошенные материалы.");
        }
        const files = [...uploads.map((upload) => upload.entry), ...org];
        const missing = task.evidence.filter((slot) => {
          if (slot === "text") return !action.text;
          if (slot === "answer") return !["Да", "Нет", "Не могу оценить"].includes(action.answer);
          return !files.some((file) => file.slot === slot);
        });
        if (missing.length) throw new InputError("Добавьте материалы: " + missing.map((slot) => evidenceLabels[slot].toLowerCase()).join(", ") + ".");
        const tool = await ensureTool(state, task, derive);
        await save();
        const visuals = uploads.map((item) => ({ label: evidenceLabels[item.entry.slot], file: item.blob }));
        for (const file of org) {
          const object = await getImage(owner, file.id);
          if (!object) throw new InputError("Фото организатора недоступно.", 409);
          visuals.push({ label: evidenceLabels[file.slot], file: await object.blob() });
        }
        const result = await (assessment ??= task.mode === "human" && !visuals.length
          ? Promise.resolve({ decision: "review", explanation: "Выбрана ручная проверка.", provider: "Ручная проверка" } as const)
          : assess(task, action.text, action.answer, visuals, tool?.steps ?? stepsFor(task.evidence), tool?.notes ?? ""));
        const isNew = tool?.status === "new";
        const report: Report = {
          id, taskId: task.id, person, text: action.text, answer: action.answer, files,
          status: "review", reviewer: isNew || task.mode !== "human" ? "moderator" : "organizer",
          reason: isNew ? "Использован новый инструмент, требуется ручная проверка. " + result.explanation : result.explanation,
          found: result.decision, toolId: tool?.id, newTool: isNew, toolRevision: tool?.revision ?? 1,
          provider: result.provider, created: new Date().toISOString(),
        };
        state.reports = [report, ...state.reports.filter((entry) => entry.id !== previous?.id)];
        if (task.mode === "ai" && result.decision === "pass" && !isNew) acceptReport(state, report);
        return;
      }
      case "reportDecision": {
        const report = state.reports.find((entry) => entry.id === action.id);
        if (!report || report.status !== "review") throw new InputError("Отчёт уже рассмотрен.", 409);
        if (role !== reviewerOf(state, report)) throw new InputError("Этот отчёт проверяет другая роль.", 403);
        if (action.status !== "approved" && !action.note) throw new InputError(textError);
        if (action.status === "approved") {
          acceptReport(state, report);
          const tool = state.tools.find((entry) => entry.id === report.toolId);
          if (tool && report.newTool && (tool.revision ?? 1) === (report.toolRevision ?? 1)) tool.status = "verified";
        } else report.status = action.status;
        report.reason = action.note || "Отчёт подтверждён модератором.";
        return;
      }
      case "organizerPhotos": {
        requireRole(role, "organizer");
        const task = getTask(state, action.id);
        if (task.photoBy !== "organizer" || task.status !== "published") throw new InputError("Задание не принимает фото организатора.");
        if (!uploads.length || uploads.some((file) => !photoRequired.includes(file.entry.slot) || !task.evidence.includes(file.entry.slot))) {
          throw new InputError("Приложите фото, указанное в условиях.");
        }
        await save();
        const key = task.id + ":" + action.person;
        const previous = state.organizerPhotos[key] ?? [];
        state.organizerPhotos[key] = [...previous.filter((file) => !uploads.some((upload) => upload.entry.slot === file.slot)), ...uploads.map((file) => file.entry)];
        return;
      }
      case "template": {
        requireRole(role, "moderator");
        const template = state.templates.find((entry) => entry.id === action.id);
        if (!template) throw new InputError("Шаблон не найден.", 404);
        Object.assign(template, { title: action.title, summary: action.summary, criteria: action.criteria, evidence: [...new Set(action.evidence)], version: template.version + 1 });
        return;
      }
      case "tool": {
        requireRole(role, "moderator");
        const tool = state.tools.find((entry) => entry.id === action.id);
        if (!tool) throw new InputError("Инструмент не найден.", 404);
        const allowed = stepsFor(tool.compatible.split(":") as Evidence[]);
        tool.title = action.title;
        tool.notes = action.notes;
        tool.steps = [...new Set<Step>(["required", ...action.steps.filter((step) => allowed.includes(step))])];
        tool.status = "new";
        tool.revision = (tool.revision ?? 1) + 1;
        return;
      }
      case "generateTool": {
        requireRole(role, "moderator");
        const template = state.templates.find((entry) => entry.id === action.templateId);
        if (!template) throw new InputError("Спецификация не найдена.", 404);
        const proof = [...new Set(action.evidence)];
        const compatible = compatibleWith({ evidence: proof });
        if (state.tools.some((entry) => entry.compatible === compatible)) {
          throw new InputError("Для этого набора материалов уже есть инструмент. Его можно настроить.");
        }
        const plan = await (generation ??= generateSteps({ template, evidence: proof }, stepsFor(proof)));
        state.tools.unshift({ id, compatible, status: "new", ...plan });
        return;
      }
      case "campaign": {
        requireRole(role, "organizer");
        if (!(action.district in districts)) throw new InputError("Укажите район.");
        const addresses = [...new Set(action.addresses)];
        if (addresses.length < 2) throw new InputError("Добавьте два разных адреса.");
        state.campaigns.push({ id, title: action.title, goal: action.goal, question: action.question });
        const tasks = addresses.map((address, index): Task => ({
          ...taskFromDraft(state, {
            title: action.title + " · " + address, description: action.goal, criteria: action.question, question: action.question,
            kind: "observation", district: action.district, address, online: false, deadline: "",
            points: action.points, evidence: ["answer"], mode: action.mode, publish: action.publish, photoBy: "resident", riskAccepted: false,
          }, id + "-" + index), campaignId: id,
        }));
        const first = tasks[0];
        await ensureTool(state, first, derive);
        const decision = await (moderation ??= moderate(first));
        for (const task of tasks) {
          task.status = task.publish === "auto" && decision.decision === "pass" ? "published" : "pending";
          task.note = decision.explanation;
          task.toolId = first.toolId;
        }
        state.tasks.unshift(...tasks);
        return;
      }
      case "reset": {
        requireRole(role, "moderator");
        Object.assign(state, seedPlatform());
        return;
      }
      case "order": {
        requireRole(role, "resident");
        const reward = state.rewards.find((entry) => entry.id === action.id);
        if (!reward || reward.stock < 1) throw new InputError("Предложение закончилось.", 409);
        if (balanceOf(state, person) < reward.price) throw new InputError("На балансе пока недостаточно баллов.");
        if (reward.kind === "merch" && action.address.length < 8) throw new InputError("Укажите адрес доставки.");
        const created = new Date().toISOString();
        const result = reward.kind === "merch" ? "Заказ сохранён для доставки" : reward.kind === "certificate"
          ? "Демо-сертификат GS-" + id.slice(0, 8).toUpperCase() : "Тестовая запись на экскурсию сохранена";
        reward.stock--;
        state.orders.unshift({ id, person, title: reward.title, price: reward.price, delivery: reward.kind === "merch" ? action.address : "", result, created });
        state.payments.unshift({ id: "order-" + id, person, label: reward.title, amount: -reward.price, created });
        return;
      }
    }
  };
}

