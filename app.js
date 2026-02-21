const STORAGE_KEY = "daily-task-tracker-v1";
const ALERTED_KEY = "daily-task-alerted-v1";

const form = document.getElementById("task-form");
const taskList = document.getElementById("task-list");
const alertBox = document.getElementById("alert-box");
const summary = document.getElementById("summary");

function formatToday() {
  return new Date().toISOString().slice(0, 10);
}

function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function parseDueToMinutes(dueTime) {
  const [hours, minutes] = dueTime.split(":").map(Number);
  return hours * 60 + minutes;
}

function loadTasks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadAlertState() {
  try {
    return JSON.parse(localStorage.getItem(ALERTED_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveAlertState(state) {
  localStorage.setItem(ALERTED_KEY, JSON.stringify(state));
}

function requestNotificationPermission() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
}

function notifyOverdue(count) {
  const msg = `You have ${count} overdue task${count > 1 ? "s" : ""} pending today.`;

  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Daily Task Tracker", { body: msg });
  } else {
    window.alert(msg);
  }
}

function createTask(title, estimateMinutes, dueTime) {
  return {
    id: crypto.randomUUID(),
    title,
    estimateMinutes,
    dueTime,
    date: formatToday(),
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

function getTodaysTasks(tasks) {
  const today = formatToday();
  return tasks.filter((task) => task.date === today);
}

function render() {
  const tasks = loadTasks();
  const todaysTasks = getTodaysTasks(tasks).sort((a, b) => a.dueTime.localeCompare(b.dueTime));
  const now = getNowMinutes();

  const pending = todaysTasks.filter((task) => !task.completed);
  const overdue = pending.filter((task) => parseDueToMinutes(task.dueTime) < now);
  const totalEstimate = pending.reduce((sum, task) => sum + Number(task.estimateMinutes), 0);

  summary.textContent = `${pending.length} pending • ${totalEstimate} min estimated remaining`;

  if (!todaysTasks.length) {
    taskList.innerHTML = `<li class="task-meta">No tasks yet for today. Add your first one above.</li>`;
  } else {
    taskList.innerHTML = todaysTasks
      .map((task) => {
        const isOverdue = !task.completed && parseDueToMinutes(task.dueTime) < now;
        return `
          <li class="task-item ${task.completed ? "task-done" : ""} ${isOverdue ? "overdue" : ""}">
            <input type="checkbox" data-action="toggle" data-id="${task.id}" ${task.completed ? "checked" : ""} aria-label="mark task complete" />
            <div class="task-main">
              <strong>${task.title}</strong>
              <span class="task-meta">
                Estimate: ${task.estimateMinutes} min · Complete before ${task.dueTime}
                ${isOverdue ? " · <span style=\"color:#b91c1c;font-weight:600\">Overdue</span>" : ""}
              </span>
            </div>
            <button class="delete-btn" data-action="delete" data-id="${task.id}">Delete</button>
          </li>
        `;
      })
      .join("");
  }

  if (overdue.length) {
    alertBox.classList.add("show");
    alertBox.innerHTML = `<strong>Alert:</strong> You have ${overdue.length} overdue task${overdue.length > 1 ? "s" : ""} today. Please complete them as soon as possible.`;
  } else {
    alertBox.classList.remove("show");
    alertBox.innerHTML = `<span class="status-ok">Great! You have no overdue tasks right now.</span>`;
  }

  maybeSendDailyAlert(overdue.length);
}

function maybeSendDailyAlert(overdueCount) {
  if (!overdueCount) {
    return;
  }

  const today = formatToday();
  const state = loadAlertState();

  if (state[today]) {
    return;
  }

  notifyOverdue(overdueCount);
  state[today] = true;
  saveAlertState(state);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);

  const title = String(formData.get("title") || "").trim();
  const estimate = Number(formData.get("estimate"));
  const due = String(formData.get("due") || "");

  if (!title || !estimate || !due) {
    return;
  }

  const tasks = loadTasks();
  tasks.push(createTask(title, estimate, due));
  saveTasks(tasks);
  form.reset();

  const defaultDue = new Date();
  defaultDue.setHours(defaultDue.getHours() + 1);
  document.getElementById("task-due").value = `${String(defaultDue.getHours()).padStart(2, "0")}:${String(defaultDue.getMinutes()).padStart(2, "0")}`;

  render();
});

taskList.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  const action = target.dataset.action;
  const id = target.dataset.id;

  if (!action || !id) {
    return;
  }

  const tasks = loadTasks();
  const index = tasks.findIndex((task) => task.id === id);

  if (index === -1) {
    return;
  }

  if (action === "delete") {
    tasks.splice(index, 1);
  }

  saveTasks(tasks);
  render();
});

taskList.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.dataset.action !== "toggle") {
    return;
  }

  const id = target.dataset.id;
  if (!id) {
    return;
  }

  const tasks = loadTasks();
  const task = tasks.find((entry) => entry.id === id);

  if (!task) {
    return;
  }

  task.completed = target.checked;
  saveTasks(tasks);
  render();
});

(function init() {
  const due = document.getElementById("task-due");
  const defaultDue = new Date();
  defaultDue.setHours(defaultDue.getHours() + 1);
  due.value = `${String(defaultDue.getHours()).padStart(2, "0")}:${String(defaultDue.getMinutes()).padStart(2, "0")}`;

  requestNotificationPermission();
  render();

  setInterval(render, 60 * 1000);
})();
