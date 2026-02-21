const STORE_KEY = "taskforge-pro-v2";
const ALERT_KEY = "taskforge-alert-v2";

const state = {
  tasks: [],
  projects: ["Personal", "Work", "Health"],
  filters: {
    mode: "today",
    project: "all",
    search: "",
    sort: "due",
  },
  focus: {
    remainingSec: 25 * 60,
    activeTaskId: "",
    timer: null,
    running: false,
  },
};

const el = {
  taskForm: document.getElementById("task-form"),
  projectForm: document.getElementById("project-form"),
  projectName: document.getElementById("project-name"),
  projectList: document.getElementById("project-list"),
  taskProject: document.getElementById("task-project"),
  taskList: document.getElementById("task-list"),
  taskTemplate: document.getElementById("task-template"),
  taskCount: document.getElementById("task-count"),
  alertBox: document.getElementById("alert-box"),
  quickStats: document.getElementById("quick-stats"),
  analytics: document.getElementById("analytics"),
  viewTitle: document.getElementById("view-title"),
  viewSubtitle: document.getElementById("view-subtitle"),
  searchInput: document.getElementById("search-input"),
  sortSelect: document.getElementById("sort-select"),
  dueDate: document.getElementById("task-due-date"),
  dueTime: document.getElementById("task-due-time"),
  focusTask: document.getElementById("focus-task"),
  focusTime: document.getElementById("focus-time"),
  focusStatus: document.getElementById("focus-status"),
  focusStart: document.getElementById("focus-start"),
  focusPause: document.getElementById("focus-pause"),
  focusReset: document.getElementById("focus-reset"),
};

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function now() {
  return new Date();
}

function todayISO() {
  return now().toISOString().slice(0, 10);
}

function toLocalDateTime(dateISO, time) {
  return new Date(`${dateISO}T${time}:00`);
}

function minutesToText(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  if (!m) return `${h}h`;
  return `${h}h ${m}m`;
}

function priorityWeight(priority) {
  return { low: 1, medium: 2, high: 3, critical: 4 }[priority] || 2;
}

function save() {
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({ tasks: state.tasks, projects: state.projects, focus: { remainingSec: state.focus.remainingSec } }),
  );
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    state.tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    state.projects = Array.isArray(raw.projects) && raw.projects.length ? raw.projects : state.projects;
    if (raw.focus && Number.isFinite(raw.focus.remainingSec)) {
      state.focus.remainingSec = raw.focus.remainingSec;
    }
  } catch {
    // no-op
  }
}

function shouldGenerateRecurring(task) {
  if (task.repeat === "none") return false;
  if (!task.completed) return false;
  if (task.generatedNext) return false;
  return true;
}

