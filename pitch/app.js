const LIVE_URL = "https://instant-chest-relief-microphone.trycloudflare.com";

const slides = [...document.querySelectorAll(".slide")];
const counter = document.getElementById("slideCounter");
const progressBar = document.getElementById("progressBar");
const dotsWrap = document.getElementById("dots");
const prevButton = document.getElementById("prevSlide");
const nextButton = document.getElementById("nextSlide");
let current = 0;

const pad = (value) => String(value).padStart(2, "0");

function buildDots() {
  slides.forEach((_, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "dot";
    dot.setAttribute("aria-label", `Слайд ${index + 1}`);
    dot.addEventListener("click", () => go(index));
    dotsWrap.appendChild(dot);
  });
}

function go(index, updateHash = true) {
  current = Math.max(0, Math.min(slides.length - 1, index));
  slides.forEach((slide, slideIndex) => {
    const active = slideIndex === current;
    slide.classList.toggle("is-active", active);
    slide.setAttribute("aria-hidden", String(!active));
    if (active) slide.scrollTop = 0;
  });
  const dots = [...dotsWrap.children];
  dots.forEach((dot, dotIndex) => dot.classList.toggle("is-active", dotIndex === current));
  counter.textContent = `${pad(current + 1)} / ${pad(slides.length)}`;
  progressBar.style.width = `${((current + 1) / slides.length) * 100}%`;
  prevButton.disabled = current === 0;
  nextButton.disabled = current === slides.length - 1;
  if (updateHash) {
    try {
      history.replaceState(null, "", `#${current + 1}`);
    } catch {
      /* file:// может запрещать replaceState */
    }
  }
  if (current === 7) setTimeout(animateImpact, 250);
  if (current === 5) renderSimulator();
}

function next() {
  if (current < slides.length - 1) go(current + 1);
}
function prev() {
  if (current > 0) go(current - 1);
}

buildDots();
go(Number(location.hash.replace("#", "")) - 1 || 0, false);

prevButton.addEventListener("click", prev);
nextButton.addEventListener("click", next);
document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => go(Number(button.dataset.go)));
});

document.addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea, select")) return;
  if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key)) {
    event.preventDefault();
    next();
  } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) {
    event.preventDefault();
    prev();
  } else if (event.key === "Home") {
    event.preventDefault();
    go(0);
  } else if (event.key === "End") {
    event.preventDefault();
    go(slides.length - 1);
  } else if (event.key.toLowerCase() === "f") {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  }
});

let touchStart = null;
document.addEventListener("touchstart", (event) => {
  if (event.target.closest("button, a, input, .gallery-tabs, .role-tabs, .scenario-row, .dots, .nav-buttons")) {
    touchStart = null;
    return;
  }
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
document.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    if (dx < 0) next(); else prev();
  }
}, { passive: true });

if (LIVE_URL) {
  for (const id of ["liveLink", "closingLiveLink"]) {
    const link = document.getElementById(id);
    if (link) link.href = LIVE_URL;
  }
} else {
  for (const id of ["liveLink", "closingLiveLink"]) {
    const link = document.getElementById(id);
    if (link) link.style.display = "none";
  }
}

/* Роли */
const roleData = {
  resident: {
    kicker: "Мобильный житель",
    title: "Находит дело рядом",
    description: "Каталог по районам, карта и онлайн-задания. Отправляет отчёт и видит статус.",
    list: ["Каталог, карта и «Онлайн»", "Фото «до / после», текст или ответ", "Баланс, история и магазин"],
    callout: "Один понятный путь: найти → выполнить → получить баллы.",
    image: "assets/screens/catalog.png",
    label: "житель",
  },
  organizer: {
    kicker: "Проверяет результат",
    title: "Создаёт и подтверждает",
    description: "Настраивает задание и сам проверяет отчёты по своим заданиям — без ручного пересчёта баллов.",
    list: ["Конструктор: условия, баллы, срок", "Очередь отчётов по своим заданиям", "Фото, доработка и причина отказа"],
    callout: "Модератор не проверяет каждого участника — это делает организатор.",
    image: "assets/screens/organizer-reports.png",
    label: "организатор",
  },
  moderator: {
    kicker: "Контролирует качество",
    title: "Публикует и разбирает исключения",
    description: "Согласовывает заявки, проверяет новые инструменты и спорные отчёты. Типовое идёт мимо.",
    list: ["Очередь заявок на публикацию", "Новые инструменты и спорные случаи", "Шаблоны и контроль качества"],
    callout: "Центральный модератор отвечает за публикацию, а не за каждого участника.",
    image: "assets/screens/moderator-reports.png",
    label: "модератор",
  },
};

