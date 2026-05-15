/* =============================================================================
   Studio Progress — client project dashboard with task-based progress
   ============================================================================= */

const STORAGE_KEY  = "studio-progress:v3";
const LEGACY_KEY_2 = "studio-progress:v2";
const LEGACY_KEY_1 = "minml-todo:v1";
const THEME_KEY    = "studio-theme";

/* ----------------------------------------------------------------------------
   Seed data — realistic agency tasks
   -------------------------------------------------------------------------- */
const SEED_PROJECTS = () => {
  const today = new Date();
  const inDays = (n) => isoDate(addDays(today, n));
  const back   = (n) => isoDate(addDays(today, -n));
  const mk = (items) => items.map(([title, done]) => ({
    id: cryptoId(), title, done,
    completedAt: done ? nowIso() : null,
  }));
  return [
    {
      id: cryptoId(), name: "Brand refresh & guidelines",
      client: "Northwind Coffee", owner: "Maya", priority: "high",
      status: "active", start: back(28), due: inDays(10),
      tasks: mk([
        ["Stakeholder interviews", true],
        ["Competitor audit", true],
        ["Mood boards", true],
        ["Logo concepts (3 directions)", true],
        ["Logo refinement & sign-off", true],
        ["Colour system", true],
        ["Typography system", false],
        ["Photography direction", false],
        ["Brand guidelines doc", false],
        ["Asset delivery", false],
      ]),
      notes: [{ date: nowIso(), text: "Logos signed off; type system in review with client." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Marketing site rebuild",
      client: "Northwind Coffee", owner: "Sam", priority: "medium",
      status: "active", start: back(14), due: inDays(35),
      tasks: mk([
        ["IA & sitemap", true],
        ["Content audit", true],
        ["Wireframes", true],
        ["Home page comp", false],
        ["Product page comp", false],
        ["About & team page", false],
        ["Component library", false],
        ["Frontend build", false],
        ["CMS integration", false],
        ["QA & launch", false],
      ]),
      notes: [{ date: nowIso(), text: "IA approved. Hero and nav comps land Wednesday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Annual report",
      client: "Helix Bio", owner: "Priya", priority: "high",
      status: "active", start: back(42), due: inDays(-2),
      tasks: mk([
        ["Content gathering", true],
        ["Editorial outline", true],
        ["Cover concept", true],
        ["Section layouts", true],
        ["Data visualisations", true],
        ["Photography commissions", true],
        ["First print proof", true],
        ["Client review round 1", true],
        ["Print proof revisions", false],
        ["Final print sign-off", false],
        ["Digital edition build", false],
        ["Distribution", false],
      ]),
      notes: [{ date: nowIso(), text: "Print proofs delayed at vendor — pushing review to Thursday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Mobile app onboarding",
      client: "Helix Bio", owner: "Jordan", priority: "medium",
      status: "active", start: back(7), due: inDays(21),
      tasks: mk([
        ["User interviews", true],
        ["Journey mapping", true],
        ["Synthesis & insights", false],
        ["Wireframes", false],
        ["High-fidelity design", false],
        ["Prototype", false],
        ["Usability testing", false],
        ["Engineering handoff", false],
      ]),
      notes: [{ date: nowIso(), text: "User interviews wrapped. Synthesis Friday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Q3 campaign creative",
      client: "Lumen Outdoor", owner: "Rae", priority: "low",
      status: "active", start: back(3), due: inDays(45),
      tasks: mk([
        ["Brief alignment", true],
        ["Key art exploration", false],
        ["Tagline development", false],
        ["Photoshoot planning", false],
        ["Photoshoot", false],
        ["Edits & retouching", false],
        ["Channel adaptations", false],
        ["Final delivery", false],
      ]),
      notes: [],
      history: {},
    },
    {
      id: cryptoId(), name: "Packaging — summer line",
      client: "Lumen Outdoor", owner: "Maya", priority: "medium",
      status: "paused", start: back(20), due: inDays(60),
      tasks: mk([
        ["Range planning", true],
        ["Structural design", true],
        ["Surface concepts", false],
        ["Material testing", false],
        ["Print specs", false],
        ["Supplier coordination", false],
        ["Pre-production samples", false],
        ["Production sign-off", false],
      ]),
      notes: [{ date: nowIso(), text: "On hold pending client legal review of supplier change." }],
      history: {},
    },
  ];
};

/* ----------------------------------------------------------------------------
   State + migration
   -------------------------------------------------------------------------- */
let state = load() ?? {
  projects: SEED_PROJECTS(),
  filters: { client: "all", status: "active", sort: "due" },
};

migrate(state);
let snapshotKey = currentWeekKey();
captureWeeklySnapshot();
persist();

function migrate(s) {
  for (const p of s.projects ?? []) {
    p.notes ??= [];
    p.history ??= {};
    p.status ??= "active";
    p.priority ??= "medium";
    if (!Array.isArray(p.tasks)) {
      // Convert legacy phases (with progress 0-100) to seed tasks
      if (Array.isArray(p.phases) && p.phases.length) {
        p.tasks = p.phases.map((ph) => ({
          id: cryptoId(),
          title: ph.name || "Task",
          done: (ph.progress || 0) >= 100,
          completedAt: (ph.progress || 0) >= 100 ? nowIso() : null,
        }));
      } else {
        p.tasks = [];
      }
      delete p.phases;
    }
  }
}

/* ----------------------------------------------------------------------------
   Theme
   -------------------------------------------------------------------------- */
function initTheme() {
  // <script> block in the head has already applied .dark before paint
  // if user has saved a preference. We just confirm the localStorage flag.
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (!stored) {
      const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle("dark", prefersDark);
    }
  } catch {}
}

function toggleTheme() {
  const html = document.documentElement;
  const nowDark = !html.classList.contains("dark");
  html.classList.toggle("dark", nowDark);
  try { localStorage.setItem(THEME_KEY, nowDark ? "dark" : "light"); } catch {}
}

/* ----------------------------------------------------------------------------
   Computed helpers
   -------------------------------------------------------------------------- */
function projectProgress(p) {
  if (!p.tasks?.length) return 0;
  const done = p.tasks.filter((t) => t.done).length;
  return Math.round((done / p.tasks.length) * 100);
}

function tasksDone(p) { return (p.tasks || []).filter((t) => t.done).length; }
function tasksTotal(p) { return (p.tasks || []).length; }

function nextTask(p) {
  if (!p.tasks?.length) return null;
  return p.tasks.find((t) => !t.done) ?? null;
}

function upcomingTasks(p, n) {
  return (p.tasks || []).filter((t) => !t.done).slice(0, n);
}

function projectHealth(p) {
  if (p.status === "done") return "done";
  if (p.status === "paused") return "paused";
  const pct = projectProgress(p);
  if (pct >= 100 && tasksTotal(p) > 0) return "done";
  const exp = expectedProgressPct(p);
  if (exp == null) return "ok";
  const daysLeft = daysUntil(p.due);
  if (daysLeft != null && daysLeft < 0 && pct < 100) return "critical";
  const gap = exp - pct;
  if (gap <= 5)  return "ok";
  if (gap <= 20) return "warn";
  return "bad";
}

function expectedProgressPct(p) {
  if (!p.start || !p.due) return null;
  const start = new Date(p.start).getTime();
  const due   = new Date(p.due).getTime();
  if (!isFinite(start) || !isFinite(due) || due <= start) return null;
  const t = (Date.now() - start) / (due - start);
  return Math.round(clamp(t, 0, 1) * 100);
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - today) / 86400000);
}

function weekProgressDelta(p) {
  const hist = p.history || {};
  const keys = Object.keys(hist).sort();
  if (keys.length === 0) return 0;
  const last = hist[keys[keys.length - 1]];
  return projectProgress(p) - last;
}

function lastNote(p) {
  if (!p.notes?.length) return null;
  return p.notes[p.notes.length - 1];
}

function healthLabel(h) {
  return {
    ok: "On track", warn: "At risk", bad: "Off track", critical: "Overdue",
    done: "Done", paused: "Paused",
  }[h] ?? h;
}

/* ----------------------------------------------------------------------------
   Rendering
   -------------------------------------------------------------------------- */
const $board    = document.getElementById("board");
const $summary  = document.getElementById("summary");
const $nav      = document.getElementById("client-nav");
const $weekLbl  = document.getElementById("week-label");

function render() {
  renderWeekLabel();
  renderSummary();
  renderNav();
  renderBoard();
  syncDatalist();
  syncFilterUI();
}

function renderWeekLabel() {
  const monday = mondayOfWeek(new Date());
  const sunday = addDays(monday, 6);
  const fmt = (d) => d.toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const yr  = sunday.getFullYear();
  const w   = currentWeekKey().split("-W")[1];
  $weekLbl.textContent = `Week ${parseInt(w, 10)} of ${yr} · ${fmt(monday)} – ${fmt(sunday)}`;
}

function renderSummary() {
  const active = state.projects.filter((p) => p.status === "active");
  const counts = {
    active: active.length,
    onTrack: active.filter((p) => projectHealth(p) === "ok").length,
    atRisk:  active.filter((p) => projectHealth(p) === "warn").length,
    offTrack:active.filter((p) => ["bad", "critical"].includes(projectHealth(p))).length,
  };
  $summary.innerHTML = `
    <div class="sum-item"><span class="n">${counts.active}</span><span class="l">Active</span></div>
    <div class="sum-item"><span class="n">${counts.onTrack}</span><span class="l">On track</span></div>
    <div class="sum-item ${counts.atRisk ? "warn" : ""}"><span class="n">${counts.atRisk}</span><span class="l">At risk</span></div>
    <div class="sum-item ${counts.offTrack ? "bad" : ""}"><span class="n">${counts.offTrack}</span><span class="l">Off track</span></div>
  `;
}

function renderNav() {
  const clients = [...new Set(state.projects.map((p) => p.client).filter(Boolean))].sort();
  const visible = (id) => id === "all"
    ? state.projects.filter(matchesStatus).length
    : state.projects.filter((p) => p.client === id && matchesStatus(p)).length;

  const items = [
    { id: "all", label: "All projects" },
    ...clients.map((c) => ({ id: c, label: c })),
  ];
  $nav.innerHTML = items.map((it) => `
    <button class="client-link ${state.filters.client === it.id ? "active" : ""}"
            data-id="${escapeAttr(it.id)}">
      ${escapeHtml(it.label)} <span class="count">${visible(it.id)}</span>
    </button>
  `).join("");
  $nav.querySelectorAll(".client-link").forEach((b) => {
    b.addEventListener("click", () => {
      state.filters.client = b.dataset.id;
      persist(); render();
    });
  });
}

function syncDatalist() {
  const list = document.getElementById("client-list");
  if (!list) return;
  const clients = [...new Set(state.projects.map((p) => p.client).filter(Boolean))].sort();
  list.innerHTML = clients.map((c) => `<option value="${escapeAttr(c)}">`).join("");
}

function syncFilterUI() {
  document.getElementById("sort").value = state.filters.sort;
  document.getElementById("status-filter").value = state.filters.status;
}

function matchesStatus(p) {
  const f = state.filters.status;
  if (f === "all") return true;
  return p.status === f;
}

function matchesFilters(p) {
  if (!matchesStatus(p)) return false;
  if (state.filters.client !== "all" && p.client !== state.filters.client) return false;
  return true;
}

function sortProjects(arr) {
  const f = state.filters.sort;
  const healthRank = { critical: 0, bad: 1, warn: 2, ok: 3, paused: 4, done: 5 };
  const get = {
    due:      (p) => p.due ? new Date(p.due).getTime() : Infinity,
    health:   (p) => healthRank[projectHealth(p)] ?? 9,
    progress: (p) => -projectProgress(p),
    updated:  (p) => -(lastNote(p)?.date ? new Date(lastNote(p).date).getTime() : 0),
    name:     (p) => p.name.toLowerCase(),
  }[f] ?? ((p) => p.name.toLowerCase());
  return [...arr].sort((a, b) => {
    const av = get(a), bv = get(b);
    if (av < bv) return -1;
    if (av > bv) return 1;
    return 0;
  });
}

function renderBoard() {
  const visible = sortProjects(state.projects.filter(matchesFilters));
  $board.innerHTML = "";

  if (visible.length === 0) {
    $board.innerHTML = `
      <div class="empty">
        <p class="title-big">Nothing to show</p>
        <p>Add a project, or change the filters above.</p>
      </div>`;
    return;
  }

  if (state.filters.client === "all") {
    const grouped = new Map();
    for (const p of visible) {
      const k = p.client || "Internal";
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(p);
    }
    for (const [client, projects] of grouped) {
      $board.appendChild(renderGroup(client, projects));
    }
  } else {
    $board.appendChild(renderGroup(state.filters.client, visible, { hideHead: true }));
  }
}

function renderGroup(client, projects, opts = {}) {
  const group = document.createElement("section");
  group.className = "group";
  const total = projects.reduce((s, p) => s + projectProgress(p), 0);
  const avg = projects.length ? Math.round(total / projects.length) : 0;

  if (!opts.hideHead) {
    const head = document.createElement("div");
    head.className = "group-head";
    head.innerHTML = `
      <h2 class="name">${escapeHtml(client)}</h2>
      <span class="meta">${projects.length} · ${avg}% avg</span>
      <span class="flex"></span>
    `;
    group.appendChild(head);
  }

  const rows = document.createElement("div");
  rows.className = "group-rows";
  for (const p of projects) rows.appendChild(renderRow(p));
  group.appendChild(rows);
  return group;
}

function renderRow(p) {
  const row = document.createElement("article");
  row.className = "row";
  row.tabIndex = 0;
  row.dataset.id = p.id;

  const health = projectHealth(p);
  row.classList.add(`h-${health}`);
  if (p.status === "done") row.classList.add("done");

  const pct = projectProgress(p);
  const expected = expectedProgressPct(p);
  const note = lastNote(p);
  const delta = weekProgressDelta(p);
  const d = daysUntil(p.due);
  const done = tasksDone(p), total = tasksTotal(p);
  const next = nextTask(p);

  // Sub line: owner · "X of Y" · [next task chip]
  const parts = [];
  if (p.owner) parts.push(`<span class="owner">${escapeHtml(p.owner)}</span>`);
  if (total > 0) parts.push(`<span class="count">${done} of ${total}</span>`);
  if (p.status === "paused") {
    parts.push(`<span class="chip">Paused</span>`);
  } else if (p.status === "done") {
    parts.push(`<span class="chip">Completed</span>`);
  } else if (next) {
    parts.push(`<span class="chip" title="${escapeAttr(next.title)}">${escapeHtml(truncate(next.title, 38))}</span>`);
  } else if (total === 0) {
    parts.push(`<span class="chip muted">No tasks yet</span>`);
  }

  const noteSnip = note
    ? `<span class="note-snip">“${escapeHtml(truncate(note.text, 90))}” · ${escapeHtml(relativeTime(note.date))}</span>`
    : "";
  const subHtml = parts.join('<span class="sep">·</span>') + noteSnip;

  // Delta
  let deltaHtml;
  if (delta > 0)      deltaHtml = `<span class="delta up">+${delta}% this week</span>`;
  else if (delta < 0) deltaHtml = `<span class="delta down">${delta}% this week</span>`;
  else                deltaHtml = `<span class="delta">no change this week</span>`;

  // Due
  let dueClass = "", dueNum = "—", dueLabel = "no due";
  if (d != null) {
    if (d < 0) { dueClass = "overdue"; dueNum = `−${Math.abs(d)}d`; dueLabel = "overdue"; }
    else if (d === 0) { dueClass = "soon"; dueNum = "today"; dueLabel = "due"; }
    else { dueNum = `${d}d`; dueLabel = "to go"; if (d <= 7) dueClass = "soon"; }
  }

  row.innerHTML = `
    <span class="dot" aria-hidden="true"></span>
    <div class="head">
      <h3 class="title">${escapeHtml(p.name)}</h3>
      <p class="sub">${subHtml}</p>
    </div>
    <div class="progress">
      <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <div class="fill" style="width:${pct}%"></div>
        ${expected != null && p.status === "active"
          ? `<span class="pace" style="left:${expected}%" title="Expected by today"></span>`
          : ""}
      </div>
      ${deltaHtml}
    </div>
    <div class="pct">${pct}<span class="unit">%</span></div>
    <div class="due ${dueClass}">${dueNum}<span class="label">${dueLabel}</span></div>
  `;

  row.addEventListener("click", () => openTasksDialog(p.id));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); openTasksDialog(p.id); }
    else if (e.key.toLowerCase() === "e") { e.preventDefault(); openEditDialog(p.id); }
  });
  return row;
}

/* ----------------------------------------------------------------------------
   Edit dialog (project metadata)
   -------------------------------------------------------------------------- */
const $editDlg = document.getElementById("edit-dialog");
const $editForm = document.getElementById("edit-form");
let editingId = null;

function openEditDialog(id) {
  const p = id ? state.projects.find((x) => x.id === id) : null;
  editingId = p?.id ?? null;
  document.getElementById("edit-title").textContent = p ? "Edit project" : "New project";
  document.getElementById("delete-btn").hidden = !p;

  $editForm.reset();
  $editForm.name.value     = p?.name ?? "";
  $editForm.client.value   = p?.client ?? "";
  $editForm.owner.value    = p?.owner ?? "";
  $editForm.priority.value = p?.priority ?? "medium";
  $editForm.start.value    = p?.start ?? "";
  $editForm.due.value      = p?.due ?? "";
  $editForm.status.value   = p?.status ?? "active";

  $editDlg.showModal();
  setTimeout(() => $editForm.name.focus(), 0);
}

$editForm.addEventListener("submit", (e) => {
  const action = e.submitter?.value;
  if (action !== "save") { editingId = null; return; }

  const name = $editForm.name.value.trim();
  if (!name) { e.preventDefault(); return; }

  const data = {
    name,
    client: $editForm.client.value.trim(),
    owner: $editForm.owner.value.trim(),
    priority: $editForm.priority.value,
    start: $editForm.start.value || null,
    due: $editForm.due.value || null,
    status: $editForm.status.value,
  };

  if (editingId) {
    const p = state.projects.find((x) => x.id === editingId);
    Object.assign(p, data);
  } else {
    state.projects.push({ ...data, id: cryptoId(), tasks: [], notes: [], history: {} });
  }
  editingId = null;
  persist(); render();
});

document.getElementById("delete-btn").addEventListener("click", () => {
  if (!editingId) return;
  const p = state.projects.find((x) => x.id === editingId);
  if (!p) return;
  if (!confirm(`Delete "${p.name}"? This can't be undone.`)) return;
  state.projects = state.projects.filter((x) => x.id !== editingId);
  editingId = null;
  $editDlg.close();
  persist(); render();
});

/* ----------------------------------------------------------------------------
   Tasks dialog — primary interaction
   -------------------------------------------------------------------------- */
const $tasksDlg   = document.getElementById("tasks-dialog");
const $tasksForm  = document.getElementById("tasks-form");
const $taskList   = document.getElementById("task-list");
const $taskAdd    = document.getElementById("task-add-input");
const $tasksTitle = document.getElementById("tasks-title");
const $tasksMeta  = document.getElementById("tasks-meta");
const $noteInput  = document.getElementById("note-input");
const $noteBtn    = document.getElementById("note-add-btn");
const $notesHist  = document.getElementById("notes-history");
const $notesList  = document.getElementById("notes-list");
let tasksProjectId = null;

function openTasksDialog(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  tasksProjectId = id;
  $tasksTitle.textContent = p.name;
  refreshTasksMeta();
  renderTaskList();
  renderNotesHistory();
  $noteInput.value = "";
  $tasksDlg.showModal();
  setTimeout(() => $taskAdd.focus(), 0);
}

function refreshTasksMeta() {
  const p = currentTaskProject();
  if (!p) return;
  const done = tasksDone(p), total = tasksTotal(p);
  const pct = projectProgress(p);
  $tasksMeta.textContent = total
    ? `${done} of ${total} · ${pct}%`
    : "No tasks yet";
}

function currentTaskProject() {
  return state.projects.find((x) => x.id === tasksProjectId);
}

function renderTaskList() {
  const p = currentTaskProject();
  if (!p) return;
  $taskList.innerHTML = "";
  if (!p.tasks.length) {
    const empty = document.createElement("li");
    empty.className = "task-empty";
    empty.textContent = "Add the first task to start tracking progress.";
    $taskList.appendChild(empty);
    return;
  }
  for (const t of p.tasks) {
    $taskList.appendChild(renderTaskItem(t, p));
  }
}

function renderTaskItem(t, p) {
  const li = document.createElement("li");
  li.className = "task" + (t.done ? " done" : "");
  li.dataset.id = t.id;
  li.innerHTML = `
    <input type="checkbox" ${t.done ? "checked" : ""} aria-label="Toggle complete" />
    <input type="text" class="task-title-input" value="${escapeAttr(t.title)}" maxlength="120" />
    <button type="button" class="task-del" aria-label="Remove task">×</button>
  `;

  const cb = li.querySelector('input[type="checkbox"]');
  cb.addEventListener("change", () => {
    t.done = cb.checked;
    t.completedAt = cb.checked ? nowIso() : null;
    li.classList.toggle("done", cb.checked);
    autoStatusFromTasks(p);
    refreshTasksMeta();
    persist();
    renderBoard();
    renderSummary();
  });

  const ti = li.querySelector(".task-title-input");
  const commit = () => {
    const v = ti.value.trim();
    if (!v) {
      // Empty title → remove task
      p.tasks = p.tasks.filter((x) => x.id !== t.id);
      persist(); renderTaskList(); refreshTasksMeta(); renderBoard();
      return;
    }
    if (v !== t.title) {
      t.title = v;
      persist(); renderBoard();
    }
  };
  ti.addEventListener("blur", commit);
  ti.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); ti.blur(); $taskAdd.focus(); }
    else if (e.key === "Escape") { ti.value = t.title; ti.blur(); }
  });

  li.querySelector(".task-del").addEventListener("click", () => {
    p.tasks = p.tasks.filter((x) => x.id !== t.id);
    persist(); renderTaskList(); refreshTasksMeta(); renderBoard(); renderSummary();
  });

  return li;
}