function nextOccurrence(task) {
  const d = new Date(`${task.dueDate}T00:00:00`);
  if (task.repeat === "daily") d.setDate(d.getDate() + 1);
  if (task.repeat === "weekly") d.setDate(d.getDate() + 7);
  if (task.repeat === "weekdays") {
    d.setDate(d.getDate() + 1);
    while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

function maybeSpawnRecurring() {
  const clones = [];
  state.tasks.forEach((task) => {
    if (shouldGenerateRecurring(task)) {
      clones.push({
        ...task,
        id: uid(),
        dueDate: nextOccurrence(task),
        completed: false,
        completedAt: null,
        generatedNext: false,
        createdAt: now().toISOString(),
      });
      task.generatedNext = true;
    }
  });
  if (clones.length) {
    state.tasks.push(...clones);
    save();
  }
}

function renderProjects() {
  el.taskProject.innerHTML = state.projects.map((p) => `<option value="${p}">${p}</option>`).join("");

  const pills = [
    `<li><button type="button" class="pill ${state.filters.project === "all" ? "active" : ""}" data-project="all">All</button></li>`,
    ...state.projects.map(
      (p) => `<li><button type="button" class="pill ${state.filters.project === p ? "active" : ""}" data-project="${p}">${p}</button></li>`,
    ),
  ];
  el.projectList.innerHTML = pills.join("");
}

function renderFocusTaskOptions(tasks) {
  const options = [`<option value="">Select task</option>`];
  tasks.filter((t) => !t.completed).forEach((task) => options.push(`<option value="${task.id}">${task.title}</option>`));
  el.focusTask.innerHTML = options.join("");
  el.focusTask.value = state.focus.activeTaskId;
}

function taskOverdue(task) {
  return !task.completed && toLocalDateTime(task.dueDate, task.dueTime) < now();
}

function inThisWeek(task) {
  const dt = toLocalDateTime(task.dueDate, task.dueTime);
  const n = now();
  const start = new Date(n);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return dt >= start && dt < end;
}

function applyFilters(tasks) {
  const mode = state.filters.mode;
  const search = state.filters.search.toLowerCase();

  return tasks.filter((task) => {
    if (state.filters.project !== "all" && task.project !== state.filters.project) return false;

    if (search) {
      const hay = `${task.title} ${task.notes || ""} ${(task.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }

    if (mode === "today" && task.dueDate !== todayISO()) return false;
    if (mode === "week" && !inThisWeek(task)) return false;
    if (mode === "overdue" && !taskOverdue(task)) return false;
    if (mode === "done" && !task.completed) return false;
    if (mode === "all" && task.completed) return false;
    return true;
  });
}

function sortTasks(tasks) {
  const sort = state.filters.sort;
  return [...tasks].sort((a, b) => {
    if (sort === "priority") return priorityWeight(b.priority) - priorityWeight(a.priority);
    if (sort === "estimate") return b.estimate - a.estimate;
    if (sort === "created") return new Date(b.createdAt) - new Date(a.createdAt);
    return toLocalDateTime(a.dueDate, a.dueTime) - toLocalDateTime(b.dueDate, b.dueTime);
  });
}

function renderBoard() {
  maybeSpawnRecurring();
  const filtered = sortTasks(applyFilters(state.tasks));

  el.taskCount.textContent = `${filtered.length} tasks visible`;
  el.taskList.innerHTML = "";

  if (!filtered.length) {
    el.taskList.innerHTML = `<li class="muted">No tasks in this view. Create one or change filters.</li>`;
  }

  filtered.forEach((task) => {
    const frag = el.taskTemplate.content.cloneNode(true);
    const root = frag.querySelector(".task-item");

    root.dataset.id = task.id;
    if (task.completed) root.classList.add("done");
    if (taskOverdue(task)) root.classList.add("overdue");

    const checkbox = frag.querySelector('input[data-action="toggle"]');
    checkbox.checked = task.completed;
    checkbox.dataset.id = task.id;

    frag.querySelector(".task-title").textContent = task.title;
    const chip = frag.querySelector(".priority-chip");
    chip.textContent = task.priority.toUpperCase();
    chip.style.borderColor = task.priority === "critical" ? "#dc2626" : "#475569";

    const meta = frag.querySelector(".meta-row");
    meta.textContent = `${task.project} • Due ${task.dueDate} ${task.dueTime} • Est ${minutesToText(task.estimate)} • Repeat: ${task.repeat}`;

    const notes = frag.querySelector(".notes");
    notes.textContent = task.notes || "";
    if (!task.notes) notes.style.display = "none";

    const tags = frag.querySelector(".tags");
    tags.innerHTML = (task.tags || []).map((tag) => `<span>#${tag}</span>`).join("");

    frag.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.dataset.id = task.id;
    });

    el.taskList.appendChild(frag);
  });

  renderFocusTaskOptions(filtered);
}

function computeStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.completed).length;
  const overdue = state.tasks.filter(taskOverdue).length;
  const today = state.tasks.filter((t) => t.dueDate === todayISO()).length;
  const remainingMin = state.tasks.filter((t) => !t.completed).reduce((acc, t) => acc + t.estimate, 0);

  return { total, done, overdue, today, remainingMin };
}