function setRole(role) {
  const data = roleData[role];
  if (!data) return;
  document.querySelectorAll(".role-tab").forEach((tab) => {
    const active = tab.dataset.role === role;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.getElementById("roleKicker").textContent = data.kicker;
  document.getElementById("roleTitle").textContent = data.title;
  document.getElementById("roleDescription").textContent = data.description;
  const list = document.getElementById("roleList");
  list.replaceChildren(...data.list.map((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    return li;
  }));
  document.getElementById("roleCallout").textContent = data.callout;
  document.getElementById("roleScreenLabel").textContent = data.label;
  const image = document.getElementById("roleImage");
  image.style.opacity = "0.35";
  setTimeout(() => {
    image.src = data.image;
    image.alt = `Экран: ${data.label}`;
    image.style.opacity = "1";
  }, 120);
}
document.querySelectorAll(".role-tab").forEach((tab) => {
  tab.addEventListener("click", () => setRole(tab.dataset.role));
});
setRole("resident");

/* Конвейер */
const stepData = [
  { title: "Организатор создаёт заявку", text: "Указывает условия, баллы, срок и способ подтверждения. Дальше в дело вступает ИИ.", actor: "Организатор", note: "Ручной ввод условий", tag: "lime" },
  { title: "ИИ делает спецификацию", text: "Подбирает или создаёт шаблон, собирает карточку и отмечает недостающие поля. Черновик проверяет человек, если нужно.", actor: "ИИ", note: "Спецификация + карточка", tag: "lime" },
  { title: "Публикация: авто или модератор", text: "Если поля заполнены и способ проверки понятен — карточка публикуется. Иначе заявка уходит модератору.", actor: "ИИ / модератор", note: "Контроль качества заявки", tag: "lime" },
  { title: "Житель отправляет отчёт", text: "Текст, фото «до / после», скриншот билета или ответ на вопрос. Форма показывает, какого материала не хватает.", actor: "Житель", note: "Материалы по условиям", tag: "lime" },
  { title: "Решение по отчёту", text: "Типовой отчёт закрывает ИИ. Ручной проверяет организатор. Спорный или с новым инструментом — модератор.", actor: "ИИ / человек", note: "Передача исключений", tag: "peach" },
  { title: "Баллы и награда", text: "После итогового подтверждения баллы начисляются один раз. Житель видит баланс, историю и обменивает награду.", actor: "Система", note: "Идемпотентное начисление", tag: "lime" },
];
let activeStep = 0;

function setStep(index) {
  const data = stepData[index];
  if (!data) return;
  activeStep = index;
  document.querySelectorAll(".pipeline-step").forEach((step) => {
    step.classList.toggle("is-active", Number(step.dataset.step) === index);
  });
  document.getElementById("detailBadge").textContent = `Шаг ${pad(index + 1)}`;
  document.getElementById("detailTitle").textContent = data.title;
  document.getElementById("detailText").textContent = data.text;
  document.getElementById("detailActor").textContent = data.actor;
  document.getElementById("detailActor").className = `tag ${data.tag}`;
  document.getElementById("detailNote").textContent = data.note;
}
document.querySelectorAll(".pipeline-step").forEach((step) => {
  step.addEventListener("click", () => setStep(Number(step.dataset.step)));
});

const scenarioData = {
  typical: {
    path: [0, 1, 2, 3, 5],
    human: [],
    outcome: "<strong>Типовой отчёт:</strong> ИИ подтверждает результат, баллы начисляются автоматически. Модератор не участвует.",
    step: 5,
  },
  disputed: {
    path: [3, 4, 5],
    human: [4],
    outcome: "<strong>Спорный отчёт:</strong> ИИ сомневается → организатор смотрит материалы → при споре подключается модератор. Баллы — после итогового решения.",
    step: 4,
  },
  tool: {
    path: [3, 4, 5],
    human: [4],
    outcome: "<strong>Новый инструмент:</strong> модератор проверяет сам отчёт и результат инструмента. Только после подтверждения — баллы.",
    step: 4,
  },
};

function setScenario(name) {
  const data = scenarioData[name];
  if (!data) return;
  document.querySelectorAll(".scenario").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.scenario === name);
  });
  document.querySelectorAll(".pipeline-step").forEach((step) => {
    const index = Number(step.dataset.step);
    step.classList.toggle("is-path", data.path.includes(index));
    step.classList.toggle("is-human", data.human.includes(index));
  });
  document.getElementById("scenarioOutcome").innerHTML = data.outcome;
  setStep(data.step);
}
document.querySelectorAll(".scenario").forEach((button) => {
  button.addEventListener("click", () => setScenario(button.dataset.scenario));
});
setScenario("typical");
setStep(0);

