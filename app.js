const STORAGE_KEY = "guerraBrasilCrmStateV2";
const FILE_PREVIEW = location.protocol === "file:";
const stages = [
  { id: "Novo lead", label: "Novo lead", dot: "yellow-dot", status: "new" },
  { id: "Qualificação", label: "Qualificação", dot: "blue-dot", status: "qualification" },
  { id: "Proposta", label: "Proposta", dot: "purple-dot", status: "proposal" },
  { id: "Negociação", label: "Negociação", dot: "orange-dot", status: "negotiation" },
  { id: "Fechado", label: "Fechado ganho", dot: "green-dot", status: "won" }
];
const sourceColors = {
  "Indicação": "#283382",
  "Site": "#ffc400",
  "Revenda": "#2f9d6a",
  "Campanha": "#7b5fd5",
  "Prospecção": "#e78a3a"
};

const navItems = document.querySelectorAll(".nav-item");
const views = document.querySelectorAll(".view");
const sidebar = document.getElementById("sidebar");
const leadModal = document.getElementById("leadModal");
const taskModal = document.getElementById("taskModal");
const userModal = document.getElementById("userModal");
const guideModal = document.getElementById("guideModal");
const leadDrawer = document.getElementById("leadDrawer");
const toast = document.getElementById("toast");

let selectedLeadId = null;
let draggedLeadId = null;
let leadFilter = "all";
let pipelineMode = "all";
let currentUser = FILE_PREVIEW ? { name: "Rafael Guerra", role: "admin" } : null;
let state = FILE_PREVIEW ? loadState() : { version: 3, team: [], leads: [], tasks: [], activities: [], permissions: {} };

function buildInitialState() {
  const now = new Date();
  const leads = [
    lead("l1", "Transportadora Horizonte", "Marcelo Nunes", "Seguro Frota", 96000, "João Lima", "Negociação", "Indicação", "São Paulo/SP", "Ligar para Marcelo", localIso(1, 9, 30), -20, "Cliente avaliando cobertura para 18 veículos."),
    lead("l2", "Grupo Santa Clara", "Paula Mendes", "Seguro Saúde", 72000, "Ana Martins", "Proposta", "Prospecção", "Curitiba/PR", "Reunião de apresentação", localIso(0, 16, 0), -14, "Proposta enviada para 62 vidas."),
    lead("l3", "Comercial Nova Era", "Ricardo Silva", "Seguro Empresarial", 44000, "Ana Martins", "Qualificação", "Revenda", "Londrina/PR", "Retorno pelo WhatsApp", localIso(0, 14, 30), -9, "Cliente pediu simulação adicional."),
    lead("l4", "Condomínio Vista Bela", "Fernanda Costa", "Seguro Condomínio", 43000, "Carla Souza", "Proposta", "Site", "Campinas/SP", "Enviar proposta de renovação", localIso(1, 11, 0), -24, "Apólice vence em 20 dias."),
    lead("l5", "Logística Bandeirantes", "Carlos Eduardo", "Seguro Frota", 48000, "João Lima", "Novo lead", "Indicação", "Maringá/PR", "Primeiro contato", localIso(2, 10, 0), -2, "Indicação recebida de parceiro."),
    lead("l6", "Clínica Sorriso Mais", "Juliana Prado", "Seguro Empresarial", 26000, "Ana Martins", "Novo lead", "Site", "Santos/SP", "Enviar apresentação", localIso(3, 9, 0), -1, "Contato chegou pelo formulário do site."),
    lead("l7", "Mercado Bom Vizinho", "André Reis", "Seguro Patrimonial", 18000, "Carla Souza", "Novo lead", "Campanha", "Sorocaba/SP", "Ligar para o cliente", localIso(4, 15, 0), -3, "Lead da campanha de seguro empresarial."),
    lead("l8", "Auto Peças Paraná", "Roberto Lima", "Seguro Frota", 32000, "João Lima", "Qualificação", "Indicação", "Ponta Grossa/PR", "Confirmar veículos", localIso(2, 14, 0), -16, "Aguardando relação atualizada da frota."),
    lead("l9", "Construtora Aliança", "Mariana Freitas", "Seguro Garantia", 42000, "Ana Martins", "Negociação", "Revenda", "São Paulo/SP", "Revisar condições", localIso(1, 15, 30), -18, "Cliente solicitou ajuste no prazo."),
    lead("l10", "Rede Farma Central", "Renata Alves", "Seguro Empresarial", 54000, "Ana Martins", "Fechado", "Campanha", "Ribeirão Preto/SP", "Implantação", localIso(5, 10, 0), -28, "Negócio fechado com vigência imediata."),
    lead("l11", "Restaurante Sabor & Arte", "Lucas Ramos", "Seguro Empresarial", 41000, "João Lima", "Fechado", "Indicação", "São Paulo/SP", "Acompanhar emissão", localIso(6, 11, 0), -25, "Proposta aprovada."),
    lead("l12", "Colégio Novo Horizonte", "Beatriz Souza", "Seguro Patrimonial", 26000, "Carla Souza", "Fechado", "Site", "Campinas/SP", "Enviar apólice", localIso(7, 9, 0), -22, "Documentação concluída.")
  ];
  return {
    version: 2,
    createdAt: now.toISOString(),
    team: [
      { name: "Ana Martins", role: "Executiva comercial", goal: 80000, color: "blue-bg" },
      { name: "João Lima", role: "Executivo comercial", goal: 70000, color: "yellow-bg" },
      { name: "Carla Souza", role: "Executiva comercial", goal: 60000, color: "green-bg" }
    ],
    leads,
    tasks: [
      task("t1", "Ligar para Marcelo", "l1", "João Lima", "high", localIso(0, 9, 30), "Confirmar dados da frota"),
      task("t2", "Enviar proposta de renovação", "l4", "Carla Souza", "medium", localIso(0, 11, 0), "Apólice vence em 20 dias"),
      task("t3", "Retorno pelo WhatsApp", "l3", "Ana Martins", "high", localIso(0, 14, 30), "Cliente pediu simulação adicional"),
      task("t4", "Reunião de apresentação", "l2", "Ana Martins", "low", localIso(0, 16, 0), "Apresentar opções para a diretoria"),
      task("t5", "Revisar condições da proposta", "l9", "Ana Martins", "medium", localIso(1, 15, 30), "Ajustar prazo solicitado"),
      task("t6", "Cobrar documentação", "l8", "João Lima", "high", localIso(-1, 10, 0), "Relação atualizada dos veículos"),
      { ...task("t7", "Enviar apresentação institucional", "l6", "Ana Martins", "low", localIso(-1, 14, 0), "Material enviado"), completed: true, completedAt: now.toISOString() }
    ],
    activities: [
      activity("a1", "Ana Martins", "moveu a oportunidade para Proposta", "l2", minutesAgo(18)),
      activity("a2", "João Lima", "cadastrou o lead", "l5", minutesAgo(42)),
      activity("a3", "Carla Souza", "marcou uma tarefa como concluída", "l4", minutesAgo(75))
    ]
  };
}