function autoStatusFromTasks(p) {
  const pct = projectProgress(p);
  if (pct >= 100 && p.tasks.length > 0 && p.status === "active") p.status = "done";
  else if (pct < 100 && p.status === "done") p.status = "active";
}

$taskAdd.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const title = $taskAdd.value.trim();
  if (!title) return;
  const p = currentTaskProject();
  if (!p) return;
  p.tasks.push({ id: cryptoId(), title, done: false, completedAt: null });
  $taskAdd.value = "";
  autoStatusFromTasks(p);
  persist();
  renderTaskList();
  refreshTasksMeta();
  renderBoard();
  renderSummary();
  // Keep focus on input so we can add another rapidly
  $taskAdd.focus();
});

$noteBtn.addEventListener("click", () => {
  const text = $noteInput.value.trim();
  if (!text) return;
  const p = currentTaskProject();
  if (!p) return;
  p.notes = p.notes || [];
  p.notes.push({ date: nowIso(), text });
  $noteInput.value = "";
  persist();
  renderNotesHistory();
  renderBoard();
});

function renderNotesHistory() {
  const p = currentTaskProject();
  if (!p) return;
  const notes = [...(p.notes || [])].reverse();
  if (!notes.length) { $notesHist.hidden = true; return; }
  $notesHist.hidden = false;
  $notesList.innerHTML = "";
  for (const n of notes.slice(0, 8)) {
    const li = document.createElement("li");
    li.innerHTML = `
      <p class="nt-text">${escapeHtml(n.text)}</p>
      <span class="nt-when">${escapeHtml(relativeTime(n.date))}</span>
    `;
    $notesList.appendChild(li);
  }
}