function renderStats() {
  const s = computeStats();
  el.quickStats.innerHTML = [
    ["Total Tasks", s.total],
    ["Today", s.today],
    ["Completed", s.done],
    ["Overdue", s.overdue],
    ["Remaining Effort", minutesToText(s.remainingMin)],
  ]
    .map(([k, v]) => `<li>${k}: <strong>${v}</strong></li>`)
    .join("");

  const completion = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const avgEstimate = s.total ? Math.round(state.tasks.reduce((a, t) => a + t.estimate, 0) / s.total) : 0;
  const criticalOpen = state.tasks.filter((t) => !t.completed && t.priority === "critical").length;

  el.analytics.innerHTML = [
    ["Completion Rate", `${completion}%`],
    ["Avg Estimate", `${avgEstimate} min`],
    ["Critical Open", criticalOpen],
    ["Overdue Load", s.overdue],
  ]
    .map(([k, v]) => `<li><span>${k}</span><strong>${v}</strong></li>`)
    .join("");

  if (s.overdue > 0) {
    el.alertBox.className = "alert warn";
    el.alertBox.textContent = `Alert: ${s.overdue} overdue task(s). Prioritize these immediately.`;
    triggerDailyOverdueNotification(s.overdue);
  } else {
    el.alertBox.className = "alert ok";
    el.alertBox.textContent = "Great momentum: no overdue tasks right now.";
  }
}

function triggerDailyOverdueNotification(count) {
  const key = todayISO();
  const data = JSON.parse(localStorage.getItem(ALERT_KEY) || "{}");
  if (data[key]) return;

  const msg = `You still have ${count} overdue task(s).`;
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("TaskForge Pro", { body: msg });
  } else {
    window.alert(msg);
  }

  data[key] = true;
  localStorage.setItem(ALERT_KEY, JSON.stringify(data));
}

function updateViewMeta() {
  const map = {
    today: ["Today", "Focus on today’s execution plan."],
    week: ["This Week", "Balance near-term workload before deadlines."],
    all: ["All Active", "All open commitments across projects."],
    overdue: ["Overdue", "Recover slipping tasks and protect your schedule."],
    done: ["Completed", "Review completed items and velocity."],
  };
  const [title, subtitle] = map[state.filters.mode];
  el.viewTitle.textContent = title;
  el.viewSubtitle.textContent = subtitle;
}

function renderModes() {
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.filters.mode);
  });
}

function refreshAll() {
  renderProjects();
  renderModes();
  updateViewMeta();
  renderBoard();
  renderStats();
}

