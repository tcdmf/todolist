const storageKey = "todayTodo.tasks.v1";
const reportCollapsedKey = "todayTodo.reportCollapsed.v1";
const batchCollapsedKey = "todayTodo.batchCollapsed.v1";

const priorityConfig = {
  high: { label: "重要", className: "priority-high", weight: 0 },
  medium: { label: "普通", className: "priority-medium", weight: 1 },
  low: { label: "轻松", className: "priority-low", weight: 2 },
};

const state = {
  filter: "all",
  tasks: loadTasks(),
};

const elements = {
  form: document.querySelector("#taskForm"),
  input: document.querySelector("#taskInput"),
  date: document.querySelector("#dateInput"),
  time: document.querySelector("#timeInput"),
  priority: document.querySelector("#priorityInput"),
  batchForm: document.querySelector("#batchForm"),
  batchInput: document.querySelector("#batchInput"),
  batchDate: document.querySelector("#batchDateInput"),
  batchTime: document.querySelector("#batchTimeInput"),
  batchPriority: document.querySelector("#batchPriorityInput"),
  batchHint: document.querySelector("#batchHint"),
  toggleBatchButton: document.querySelector("#toggleBatchButton"),
  list: document.querySelector("#taskList"),
  template: document.querySelector("#taskTemplate"),
  empty: document.querySelector("#emptyState"),
  total: document.querySelector("#totalCount"),
  active: document.querySelector("#activeCount"),
  done: document.querySelector("#doneCount"),
  progressText: document.querySelector("#progressText"),
  progressFill: document.querySelector("#progressFill"),
  todayLabel: document.querySelector("#todayLabel"),
  clearDone: document.querySelector("#clearDoneButton"),
  exportButton: document.querySelector("#exportButton"),
  importButton: document.querySelector("#importButton"),
  importFile: document.querySelector("#importFile"),
  dailyReportDate: document.querySelector("#dailyReportDate"),
  dailyReportButton: document.querySelector("#dailyReportButton"),
  weeklyReportWeek: document.querySelector("#weeklyReportWeek"),
  weeklyReportButton: document.querySelector("#weeklyReportButton"),
  reportOutput: document.querySelector("#reportOutput"),
  copyReportButton: document.querySelector("#copyReportButton"),
  toggleReportButton: document.querySelector("#toggleReportButton"),
  syncRemindersButton: document.querySelector("#syncRemindersButton"),
  reportPanel: document.querySelector(".report-panel"),
  filters: document.querySelectorAll(".filter-button"),
};

elements.date.value = getDateKey();
elements.batchDate.value = getDateKey();
elements.dailyReportDate.value = getDateKey();
elements.weeklyReportWeek.value = getWeekKey();
refreshTodayLabel();
restoreBatchCollapsed();
restoreReportCollapsed();
persistIfMigrated();

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = elements.input.value.trim();
  if (!title) return;

  state.tasks.push({
    id: crypto.randomUUID(),
    title,
    date: elements.date.value || getDateKey(),
    time: elements.time.value,
    priority: elements.priority.value,
    done: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  elements.form.reset();
  elements.date.value = getDateKey();
  elements.priority.value = "medium";
  elements.input.focus();
  persistAndRender();
});

elements.batchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const titles = parseBatchTitles(elements.batchInput.value);
  if (!titles.length) {
    elements.batchHint.textContent = "请先输入至少一条事项。";
    return;
  }

  const now = Date.now();
  const tasks = titles.map((title, index) => ({
    id: crypto.randomUUID(),
    title,
    date: elements.batchDate.value || getDateKey(),
    time: elements.batchTime.value,
    priority: elements.batchPriority.value,
    done: false,
    createdAt: now + index,
    updatedAt: now + index,
  }));

  state.tasks.push(...tasks);
  elements.batchInput.value = "";
  elements.batchDate.value = getDateKey();
  elements.batchTime.value = "";
  elements.batchPriority.value = "medium";
  elements.batchHint.textContent = `已批量添加 ${tasks.length} 条事项。`;
  persistAndRender();
});

elements.toggleBatchButton.addEventListener("click", () => {
  const collapsed = elements.batchForm.classList.toggle("hidden");
  localStorage.setItem(batchCollapsedKey, JSON.stringify(collapsed));
  elements.toggleBatchButton.textContent = collapsed ? "展开" : "收起";
  elements.toggleBatchButton.setAttribute("aria-label", collapsed ? "展开批量添加面板" : "收起批量添加面板");
});