document.getElementById("tasks-to-edit").addEventListener("click", () => {
  const id = tasksProjectId;
  $tasksDlg.close();
  tasksProjectId = null;
  if (id) openEditDialog(id);
});

$tasksDlg.addEventListener("close", () => {
  tasksProjectId = null;
});

/* ----------------------------------------------------------------------------
   Spotlight
   -------------------------------------------------------------------------- */
const $spot = document.getElementById("spotlight");
let spotIndex = 0;
let spotTimer = null;
let spotRailTimer = null;
const SPOT_INTERVAL_MS = 16000;

function openSpotlight() {
  if (state.projects.length === 0) return;
  $spot.hidden = false;
  $spot.classList.add("opening");
  setTimeout(() => $spot.classList.remove("opening"), 320);
  spotIndex = 0;
  renderSpotlight();
  scheduleSpotTick();
}

function closeSpotlight() {
  $spot.hidden = true;
  $spot.classList.remove("opening", "h-ok", "h-warn", "h-bad", "h-critical", "h-done", "h-paused");
  clearInterval(spotTimer);     spotTimer = null;
  clearInterval(spotRailTimer); spotRailTimer = null;
}

function scheduleSpotTick() {
  clearInterval(spotTimer); clearInterval(spotRailTimer);
  let t0 = Date.now();
  spotRailTimer = setInterval(() => {
    const pct = ((Date.now() - t0) / SPOT_INTERVAL_MS) * 100;
    document.getElementById("spot-rail-fill").style.width = `${Math.min(pct, 100)}%`;
  }, 120);
  spotTimer = setInterval(() => {
    t0 = Date.now();
    const items = spotlightItems();
    if (items.length === 0) { closeSpotlight(); return; }
    spotIndex = (spotIndex + 1) % items.length;
    renderSpotlight();
  }, SPOT_INTERVAL_MS);
}