function addTask(data) {
  const tags = String(data.tags || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  state.tasks.push({
    id: uid(),
    title: data.title.trim(),
    project: data.project,
    priority: data.priority,
    estimate: Number(data.estimate),
    dueDate: data.dueDate,
    dueTime: data.dueTime,
    repeat: data.repeat,
    notes: data.notes.trim(),
    tags,
    completed: false,
    completedAt: null,
    generatedNext: false,
    createdAt: now().toISOString(),
  });
}

function cloneTask(id) {
  const base = state.tasks.find((t) => t.id === id);
  if (!base) return;
  state.tasks.push({ ...base, id: uid(), title: `${base.title} (copy)`, completed: false, completedAt: null, createdAt: now().toISOString() });
}

function snoozeTask(id, minutes = 30) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  const dt = toLocalDateTime(t.dueDate, t.dueTime);
  dt.setMinutes(dt.getMinutes() + minutes);
  t.dueDate = dt.toISOString().slice(0, 10);
  t.dueTime = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

function setDefaultDueInputs() {
  const d = now();
  d.setHours(d.getHours() + 2);
  el.dueDate.value = d.toISOString().slice(0, 10);
  el.dueTime.value = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function initFocusTimer() {
  const renderTime = () => {
    const mm = Math.floor(state.focus.remainingSec / 60)
      .toString()
      .padStart(2, "0");
    const ss = (state.focus.remainingSec % 60).toString().padStart(2, "0");
    el.focusTime.textContent = `${mm}:${ss}`;
  };

  const stop = () => {
    if (state.focus.timer) clearInterval(state.focus.timer);
    state.focus.timer = null;
    state.focus.running = false;
  };

  el.focusStart.addEventListener("click", () => {
    if (state.focus.running) return;
    state.focus.activeTaskId = el.focusTask.value;
    state.focus.running = true;
    el.focusStatus.textContent = state.focus.activeTaskId ? "Running: focused task selected" : "Running: no task selected";

    state.focus.timer = setInterval(() => {
      state.focus.remainingSec -= 1;
      renderTime();
      if (state.focus.remainingSec <= 0) {
        stop();
        state.focus.remainingSec = 25 * 60;
        renderTime();
        if (state.focus.activeTaskId) {
          const target = state.tasks.find((t) => t.id === state.focus.activeTaskId);
          if (target) target.focusSessions = (target.focusSessions || 0) + 1;
        }
        save();
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("TaskForge Pro", { body: "Focus session completed." });
        } else {
          window.alert("Focus session completed.");
        }
        refreshAll();
      }
    }, 1000);
  });

  el.focusPause.addEventListener("click", () => {
    stop();
    el.focusStatus.textContent = "Paused";
    save();
  });

  el.focusReset.addEventListener("click", () => {
    stop();
    state.focus.remainingSec = 25 * 60;
    el.focusStatus.textContent = "Idle";
    renderTime();
    save();
  });

  renderTime();
}

function bindEvents() {
  el.taskForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(el.taskForm);
    addTask(Object.fromEntries(formData.entries()));
    el.taskForm.reset();
    setDefaultDueInputs();
    save();
    refreshAll();
  });

  el.projectForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = el.projectName.value.trim();
    if (!name || state.projects.includes(name)) return;
    state.projects.push(name);
    el.projectName.value = "";
    save();
    refreshAll();
  });

  el.projectList.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const project = target.dataset.project;
    if (!project) return;
    state.filters.project = project;
    refreshAll();
  });

  document.getElementById("view-mode-group").addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const mode = target.dataset.mode;
    if (!mode) return;
    state.filters.mode = mode;
    refreshAll();
  });

  el.searchInput.addEventListener("input", () => {
    state.filters.search = el.searchInput.value;
    refreshAll();
  });

  el.sortSelect.addEventListener("change", () => {
    state.filters.sort = el.sortSelect.value;
    refreshAll();
  });

  el.taskList.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    if (!action || !id) return;

    if (action === "delete") state.tasks = state.tasks.filter((t) => t.id !== id);
    if (action === "clone") cloneTask(id);
    if (action === "snooze") snoozeTask(id, 30);

    save();
    refreshAll();
  });

  el.taskList.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.action !== "toggle") return;
    const id = target.dataset.id;
    if (!id) return;

    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    task.completed = target.checked;
    task.completedAt = target.checked ? now().toISOString() : null;
    save();
    refreshAll();
  });
}

function seedIfEmpty() {
  if (state.tasks.length) return;
  const baseDate = todayISO();
  state.tasks.push(
    {
      id: uid(),
      title: "Deep work sprint: roadmap drafting",
      project: "Work",
      priority: "high",
      estimate: 90,
      dueDate: baseDate,
      dueTime: "18:00",
      repeat: "none",
      notes: "Prepare quarterly strategy draft and review blockers.",
      tags: ["planning", "strategy"],
      completed: false,
      completedAt: null,
      generatedNext: false,
      createdAt: now().toISOString(),
    },
    {
      id: uid(),
      title: "Workout + cooldown",
      project: "Health",
      priority: "medium",
      estimate: 50,
      dueDate: baseDate,
      dueTime: "20:00",
      repeat: "daily",
      notes: "Strength + mobility.",
      tags: ["fitness"],
      completed: false,
      completedAt: null,
      generatedNext: false,
      createdAt: now().toISOString(),
    },
  );
  save();
}

(function init() {
  load();
  seedIfEmpty();
  setDefaultDueInputs();
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
  bindEvents();
  initFocusTimer();
  refreshAll();
  setInterval(refreshAll, 60 * 1000);
})();