/* Галерея */
const screenData = {
  catalog: {
    kicker: "Житель",
    title: "Найти дело рядом",
    text: "Районы, карта и онлайн-задания в одном каталоге. Статус выполнения виден сразу.",
    list: ["Фильтр по району и поиск", "Карта и список в одном пространстве", "Статусы «На проверке» и «Выполнено»"],
    image: "assets/screens/catalog.png",
    label: "каталог",
  },
  map: {
    kicker: "Житель",
    title: "Увидеть город на карте",
    text: "Задания с местом выполнения собраны на карте. Рядом — список точек и фильтр по району.",
    list: ["Метки с баллами", "Переключение карта / список", "Онлайн-задания отдельно"],
    image: "assets/screens/map.png",
    label: "карта",
  },
  "task-detail": {
    kicker: "Житель",
    title: "Понять, что подтвердить",
    text: "В карточке — условия, критерии, способ проверки и требования к материалам. Никаких догадок.",
    list: ["Что считается выполнением", "Фото «до» и «после»", "Кто проверяет отчёт"],
    image: "assets/screens/task-detail.png",
    label: "задание",
  },
  "organizer-reports": {
    kicker: "Организатор",
    title: "Проверить свои отчёты",
    text: "Организатор видит отчёты по своим заданиям, открывает материалы и принимает решение с причиной.",
    list: ["Очередь ручных отчётов", "Фото и комментарий жителя", "Подтвердить / вернуть / отклонить"],
    image: "assets/screens/organizer-reports.png",
    label: "организатор",
  },
  "moderator-reports": {
    kicker: "Модератор",
    title: "Разобрать исключения",
    text: "Модератор получает только то, что требует контроля: новые инструменты, спорные и обязательные случаи.",
    list: ["Очередь заявок и отчётов", "Новый инструмент — ручная проверка", "Публикация и качество"],
    image: "assets/screens/moderator-reports.png",
    label: "модератор",
  },
  shop: {
    kicker: "Житель",
    title: "Обменять баллы",
    text: "Магазин показывает цену, остаток и доступность. Сертификат, мерч или экскурсия сохраняются в профиле.",
    list: ["Цена и остаток", "Проверка баланса", "Результат обмена в профиле"],
    image: "assets/screens/shop.png",
    label: "магазин",
  },
};