function spotlightItems() {
  const healthRank = { critical: 0, bad: 1, warn: 2, ok: 3, done: 4, paused: 5 };
  return state.projects
    .filter((p) => p.status !== "paused")
    .sort((a, b) => {
      const ah = healthRank[projectHealth(a)] ?? 9;
      const bh = healthRank[projectHealth(b)] ?? 9;
      if (ah !== bh) return ah - bh;
      const ad = daysUntil(a.due) ?? 9999;
      const bd = daysUntil(b.due) ?? 9999;
      return ad - bd;
    });
}

function renderSpotlight() {
  const items = spotlightItems();
  if (items.length === 0) { closeSpotlight(); return; }
  const p = items[spotIndex % items.length];

  $spot.classList.remove("h-ok", "h-warn", "h-bad", "h-critical", "h-done", "h-paused");
  $spot.classList.add(`h-${projectHealth(p)}`);

  $spot.querySelector(".spot-client").textContent = (p.client || "Internal").toUpperCase();
  $spot.querySelector(".spot-title").textContent = p.name;

  const next = nextTask(p);
  const subBits = [];
  if (p.owner) subBits.push(p.owner);
  if (next) subBits.push(`Next: ${next.title}`);
  else if (tasksTotal(p) === 0) subBits.push("No tasks yet");
  else subBits.push("All tasks complete");
  $spot.querySelector(".spot-sub").textContent = subBits.join(" · ");

  const pct = projectProgress(p);
  $spot.querySelector(".spot-num").innerHTML = `${pct}<span class="unit">%</span>`;
  $spot.querySelector(".spot-fill").style.width = `${pct}%`;

  const expected = expectedProgressPct(p);
  const pace = $spot.querySelector(".spot-pace");
  if (expected != null && p.status === "active") {
    pace.style.display = "";
    pace.style.left = `${expected}%`;
  } else {
    pace.style.display = "none";
  }

  const delta = weekProgressDelta(p);
  const dEl = $spot.querySelector(".spot-delta");
  dEl.className = "spot-delta mono";
  if (delta > 0)      { dEl.textContent = `+${delta}% this week`; dEl.classList.add("up"); }
  else if (delta < 0) { dEl.textContent = `${delta}% this week`;  dEl.classList.add("down"); }
  else                { dEl.textContent = "no change this week"; }

  // Upcoming tasks
  const list = $spot.querySelector(".spot-task-list");
  list.innerHTML = "";
  const up = upcomingTasks(p, 5);
  if (up.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = tasksTotal(p) === 0
      ? "No tasks logged for this project yet."
      : "Every task complete.";
    list.appendChild(li);
  } else {
    for (const t of up) {
      const li = document.createElement("li");
      li.textContent = t.title;
      list.appendChild(li);
    }
  }

  // Facts
  const d = daysUntil(p.due);
  const dueText = p.due
    ? (d < 0 ? `${Math.abs(d)} days overdue` : d === 0 ? "Today" : `in ${d} days`)
    : "—";
  $spot.querySelector(".spot-due").textContent = dueText;
  $spot.querySelector(".spot-health").textContent = healthLabel(projectHealth(p));
  $spot.querySelector(".spot-owner").textContent = p.owner || "—";
  $spot.querySelector(".spot-tasks-count").textContent =
    tasksTotal(p) ? `${tasksDone(p)} of ${tasksTotal(p)}` : "—";

  const note = lastNote(p);
  const noteP = $spot.querySelector(".spot-note p");
  const noteCite = $spot.querySelector(".spot-note cite");
  if (note) {
    noteP.textContent = `“${note.text}”`;
    noteCite.textContent = relativeTime(note.date);
  } else {
    noteP.textContent = "No updates logged yet.";
    noteCite.textContent = "";
  }

  $spot.querySelector(".spot-index").textContent =
    `${(spotIndex % items.length) + 1} / ${items.length}`;
}