function lead(id, company, contact, product, value, owner, stage, source, city, nextAction, nextDate, createdOffset, notes) {
  const created = new Date();
  created.setDate(created.getDate() + createdOffset);
  return {
    id, company, contact, product, value, owner, stage, source, city, nextAction, nextDate, notes,
    phone: "(11) 99999-0000", email: `${company.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@exemplo.com.br`,
    createdAt: created.toISOString(), updatedAt: created.toISOString()
  };
}

function task(id, title, leadId, owner, priority, dueAt, notes) {
  return { id, title, leadId, owner, priority, dueAt, notes, completed: false, createdAt: new Date().toISOString() };
}

function activity(id, actor, action, leadId, createdAt) {
  return { id, actor, action, leadId, createdAt };
}

function localIso(offsetDays = 0, hour = 9, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60000).toISOString();
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved?.version === 2 ? saved : buildInitialState();
  } catch {
    return buildInitialState();
  }
}

function saveState() {
  if (FILE_PREVIEW) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "Não foi possível concluir a operação.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function refreshState() {
  if (FILE_PREVIEW) {
    renderAll();
    return;
  }
  state = await api("/api/state");
  currentUser = state.user;
  applyCurrentUser();
  renderAll();
}

function roleLabel(role) {
  return ({ admin: "Administrador", manager: "Gestor", sales: "Usuário comercial" })[role] || "Usuário";
}

function applyCurrentUser() {
  if (!currentUser) return;
  document.getElementById("currentUserName").textContent = currentUser.name;
  document.getElementById("currentUserRole").textContent = roleLabel(currentUser.role);
  document.getElementById("popoverUserName").textContent = currentUser.name;
  document.getElementById("popoverUserRole").textContent = roleLabel(currentUser.role);
  document.querySelector(".avatar").textContent = initials(currentUser.name);
  const canViewTeam = FILE_PREVIEW || state.permissions?.canViewTeam;
  const canManageUsers = FILE_PREVIEW || state.permissions?.canManageUsers;
  document.querySelectorAll(".team-nav").forEach(item => item.hidden = !canViewTeam);
  document.querySelectorAll(".admin-nav").forEach(item => item.hidden = !canManageUsers);
  document.querySelectorAll('[data-action="backup"]').forEach(item => item.hidden = !canManageUsers);
  document.getElementById("openUserModal").hidden = !canManageUsers;
  document.getElementById("drawerDelete").hidden = !(FILE_PREVIEW || state.permissions?.canDeleteLeads);
  document.getElementById("loginScreen").classList.add("hidden");
}

function showLogin(message = "") {
  document.getElementById("loginError").textContent = message;
  document.getElementById("loginScreen").classList.remove("hidden");
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function formatMoney(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function formatShortMoney(value) {
  const amount = Number(value) || 0;
  if (amount >= 1000000) return `R$ ${(amount / 1000000).toFixed(1).replace(".", ",")} mi`;
  if (amount >= 1000) return `R$ ${Math.round(amount / 1000)} mil`;
  return formatMoney(amount);
}

function parseMoney(value) {
  return Number(String(value || "").replace(/\D/g, "")) || 0;
}

function initials(name) {
  return String(name).split(" ").filter(Boolean).map(part => part[0]).join("").slice(0, 2).toUpperCase();
}

function teamColor(name) {
  return state.team.find(member => member.name === name)?.color || "blue-bg";
}

function isSameDay(a, b = new Date()) {
  const date = new Date(a);
  return date.getFullYear() === b.getFullYear() && date.getMonth() === b.getMonth() && date.getDate() === b.getDate();
}

function isOverdue(taskItem) {
  return !taskItem.completed && new Date(taskItem.dueAt) < new Date();
}

function formatDateTime(value) {
  if (!value) return "Sem agendamento";
  const date = new Date(value);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (isSameDay(date, today)) return `Hoje, ${time}`;
  if (isSameDay(date, tomorrow)) return `Amanhã, ${time}`;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "") + `, ${time}`;
}

function relativeTime(value) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `Há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Há ${hours} h`;
  const days = Math.round(hours / 24);
  return `Há ${days} dia${days > 1 ? "s" : ""}`;
}

function toInputDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  const pad = number => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function showView(id) {
  views.forEach(view => view.classList.toggle("active", view.id === id));
  navItems.forEach(item => item.classList.toggle("active", item.dataset.view === id));
  sidebar.classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderAll() {
  renderDashboard();
  renderPipeline();
  renderLeadTable();
  renderTasks();
  renderReports();
  renderTeam();
  renderNotifications();
  populateFilters();
  if (selectedLeadId) renderDrawer();
}

function renderDashboard() {
  const openLeads = state.leads.filter(item => item.stage !== "Fechado");
  const wonLeads = state.leads.filter(item => item.stage === "Fechado");
  const overdue = state.tasks.filter(isOverdue);
  const newThisMonth = state.leads.filter(item => {
    const date = new Date(item.createdAt);
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  });

  document.querySelector(".page-head .eyebrow").textContent = new Date().toLocaleDateString("pt-BR", {
    weekday: "long", day: "2-digit", month: "long"
  }).toUpperCase();
  document.getElementById("metricTotalLeads").textContent = state.leads.length;
  document.getElementById("metricNewLeads").textContent = `${newThisMonth.length} novos neste mês`;
  document.getElementById("metricOpenValue").textContent = formatShortMoney(openLeads.reduce((sum, item) => sum + item.value, 0));
  document.getElementById("metricOpenLeads").textContent = `${openLeads.length} oportunidades abertas`;
  document.getElementById("metricWonValue").textContent = formatShortMoney(wonLeads.reduce((sum, item) => sum + item.value, 0));
  document.getElementById("metricWonLeads").textContent = `${wonLeads.length} negócios ganhos`;
  document.getElementById("metricOverdueTasks").textContent = overdue.length;
  document.getElementById("metricHighTasks").textContent = `${overdue.filter(item => item.priority === "high").length} com alta prioridade`;

  const counts = stages.map(stage => state.leads.filter(item => item.stage === stage.id).length);
  const maxCount = Math.max(...counts, 1);
  document.getElementById("dashboardFunnel").innerHTML = stages.map((stage, index) => {
    const leads = state.leads.filter(item => item.stage === stage.id);
    return `<div class="funnel-row">
      <div class="funnel-label"><strong>${stage.label}</strong><span>${leads.length}</span></div>
      <div class="funnel-track"><i style="width:${Math.max(8, counts[index] / maxCount * 100)}%"></i></div>
      <b>${formatShortMoney(leads.reduce((sum, item) => sum + item.value, 0))}</b>
    </div>`;
  }).join("");

  const todayTasks = state.tasks.filter(item => !item.completed && isSameDay(item.dueAt)).sort(sortTasks).slice(0, 4);
  document.getElementById("dashboardTaskCount").textContent = `${todayTasks.length} tarefa${todayTasks.length === 1 ? "" : "s"} para concluir`;
  document.getElementById("dashboardTasks").innerHTML = todayTasks.length
    ? todayTasks.map(dashboardTaskTemplate).join("")
    : emptyState("Nenhuma tarefa pendente para hoje.");

  const recent = [...state.activities].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);
  document.getElementById("recentActivity").innerHTML = recent.length
    ? recent.map(activityTemplate).join("")
    : emptyState("Nenhuma atividade registrada.");

  document.getElementById("teamRanking").innerHTML = rankingData().map((member, index) => `
    <div class="rank-row"><b>${index + 1}</b><span class="mini-avatar ${member.color}">${initials(member.name)}</span>
      <div><strong>${escapeHtml(member.name)}</strong><small>${member.wins} negócio${member.wins === 1 ? "" : "s"}</small></div>
      <em>${formatShortMoney(member.value)}</em>
    </div>`).join("");
}

function dashboardTaskTemplate(item) {
  const linkedLead = getLead(item.leadId);
  return `<label class="task-item"><input type="checkbox" data-task-check="${item.id}"><span class="check"></span>
    <span class="task-time">${new Date(item.dueAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
    <span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(linkedLead?.company || "Sem lead vinculado")}</small></span>
    <em class="priority ${item.priority}">${priorityLabel(item.priority)}</em></label>`;
}

function activityTemplate(item) {
  const linkedLead = getLead(item.leadId);
  return `<div class="timeline-item"><span class="mini-avatar ${teamColor(item.actor)}">${initials(item.actor)}</span>
    <div><p><strong>${escapeHtml(item.actor)}</strong> ${escapeHtml(item.action)}${linkedLead ? ` <b>${escapeHtml(linkedLead.company)}</b>` : ""}</p>
    <small>${relativeTime(item.createdAt)}</small></div></div>`;
}

