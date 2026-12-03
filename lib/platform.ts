export const districts = {
  "Вахитовский": [55.7917, 49.1282],
  "Ново-Савиновский": [55.8325, 49.1249],
  "Кировский": [55.8170, 49.0155],
  "Советский": [55.8169, 49.2045],
  "Приволжский": [55.7385, 49.1745],
  "Московский": [55.8501, 49.0541],
  "Авиастроительный": [55.8710, 49.0792],
} as const;

export const personas = { anna: "Анна", amir: "Амир", leila: "Лейла" } as const;

export const types = {
  cleanup: { title: "Благоустройство", image: "cleanup", color: "green" },
  observation: { title: "Городская среда", image: "library", color: "blue" },
  tour: { title: "Культура", image: "hero", color: "peach" },
  survey: { title: "Онлайн", image: "survey", color: "lavender" },
  custom: { title: "Городское задание", image: "library", color: "blue" },
} as const;

export const evidenceLabels = {
  text: "Текстовый отчёт", photo: "Фото с места", before: "Фото до", after: "Фото после",
  ticket: "Скриншот билета", answer: "Ответ на вопрос",
} as const;
export const reviewLabels = { ai: "ИИ", both: "ИИ и модератор", human: "Организатор" } as const;
export const stepLabels = {
  required: "Проверка комплекта материалов", visual: "Оценка фото и признаков подмены",
  compare: "Сопоставление фото", criteria: "Проверка критериев задания", answer: "Проверка ответа",
} as const;

export type Persona = keyof typeof personas;
export type Role = "resident" | "organizer" | "moderator";
export type Kind = keyof typeof types;
export type Evidence = keyof typeof evidenceLabels;
export type ReviewMode = keyof typeof reviewLabels;
export type Status = "pending" | "published" | "returned";
export type ReportStatus = "review" | "approved" | "returned" | "rejected";
export type Step = keyof typeof stepLabels;
export type Finding = "pass" | "review";

export type Template = {
  id: string;
  kind: Kind;
  title: string;
  summary: string;
  criteria: string;
  evidence: Evidence[];
  version: number;
};

export type Tool = {
  id: string;
  title: string;
  compatible: string;
  steps: Step[];
  notes: string;
  status: "new" | "verified";
  revision?: number;
};

export type Task = {
  id: string;
  kind: Kind;
  title: string;
  description: string;
  criteria: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  online: boolean;
  deadline: string;
  points: number;
  evidence: Evidence[];
  mode: ReviewMode;
  publish: "auto" | "manual";
  photoBy: "resident" | "organizer";
  riskAccepted: boolean;
  template: Pick<Template, "id" | "title" | "version">;
  status: Status;
  note?: string;
  toolId?: string;
  campaignId?: string;
  recheckFor?: string;
  question?: string;
};

export type Attachment = { id: string; slot: Evidence; by: "resident" | "organizer" };

export type Report = {
  id: string;
  taskId: string;
  person: Persona;
  text: string;
  answer: string;
  files: Attachment[];
  status: ReportStatus;
  reviewer?: "organizer" | "moderator";
  reason: string;
  found: Finding;
  toolId?: string;
  newTool: boolean;
  toolRevision?: number;
  provider: string;
  created: string;
};

export type Campaign = { id: string; title: string; goal: string; question: string };
export type Reward = {
  id: string;
  title: string;
  description: string;
  kind: "merch" | "certificate" | "tour";
  price: number;
  stock: number;
  image: string;
};

export type Order = {
  id: string;
  person: Persona;
  title: string;
  price: number;
  delivery: string;
  result: string;
  created: string;
};

export type Payment = { id: string; person: Persona; label: string; amount: number; created: string };

export type Platform = {
  tasks: Task[];
  templates: Template[];
  tools: Tool[];
  reports: Report[];
  campaigns: Campaign[];
  rewards: Reward[];
  orders: Order[];
  payments: Payment[];
  organizerPhotos: Record<string, Attachment[]>;
  recentActions: string[];
};

export type View = Omit<Platform, "payments" | "recentActions" | "organizerPhotos"> & {
  history: Payment[];
  balance: number;
  attachmentCounts: Record<string, number>;
  queue: { tasks: number; reports: number };
  providers: { text: string; vision: string };
  outcomes: Record<string, { count: number; conflict: boolean; result: string; recheck: boolean }>;
};

export function placeIn(district: string): readonly [number, number] {
  return districts[district as keyof typeof districts] ?? districts["Вахитовский"];
}

export function matchesPerson(task: Task, reports: Report[], person: Persona) {
  if (!task.recheckFor) return true;
  return !reports.some((report) => report.taskId === task.recheckFor && report.person === person);
}

export function balanceOf(state: Platform, person: Persona) {
  return state.payments.filter((entry) => entry.person === person)
    .reduce((balance, entry) => balance + entry.amount, 0);
}

export function compatibleWith(task: Pick<Task, "evidence">) {
  return [...task.evidence].sort().join(":");
}

export function stepsFor(evidence: Evidence[]): Step[] {
  const steps: Step[] = ["required"];
  if (evidence.some((item) => ["photo", "before", "after", "ticket"].includes(item))) steps.push("visual");
  if (evidence.includes("before") && evidence.includes("after")) steps.push("compare");
  if (evidence.includes("text") || steps.includes("visual")) steps.push("criteria");
  if (evidence.includes("answer")) steps.push("answer");
  return steps;
}

