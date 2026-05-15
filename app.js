/* =============================================================================
   Studio Progress — client project dashboard
   Single-file vanilla JS. Data persists in localStorage.
   ============================================================================= */

const STORAGE_KEY = "studio-progress:v2";
const LEGACY_KEY = "minml-todo:v1";

const DEFAULT_PHASES = [
  { name: "Discovery",  weight: 10 },
  { name: "Design",     weight: 25 },
  { name: "Build",      weight: 40 },
  { name: "Review",     weight: 15 },
  { name: "Launch",     weight: 10 },
];

const SEED_PROJECTS = () => {
  const today = new Date();
  const inDays = (n) => isoDate(addDays(today, n));
  const back = (n) => isoDate(addDays(today, -n));
  const mkPhases = (vals) => DEFAULT_PHASES.map((p, i) => ({
    id: cryptoId(), name: p.name, weight: p.weight, progress: vals[i] ?? 0,
  }));
  return [
    {
      id: cryptoId(), name: "Brand refresh & guidelines",
      client: "Northwind Coffee", owner: "Maya", priority: "high",
      status: "active", start: back(28), due: inDays(10),
      phases: mkPhases([100, 100, 70, 0, 0]),
      notes: [{ date: nowIso(), text: "Logos signed off; type system in review with client." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Marketing site rebuild",
      client: "Northwind Coffee", owner: "Sam", priority: "medium",
      status: "active", start: back(14), due: inDays(35),
      phases: mkPhases([100, 60, 10, 0, 0]),
      notes: [{ date: nowIso(), text: "IA approved. Hero & nav comps ready Wednesday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Annual report (print + digital)",
      client: "Helix Bio", owner: "Priya", priority: "high",
      status: "active", start: back(42), due: inDays(-2),
      phases: mkPhases([100, 100, 90, 60, 30]),
      notes: [{ date: nowIso(), text: "Print proofs delayed at vendor — pushing review to Thursday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Mobile app onboarding flow",
      client: "Helix Bio", owner: "Jordan", priority: "medium",
      status: "active", start: back(7), due: inDays(21),
      phases: mkPhases([100, 50, 0, 0, 0]),
      notes: [{ date: nowIso(), text: "User interviews wrapped. Synthesis Friday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Q3 campaign creative",
      client: "Lumen Outdoor", owner: "Rae", priority: "low",
      status: "active", start: back(3), due: inDays(45),
      phases: mkPhases([60, 10, 0, 0, 0]),
      notes: [],
      history: {},
    },
    {
      id: cryptoId(), name: "Packaging — limited summer line",
      client: "Lumen Outdoor", owner: "Maya", priority: "medium",
      status: "paused", start: back(20), due: inDays(60),
      phases: mkPhases([100, 40, 0, 0, 0]),
      notes: [{ date: nowIso(), text: "On hold pending client legal review of supplier change." }],
      history: {},
    },
  ];
};

/* ----------------------------------------------------------------------------
   State
   -------------------------------------------------------------------------- */
let state = load() ?? {
  projects: SEED_PROJECTS(),
  filters: { client: "all", status: "active", sort: "due" },
};

let snapshotKey = currentWeekKey();
captureWeeklySnapshot();
persist();

/* ----------------------------------------------------------------------------
   Computed helpers
   -------------------------------------------------------------------------- */
function projectProgress(p) {
  if (!p.phases?.length) return 0;
  const totalW = p.phases.reduce((s, ph) => s + (ph.weight || 0), 0) || 1;
  const weighted = p.phases.reduce((s, ph) => s + (ph.weight || 0) * clamp(ph.progress || 0, 0, 100), 0);
  return Math.round(weighted / totalW);
}

function projectHealth(p) {
  if (p.status === "done") return "done";
  if (p.status === "paused") return "paused";
  const pct = projectProgress(p);
  if (pct >= 100) return "done";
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

function activePhase(p) {
  if (!p.phases?.length) return null;
  const inProgress = p.phases.find((ph) => (ph.progress || 0) > 0 && (ph.progress || 0) < 100);
  if (inProgress) return inProgress;
  const firstUndone = p.phases.find((ph) => (ph.progress || 0) < 100);
  return firstUndone ?? p.phases[p.phases.length - 1];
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

/* ----------------------------------------------------------------------------
   Rendering
   -------------------------------------------------------------------------- */
const $board   = document.getElementById("board");
const $stats   = document.getElementById("stats");
const $tabs    = document.getElementById("client-tabs");
const $week    = document.getElementById("week-label");

function render() {
  renderWeekLabel();
  renderStats();
  renderTabs();
  renderBoard();
  renderClientList();
}

function renderWeekLabel() {
  const monday = mondayOfWeek(new Date());
  const sunday = addDays(monday, 6);
  const fmt = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  $week.textContent = `Week of ${fmt(monday)} – ${fmt(sunday)}`;
}

function renderStats() {
  const active = state.projects.filter((p) => p.status === "active");
  const counts = {
    active: active.length,
    ok:      active.filter((p) => projectHealth(p) === "ok").length,
    warn:    active.filter((p) => projectHealth(p) === "warn").length,
    bad:     active.filter((p) => ["bad", "critical"].includes(projectHealth(p))).length,
    dueSoon: active.filter((p) => {
      const d = daysUntil(p.due);
      return d != null && d >= 0 && d <= 7;
    }).length,
    done: state.projects.filter((p) => p.status === "done").length,
  };
  const avg = active.length
    ? Math.round(active.reduce((s, p) => s + projectProgress(p), 0) / active.length)
    : 0;

  $stats.innerHTML = `
    <div class="stat"><p class="label">Active</p><p class="value">${counts.active}</p></div>
    <div class="stat ok"><p class="label">On track</p><p class="value">${counts.ok}</p></div>
    <div class="stat warn"><p class="label">At risk</p><p class="value">${counts.warn}</p></div>
    <div class="stat bad"><p class="label">Off track</p><p class="value">${counts.bad}</p></div>
    <div class="stat"><p class="label">Due ≤ 7d</p><p class="value">${counts.dueSoon}</p></div>
    <div class="stat"><p class="label">Avg progress</p><p class="value">${avg}<span class="sub">%</span></p></div>
  `;
}

function renderTabs() {
  const clients = [...new Set(state.projects.map((p) => p.client).filter(Boolean))].sort();
  const counts = (c) => state.projects.filter((p) => p.client === c && matchesStatus(p)).length;
  const allCount = state.projects.filter(matchesStatus).length;

  const tabs = [
    { id: "all", label: "All", count: allCount },
    ...clients.map((c) => ({ id: c, label: c, count: counts(c) })),
  ];
  $tabs.innerHTML = tabs.map((t) => `
    <button class="tab ${state.filters.client === t.id ? "active" : ""}" data-client="${escapeAttr(t.id)}">
      ${escapeHtml(t.label)} <span class="count">${t.count}</span>
    </button>
  `).join("");

  $tabs.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.client = btn.dataset.client;
      persist(); render();
    });
  });
}

function renderClientList() {
  const list = document.getElementById("client-list");
  if (!list) return;
  const clients = [...new Set(state.projects.map((p) => p.client).filter(Boolean))].sort();
  list.innerHTML = clients.map((c) => `<option value="${escapeAttr(c)}">`).join("");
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
  const arr2 = [...arr];
  const healthRank = { critical: 0, bad: 1, warn: 2, ok: 3, paused: 4, done: 5 };
  const get = {
    due:     (p) => p.due ? new Date(p.due).getTime() : Infinity,
    health:  (p) => healthRank[projectHealth(p)] ?? 9,
    progress:(p) => -projectProgress(p),
    updated: (p) => -(lastNote(p)?.date ? new Date(lastNote(p).date).getTime() : 0),
    name:    (p) => p.name.toLowerCase(),
  }[f] ?? ((p) => p.name.toLowerCase());
  return arr2.sort((a, b) => {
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
        <h3>Nothing here yet</h3>
        <p>Add a project, or change the filters above.</p>
      </div>`;
    return;
  }

  // When viewing all clients, group by client; otherwise flat list.
  if (state.filters.client === "all") {
    const grouped = new Map();
    for (const p of visible) {
      const k = p.client || "Internal";
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(p);
    }
    for (const [client, projects] of grouped) {
      const group = document.createElement("section");
      group.className = "client-group";
      const avg = Math.round(projects.reduce((s, p) => s + projectProgress(p), 0) / projects.length);
      group.innerHTML = `
        <div class="client-group-head">
          <h3>${escapeHtml(client)}</h3>
          <span class="meta">${projects.length} project${projects.length === 1 ? "" : "s"} · ${avg}% avg</span>
        </div>
        <div class="client-group-cards"></div>`;
      const cards = group.querySelector(".client-group-cards");
      for (const p of projects) cards.appendChild(renderCard(p));
      $board.appendChild(group);
    }
  } else {
    for (const p of visible) $board.appendChild(renderCard(p));
  }
}

function renderCard(p) {
  const tpl = document.getElementById("card-tpl");
  const node = tpl.content.cloneNode(true);
  const article = node.querySelector(".card");
  article.dataset.id = p.id;

  const health = projectHealth(p);
  article.classList.add(`health-${health}`);

  // Tags
  const clientPill = node.querySelector(".client-pill");
  clientPill.textContent = p.client || "Internal";

  const priPill = node.querySelector(".priority-pill");
  if (p.priority && p.priority !== "medium") {
    priPill.hidden = false;
    priPill.textContent = p.priority;
    priPill.classList.add(p.priority);
  } else if (p.priority === "medium") {
    priPill.hidden = false;
    priPill.textContent = "med";
    priPill.classList.add("medium");
  }

  // Due
  const dueNum = node.querySelector(".due-num");
  const dueLabel = node.querySelector(".due-label");
  const d = daysUntil(p.due);
  if (d == null) {
    dueNum.textContent = "—";
    dueLabel.textContent = "no due date";
  } else if (d < 0) {
    dueNum.textContent = `${Math.abs(d)}d`;
    dueNum.classList.add("overdue");
    dueLabel.textContent = "overdue";
  } else if (d === 0) {
    dueNum.textContent = "today";
    dueNum.classList.add("soon");
    dueLabel.textContent = "due";
  } else {
    dueNum.textContent = `${d}d`;
    if (d <= 7) dueNum.classList.add("soon");
    dueLabel.textContent = "to go";
  }

  // Title & sub
  node.querySelector(".card-title").textContent = p.name;
  const phase = activePhase(p);
  const subBits = [];
  if (p.owner) subBits.push(p.owner);
  if (phase && p.status === "active") subBits.push(`${phase.name}`);
  if (p.status === "paused") subBits.push("Paused");
  if (p.status === "done") subBits.push("Completed");
  node.querySelector(".card-sub").textContent = subBits.join(" · ");

  // Main progress
  const pct = projectProgress(p);
  node.querySelector(".fill").style.width = `${pct}%`;
  node.querySelector(".pct").textContent = `${pct}%`;

  const expected = expectedProgressPct(p);
  const pace = node.querySelector(".pace-marker");
  if (expected != null && p.status === "active") {
    pace.style.left = `${expected}%`;
  } else {
    pace.style.display = "none";
  }

  const delta = weekProgressDelta(p);
  const dEl = node.querySelector(".delta");
  if (delta > 0) { dEl.textContent = `▲ +${delta} this week`; dEl.classList.add("up"); }
  else if (delta < 0) { dEl.textContent = `▼ ${delta} this week`; dEl.classList.add("down"); }
  else { dEl.textContent = "— no change this week"; dEl.classList.add("flat"); }

  // Phase segments
  const phasesEl = node.querySelector(".phases");
  phasesEl.innerHTML = "";
  for (const ph of (p.phases || [])) {
    const seg = document.createElement("div");
    seg.className = "phase-seg";
    const prog = clamp(ph.progress || 0, 0, 100);
    if (prog >= 100) seg.classList.add("done");
    else if (prog > 0) seg.classList.add("active");
    else seg.classList.add("future");
    seg.style.flex = String(ph.weight || 1);
    seg.innerHTML = `<div class="seg-fill" style="width:${prog}%"></div>
                     <div class="seg-tip">${escapeHtml(ph.name)} · ${prog}%</div>`;
    phasesEl.appendChild(seg);
  }

  // Latest note
  const note = lastNote(p);
  node.querySelector(".note-text").textContent = note?.text ?? "";
  node.querySelector(".note-when").textContent = note ? relativeTime(note.date) : "";

  // Actions
  node.querySelector(".quick-log").addEventListener("click", (e) => {
    e.stopPropagation();
    openLogDialog(p.id);
  });
  node.querySelector(".open-detail").addEventListener("click", (e) => {
    e.stopPropagation();
    openEditDialog(p.id);
  });

  article.addEventListener("click", () => openLogDialog(p.id));
  article.addEventListener("keydown", (e) => {
    if (e.key === "Enter") openEditDialog(p.id);
    if (e.key.toLowerCase() === "l") openLogDialog(p.id);
  });

  return article;
}

/* ----------------------------------------------------------------------------
   Edit dialog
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
  $editForm.name.value = p?.name ?? "";
  $editForm.client.value = p?.client ?? "";
  $editForm.owner.value = p?.owner ?? "";
  $editForm.priority.value = p?.priority ?? "medium";
  $editForm.start.value = p?.start ?? "";
  $editForm.due.value = p?.due ?? "";
  $editForm.status.value = p?.status ?? "active";

  // Phases
  const phases = p?.phases ?? DEFAULT_PHASES.map((ph) => ({
    id: cryptoId(), name: ph.name, weight: ph.weight, progress: 0,
  }));
  renderPhaseEditor(phases);

  $editDlg.showModal();
  setTimeout(() => $editForm.name.focus(), 0);
}

function renderPhaseEditor(phases) {
  const list = document.getElementById("phase-list");
  list.innerHTML = "";
  for (const ph of phases) {
    const row = document.createElement("li");
    row.className = "phase-row";
    row.dataset.id = ph.id;
    row.innerHTML = `
      <input type="text" class="ph-name" value="${escapeAttr(ph.name)}" placeholder="Phase name" />
      <input type="number" class="ph-weight" value="${ph.weight}" min="1" max="100" title="Weight" />
      <input type="number" class="ph-progress" value="${ph.progress}" min="0" max="100" step="5" title="Progress %" />
      <button type="button" class="rm" aria-label="Remove phase">✕</button>
    `;
    row.querySelector(".rm").addEventListener("click", () => {
      row.remove();
    });
    list.appendChild(row);
  }
}

document.getElementById("add-phase").addEventListener("click", () => {
  const list = document.getElementById("phase-list");
  const row = document.createElement("li");
  row.className = "phase-row";
  row.dataset.id = cryptoId();
  row.innerHTML = `
    <input type="text" class="ph-name" placeholder="Phase name" />
    <input type="number" class="ph-weight" value="20" min="1" max="100" title="Weight" />
    <input type="number" class="ph-progress" value="0" min="0" max="100" step="5" title="Progress %" />
    <button type="button" class="rm" aria-label="Remove phase">✕</button>
  `;
  row.querySelector(".rm").addEventListener("click", () => row.remove());
  list.appendChild(row);
  row.querySelector(".ph-name").focus();
});

$editForm.addEventListener("submit", (e) => {
  const action = e.submitter?.value;
  if (action !== "save") { editingId = null; return; }

  const name = $editForm.name.value.trim();
  if (!name) { e.preventDefault(); return; }

  const phaseRows = [...document.querySelectorAll("#phase-list .phase-row")];
  const phases = phaseRows.map((row) => ({
    id: row.dataset.id,
    name: row.querySelector(".ph-name").value.trim() || "Phase",
    weight: clamp(parseInt(row.querySelector(".ph-weight").value, 10) || 1, 1, 100),
    progress: clamp(parseInt(row.querySelector(".ph-progress").value, 10) || 0, 0, 100),
  }));

  const data = {
    name,
    client: $editForm.client.value.trim(),
    owner: $editForm.owner.value.trim(),
    priority: $editForm.priority.value,
    start: $editForm.start.value || null,
    due: $editForm.due.value || null,
    status: $editForm.status.value,
    phases,
  };

  if (editingId) {
    const p = state.projects.find((x) => x.id === editingId);
    Object.assign(p, data);
  } else {
    state.projects.push({ ...data, id: cryptoId(), notes: [], history: {} });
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
   Quick log dialog
   -------------------------------------------------------------------------- */
const $logDlg = document.getElementById("log-dialog");
const $logForm = document.getElementById("log-form");
let loggingId = null;

function openLogDialog(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  loggingId = id;
  document.getElementById("log-title").textContent = `Log progress · ${p.name}`;
  const wrap = document.getElementById("log-phases");
  wrap.innerHTML = "";
  for (const ph of p.phases) {
    const row = document.createElement("div");
    row.className = "log-phase";
    row.dataset.id = ph.id;
    row.innerHTML = `
      <span class="lp-name">${escapeHtml(ph.name)}</span>
      <span class="lp-val mono"><span class="lp-cur">${ph.progress}</span>%</span>
      <input type="range" min="0" max="100" step="5" value="${ph.progress}" />
    `;
    const cur = row.querySelector(".lp-cur");
    row.querySelector("input").addEventListener("input", (e) => {
      cur.textContent = e.target.value;
    });
    wrap.appendChild(row);
  }
  $logForm.note.value = "";
  $logDlg.showModal();
}

$logForm.addEventListener("submit", (e) => {
  const action = e.submitter?.value;
  if (action !== "save") { loggingId = null; return; }
  if (!loggingId) return;
  const p = state.projects.find((x) => x.id === loggingId);
  if (!p) return;

  const rows = [...document.querySelectorAll("#log-phases .log-phase")];
  for (const row of rows) {
    const ph = p.phases.find((x) => x.id === row.dataset.id);
    if (!ph) continue;
    ph.progress = clamp(parseInt(row.querySelector("input").value, 10) || 0, 0, 100);
  }

  const noteText = $logForm.note.value.trim();
  if (noteText) {
    p.notes = p.notes || [];
    p.notes.push({ date: nowIso(), text: noteText });
  }

  // Auto-mark done if everything's at 100
  if (projectProgress(p) >= 100 && p.status === "active") {
    p.status = "done";
  } else if (p.status === "done" && projectProgress(p) < 100) {
    p.status = "active";
  }

  loggingId = null;
  persist(); render();
});

/* ----------------------------------------------------------------------------
   Spotlight mode
   -------------------------------------------------------------------------- */
const $spot = document.getElementById("spotlight");
let spotIndex = 0;
let spotTimer = null;
let spotRailTimer = null;
const SPOT_INTERVAL_MS = 15000;

function openSpotlight() {
  if (state.projects.length === 0) return;
  $spot.hidden = false;
  spotIndex = 0;
  renderSpotlight();
  scheduleSpotTick();
}

function closeSpotlight() {
  $spot.hidden = true;
  clearInterval(spotTimer); spotTimer = null;
  clearInterval(spotRailTimer); spotRailTimer = null;
}

function scheduleSpotTick() {
  clearInterval(spotTimer); clearInterval(spotRailTimer);
  let t0 = Date.now();
  spotRailTimer = setInterval(() => {
    const pct = ((Date.now() - t0) / SPOT_INTERVAL_MS) * 100;
    document.getElementById("spot-rail-fill").style.width = `${Math.min(pct, 100)}%`;
  }, 100);
  spotTimer = setInterval(() => {
    t0 = Date.now();
    const items = spotlightItems();
    if (items.length === 0) { closeSpotlight(); return; }
    spotIndex = (spotIndex + 1) % items.length;
    renderSpotlight();
  }, SPOT_INTERVAL_MS);
}

function spotlightItems() {
  // Prioritise active projects, sort by health then due date.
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
  $spot.querySelector(".spot-client").textContent = (p.client || "Internal").toUpperCase();
  $spot.querySelector(".spot-title").textContent = p.name;
  const phase = activePhase(p);
  const subBits = [];
  if (p.owner) subBits.push(p.owner);
  if (phase) subBits.push(phase.name);
  $spot.querySelector(".spot-sub").textContent = subBits.join(" · ");

  const pct = projectProgress(p);
  $spot.querySelector(".fill").style.width = `${pct}%`;
  $spot.querySelector(".spot-pct").textContent = `${pct}%`;

  const expected = expectedProgressPct(p);
  const pace = $spot.querySelector(".pace-marker");
  if (expected != null) {
    pace.style.display = "";
    pace.style.left = `${expected}%`;
  } else {
    pace.style.display = "none";
  }

  const delta = weekProgressDelta(p);
  const dEl = $spot.querySelector(".spot-delta");
  dEl.className = "spot-delta mono";
  if (delta > 0) { dEl.textContent = `▲ +${delta} this week`; dEl.classList.add("up"); }
  else if (delta < 0) { dEl.textContent = `▼ ${delta} this week`; dEl.classList.add("down"); }
  else { dEl.textContent = "no change this week"; }

  const phasesWrap = $spot.querySelector(".spot-phases");
  phasesWrap.innerHTML = "";
  for (const ph of p.phases) {
    const el = document.createElement("div");
    el.className = "spot-phase" + ((ph.progress ?? 0) >= 100 ? " done" : "");
    el.innerHTML = `
      <p class="nm">${escapeHtml(ph.name)}</p>
      <p class="vl">${clamp(ph.progress || 0, 0, 100)}%</p>
      <div class="bar"><i style="width:${clamp(ph.progress || 0, 0, 100)}%"></i></div>
    `;
    phasesWrap.appendChild(el);
  }

  const d = daysUntil(p.due);
  const dueText = p.due
    ? (d < 0 ? `${Math.abs(d)} days overdue` : d === 0 ? "today" : `in ${d} days`)
    : "no due date";
  $spot.querySelector(".spot-due").textContent = dueText;
  $spot.querySelector(".spot-health").textContent = healthLabel(projectHealth(p));
  $spot.querySelector(".spot-owner").textContent = p.owner || "—";
  const note = lastNote(p);
  $spot.querySelector(".spot-note").textContent = note?.text ?? "No updates yet.";

  $spot.classList.add(`health-${projectHealth(p)}`);
}

function healthLabel(h) {
  return { ok: "On track", warn: "At risk", bad: "Off track", critical: "Overdue",
           done: "Done", paused: "Paused" }[h] ?? h;
}

/* ----------------------------------------------------------------------------
   Top-level events
   -------------------------------------------------------------------------- */
document.getElementById("add-btn").addEventListener("click", () => openEditDialog(null));
document.getElementById("spotlight-btn").addEventListener("click", openSpotlight);
document.getElementById("spotlight-close").addEventListener("click", closeSpotlight);

document.getElementById("sort").addEventListener("change", (e) => {
  state.filters.sort = e.target.value;
  persist(); render();
});
document.getElementById("status-filter").addEventListener("change", (e) => {
  state.filters.status = e.target.value;
  persist(); render();
});

// Sync select values on render
const syncFilterUI = () => {
  document.getElementById("sort").value = state.filters.sort;
  document.getElementById("status-filter").value = state.filters.status;
};

// Menu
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
    if (!data.projects) throw new Error("missing projects");
    state = { projects: data.projects, filters: state.filters };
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

// Keyboard shortcuts
document.addEventListener("keydown", (e) => {
  const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
  if (e.key === "Escape" && !$spot.hidden) closeSpotlight();
  if (inField) return;
  if (e.key === "s" || e.key === "S") { if ($spot.hidden) openSpotlight(); else closeSpotlight(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") { e.preventDefault(); openEditDialog(null); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") { e.preventDefault(); exportJson(); }
});

/* ----------------------------------------------------------------------------
   Clock + weekly snapshot loop
   -------------------------------------------------------------------------- */
function startClock() {
  const el = document.getElementById("clock");
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleString(undefined, {
      weekday: "long", hour: "2-digit", minute: "2-digit",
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
    // Migrate from v1 if present
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const old = JSON.parse(legacy);
      const projects = (old.projects || []).map((p) => ({
        id: p.id, name: p.name, client: "Imported", owner: p.owner ?? "",
        priority: "medium", status: "active",
        start: null, due: null,
        phases: [{ id: cryptoId(), name: "Progress", weight: 100, progress: p.progress ?? 0 }],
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
  const d = Math.round(h / 24);
  if (d < 14) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

/* ----------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
syncFilterUI();
render();
startClock();