function renderPipeline() {
  const owner = document.getElementById("pipelineOwnerFilter")?.value || "";
  const source = document.getElementById("pipelineSourceFilter")?.value || "";
  let leads = [...state.leads];
  if (pipelineMode === "open") leads = leads.filter(item => item.stage !== "Fechado");
  if (pipelineMode === "stale") leads = leads.filter(item => Date.now() - new Date(item.updatedAt).getTime() > 7 * 86400000 && item.stage !== "Fechado");
  if (owner) leads = leads.filter(item => item.owner === owner);
  if (source) leads = leads.filter(item => item.source === source);

  document.getElementById("kanban").innerHTML = stages.map(stage => {
    const stageLeads = leads.filter(item => item.stage === stage.id);
    const total = stageLeads.reduce((sum, item) => sum + item.value, 0);
    return `<section class="kanban-column" data-stage="${stage.id}">
      <header><span><i class="dot ${stage.dot}"></i>${stage.label}</span><b>${stageLeads.length}</b></header>
      <div class="kanban-total">${formatMoney(total)} ${stage.id === "Fechado" ? "fechados" : "em oportunidades"}</div>
      ${stageLeads.map(leadCardTemplate).join("")}
    </section>`;
  }).join("");
  attachPipelineEvents();
}

function leadCardTemplate(item) {
  return `<article class="lead-card ${item.stage === "Fechado" ? "won" : ""}" draggable="true" data-lead-id="${item.id}">
    <span class="lead-source">${escapeHtml(item.source)}</span><h3>${escapeHtml(item.company)}</h3><p>${escapeHtml(item.product)}</p>
    <div><strong>${formatMoney(item.value)}</strong><span class="mini-avatar ${teamColor(item.owner)}">${initials(item.owner)}</span></div>
  </article>`;
}