export function seedPlatform(): Platform {
  const templates: Template[] = [
    { id: "spec-cleanup", kind: "cleanup", title: "Уборка участка", summary: "Место, границы участка и фото до и после уборки.", criteria: "На фото должен быть один и тот же участок. На снимке после уборки видимое загрязнение устранено.", evidence: ["before", "after"], version: 1 },
    { id: "spec-field", kind: "observation", title: "Наблюдение по адресу", summary: "Адрес, вопрос и наблюдение о конкретном признаке.", criteria: "Выберите ответ, который соответствует наблюдению на месте.", evidence: ["answer"], version: 1 },
    { id: "spec-excursion", kind: "tour", title: "Посещение мероприятия", summary: "Подходит для экскурсий и других очных событий.", criteria: "Материал соответствует условиям посещения, указанным организатором.", evidence: ["ticket"], version: 1 },
    { id: "spec-survey", kind: "survey", title: "Встроенный опрос", summary: "Вопрос и факт отправки одного ответа от жителя.", criteria: "Ответ на вопрос отправлен через карточку задания.", evidence: ["answer"], version: 1 },
  ];
  function task(id: string, index: number, title: string, values: Partial<Task>): Task {
    const t = templates[index];
    return {
      id, title, kind: t.kind, description: t.summary, criteria: t.criteria,
      district: "Вахитовский", address: "", lat: 55.7917, lng: 49.1282, online: false,
      deadline: "", points: 40, evidence: t.evidence, mode: "ai", publish: "auto",
      photoBy: "resident", riskAccepted: true, status: "published",
      template: { id: t.id, title: t.title, version: t.version }, ...values,
    };
  }
  const libraries = [
    ["Национальная библиотека", "ул. Пушкина, 86", "Вахитовский", 55.7961, 49.1381],
    ["Библиотека на Чистопольской", "ул. Чистопольская, 77/2", "Ново-Савиновский", 55.8219, 49.1355],
    ["Библиотека на Большой", "ул. Большая, 25", "Кировский", 55.7958, 49.0737],
    ["Библиотека на Гвардейской", "ул. Гвардейская, 16", "Советский", 55.7852, 49.1674],
    ["Библиотека на Фучика", "ул. Юлиуса Фучика, 50", "Приволжский", 55.7394, 49.2185],
  ] as const;
  const question = "Есть ли вход без ступенек?";
  const fieldTasks = libraries.map(([title, address, district, lat, lng], index) =>
    task("library-" + index, 1, index === 0 ? "Проверьте вход в библиотеку" : "Проверьте вход · " + title, {
      description: title + ". Посмотрите, есть ли доступный вход без ступенек, и отметьте результат в карточке.",
      address, district, lat, lng, points: 40, question, campaignId: "library-access", toolId: "tool-observe",
    }));
  const now = new Date().toISOString();
  return {
    tasks: [
      task("river-cleanup", 0, "Субботник у Казанки", {
        description: "Помогите убрать выделенный участок набережной. Инвентарь выдаёт организатор на месте. Снимите участок с одного ракурса до и после уборки.",
        address: "Набережная Казанки, у экстрим-парка «УРАМ»", lat: 55.804, lng: 49.1326,
        points: 80, mode: "human", toolId: "tool-cleanup",
      }),
      fieldTasks[0],
      task("city-tour", 2, "Сходите на городскую экскурсию", {
        description: "Посетите экскурсию по Казанскому Кремлю и приложите скриншот билета с названием экскурсии. Время сеанса можно выбрать самостоятельно.",
        address: "Казанский Кремль", lat: 55.7996, lng: 49.1058, points: 60,
        criteria: "На билете читается название экскурсии по Казанскому Кремлю.", toolId: "tool-ticket",
      }),
      task("city-survey", 3, "Оцените городской сервис", {
        description: "Ответьте на короткий вопрос о цифровых сервисах Казани. Ваш ответ поможет улучшить городской портал.",
        district: "", online: true, points: 25, question: "Удобно ли вам находить городские услуги онлайн?", toolId: "tool-observe",
      }),
      ...fieldTasks.slice(1),
      task("draft-tour", 2, "Экскурсия по Старо-Татарской слободе", {
        district: "Вахитовский", address: "Старо-Татарская слобода", lat: 55.7769, lng: 49.1193,
        status: "pending", publish: "manual", note: "Организатор выбрал публикацию после подтверждения модератором.",
      }),
    ],
    templates,
    tools: [
      { id: "tool-observe", title: "Проверка отправленного ответа", compatible: "answer", steps: ["required", "answer"], notes: "", status: "verified" },
      { id: "tool-cleanup", title: "Сопоставление фото до и после", compatible: "after:before", steps: ["required", "visual", "compare", "criteria"], notes: "", status: "verified" },
      { id: "tool-ticket", title: "Проверка скриншота билета", compatible: "ticket", steps: ["required", "visual", "criteria"], notes: "", status: "new" },
    ],
    reports: [],
    campaigns: [{ id: "library-access", title: "Доступные библиотеки", goal: "Проверить входы в пять библиотек Казани.", question }],
    rewards: [
      { id: "tote", title: "Шопер «Спасибо»", description: "Хлопковая сумка с доставкой на указанный адрес.", kind: "merch", price: 180, stock: 12, image: "merch" },
      { id: "voucher", title: "Сертификат в книжный", description: "Тестовый электронный сертификат, доступный в профиле.", kind: "certificate", price: 110, stock: 8, image: "library" },
      { id: "tour-seat", title: "Прогулка по старой Казани", description: "Тестовая запись на городскую экскурсию.", kind: "tour", price: 240, stock: 6, image: "hero" },
    ],
    orders: [],
    payments: (Object.keys(personas) as Persona[]).map((person) => ({
      id: "welcome-" + person, person, amount: 120, label: "Стартовые баллы демо", created: now,
    })),
    organizerPhotos: {},
    recentActions: [],
  };
}