elements.clearDone.addEventListener("click", () => {
  setFilter("done");
});

elements.exportButton.addEventListener("click", exportTasks);

elements.importButton.addEventListener("click", () => {
  elements.importFile.click();
});

elements.importFile.addEventListener("change", importTasks);

elements.dailyReportButton.addEventListener("click", () => {
  elements.reportOutput.textContent = buildDailyReport(elements.dailyReportDate.value || getDateKey());
});

elements.weeklyReportButton.addEventListener("click", () => {
  elements.reportOutput.textContent = buildWeeklyReport(elements.weeklyReportWeek.value || getWeekKey());
});

elements.copyReportButton.addEventListener("click", async () => {
  const reportText = elements.reportOutput.textContent.trim();
  if (!reportText || reportText === "选择日期或周次后，生成已完成事项报告。") return;

  try {
    await navigator.clipboard.writeText(reportText);
    elements.copyReportButton.textContent = "已复制";
    window.setTimeout(() => {
      elements.copyReportButton.textContent = "复制报告";
    }, 1200);
  } catch {
    alert("复制失败，请手动选中报告文字复制。");
  }
});

elements.toggleReportButton.addEventListener("click", () => {
  const collapsed = elements.reportPanel.classList.toggle("collapsed");
  localStorage.setItem(reportCollapsedKey, JSON.stringify(collapsed));
  elements.toggleReportButton.textContent = collapsed ? "展开" : "收起";
  elements.toggleReportButton.setAttribute("aria-label", collapsed ? "展开报告面板" : "收起报告面板");
});

elements.syncRemindersButton.addEventListener("click", () => {
  syncToReminders();
});

elements.filters.forEach((button) => {
  button.addEventListener("click", () => {
    setFilter(button.dataset.filter);
  });
});

function setFilter(filter) {
  state.filter = filter;
  elements.filters.forEach((item) => {
    const isActive = item.dataset.filter === filter;
    item.classList.toggle("active", isActive);
    item.setAttribute("aria-selected", String(isActive));
  });
  render();
}

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(saved)) return [];

    return saved.map(normalizeTask).filter((task) => task.title);
  } catch {
    return [];
  }
}

function normalizeTask(task) {
  const today = getDateKey();
  const priority = priorityConfig[task.priority] ? task.priority : "medium";

  return {
    id: task.id || crypto.randomUUID(),
    title: String(task.title || "").trim(),
    date: task.date || today,
    time: task.time || "",
    priority,
    done: Boolean(task.done),
    completedAt: task.completedAt || null,
    createdAt: task.createdAt || Date.now(),
    updatedAt: task.updatedAt || task.createdAt || Date.now(),
  };
}

function persistIfMigrated() {
  localStorage.setItem(storageKey, JSON.stringify(state.tasks));
  render();
}

function persistAndRender() {
  localStorage.setItem(storageKey, JSON.stringify(state.tasks));
  render();
}

