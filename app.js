/* =============================================================================
   Studio Progress — editorial dashboard for client projects
   Vanilla JS, no build step. Data persists in localStorage.
   ============================================================================= */

const STORAGE_KEY = "studio-progress:v2";
const LEGACY_KEY  = "minml-todo:v1";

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
      notes: [{ date: nowIso(), text: "IA approved. Hero and nav comps ready Wednesday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Annual report",
      client: "Helix Bio", owner: "Priya", priority: "high",
      status: "active", start: back(42), due: inDays(-2),
      phases: mkPhases([100, 100, 90, 60, 30]),
      notes: [{ date: nowIso(), text: "Print proofs delayed at vendor — pushing review to Thursday." }],
      history: {},
    },
    {
      id: cryptoId(), name: "Mobile app onboarding",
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
      id: cryptoId(), name: "Packaging — summer line",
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
   Computed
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

function healthLabel(h) {
  return {
    ok: "On track", warn: "At risk", bad: "Off track", critical: "Overdue",
    done: "Done", paused: "Paused",
  }[h] ?? h;
}

/* ----------------------------------------------------------------------------
   Render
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

  // Group by client only when viewing all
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
  const avg = Math.round(projects.reduce((s, p) => s + projectProgress(p), 0) / projects.length);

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
  const phase = activePhase(p);
  const note = lastNote(p);
  const delta = weekProgressDelta(p);
  const d = daysUntil(p.due);

  // Sub line: owner · [phase chip] then note snippet on its own row
  const parts = [];
  if (p.owner) parts.push(`<span class="owner">${escapeHtml(p.owner)}</span>`);
  if (phase && p.status === "active") {
    parts.push(`<span class="chip">${escapeHtml(phase.name)}</span>`);
  } else if (p.status === "paused") {
    parts.push(`<span class="chip">Paused</span>`);
  } else if (p.status === "done") {
    parts.push(`<span class="chip">Completed</span>`);
  }
  const noteSnip = note
    ? `<span class="note-snip">“${escapeHtml(truncate(note.text, 80))}” · ${escapeHtml(relativeTime(note.date))}</span>`
    : "";

  const subHtml = parts.join('<span class="sep">·</span>') + noteSnip;

  // Phase strip
  const phasesHtml = (p.phases || []).map((ph) => {
    const prog = clamp(ph.progress || 0, 0, 100);
    return `<span class="phase-seg" style="flex:${ph.weight || 1}">
              <i style="width:${prog}%"></i>
            </span>`;
  }).join("");

  // Due
  let dueClass = "", dueNum = "—", dueLabel = "no due";
  if (d != null) {
    if (d < 0) { dueClass = "overdue"; dueNum = `−${Math.abs(d)}d`; dueLabel = "overdue"; }
    else if (d === 0) { dueClass = "soon"; dueNum = "today"; dueLabel = "due"; }
    else { dueNum = `${d}d`; dueLabel = "to go"; if (d <= 7) dueClass = "soon"; }
  }

  // Delta
  let deltaHtml = "";
  if (delta > 0) deltaHtml = `<span class="delta up mono">+${delta} this week</span>`;
  else if (delta < 0) deltaHtml = `<span class="delta down mono">${delta} this week</span>`;
  else deltaHtml = `<span class="delta mono">no change this week</span>`;

  row.innerHTML = `
    <span class="dot" aria-hidden="true"></span>
    <div class="head">
      <h3 class="title">${escapeHtml(p.name)}</h3>
      <p class="sub">${subHtml}</p>
    </div>
    <div class="progress">
      <div class="track">
        <div class="fill" style="width:${pct}%"></div>
        ${expected != null && p.status === "active"
          ? `<span class="pace" style="left:${expected}%" title="Expected by today"></span>`
          : ""}
      </div>
      <div class="phases" aria-label="Phases">${phasesHtml}</div>
      ${deltaHtml}
    </div>
    <div class="pct">${pct}<span class="unit">%</span></div>
    <div class="due ${dueClass}">${dueNum}<span class="label">${dueLabel}</span></div>
  `;

  row.addEventListener("click", () => openLogDialog(p.id));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); openLogDialog(p.id); }
    if (e.key.toLowerCase() === "e") { e.preventDefault(); openEditDialog(p.id); }
    if (e.key.toLowerCase() === "l") { e.preventDefault(); openLogDialog(p.id); }
  });
  return row;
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
  $editForm.name.value     = p?.name ?? "";
  $editForm.client.value   = p?.client ?? "";
  $editForm.owner.value    = p?.owner ?? "";
  $editForm.priority.value = p?.priority ?? "medium";
  $editForm.start.value    = p?.start ?? "";
  $editForm.due.value      = p?.due ?? "";
  $editForm.status.value   = p?.status ?? "active";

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
  for (const ph of phases) list.appendChild(buildPhaseRow(ph));
}

function buildPhaseRow(ph) {
  const row = document.createElement("li");
  row.className = "phase-row";
  row.dataset.id = ph.id;
  row.innerHTML = `
    <input type="text" class="ph-name" value="${escapeAttr(ph.name)}" placeholder="Phase name" />
    <input type="number" class="ph-weight" value="${ph.weight}" min="1" max="100" title="Weight" />
    <input type="number" class="ph-progress" value="${ph.progress}" min="0" max="100" step="5" title="Progress %" />
    <button type="button" class="rm" aria-label="Remove phase">×</button>
  `;
  row.querySelector(".rm").addEventListener("click", () => row.remove());
  return row;
}

document.getElementById("add-phase").addEventListener("click", () => {
  const row = buildPhaseRow({ id: cryptoId(), name: "", weight: 20, progress: 0 });
  document.getElementById("phase-list").appendChild(row);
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
  document.getElementById("log-title").textContent = `Log progress — ${p.name}`;
  const wrap = document.getElementById("log-phases");
  wrap.innerHTML = "";
  for (const ph of p.phases) {
    const row = document.createElement("div");
    row.className = "log-phase";
    row.dataset.id = ph.id;
    row.innerHTML = `
      <span class="lp-name">${escapeHtml(ph.name)}</span>
      <span class="lp-val"><span class="lp-cur">${ph.progress}</span>%</span>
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
  setTimeout(() => wrap.querySelector("input[type=range]")?.focus(), 0);
}

document.getElementById("log-to-edit").addEventListener("click", () => {
  const id = loggingId;
  $logDlg.close();
  loggingId = null;
  if (id) openEditDialog(id);
});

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

  if (projectProgress(p) >= 100 && p.status === "active") p.status = "done";
  else if (p.status === "done" && projectProgress(p) < 100) p.status = "active";

  loggingId = null;
  persist(); render();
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

  const phase = activePhase(p);
  const subBits = [];
  if (p.owner) subBits.push(p.owner);
  if (phase) subBits.push(`${phase.name} phase`);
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
  if (delta > 0)      { dEl.textContent = `+${delta} this week`; dEl.classList.add("up"); }
  else if (delta < 0) { dEl.textContent = `${delta} this week`;  dEl.classList.add("down"); }
  else                { dEl.textContent = "no change this week"; }

  const phasesWrap = $spot.querySelector(".spot-phases");
  phasesWrap.innerHTML = "";
  for (const ph of p.phases) {
    const prog = clamp(ph.progress || 0, 0, 100);
    const el = document.createElement("div");
    el.className = "spot-phase" + (prog >= 100 ? " done" : "");
    el.innerHTML = `
      <p class="nm">${escapeHtml(ph.name)}</p>
      <p class="vl">${prog}%</p>
      <div class="bar"><i style="width:${prog}%"></i></div>
    `;
    phasesWrap.appendChild(el);
  }

  const d = daysUntil(p.due);
  const dueText = p.due
    ? (d < 0 ? `${Math.abs(d)} days overdue` : d === 0 ? "Today" : `in ${d} days`)
    : "—";
  $spot.querySelector(".spot-due").textContent = dueText;
  $spot.querySelector(".spot-health").textContent = healthLabel(projectHealth(p));
  $spot.querySelector(".spot-owner").textContent = p.owner || "—";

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
  const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
  if (e.key === "Escape" && !$spot.hidden) { closeSpotlight(); return; }
  if (inField) return;
  const k = e.key.toLowerCase();
  if (k === "s") { if ($spot.hidden) openSpotlight(); else closeSpotlight(); }
  if (k === "n" && !$editDlg.open) { e.preventDefault(); openEditDialog(null); }
  if ((e.metaKey || e.ctrlKey) && k === "e") { e.preventDefault(); exportJson(); }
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
render();
startClock();