/* ----------------------------------------------------------------------------
   Top-level events
   -------------------------------------------------------------------------- */
document.getElementById("add-btn").addEventListener("click", () => openEditDialog(null));
document.getElementById("spotlight-btn").addEventListener("click", openSpotlight);
document.getElementById("spotlight-close").addEventListener("click", closeSpotlight);
document.getElementById("theme-btn").addEventListener("click", toggleTheme);

document.getElementById("sort").addEventListener("change", (e) => {
  state.filters.sort = e.target.value;
  persist(); render();
});
document.getElementById("status-filter").addEventListener("change", (e) => {
  state.filters.status = e.target.value;
  persist(); render();
});

const $menuBtn = document.getElementById("menu-btn");
const $menu = document.getElementById("menu");
$menuBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  $menu.hidden = !$menu.hidden;
});
document.addEventListener("click", () => { $menu.hidden = true; });
$menu.addEventListener("click", (e) => e.stopPropagation());
$menu.querySelectorAll("button").forEach((btn) => {
  btn.addEventListener("click", () => {
    $menu.hidden = true;
    handleMenu(btn.dataset.action);
  });
});

function handleMenu(action) {
  if (action === "export") exportJson();
  if (action === "import") document.getElementById("import-file").click();
  if (action === "seed") {
    if (!confirm("Replace current data with demo projects?")) return;
    state = { projects: SEED_PROJECTS(), filters: state.filters };
    persist(); render();
  }
  if (action === "wipe") {
    if (!confirm("Delete every project? This can't be undone.")) return;
    state = { projects: [], filters: state.filters };
    persist(); render();
  }
}