function exportTasks() {
  const backup = {
    app: "To Do List",
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: state.tasks,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `to-do-list-backup-${getDateKey()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function importTasks(event) {
  const [file] = event.target.files;
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const parsed = JSON.parse(reader.result);
      const importedTasks = Array.isArray(parsed) ? parsed : parsed.tasks;
      if (!Array.isArray(importedTasks)) {
        throw new Error("Invalid backup file");
      }

      state.tasks = mergeTasks(state.tasks, importedTasks.map(normalizeTask).filter((task) => task.title));
      persistAndRender();
    } catch {
      alert("导入失败：请选择由 To Do List 导出的 JSON 备份文件。");
    } finally {
      elements.importFile.value = "";
    }
  });
  reader.readAsText(file);
}

function mergeTasks(currentTasks, importedTasks) {
  const byId = new Map(currentTasks.map((task) => [task.id, task]));
  importedTasks.forEach((task) => {
    byId.set(task.id, task);
  });
  return [...byId.values()];
}

function parseBatchTitles(value) {
  return value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•·]|\d+[.)、]|[（(]?\d+[）)])\s*/, "").trim())
    .filter(Boolean);
}

function render() {
  const visibleTasks = [...state.tasks]
    .filter((task) => {
      if (state.filter === "active") return !task.done;
      if (state.filter === "done") return task.done;
      return true;
    })
    .sort(compareTasks);

  elements.list.replaceChildren(...visibleTasks.map(createTaskNode));
  elements.empty.classList.toggle("hidden", visibleTasks.length > 0);
  updateStats();
}

function compareTasks(a, b) {
  const aDate = a.date || "9999-12-31";
  const bDate = b.date || "9999-12-31";
  const aTime = a.time || "99:99";
  const bTime = b.time || "99:99";

  return (
    a.done - b.done ||
    aDate.localeCompare(bDate) ||
    aTime.localeCompare(bTime) ||
    priorityConfig[a.priority].weight - priorityConfig[b.priority].weight ||
    a.createdAt - b.createdAt
  );
}

function createTaskNode(task) {
  const node = elements.template.content.firstElementChild.cloneNode(true);
  const config = priorityConfig[task.priority] || priorityConfig.medium;
  const title = node.querySelector(".task-title");
  const meta = node.querySelector(".task-meta");
  const pill = node.querySelector(".priority-pill");
  const check = node.querySelector(".check-button");
  const remove = node.querySelector(".delete-button");
  const edit = node.querySelector(".edit-button");
  const viewMode = node.querySelector(".view-mode");
  const editMode = node.querySelector(".edit-mode");
  const editTitle = node.querySelector(".edit-title");
  const editDate = node.querySelector(".edit-date");
  const editTime = node.querySelector(".edit-time");
  const editPriority = node.querySelector(".edit-priority");
  const cancel = node.querySelector(".cancel-button");

  node.classList.toggle("done", task.done);
  title.textContent = task.title;
  pill.textContent = config.label;
  pill.className = `priority-pill ${config.className}`;
  meta.textContent = formatMeta(task);

  check.addEventListener("click", () => {
    task.done = !task.done;
    task.completedAt = task.done ? Date.now() : null;
    task.updatedAt = Date.now();
    persistAndRender();
  });

  edit.addEventListener("click", () => {
    editTitle.value = task.title;
    editDate.value = task.date || getDateKey();
    editTime.value = task.time || "";
    editPriority.value = task.priority;
    node.classList.add("editing");
    viewMode.classList.add("hidden");
    editMode.classList.remove("hidden");
    edit.classList.add("hidden");
    editTitle.focus();
  });

  cancel.addEventListener("click", () => {
    node.classList.remove("editing");
    viewMode.classList.remove("hidden");
    editMode.classList.add("hidden");
    edit.classList.remove("hidden");
  });

  editMode.addEventListener("submit", (event) => {
    event.preventDefault();
    const nextTitle = editTitle.value.trim();
    if (!nextTitle) return;

    task.title = nextTitle;
    task.date = editDate.value || getDateKey();
    task.time = editTime.value;
    task.priority = editPriority.value;
    task.updatedAt = Date.now();
    persistAndRender();
  });

  remove.addEventListener("click", () => {
    state.tasks = state.tasks.filter((item) => item.id !== task.id);
    persistAndRender();
  });

  return node;
}

function formatMeta(task) {
  const dateText = task.date ? formatDate(task.date) : "未设置日期";
  const timeText = task.time ? task.time : "未设置时间";
  return `${dateText} · ${timeText}`;
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;

  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date(year, month - 1, day));
}

function updateStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((task) => task.done).length;
  const active = total - done;
  const progress = total ? Math.round((done / total) * 100) : 0;

  elements.total.textContent = total;
  elements.active.textContent = active;
  elements.done.textContent = done;
  elements.progressText.textContent = `${progress}%`;
  elements.progressFill.style.width = `${progress}%`;
}

function buildDailyReport(dateKey) {
  const tasks = completedTasksForDate(dateKey);
  const title = `${formatFullDate(dateKey)} 日报`;
  return formatReport(title, tasks, `完成事项 ${tasks.length} 项`, "当天暂无已完成事项。");
}

function buildWeeklyReport(weekKey) {
  const range = getWeekRange(weekKey);
  const tasks = completedTasksInRange(range.start, range.end);
  const title = `${formatFullDate(range.start)} - ${formatFullDate(range.end)} 周报`;
  const lines = [title, `完成事项 ${tasks.length} 项`, ""];

  if (!tasks.length) {
    lines.push("本周暂无已完成事项。");
    return lines.join("\n");
  }

  const groups = groupTasksByDate(tasks);
  Object.entries(groups).forEach(([date, items]) => {
    lines.push(`${formatFullDate(date)}（${items.length} 项）`);
    items.forEach((task, index) => {
      lines.push(`${index + 1}. ${formatTaskLine(task)}`);
    });
    lines.push("");
  });

  return lines.join("\n").trim();
}

function formatReport(title, tasks, summary, emptyMessage) {
  const lines = [title, summary, ""];

  if (!tasks.length) {
    lines.push(emptyMessage);
    return lines.join("\n");
  }

  tasks.forEach((task, index) => {
    lines.push(`${index + 1}. ${formatTaskLine(task)}`);
  });

  return lines.join("\n");
}

function completedTasksForDate(dateKey) {
  return state.tasks.filter((task) => task.done && task.date === dateKey).sort(compareReportTasks);
}

function completedTasksInRange(startDateKey, endDateKey) {
  return state.tasks
    .filter((task) => task.done && task.date >= startDateKey && task.date <= endDateKey)
    .sort(compareReportTasks);
}

function compareReportTasks(a, b) {
  const aTime = a.time || "99:99";
  const bTime = b.time || "99:99";

  return (
    a.date.localeCompare(b.date) ||
    aTime.localeCompare(bTime) ||
    priorityConfig[a.priority].weight - priorityConfig[b.priority].weight ||
    a.createdAt - b.createdAt
  );
}

function groupTasksByDate(tasks) {
  return tasks.reduce((groups, task) => {
    groups[task.date] ||= [];
    groups[task.date].push(task);
    return groups;
  }, {});
}

function formatTaskLine(task) {
  const time = task.time ? `${task.time} · ` : "";
  const priority = priorityConfig[task.priority]?.label || "普通";
  return `${time}${task.title}（${priority}）`;
}

function formatFullDate(dateKey) {
  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
}

function refreshTodayLabel() {
  elements.todayLabel.textContent = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "full",
  }).format(new Date());
}

function restoreReportCollapsed() {
  try {
    const collapsed = JSON.parse(localStorage.getItem(reportCollapsedKey));
    if (collapsed) {
      elements.reportPanel.classList.add("collapsed");
      elements.toggleReportButton.textContent = "展开";
      elements.toggleReportButton.setAttribute("aria-label", "展开报告面板");
    }
  } catch {
    // ignore
  }
}

function restoreBatchCollapsed() {
  try {
    const saved = localStorage.getItem(batchCollapsedKey);
    const collapsed = saved === null ? true : JSON.parse(saved);
    elements.batchForm.classList.toggle("hidden", collapsed);
    elements.toggleBatchButton.textContent = collapsed ? "展开" : "收起";
    elements.toggleBatchButton.setAttribute("aria-label", collapsed ? "展开批量添加面板" : "收起批量添加面板");
  } catch {
    elements.batchForm.classList.add("hidden");
    elements.toggleBatchButton.textContent = "展开";
    elements.toggleBatchButton.setAttribute("aria-label", "展开批量添加面板");
  }
}

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getWeekKey(date = new Date()) {
  const thursday = new Date(date);
  thursday.setHours(0, 0, 0, 0);
  thursday.setDate(thursday.getDate() + 3 - ((thursday.getDay() + 6) % 7));
  const weekOne = new Date(thursday.getFullYear(), 0, 4);
  const week =
    1 + Math.round(((thursday - weekOne) / 86400000 - 3 + ((weekOne.getDay() + 6) % 7)) / 7);
  return `${thursday.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

function getWeekRange(weekKey) {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) {
    const today = getDateKey();
    return { start: today, end: today };
  }

  const year = Number(match[1]);
  const week = Number(match[2]);
  const janFourth = new Date(year, 0, 4);
  const weekOneMonday = new Date(janFourth);
  weekOneMonday.setDate(janFourth.getDate() - ((janFourth.getDay() + 6) % 7));

  const start = new Date(weekOneMonday);
  start.setDate(weekOneMonday.getDate() + (week - 1) * 7);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  return {
    start: getDateKey(start),
    end: getDateKey(end),
  };
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function syncToReminders() {
  if (!state.tasks.length) {
    alert("当前没有事项可供同步。");
    return;
  }

  const tasks = state.tasks.map((task) => ({
    title: task.title,
    date: task.date,
    time: task.time,
    priority: task.priority,
    done: task.done,
  }));

  const tasksLiteral = JSON.stringify(tasks, null, 2);
  const script = generateSyncScript(tasksLiteral);

  const blob = new Blob([script], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sync-todolist.command";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  alert(
    "已下载 sync-todolist.command 脚本。\n\n" +
      "下一步：\n" +
      "1. 在访达中找到该文件\n" +
      "2. 若提示无权限，先打开终端执行：chmod +x ~/Downloads/sync-todolist.command\n" +
      "3. 双击运行（首次需右键 → 「打开」以绕过安全提示）\n" +
      "4. 脚本会自动将事项写入 Mac 提醒事项\n" +
      "5. iCloud 会自动同步到你的 iPhone"
  );
}

function generateSyncScript(tasksLiteral) {
  return (
    "#!/bin/bash\n" +
    "# ToDoList → Mac 提醒事项 同步脚本\n" +
    "# 双击运行；首次使用请右键此文件 → 「打开」以绕过 Gatekeeper\n" +
    "\n" +
    "osascript -l JavaScript <<'JXA_END'\n" +
    "var app = Application('Reminders');\n" +
    "app.includeStandardAdditions = true;\n" +
    "\n" +
    "var tasks = " +
    tasksLiteral +
    ";\n" +
    "\n" +
    "// 查找或创建 ToDoList 提醒列表\n" +
    "var listName = 'ToDoList';\n" +
    "var list = app.lists.byName(listName);\n" +
    "if (!list.exists()) {\n" +
    "  app.lists.push(app.List({name: listName}));\n" +
    "  list = app.lists.byName(listName);\n" +
    "}\n" +
    "\n" +
    "// 收集已有提醒的标题，避免重复创建\n" +
    "var existingReminders = list.reminders();\n" +
    "var existingMap = {};\n" +
    "for (var i = 0; i < existingReminders.length; i++) {\n" +
    "  try {\n" +
    "    existingMap[existingReminders[i].name()] = existingReminders[i];\n" +
    "  } catch (e) {}\n" +
    "}\n" +
    "\n" +
    "var created = 0;\n" +
    "var createdDone = 0;\n" +
    "var skipped = 0;\n" +
    "var completedExisting = 0;\n" +
    "\n" +
    "for (var t = 0; t < tasks.length; t++) {\n" +
    "  var task = tasks[t];\n" +
    "  var existing = existingMap[task.title];\n" +
    "\n" +
    "  // 已存在则跳过创建，但补标记完成状态\n" +
    "  if (existing) {\n" +
    "    skipped++;\n" +
    "    if (task.done) {\n" +
    "      try {\n" +
    "        if (!existing.completionDate()) {\n" +
    "          existing.completionDate = new Date();\n" +
    "          completedExisting++;\n" +
    "        }\n" +
    "      } catch (e) {}\n" +
    "    }\n" +
    "    continue;\n" +
    "  }\n" +
    "\n" +
    "  var r = app.Reminder();\n" +
    "  r.name = task.title;\n" +
    "\n" +
    "  // 设置截止日期\n" +
    "  if (task.date) {\n" +
    "    var parts = task.date.split('-');\n" +
    "    var d = new Date(\n" +
    "      parseInt(parts[0], 10),\n" +
    "      parseInt(parts[1], 10) - 1,\n" +
    "      parseInt(parts[2], 10)\n" +
    "    );\n" +
    "    if (task.time) {\n" +
    "      var tp = task.time.split(':');\n" +
    "      d.setHours(parseInt(tp[0], 10), parseInt(tp[1], 10), 0, 0);\n" +
    "    } else {\n" +
    "      d.setHours(9, 0, 0, 0);\n" +
    "    }\n" +
    "    r.dueDate = d;\n" +
    "  }\n" +
    "\n" +
    "  // 设置优先级\n" +
    "  if (task.priority === 'high') {\n" +
    "    r.priority = 1;\n" +
    "  } else if (task.priority === 'medium') {\n" +
    "    r.priority = 5;\n" +
    "  }\n" +
    "  // low 不设置，使用默认值\n" +
    "\n" +
    "  // 已完成的事项直接标记完成\n" +
    "  if (task.done) {\n" +
    "    r.completionDate = new Date();\n" +
    "    createdDone++;\n" +
    "  }\n" +
    "\n" +
    "  list.reminders.push(r);\n" +
    "  created++;\n" +
    "}\n" +
    "\n" +
    "var msg = '同步完成！\\n' +\n" +
    "  '新增提醒：' + created + ' 项\\n' +\n" +
    "  '其中已完成：' + createdDone + ' 项\\n' +\n" +
    "  '已跳过（重复）：' + skipped + ' 项';\n" +
    "if (completedExisting > 0) {\n" +
    "  msg += '\\n补标记完成：' + completedExisting + ' 项';\n" +
    "}\n" +
    "msg;\n" +
    "JXA_END\n" +
    "\n" +
    'echo ""\n' +
    'echo "按任意键关闭..."\n' +
    "read -n 1\n"
  );
}