function setScreen(name) {
  const data = screenData[name];
  if (!data) return;
  document.querySelectorAll(".gallery-tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.screen === name);
  });
  const frame = document.querySelector(".gallery-frame");
  frame.classList.add("is-fading");
  setTimeout(() => {
    document.getElementById("galleryImage").src = data.image;
    document.getElementById("galleryImage").alt = `Экран: ${data.label}`;
    document.getElementById("galleryScreenLabel").textContent = data.label;
    document.getElementById("galleryKicker").textContent = data.kicker;
    document.getElementById("galleryTitle").textContent = data.title;
    document.getElementById("galleryText").textContent = data.text;
    document.getElementById("galleryList").replaceChildren(...data.list.map((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      return li;
    }));
    frame.classList.remove("is-fading");
  }, 150);
}
document.querySelectorAll(".gallery-tab").forEach((tab) => {
  tab.addEventListener("click", () => setScreen(tab.dataset.screen));
});
Object.values(screenData).forEach((data) => {
  const image = new Image();
  image.src = data.image;
});

/* Симулятор баллов */
const simState = {
  balance: 120,
  submitted: false,
  approved: false,
  bought: false,
  ledger: [{ label: "Стартовые баллы", amount: 120 }],
};
const simBalance = document.getElementById("simBalance");
const simLedger = document.getElementById("simLedger");
const simStatus = document.getElementById("simStatus");
const simSubmit = document.getElementById("simSubmit");
const simApprove = document.getElementById("simApprove");
const simRepeat = document.getElementById("simRepeat");
const simBuy = document.getElementById("simBuy");
const simReset = document.getElementById("simReset");