document.getElementById("import-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.projects)) throw new Error("missing projects array");
    state = { projects: data.projects, filters: state.filters };
    migrate(state);
    persist(); render();
  } catch (err) {
    alert("Couldn't read that file: " + err.message);
  }
  e.target.value = "";
});

function exportJson() {
  const blob = new Blob([JSON.stringify({ projects: state.projects }, null, 2)],
                       { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `studio-progress-${isoDate(new Date())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// Keyboard
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  const inField = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  if (e.key === "Escape" && !$spot.hidden) { closeSpotlight(); return; }
  if (inField) return;
  const k = e.key.toLowerCase();
  if (k === "s") { if ($spot.hidden) openSpotlight(); else closeSpotlight(); }
  else if (k === "n" && !$editDlg.open && !$tasksDlg.open) { e.preventDefault(); openEditDialog(null); }
  else if ((e.metaKey || e.ctrlKey) && k === "e") { e.preventDefault(); exportJson(); }
});

/* ----------------------------------------------------------------------------
   Clock + weekly snapshot
   -------------------------------------------------------------------------- */
function startClock() {
  const el = document.getElementById("clock");
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleString(undefined, {
      weekday: "long", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
    if (currentWeekKey() !== snapshotKey) {
      captureWeeklySnapshot();
      snapshotKey = currentWeekKey();
      persist(); render();
    }
  };
  tick();
  setInterval(tick, 30 * 1000);
}

function captureWeeklySnapshot() {
  const key = currentWeekKey();
  for (const p of state.projects) {
    p.history = p.history || {};
    if (!(key in p.history)) p.history[key] = projectProgress(p);
  }
}

/* ----------------------------------------------------------------------------
   Persistence
   -------------------------------------------------------------------------- */
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
    const v2 = localStorage.getItem(LEGACY_KEY_2);
    if (v2) return JSON.parse(v2);
    const v1 = localStorage.getItem(LEGACY_KEY_1);
    if (v1) {
      const old = JSON.parse(v1);
      const projects = (old.projects || []).map((p) => ({
        id: p.id, name: p.name, client: "Imported", owner: p.owner ?? "",
        priority: "medium", status: "active",
        start: null, due: null,
        tasks: [{
          id: cryptoId(),
          title: "Imported progress",
          done: (p.progress ?? 0) >= 100,
          completedAt: (p.progress ?? 0) >= 100 ? nowIso() : null,
        }],
        notes: [], history: {},
      }));
      return { projects, filters: { client: "all", status: "active", sort: "due" } };
    }
  } catch {}
  return null;
}

/* ----------------------------------------------------------------------------
   Utilities
   -------------------------------------------------------------------------- */
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function cryptoId() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function isoDate(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"),
        dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
function nowIso() { return new Date().toISOString(); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function mondayOfWeek(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}
function currentWeekKey(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}
function relativeTime(iso) {
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return "";
  const diff = Date.now() - t;
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const dd = Math.round(h / 24);
  if (dd < 14) return `${dd}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function truncate(s, n) {
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

/* ----------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
initTheme();
render();
startClock();
