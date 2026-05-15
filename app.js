const STORAGE_KEY = "minml-todo:v1";

const state = load() ?? {
  weekKey: currentWeekKey(),
  projects: [
    { id: cryptoId(), name: "Example: Website redesign", owner: "Design team", goal: 100, progress: 35 },
    { id: cryptoId(), name: "Example: Q3 client report", owner: "Ops", goal: 100, progress: 70 },
  ],
};

maybeResetForNewWeek();
render();
startClock();

document.getElementById("add-btn").addEventListener("click", () => openDialog());
document.getElementById("reset-btn").addEventListener("click", () => {
  if (!confirm("Reset every project's progress to 0% for this week?")) return;
  state.projects.forEach((p) => (p.progress = 0));
  persist();
  render();
});

document.getElementById("project-form").addEventListener("submit", onDialogSubmit);

function render() {
  document.getElementById("week-label").textContent = formatWeekLabel(state.weekKey);

  const root = document.getElementById("projects");
  root.innerHTML = "";

  if (state.projects.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.innerHTML = "<p>No projects yet.</p><p class='small'>Press <strong>+ Project</strong> to add one.</p>";
    root.appendChild(empty);
    return;
  }

  const tpl = document.getElementById("project-tpl");
  for (const p of state.projects) {
    const node = tpl.content.cloneNode(true);
    const article = node.querySelector(".project");
    article.dataset.id = p.id;
    node.querySelector(".name").textContent = p.name;
    const ownerEl = node.querySelector(".owner");
    if (p.owner) ownerEl.textContent = p.owner;
    else ownerEl.remove();

    const pct = clamp(p.progress, 0, 100);
    node.querySelector(".pct").textContent = `${pct}%`;
    const fill = node.querySelector(".fill");
    fill.style.width = `${pct}%`;
    const track = node.querySelector(".track");
    track.setAttribute("aria-valuenow", String(pct));

    if (p.goal && p.goal < 100) {
      const marker = node.querySelector(".goal-marker");
      marker.hidden = false;
      marker.style.left = `${p.goal}%`;
    }

    if (pct >= 100 || pct >= (p.goal ?? 100)) article.classList.add("done");
    else if (expectedPctSoFar() - pct > 15) article.classList.add("behind");

    node.querySelector(".minus").addEventListener("click", () => bump(p.id, -5));
    node.querySelector(".plus").addEventListener("click", () => bump(p.id, +5));
    node.querySelector(".plus10").addEventListener("click", () => bump(p.id, +10));
    node.querySelector(".done").addEventListener("click", () => setProgress(p.id, p.goal ?? 100));
    node.querySelector(".edit").addEventListener("click", () => openDialog(p));
    node.querySelector(".remove").addEventListener("click", () => removeProject(p.id));

    root.appendChild(node);
  }
}

function bump(id, delta) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  p.progress = clamp((p.progress || 0) + delta, 0, 100);
  persist();
  render();
}

function setProgress(id, value) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  p.progress = clamp(value, 0, 100);
  persist();
  render();
}

function removeProject(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`Remove "${p.name}"?`)) return;
  state.projects = state.projects.filter((x) => x.id !== id);
  persist();
  render();
}

let editingId = null;
function openDialog(project) {
  const dlg = document.getElementById("project-dialog");
  const form = document.getElementById("project-form");
  const title = document.getElementById("dialog-title");
  editingId = project?.id ?? null;
  title.textContent = project ? "Edit project" : "New project";
  form.name.value = project?.name ?? "";
  form.owner.value = project?.owner ?? "";
  form.goal.value = project?.goal ?? 100;
  dlg.showModal();
  setTimeout(() => form.name.focus(), 0);
}

function onDialogSubmit(e) {
  const form = e.target;
  const action = e.submitter?.value;
  if (action !== "save") return;
  const name = form.name.value.trim();
  if (!name) return;
  const owner = form.owner.value.trim();
  const goal = clamp(parseInt(form.goal.value, 10) || 100, 10, 100);
  if (editingId) {
    const p = state.projects.find((x) => x.id === editingId);
    if (p) Object.assign(p, { name, owner, goal });
  } else {
    state.projects.push({ id: cryptoId(), name, owner, goal, progress: 0 });
  }
  persist();
  render();
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function maybeResetForNewWeek() {
  const now = currentWeekKey();
  if (state.weekKey !== now) {
    state.weekKey = now;
    state.projects.forEach((p) => (p.progress = 0));
    persist();
  }
}

function currentWeekKey(d = new Date()) {
  // ISO week key: YYYY-Www
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function formatWeekLabel(weekKey) {
  const monday = mondayOfWeek(new Date());
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${weekKey} · ${fmt(monday)} – ${fmt(sunday)}`;
}

function mondayOfWeek(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = (day === 0 ? -6 : 1 - day);
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function expectedPctSoFar() {
  // Fraction of working week elapsed (Mon 9am → Fri 6pm), clamped.
  const now = new Date();
  const monday = mondayOfWeek(now);
  const start = new Date(monday); start.setHours(9, 0, 0, 0);
  const end = new Date(monday); end.setDate(end.getDate() + 4); end.setHours(18, 0, 0, 0);
  const t = (now - start) / (end - start);
  return Math.round(clamp(t, 0, 1) * 100);
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function cryptoId() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function startClock() {
  const el = document.getElementById("clock");
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleString(undefined, {
      weekday: "long", hour: "2-digit", minute: "2-digit",
    });
    maybeResetForNewWeek();
  };
  tick();
  setInterval(tick, 30 * 1000);
}