function animateNumber(element, from, to) {
  const start = performance.now();
  const duration = 450;
  function frame(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = String(Math.round(from + (to - from) * eased));
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderSimulator(animate = false) {
  const previous = Number(simBalance.textContent) || 0;
  if (animate) animateNumber(simBalance, previous, simState.balance);
  else simBalance.textContent = String(simState.balance);
  simLedger.replaceChildren(...simState.ledger.map((entry, index) => {
    const li = document.createElement("li");
    li.className = index === 0 ? "is-new" : "";
    const label = document.createElement("span");
    label.textContent = entry.label;
    const amount = document.createElement("b");
    amount.textContent = entry.amount === 0 ? "0" : (entry.amount > 0 ? "+" : "") + entry.amount;
    if (entry.amount === 0) amount.style.color = "var(--muted)";
    li.append(label, amount);
    return li;
  }));
  simSubmit.disabled = simState.submitted;
  simApprove.disabled = !simState.submitted || simState.approved;
  simRepeat.disabled = !simState.approved;
  simBuy.disabled = simState.balance < 110 || simState.bought;
  simBuy.textContent = simState.bought ? "Сертификат уже куплен" : "Купить сертификат · 110";
}

simSubmit.addEventListener("click", () => {
  if (simState.submitted) return;
  simState.submitted = true;
  simStatus.textContent = "Отчёт отправлен. Статус: на проверке у организатора.";
  renderSimulator();
});

simApprove.addEventListener("click", () => {
  if (!simState.submitted || simState.approved) return;
  simState.approved = true;
  simState.balance += 80;
  simState.ledger.unshift({ label: "Субботник · подтверждён", amount: 80 });
  simStatus.textContent = "Организатор подтвердил отчёт. Начислено 80 баллов.";
  renderSimulator(true);
});

simRepeat.addEventListener("click", () => {
  if (!simState.approved) return;
  simState.ledger.unshift({ label: "Повторная операция · отклонена", amount: 0 });
  simStatus.textContent = "Повторное подтверждение: 0 начислено. Баланс не изменился.";
  renderSimulator(true);
});

simBuy.addEventListener("click", () => {
  if (simState.bought) return;
  if (simState.balance < 110) {
    simStatus.textContent = "Недостаточно баллов: нужно 110. Баланс не изменился.";
    return;
  }
  simState.balance -= 110;
  simState.bought = true;
  simState.ledger.unshift({ label: "Сертификат в книжный", amount: -110 });
  simStatus.textContent = "Сертификат оформлен и сохранён в профиле.";
  renderSimulator(true);
});

simReset.addEventListener("click", () => {
  Object.assign(simState, {
    balance: 120,
    submitted: false,
    approved: false,
    bought: false,
    ledger: [{ label: "Стартовые баллы", amount: 120 }],
  });
  simStatus.textContent = "Отчёт ещё не отправлен.";
  renderSimulator();
});
renderSimulator();

/* Кампания */
const initialCampaign = [
  { title: "Национальная библиотека", address: "ул. Пушкина, 86", votes: ["Да", "Нет"] },
  { title: "Библиотека на Чистопольской", address: "ул. Чистопольская, 77/2", votes: ["Да"] },
  { title: "Библиотека на Большой", address: "ул. Большая, 25", votes: ["Да"] },
  { title: "Библиотека на Гвардейской", address: "ул. Гвардейская, 16", votes: ["Нет"] },
  { title: "Библиотека на Фучика", address: "ул. Юлиуса Фучика, 50", votes: ["Да"] },
];
let campaign = structuredClone(initialCampaign);
const personas = ["Анна", "Амир", "Лейла"];

function renderCampaign() {
  const rows = [...document.querySelectorAll(".campaign-row")];
  let totalVotes = 0;
  let conflicts = 0;
  let firstConflict = "";
  campaign.forEach((item, index) => {
    const unique = [...new Set(item.votes)];
    const conflict = item.votes.length >= 2 && unique.length > 1;
    totalVotes += item.votes.length;
    if (conflict) {
      conflicts += 1;
      if (!firstConflict) firstConflict = item.title;
    }
    const row = rows[index];
    row.classList.toggle("is-conflict", conflict);
    row.querySelector("em").textContent = item.votes.length
      ? item.votes.map((vote, voteIndex) => `${personas[voteIndex]}: ${vote}`).join(" · ")
      : "Наблюдений нет";
  });
  document.querySelector(".summary-number span").textContent = "5";
  document.querySelectorAll(".summary-row b")[0].textContent = String(totalVotes);
  document.querySelectorAll(".summary-row b")[1].textContent = String(conflicts);
  document.querySelectorAll(".summary-row b")[1].classList.toggle("danger", conflicts > 0);
  const recheck = document.getElementById("recheckCard");
  recheck.classList.toggle("is-off", conflicts === 0);
  if (conflicts > 0) {
    recheck.querySelector("h3").textContent = "Создана перепроверка";
    recheck.querySelector("p").textContent = `Адрес «${firstConflict}» получит третий житель. Предыдущие ответы ему не показываются.`;
  } else {
    recheck.querySelector("h3").textContent = "Расхождений нет";
    recheck.querySelector("p").textContent = "Наблюдения совпадают. Сводка обновлена без ручной проверки.";
  }
}

document.querySelectorAll(".campaign-row").forEach((row) => {
  row.addEventListener("click", () => {
    const index = Number(row.dataset.address);
    const item = campaign[index];
    if (item.votes.length >= 3) {
      item.votes = [item.votes[0]];
    } else {
      item.votes.push(item.votes[item.votes.length - 1] === "Да" ? "Нет" : "Да");
    }
    renderCampaign();
  });
});
document.getElementById("campaignReset").addEventListener("click", () => {
  campaign = structuredClone(initialCampaign);
  renderCampaign();
});
renderCampaign();

/* Счётчики эффекта */
function animateImpact() {
  document.querySelectorAll(".impact-value").forEach((element) => {
    const target = Number(element.dataset.count || 0);
    animateNumber(element, 0, target);
  });
}

/* Закрытие/открытие по хешу */
window.addEventListener("hashchange", () => {
  const index = Number(location.hash.replace("#", "")) - 1;
  if (Number.isFinite(index) && index >= 0) go(index, false);
});