function attachPipelineEvents() {
  document.querySelectorAll(".lead-card").forEach(card => {
    card.addEventListener("click", () => openDrawer(card.dataset.leadId));
    card.addEventListener("dragstart", () => {
      draggedLeadId = card.dataset.leadId;
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => {
      card.classList.remove("dragging");
      draggedLeadId = null;
      document.querySelectorAll(".kanban-column").forEach(column => column.classList.remove("drag-over"));
    });
  });
  document.querySelectorAll(".kanban-column").forEach(column => {
    column.addEventListener("dragover", event => {
      event.preventDefault();
      column.classList.add("drag-over");
    });
    column.addEventListener("dragleave", () => column.classList.remove("drag-over"));
    column.addEventListener("drop", event => {
      event.preventDefault();
      column.classList.remove("drag-over");
      moveLead(draggedLeadId, column.dataset.stage);
    });
  });
}

async function moveLead(id, stage) {
  const item = getLead(id);
  if (!item || item.stage === stage) return;
  if (!FILE_PREVIEW) {
    try {
      await api(`/api/leads/${id}`, { method: "PUT", body: JSON.stringify({ ...item, stage }) });
      await refreshState();
      showToast(`${item.company} movido para ${stage}.`);
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  item.stage = stage;
  item.updatedAt = new Date().toISOString();
  addActivity(item.owner, `moveu a oportunidade para ${stage}`, item.id);
  saveState();
  renderAll();
  showToast(`${item.company} movido para ${stage}.`);
}

function renderLeadTable() {
  const term = document.getElementById("leadSearch").value.toLowerCase().trim();
  let leads = [...state.leads];
  if (leadFilter === "open") leads = leads.filter(item => item.stage !== "Fechado");
  if (leadFilter === "won") leads = leads.filter(item => item.stage === "Fechado");
  if (term) leads = leads.filter(item => Object.values(item).join(" ").toLowerCase().includes(term));
  leads.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  document.getElementById("leadTable").innerHTML = leads.length ? leads.map(item => {
    const stage = stages.find(stageItem => stageItem.id === item.stage);
    return `<tr data-lead-id="${item.id}"><td><strong>${escapeHtml(item.company)}</strong><small>${escapeHtml(item.contact)} · ${escapeHtml(item.city || "Local não informado")}</small></td>
      <td>${escapeHtml(item.product)}</td><td><span class="person"><i class="mini-avatar ${teamColor(item.owner)}">${initials(item.owner)}</i>${escapeHtml(item.owner)}</span></td>
      <td><span class="status ${stage.status}">${stage.label}</span></td><td><b>${formatMoney(item.value)}</b></td><td>${formatDateTime(item.nextDate)}</td></tr>`;
  }).join("") : `<tr><td colspan="6">${emptyState("Nenhum lead encontrado.")}</td></tr>`;

  document.querySelectorAll("#leadTable tr[data-lead-id]").forEach(row => row.addEventListener("click", () => openDrawer(row.dataset.leadId)));
}

function renderTasks() {
  const tasks = [...state.tasks].sort(sortTasks);
  const now = new Date();
  const weekEnd = new Date();
  weekEnd.setDate(now.getDate() + 7);
  document.getElementById("taskTodayCount").textContent = tasks.filter(item => !item.completed && isSameDay(item.dueAt)).length;
  document.getElementById("taskOverdueCount").textContent = tasks.filter(isOverdue).length;
  document.getElementById("taskWeekCount").textContent = tasks.filter(item => !item.completed && new Date(item.dueAt) >= now && new Date(item.dueAt) <= weekEnd).length;
  document.getElementById("taskDoneCount").textContent = tasks.filter(item => item.completed).length;
  document.getElementById("taskBoard").innerHTML = tasks.length ? tasks.map(largeTaskTemplate).join("") : emptyState("Nenhuma tarefa cadastrada.");
  document.querySelectorAll("[data-task-check]").forEach(input => input.addEventListener("change", () => toggleTask(input.dataset.taskCheck)));
}

function sortTasks(a, b) {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  return new Date(a.dueAt) - new Date(b.dueAt);
}

function largeTaskTemplate(item) {
  const linkedLead = getLead(item.leadId);
  const date = new Date(item.dueAt);
  const dayLabel = item.completed ? "CONCLUÍDA" : isOverdue(item) ? "ATRASADA" : isSameDay(date) ? "HOJE" : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "").toUpperCase();
  return `<div class="large-task ${item.completed ? "completed" : ""}"><label><input type="checkbox" data-task-check="${item.id}" ${item.completed ? "checked" : ""}><span class="check"></span></label>
    <div class="task-date"><b>${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</b><small>${dayLabel}</small></div>
    <div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(linkedLead?.company || "Sem lead vinculado")} · ${escapeHtml(item.notes || "Sem observações")}</p></div>
    <span class="priority ${item.priority}">${priorityLabel(item.priority)}</span><span class="owner">${escapeHtml(item.owner)}</span></div>`;
}

async function toggleTask(id) {
  const item = state.tasks.find(taskItem => taskItem.id === id);
  if (!item) return;
  if (!FILE_PREVIEW) {
    try {
      await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify({ completed: !item.completed }) });
      await refreshState();
      showToast(item.completed ? "Tarefa reaberta." : "Tarefa concluída.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  item.completed = !item.completed;
  item.completedAt = item.completed ? new Date().toISOString() : null;
  addActivity(item.owner, item.completed ? "marcou uma tarefa como concluída" : "reabriu uma tarefa", item.leadId);
  saveState();
  renderAll();
  showToast(item.completed ? "Tarefa concluída." : "Tarefa reaberta.");
}

function priorityLabel(priority) {
  return ({ high: "Alta", medium: "Média", low: "Baixa" })[priority] || "Média";
}

function renderReports() {
  const total = state.leads.length || 1;
  const won = state.leads.filter(item => item.stage === "Fechado").length;
  document.getElementById("conversionRate").textContent = `${(won / total * 100).toFixed(1).replace(".", ",")}%`;
  document.getElementById("sourceTotal").innerHTML = `${state.leads.length}<small>leads</small>`;
  const sources = Object.keys(sourceColors).map(name => ({
    name, count: state.leads.filter(item => item.source === name).length, color: sourceColors[name]
  })).filter(item => item.count > 0);
  let cursor = 0;
  const gradient = sources.map(item => {
    const start = cursor;
    cursor += item.count / total * 100;
    return `${item.color} ${start}% ${cursor}%`;
  }).join(", ");
  document.getElementById("sourceDonut").style.background = `conic-gradient(${gradient || "#e9eaf0 0 100%"})`;
  document.getElementById("sourceList").innerHTML = sources.map(item => `
    <li><i style="background:${item.color}"></i>${escapeHtml(item.name)} <b>${Math.round(item.count / total * 100)}%</b></li>`).join("");
}

function rankingData() {
  return state.team.map(member => {
    const wins = state.leads.filter(item => item.owner === member.name && item.stage === "Fechado");
    return { ...member, wins: wins.length, value: wins.reduce((sum, item) => sum + item.value, 0) };
  }).sort((a, b) => b.value - a.value);
}

function renderTeam() {
  document.getElementById("teamGrid").innerHTML = rankingData().map(member => {
    const percent = member.goal ? Math.min(100, Math.round(member.value / member.goal * 100)) : 0;
    return `<article class="team-card" ${member.id ? `data-user-id="${member.id}"` : ""}><span class="mini-avatar ${member.color}">${initials(member.name)}</span><h3>${escapeHtml(member.name)}</h3><p>${escapeHtml(roleLabel(member.role) || member.role)}</p>
      <div><span>Meta mensal</span><b>${formatShortMoney(member.goal)}</b></div><div class="progress"><i style="width:${percent}%"></i></div><small>${percent}% atingido</small>
      <span class="user-status ${member.status || "active"}">${member.status === "inactive" ? "Inativo" : "Ativo"}</span></article>`;
  }).join("");
  if (FILE_PREVIEW || state.permissions?.canManageUsers) {
    document.querySelectorAll(".team-card[data-user-id]").forEach(card => card.addEventListener("click", () => openUserModal(card.dataset.userId)));
  }
}

function renderNotifications() {
  const overdue = state.tasks.filter(isOverdue).sort(sortTasks);
  document.getElementById("notificationList").innerHTML = overdue.length ? overdue.slice(0, 5).map(item => {
    const linkedLead = getLead(item.leadId);
    return `<button class="notification-item" data-lead-id="${item.leadId}"><span>!</span><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(linkedLead?.company || "Sem lead")} · ${formatDateTime(item.dueAt)}</small></div></button>`;
  }).join("") : emptyState("Nenhuma tarefa atrasada.");
  document.querySelector(".notification i").style.display = overdue.length ? "block" : "none";
  document.querySelectorAll(".notification-item").forEach(button => button.addEventListener("click", () => {
    closePopovers();
    openDrawer(button.dataset.leadId);
  }));
}

function populateFilters() {
  const ownerFilter = document.getElementById("pipelineOwnerFilter");
  const sourceFilter = document.getElementById("pipelineSourceFilter");
  const ownerValue = ownerFilter.value;
  const sourceValue = sourceFilter.value;
  ownerFilter.innerHTML = `<option value="">Todos os responsáveis</option>${state.team.map(member => `<option>${escapeHtml(member.name)}</option>`).join("")}`;
  sourceFilter.innerHTML = `<option value="">Todas as origens</option>${Object.keys(sourceColors).map(source => `<option>${escapeHtml(source)}</option>`).join("")}`;
  ownerFilter.value = ownerValue;
  sourceFilter.value = sourceValue;

  const taskLeadSelect = document.getElementById("taskLeadSelect");
  const currentLead = taskLeadSelect.value;
  taskLeadSelect.innerHTML = state.leads.map(item => `<option value="${item.id}">${escapeHtml(item.company)}</option>`).join("");
  if (currentLead && getLead(currentLead)) taskLeadSelect.value = currentLead;

  document.querySelectorAll('select[name="owner"]').forEach(select => {
    const value = select.value;
    const activeTeam = state.team.filter(member => member.status !== "inactive");
    select.innerHTML = activeTeam.map(member => `<option>${escapeHtml(member.name)}</option>`).join("");
    if (activeTeam.some(member => member.name === value)) select.value = value;
  });
}

function openLeadModal(id = null) {
  const form = document.getElementById("leadForm");
  form.reset();
  form.elements.id.value = "";
  document.getElementById("leadModalTitle").textContent = "Cadastrar lead";
  document.getElementById("leadSubmitButton").textContent = "Cadastrar lead";
  if (id) {
    const item = getLead(id);
    if (!item) return;
    Object.entries(item).forEach(([key, value]) => {
      if (form.elements[key] && key !== "nextDate") form.elements[key].value = value ?? "";
    });
    form.elements.nextDate.value = toInputDateTime(item.nextDate);
    document.getElementById("leadModalTitle").textContent = "Editar lead";
    document.getElementById("leadSubmitButton").textContent = "Salvar alterações";
  }
  openModal(leadModal);
}

function openTaskModal(leadId = null) {
  populateFilters();
  const form = document.getElementById("taskForm");
  form.reset();
  form.elements.dueAt.value = toInputDateTime(localIso(1, 9, 0));
  if (leadId && getLead(leadId)) {
    form.elements.leadId.value = leadId;
    form.elements.owner.value = getLead(leadId).owner;
  }
  openModal(taskModal);
}

function openUserModal(id = null) {
  if (!FILE_PREVIEW && !state.permissions?.canManageUsers) return;
  const form = document.getElementById("userForm");
  form.reset();
  form.elements.id.value = "";
  document.getElementById("userModalTitle").textContent = "Novo usuário";
  form.elements.password.required = true;
  if (id) {
    const member = state.team.find(item => item.id === id);
    if (!member) return;
    Object.entries(member).forEach(([key, value]) => {
      if (form.elements[key]) form.elements[key].value = value ?? "";
    });
    form.elements.goal.value = formatMoney(member.goal);
    form.elements.password.required = false;
    form.elements.password.placeholder = "Deixe em branco para manter a senha";
    document.getElementById("userModalTitle").textContent = "Editar usuário";
  } else {
    form.elements.password.placeholder = "Mínimo de 10 caracteres";
  }
  openModal(userModal);
}

function openModal(modal) {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function closeModal(modal) {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function openDrawer(id) {
  if (!getLead(id)) return;
  selectedLeadId = id;
  renderDrawer();
  leadDrawer.classList.add("open");
  leadDrawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
}

function closeDrawer() {
  leadDrawer.classList.remove("open");
  leadDrawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("drawer-open");
}

function renderDrawer() {
  const item = getLead(selectedLeadId);
  if (!item) return closeDrawer();
  document.getElementById("drawerCompany").textContent = item.company;
  document.getElementById("drawerContact").textContent = `${item.contact} · ${item.city || "Local não informado"}`;
  document.getElementById("drawerFields").innerHTML = [
    ["Etapa", stages.find(stage => stage.id === item.stage)?.label || item.stage],
    ["Responsável", item.owner], ["Produto", item.product], ["Valor estimado", formatMoney(item.value)],
    ["Origem", item.source], ["WhatsApp", item.phone || "Não informado"], ["E-mail", item.email || "Não informado"],
    ["Próxima ação", item.nextAction || "Não definida"], ["Próximo contato", formatDateTime(item.nextDate)]
  ].map(([label, value]) => `<div><small>${label}</small><strong>${escapeHtml(value)}</strong></div>`).join("");
  const history = state.activities.filter(activityItem => activityItem.leadId === item.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  document.getElementById("drawerHistory").innerHTML = history.length ? history.map(activityItem => `
    <div><span class="mini-avatar ${teamColor(activityItem.actor)}">${initials(activityItem.actor)}</span><p><strong>${escapeHtml(activityItem.actor)}</strong> ${escapeHtml(activityItem.action)}<small>${relativeTime(activityItem.createdAt)}</small></p></div>`).join("")
    : emptyState("Ainda não há histórico para este lead.");
}

function getLead(id) {
  return state.leads.find(item => item.id === id);
}

function addActivity(actor, action, leadId) {
  state.activities.push(activity(`a-${Date.now()}-${Math.random().toString(16).slice(2)}`, actor, action, leadId, new Date().toISOString()));
}

function emptyState(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("show"), 2600);
}

function closePopovers() {
  document.querySelectorAll(".popover").forEach(popover => popover.classList.remove("open"));
}

function exportCsv(filename, rows) {
  const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
  downloadFile(filename, "\ufeff" + csv, "text/csv;charset=utf-8");
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportLeads() {
  exportCsv("leads-guerra-brasil.csv", [
    ["Cliente", "Contato", "WhatsApp", "E-mail", "Cidade/Estado", "Produto", "Origem", "Responsável", "Etapa", "Valor estimado", "Próxima ação", "Próximo contato"],
    ...state.leads.map(item => [item.company, item.contact, item.phone, item.email, item.city, item.product, item.source, item.owner, item.stage, item.value, item.nextAction, item.nextDate])
  ]);
  showToast("Relatório de leads exportado.");
}

async function exportBackup() {
  if (!FILE_PREVIEW) {
    try {
      await api("/api/admin/backup", { method: "POST", body: "{}" });
      const response = await fetch("/api/backup", { credentials: "same-origin" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Não foi possível exportar o backup.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `backup-crm-guerra-brasil-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast("Backup exportado.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  downloadFile("backup-crm-guerra-brasil.json", JSON.stringify(state, null, 2), "application/json");
  showToast("Backup exportado.");
}

function resetData() {
  if (!FILE_PREVIEW) return;
  if (!window.confirm("Restaurar os dados demonstrativos? As alterações atuais serão removidas.")) return;
  state = buildInitialState();
  selectedLeadId = null;
  saveState();
  closeDrawer();
  renderAll();
  showToast("Dados demonstrativos restaurados.");
}

async function checkHealth() {
  try {
    const result = await api("/api/health");
    showToast(result.status === "ok" ? "Servidor e banco de dados estão respondendo." : "O sistema respondeu com alerta.");
  } catch (error) {
    showToast(error.message);
  }
}

async function logout() {
  if (FILE_PREVIEW) {
    showToast("A prévia local não possui sessão de usuário.");
    return;
  }
  try {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
  } catch {}
  currentUser = null;
  state = { version: 3, team: [], leads: [], tasks: [], activities: [], permissions: {} };
  closePopovers();
  showLogin();
}

navItems.forEach(item => item.addEventListener("click", () => showView(item.dataset.view)));
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => showView(button.dataset.go)));
document.getElementById("menuButton").addEventListener("click", () => sidebar.classList.toggle("open"));
document.querySelectorAll(".open-lead-modal").forEach(button => button.addEventListener("click", () => openLeadModal()));
document.querySelectorAll(".close-modal").forEach(button => button.addEventListener("click", () => closeModal(button.closest(".modal-backdrop"))));
document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", event => {
  if (event.target === backdrop) closeModal(backdrop);
}));
document.getElementById("openTaskModal").addEventListener("click", () => openTaskModal());
document.getElementById("openUserModal").addEventListener("click", () => openUserModal());
document.getElementById("openGuide").addEventListener("click", () => openModal(guideModal));
document.getElementById("closeDrawer").addEventListener("click", closeDrawer);

document.getElementById("leadForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const existing = getLead(data.id);
  const payload = {
    company: data.company.trim(), contact: data.contact.trim(), phone: data.phone.trim(), email: data.email.trim(),
    city: data.city.trim(), product: data.product, value: parseMoney(data.value), source: data.source, owner: data.owner,
    stage: data.stage, nextAction: data.nextAction.trim(), nextDate: data.nextDate ? new Date(data.nextDate).toISOString() : "",
    notes: data.notes.trim()
  };
  if (!FILE_PREVIEW) {
    try {
      await api(existing ? `/api/leads/${existing.id}` : "/api/leads", {
        method: existing ? "PUT" : "POST",
        body: JSON.stringify(payload)
      });
      closeModal(leadModal);
      await refreshState();
      showToast(existing ? "Lead atualizado com sucesso." : "Lead cadastrado com sucesso.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  const item = existing || { id: `l-${Date.now()}`, createdAt: new Date().toISOString() };
  Object.assign(item, payload, { updatedAt: new Date().toISOString() });
  if (!existing) state.leads.push(item);
  addActivity(currentUser.name, existing ? "atualizou o lead" : "cadastrou o lead", item.id);
  saveState();
  closeModal(leadModal);
  renderAll();
  showToast(existing ? "Lead atualizado com sucesso." : "Lead cadastrado com sucesso.");
});

document.getElementById("taskForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const payload = {
    title: data.title.trim(), leadId: data.leadId, owner: data.owner, priority: data.priority,
    dueAt: new Date(data.dueAt).toISOString(), notes: data.notes.trim()
  };
  if (!FILE_PREVIEW) {
    try {
      await api("/api/tasks", { method: "POST", body: JSON.stringify(payload) });
      closeModal(taskModal);
      await refreshState();
      showToast("Tarefa criada com sucesso.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  const item = task(`t-${Date.now()}`, payload.title, payload.leadId, payload.owner, payload.priority, payload.dueAt, payload.notes);
  state.tasks.push(item);
  addActivity(data.owner, "criou uma tarefa de follow-up", data.leadId);
  saveState();
  closeModal(taskModal);
  renderAll();
  showToast("Tarefa criada com sucesso.");
});

document.getElementById("interactionForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  if (!FILE_PREVIEW) {
    try {
      await api("/api/activities", { method: "POST", body: JSON.stringify({ leadId: selectedLeadId, type: data.type, note: data.note.trim() }) });
      event.currentTarget.reset();
      await refreshState();
      showToast("Interação adicionada ao histórico.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  addActivity(currentUser.name, `registrou ${data.type.toLowerCase()}: ${data.note.trim()}`, selectedLeadId);
  const item = getLead(selectedLeadId);
  item.updatedAt = new Date().toISOString();
  saveState();
  event.currentTarget.reset();
  renderAll();
  showToast("Interação adicionada ao histórico.");
});

document.getElementById("drawerEdit").addEventListener("click", () => openLeadModal(selectedLeadId));
document.getElementById("drawerTask").addEventListener("click", () => openTaskModal(selectedLeadId));
document.getElementById("drawerDelete").addEventListener("click", async () => {
  const item = getLead(selectedLeadId);
  if (!item || !window.confirm(`Excluir o lead ${item.company}?`)) return;
  if (!FILE_PREVIEW) {
    try {
      await api(`/api/leads/${selectedLeadId}`, { method: "DELETE" });
      selectedLeadId = null;
      closeDrawer();
      await refreshState();
      showToast("Lead excluído.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  state.leads = state.leads.filter(leadItem => leadItem.id !== selectedLeadId);
  state.tasks = state.tasks.filter(taskItem => taskItem.leadId !== selectedLeadId);
  state.activities = state.activities.filter(activityItem => activityItem.leadId !== selectedLeadId);
  selectedLeadId = null;
  saveState();
  closeDrawer();
  renderAll();
  showToast("Lead excluído.");
});

document.getElementById("userForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const payload = {
    name: data.name.trim(), email: data.email.trim(), phone: data.phone.trim(), region: data.region.trim(),
    role: data.role, status: data.status, goal: parseMoney(data.goal), color: data.color, password: data.password
  };
  if (FILE_PREVIEW) {
    showToast("A gestão de usuários exige a versão publicada.");
    return;
  }
  try {
    await api(data.id ? `/api/users/${data.id}` : "/api/users", {
      method: data.id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    closeModal(userModal);
    await refreshState();
    showToast(data.id ? "Usuário atualizado." : "Usuário criado.");
  } catch (error) {
    showToast(error.message);
  }
});

document.getElementById("leadSearch").addEventListener("input", renderLeadTable);
document.getElementById("globalSearch").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  showView("leads");
  document.getElementById("leadSearch").value = event.target.value;
  renderLeadTable();
});
document.getElementById("leadFilterButton").addEventListener("click", event => {
  leadFilter = leadFilter === "all" ? "open" : leadFilter === "open" ? "won" : "all";
  event.currentTarget.textContent = leadFilter === "all" ? "Todos os leads" : leadFilter === "open" ? "Em aberto" : "Fechados";
  renderLeadTable();
});
document.getElementById("exportLeads").addEventListener("click", exportLeads);
document.getElementById("exportReport").addEventListener("click", exportLeads);
document.getElementById("pipelineOwnerFilter").addEventListener("change", renderPipeline);
document.getElementById("pipelineSourceFilter").addEventListener("change", renderPipeline);
document.querySelectorAll("#pipelineModes button").forEach(button => button.addEventListener("click", () => {
  pipelineMode = button.dataset.mode;
  document.querySelectorAll("#pipelineModes button").forEach(item => item.classList.toggle("active", item === button));
  renderPipeline();
}));

document.getElementById("notificationButton").addEventListener("click", event => {
  event.stopPropagation();
  const popover = document.getElementById("notificationPopover");
  const willOpen = !popover.classList.contains("open");
  closePopovers();
  popover.classList.toggle("open", willOpen);
});
document.getElementById("closeNotifications").addEventListener("click", closePopovers);
document.getElementById("userButton").addEventListener("click", event => {
  event.stopPropagation();
  const popover = document.getElementById("userPopover");
  const willOpen = !popover.classList.contains("open");
  closePopovers();
  popover.classList.toggle("open", willOpen);
});
document.addEventListener("click", closePopovers);
document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => {
  const action = button.dataset.action;
  if (action === "backup") exportBackup();
  if (action === "health") checkHealth();
  if (action === "permissions") showToast("Perfis ativos: administrador, gestor e usuário comercial.");
  if (action === "logout") logout();
}));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".modal-backdrop.open").forEach(closeModal);
  closeDrawer();
  closePopovers();
});

document.getElementById("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  document.getElementById("loginError").textContent = "";
  try {
    const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify(data) });
    currentUser = result.user;
    form.reset();
    await refreshState();
  } catch (error) {
    showLogin(error.message);
  }
});

async function boot() {
  if (FILE_PREVIEW) {
    saveState();
    applyCurrentUser();
    renderAll();
    return;
  }
  try {
    const result = await api("/api/auth/me");
    currentUser = result.user;
    await refreshState();
  } catch {
    showLogin();
  }
}

boot();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
