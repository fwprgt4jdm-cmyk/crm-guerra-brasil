import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const DB_PATH = path.join(DATA_DIR, "crm.sqlite");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const SESSION_HOURS = Number(process.env.SESSION_HOURS || 12);
const BACKUP_INTERVAL_HOURS = Number(process.env.BACKUP_INTERVAL_HOURS || 24);
const BACKUP_RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || 14);
const ADMIN_NAME = process.env.ADMIN_NAME || "Administrador";
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "admin@guerabrasil.local").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (IS_PRODUCTION ? "" : "TroqueEstaSenha123!");
const ADMIN_FORCE_RESET = String(process.env.ADMIN_FORCE_RESET || "false").toLowerCase() === "true";
const SEED_DEMO_DATA = String(process.env.SEED_DEMO_DATA || "false").toLowerCase() === "true";

if (!ADMIN_PASSWORD) {
  throw new Error("ADMIN_PASSWORD é obrigatório em produção.");
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('admin', 'manager', 'sales')),
    status TEXT NOT NULL CHECK(status IN ('active', 'inactive')) DEFAULT 'active',
    goal INTEGER NOT NULL DEFAULT 0,
    region TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'blue-bg',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_access TEXT
  );

  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    company TEXT NOT NULL,
    contact TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    product TEXT NOT NULL DEFAULT '',
    value INTEGER NOT NULL DEFAULT 0,
    owner TEXT NOT NULL,
    stage TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    next_action TEXT NOT NULL DEFAULT '',
    next_date TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    owner TEXT NOT NULL,
    priority TEXT NOT NULL CHECK(priority IN ('high', 'medium', 'low')),
    due_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner);
  CREATE INDEX IF NOT EXISTS idx_tasks_owner ON tasks(owner);
  CREATE INDEX IF NOT EXISTS idx_tasks_lead ON tasks(lead_id);
  CREATE INDEX IF NOT EXISTS idx_activities_lead ON activities(lead_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
`);

initializeDatabase();

const loginAttempts = new Map();
const staticFiles = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/styles.css", "styles.css"],
  ["/app.js", "app.js"],
  ["/logo-guerra-brasil.svg", "logo-guerra-brasil.svg"],
  ["/manifest.webmanifest", "manifest.webmanifest"],
  ["/sw.js", "sw.js"]
]);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json"
};

const server = http.createServer(async (request, response) => {
  try {
    setSecurityHeaders(response);
    const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    serveStatic(response, url.pathname);
  } catch (error) {
    if (!error.status || error.status >= 500) console.error(error);
    if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : "Erro interno do servidor." });
    else response.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Guerra Brasil CRM disponível em http://${HOST}:${PORT}`);
  console.log(`Banco de dados: ${DB_PATH}`);
});

const backupTimer = setInterval(() => {
  try {
    createDatabaseBackup();
  } catch (error) {
    console.error("Falha no backup automático:", error);
  }
}, Math.max(1, BACKUP_INTERVAL_HOURS) * 60 * 60 * 1000);
backupTimer.unref();

function initializeDatabase() {
  const now = new Date().toISOString();
  if (ADMIN_FORCE_RESET) {
    resetAdminUser(now);
  } else {
    const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    if (!existingAdmin) {
      db.prepare(`
        INSERT INTO users (id, name, email, role, status, goal, region, color, password_hash, created_at)
        VALUES (?, ?, ?, 'admin', 'active', 0, '', 'blue-bg', ?, ?)
      `).run(crypto.randomUUID(), ADMIN_NAME, ADMIN_EMAIL, hashPassword(ADMIN_PASSWORD), now);
      console.log(`Administrador inicial criado: ${ADMIN_EMAIL}`);
    }
  }

  if (SEED_DEMO_DATA && Number(db.prepare("SELECT COUNT(*) AS count FROM leads").get().count) === 0) {
    seedDemoData(now);
  }
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
}

function resetAdminUser(now) {
  if (ADMIN_PASSWORD.length < 10) {
    throw new Error("ADMIN_PASSWORD deve ter pelo menos 10 caracteres para redefinir o administrador.");
  }

  const passwordHash = hashPassword(ADMIN_PASSWORD);
  const existingUser = db.prepare("SELECT id FROM users WHERE email = ? LIMIT 1").get(ADMIN_EMAIL);

  if (existingUser) {
    db.prepare(`
      UPDATE users
      SET name = ?, role = 'admin', status = 'active', password_hash = ?
      WHERE id = ?
    `).run(ADMIN_NAME, passwordHash, existingUser.id);
  } else {
    const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1").get();
    if (existingAdmin) {
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, role = 'admin', status = 'active', password_hash = ?
        WHERE id = ?
      `).run(ADMIN_NAME, ADMIN_EMAIL, passwordHash, existingAdmin.id);
    } else {
      db.prepare(`
        INSERT INTO users (id, name, email, role, status, goal, region, color, password_hash, created_at)
        VALUES (?, ?, ?, 'admin', 'active', 0, '', 'blue-bg', ?, ?)
      `).run(crypto.randomUUID(), ADMIN_NAME, ADMIN_EMAIL, passwordHash, now);
    }
  }

  db.prepare("DELETE FROM sessions").run();
  console.log(`Administrador redefinido por ADMIN_FORCE_RESET: ${ADMIN_EMAIL}`);
}

function seedDemoData(now) {
  const demoUsers = [
    ["Ana Martins", "ana@guerabrasil.local", "sales", 80000, "São Paulo", "blue-bg"],
    ["João Lima", "joao@guerabrasil.local", "sales", 70000, "Paraná", "yellow-bg"],
    ["Carla Souza", "carla@guerabrasil.local", "sales", 60000, "Interior de São Paulo", "green-bg"]
  ];
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email, role, status, goal, region, color, password_hash, created_at)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
  `);
  for (const [name, email, role, goal, region, color] of demoUsers) {
    insertUser.run(crypto.randomUUID(), name, email, role, goal, region, color, hashPassword(crypto.randomBytes(24).toString("hex")), now);
  }

  const leads = [
    ["l1", "Transportadora Horizonte", "Marcelo Nunes", "Seguro Frota", 96000, "João Lima", "Negociação", "Indicação", "São Paulo/SP", "Ligar para Marcelo", isoOffset(1, 9, 30), -20, "Cliente avaliando cobertura para 18 veículos."],
    ["l2", "Grupo Santa Clara", "Paula Mendes", "Seguro Saúde", 72000, "Ana Martins", "Proposta", "Prospecção", "Curitiba/PR", "Reunião de apresentação", isoOffset(0, 16, 0), -14, "Proposta enviada para 62 vidas."],
    ["l3", "Comercial Nova Era", "Ricardo Silva", "Seguro Empresarial", 44000, "Ana Martins", "Qualificação", "Revenda", "Londrina/PR", "Retorno pelo WhatsApp", isoOffset(0, 14, 30), -9, "Cliente pediu simulação adicional."],
    ["l4", "Condomínio Vista Bela", "Fernanda Costa", "Seguro Condomínio", 43000, "Carla Souza", "Proposta", "Site", "Campinas/SP", "Enviar proposta de renovação", isoOffset(1, 11, 0), -24, "Apólice vence em 20 dias."],
    ["l5", "Logística Bandeirantes", "Carlos Eduardo", "Seguro Frota", 48000, "João Lima", "Novo lead", "Indicação", "Maringá/PR", "Primeiro contato", isoOffset(2, 10, 0), -2, "Indicação recebida de parceiro."],
    ["l6", "Clínica Sorriso Mais", "Juliana Prado", "Seguro Empresarial", 26000, "Ana Martins", "Novo lead", "Site", "Santos/SP", "Enviar apresentação", isoOffset(3, 9, 0), -1, "Contato chegou pelo formulário do site."],
    ["l7", "Mercado Bom Vizinho", "André Reis", "Seguro Patrimonial", 18000, "Carla Souza", "Novo lead", "Campanha", "Sorocaba/SP", "Ligar para o cliente", isoOffset(4, 15, 0), -3, "Lead da campanha de seguro empresarial."],
    ["l8", "Auto Peças Paraná", "Roberto Lima", "Seguro Frota", 32000, "João Lima", "Qualificação", "Indicação", "Ponta Grossa/PR", "Confirmar veículos", isoOffset(2, 14, 0), -16, "Aguardando relação atualizada da frota."],
    ["l9", "Construtora Aliança", "Mariana Freitas", "Seguro Garantia", 42000, "Ana Martins", "Negociação", "Revenda", "São Paulo/SP", "Revisar condições", isoOffset(1, 15, 30), -18, "Cliente solicitou ajuste no prazo."],
    ["l10", "Rede Farma Central", "Renata Alves", "Seguro Empresarial", 54000, "Ana Martins", "Fechado", "Campanha", "Ribeirão Preto/SP", "Implantação", isoOffset(5, 10, 0), -28, "Negócio fechado com vigência imediata."]
  ];
  const insertLead = db.prepare(`
    INSERT INTO leads (id, company, contact, phone, email, city, product, value, owner, stage, source, next_action, next_date, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of leads) {
    const [id, company, contact, product, value, owner, stage, source, city, nextAction, nextDate, offset, notes] = item;
    const createdAt = isoOffset(offset, 9, 0);
    insertLead.run(id, company, contact, "(11) 99999-0000", `${slug(company)}@exemplo.com.br`, city, product, value, owner, stage, source, nextAction, nextDate, notes, createdAt, createdAt);
  }

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, title, lead_id, owner, priority, due_at, notes, completed, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tasks = [
    ["t1", "Ligar para Marcelo", "l1", "João Lima", "high", isoOffset(0, 9, 30), "Confirmar dados da frota", 0],
    ["t2", "Enviar proposta de renovação", "l4", "Carla Souza", "medium", isoOffset(0, 11, 0), "Apólice vence em 20 dias", 0],
    ["t3", "Retorno pelo WhatsApp", "l3", "Ana Martins", "high", isoOffset(0, 14, 30), "Cliente pediu simulação adicional", 0],
    ["t4", "Reunião de apresentação", "l2", "Ana Martins", "low", isoOffset(0, 16, 0), "Apresentar opções para a diretoria", 0],
    ["t5", "Cobrar documentação", "l8", "João Lima", "high", isoOffset(-1, 10, 0), "Relação atualizada dos veículos", 0]
  ];
  for (const item of tasks) insertTask.run(...item, item[7] ? now : null, now);

  insertActivity("Ana Martins", "moveu a oportunidade para Proposta", "l2", minutesAgo(18));
  insertActivity("João Lima", "cadastrou o lead", "l5", minutesAgo(42));
  insertActivity("Carla Souza", "marcou uma tarefa como concluída", "l4", minutesAgo(75));
}

async function handleApi(request, response, url) {
  const method = request.method || "GET";
  if (method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) validateOrigin(request);

  if (url.pathname === "/api/health" && method === "GET") {
    sendJson(response, 200, { status: "ok", time: new Date().toISOString() });
    return;
  }
  if (url.pathname === "/api/auth/login" && method === "POST") {
    await login(request, response);
    return;
  }
  if (url.pathname === "/api/auth/logout" && method === "POST") {
    logout(request, response);
    return;
  }

  const user = authenticate(request);
  if (!user) {
    sendJson(response, 401, { error: "Sessão inválida ou expirada." });
    return;
  }

  if (url.pathname === "/api/auth/me" && method === "GET") {
    sendJson(response, 200, { user: publicUser(user) });
    return;
  }
  if (url.pathname === "/api/state" && method === "GET") {
    sendJson(response, 200, buildState(user));
    return;
  }
  if (url.pathname === "/api/users" && method === "POST") {
    requireRole(user, ["admin"]);
    await createUser(request, response);
    return;
  }
  if (url.pathname.startsWith("/api/users/") && method === "PUT") {
    requireRole(user, ["admin"]);
    await updateUser(request, response, url.pathname.split("/").pop());
    return;
  }
  if (url.pathname === "/api/leads" && method === "POST") {
    await createLead(request, response, user);
    return;
  }
  if (url.pathname.startsWith("/api/leads/") && method === "PUT") {
    await updateLead(request, response, user, url.pathname.split("/").pop());
    return;
  }
  if (url.pathname.startsWith("/api/leads/") && method === "DELETE") {
    requireRole(user, ["admin"]);
    deleteLead(response, url.pathname.split("/").pop());
    return;
  }
  if (url.pathname === "/api/tasks" && method === "POST") {
    await createTask(request, response, user);
    return;
  }
  if (url.pathname.startsWith("/api/tasks/") && method === "PUT") {
    await updateTask(request, response, user, url.pathname.split("/").pop());
    return;
  }
  if (url.pathname === "/api/activities" && method === "POST") {
    await createActivity(request, response, user);
    return;
  }
  if (url.pathname === "/api/backup" && method === "GET") {
    requireRole(user, ["admin"]);
    sendJson(response, 200, buildState(user), {
      "Content-Disposition": `attachment; filename="backup-crm-guerra-brasil-${dateStamp()}.json"`
    });
    return;
  }
  if (url.pathname === "/api/admin/backup" && method === "POST") {
    requireRole(user, ["admin"]);
    const backupPath = createDatabaseBackup();
    sendJson(response, 201, { ok: true, file: path.basename(backupPath) });
    return;
  }
  sendJson(response, 404, { error: "Rota não encontrada." });
}

async function login(request, response) {
  const ip = request.socket.remoteAddress || "unknown";
  const attempt = loginAttempts.get(ip);
  if (attempt && attempt.blockedUntil > Date.now()) {
    sendJson(response, 429, { error: "Muitas tentativas. Aguarde alguns minutos." });
    return;
  }
  const body = await readJson(request);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE email = ? LIMIT 1").get(email);
  if (!user || user.status !== "active" || !verifyPassword(password, user.password_hash)) {
    const failures = (attempt?.failures || 0) + 1;
    loginAttempts.set(ip, { failures, blockedUntil: failures >= 5 ? Date.now() + 10 * 60 * 1000 : 0 });
    sendJson(response, 401, { error: "E-mail ou senha inválidos." });
    return;
  }
  loginAttempts.delete(ip);
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_HOURS * 60 * 60 * 1000);
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .run(tokenHash, user.id, expires.toISOString(), now.toISOString());
  db.prepare("UPDATE users SET last_access = ? WHERE id = ?").run(now.toISOString(), user.id);
  setSessionCookie(response, token, expires);
  sendJson(response, 200, { user: publicUser({ ...user, last_access: now.toISOString() }) });
}

function logout(request, response) {
  const token = parseCookies(request.headers.cookie || "").crm_session;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  response.setHeader("Set-Cookie", `crm_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${IS_PRODUCTION ? "; Secure" : ""}`);
  sendJson(response, 200, { ok: true });
}

function authenticate(request) {
  const token = parseCookies(request.headers.cookie || "").crm_session;
  if (!token) return null;
  const now = new Date().toISOString();
  return db.prepare(`
    SELECT users.* FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.status = 'active'
    LIMIT 1
  `).get(sha256(token), now) || null;
}

function buildState(user) {
  const visibility = user.role === "sales" ? " WHERE owner = ?" : "";
  const args = user.role === "sales" ? [user.name] : [];
  const leads = db.prepare(`SELECT * FROM leads${visibility} ORDER BY updated_at DESC`).all(...args).map(mapLead);
  const tasks = db.prepare(`SELECT * FROM tasks${visibility} ORDER BY due_at ASC`).all(...args).map(mapTask);
  const leadIds = new Set(leads.map(item => item.id));
  const activities = db.prepare("SELECT * FROM activities ORDER BY created_at DESC LIMIT 500").all()
    .filter(item => !item.lead_id || leadIds.has(item.lead_id))
    .map(mapActivity);
  const users = user.role === "admin"
    ? db.prepare("SELECT * FROM users ORDER BY role, name").all()
    : user.role === "manager"
      ? db.prepare("SELECT * FROM users WHERE status = 'active' ORDER BY role, name").all()
      : [user];
  const team = users.filter(item => item.role !== "admin").map(publicUser);
  return {
    version: 3,
    user: publicUser(user),
    permissions: permissionsFor(user),
    team,
    leads,
    tasks,
    activities
  };
}

async function createUser(request, response) {
  const body = await readJson(request);
  const user = validatedUserInput(body, true);
  const id = crypto.randomUUID();
  try {
    db.prepare(`
      INSERT INTO users (id, name, email, phone, role, status, goal, region, color, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, user.name, user.email, user.phone, user.role, user.status, user.goal, user.region, user.color, hashPassword(user.password), new Date().toISOString());
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint failed")) throw httpError(409, "Este e-mail já está cadastrado.");
    throw error;
  }
  sendJson(response, 201, { user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id)) });
}

async function updateUser(request, response, id) {
  const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!existing) throw httpError(404, "Usuário não encontrado.");
  const body = await readJson(request);
  const user = validatedUserInput({ ...existing, ...body, password: body.password || "" }, false);
  if (existing.role === "admin" && user.status !== "active") throw httpError(400, "O administrador principal não pode ser desativado.");
  const passwordHash = user.password ? hashPassword(user.password) : existing.password_hash;
  try {
    db.prepare(`
      UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ?, goal = ?, region = ?, color = ?, password_hash = ?
      WHERE id = ?
    `).run(user.name, user.email, user.phone, user.role, user.status, user.goal, user.region, user.color, passwordHash, id);
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint failed")) throw httpError(409, "Este e-mail já está cadastrado.");
    throw error;
  }
  if (existing.name !== user.name) {
    db.prepare("UPDATE leads SET owner = ? WHERE owner = ?").run(user.name, existing.name);
    db.prepare("UPDATE tasks SET owner = ? WHERE owner = ?").run(user.name, existing.name);
  }
  sendJson(response, 200, { user: publicUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id)) });
}

async function createLead(request, response, user) {
  const body = await readJson(request);
  const item = validatedLeadInput(body);
  if (user.role === "sales") item.owner = user.name;
  ensureOwnerExists(item.owner);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO leads (id, company, contact, phone, email, city, product, value, owner, stage, source, next_action, next_date, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, item.company, item.contact, item.phone, item.email, item.city, item.product, item.value, item.owner, item.stage, item.source, item.nextAction, item.nextDate, item.notes, now, now);
  insertActivity(user.name, "cadastrou o lead", id, now);
  sendJson(response, 201, { lead: mapLead(db.prepare("SELECT * FROM leads WHERE id = ?").get(id)) });
}

async function updateLead(request, response, user, id) {
  const existing = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
  if (!existing) throw httpError(404, "Lead não encontrado.");
  ensureLeadAccess(user, existing);
  const body = await readJson(request);
  const item = validatedLeadInput({ ...mapLead(existing), ...body });
  if (user.role === "sales") item.owner = user.name;
  ensureOwnerExists(item.owner);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE leads SET company = ?, contact = ?, phone = ?, email = ?, city = ?, product = ?, value = ?, owner = ?, stage = ?,
      source = ?, next_action = ?, next_date = ?, notes = ?, updated_at = ? WHERE id = ?
  `).run(item.company, item.contact, item.phone, item.email, item.city, item.product, item.value, item.owner, item.stage, item.source, item.nextAction, item.nextDate, item.notes, now, id);
  const action = existing.stage !== item.stage ? `moveu a oportunidade para ${item.stage}` : "atualizou o lead";
  insertActivity(user.name, action, id, now);
  sendJson(response, 200, { lead: mapLead(db.prepare("SELECT * FROM leads WHERE id = ?").get(id)) });
}

function deleteLead(response, id) {
  const result = db.prepare("DELETE FROM leads WHERE id = ?").run(id);
  if (!result.changes) throw httpError(404, "Lead não encontrado.");
  sendJson(response, 200, { ok: true });
}

async function createTask(request, response, user) {
  const body = await readJson(request);
  const lead = db.prepare("SELECT * FROM leads WHERE id = ?").get(String(body.leadId || ""));
  if (!lead) throw httpError(400, "Lead vinculado inválido.");
  ensureLeadAccess(user, lead);
  const item = validatedTaskInput(body);
  if (user.role === "sales") item.owner = user.name;
  ensureOwnerExists(item.owner);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO tasks (id, title, lead_id, owner, priority, due_at, notes, completed, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)
  `).run(id, item.title, item.leadId, item.owner, item.priority, item.dueAt, item.notes, now);
  insertActivity(user.name, "criou uma tarefa de follow-up", item.leadId, now);
  sendJson(response, 201, { task: mapTask(db.prepare("SELECT * FROM tasks WHERE id = ?").get(id)) });
}

async function updateTask(request, response, user, id) {
  const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  if (!existing) throw httpError(404, "Tarefa não encontrada.");
  if (user.role === "sales" && existing.owner !== user.name) throw httpError(403, "Acesso não autorizado.");
  const body = await readJson(request);
  const completed = body.completed === undefined ? Boolean(existing.completed) : Boolean(body.completed);
  const completedAt = completed ? (existing.completed_at || new Date().toISOString()) : null;
  db.prepare("UPDATE tasks SET completed = ?, completed_at = ? WHERE id = ?").run(completed ? 1 : 0, completedAt, id);
  insertActivity(user.name, completed ? "marcou uma tarefa como concluída" : "reabriu uma tarefa", existing.lead_id, new Date().toISOString());
  sendJson(response, 200, { task: mapTask(db.prepare("SELECT * FROM tasks WHERE id = ?").get(id)) });
}

async function createActivity(request, response, user) {
  const body = await readJson(request);
  const leadId = String(body.leadId || "");
  const lead = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId);
  if (!lead) throw httpError(400, "Lead inválido.");
  ensureLeadAccess(user, lead);
  const type = cleanText(body.type, 40) || "Interação";
  const note = cleanText(body.note, 1000);
  if (!note) throw httpError(400, "Informe o conteúdo da interação.");
  const now = new Date().toISOString();
  insertActivity(user.name, `registrou ${type.toLowerCase()}: ${note}`, leadId, now);
  db.prepare("UPDATE leads SET updated_at = ? WHERE id = ?").run(now, leadId);
  sendJson(response, 201, { ok: true });
}

function validatedUserInput(body, requirePassword) {
  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 160).toLowerCase();
  const password = String(body.password || "");
  const role = ["admin", "manager", "sales"].includes(body.role) ? body.role : "sales";
  const status = ["active", "inactive"].includes(body.status) ? body.status : "active";
  if (!name || !email.includes("@")) throw httpError(400, "Nome e e-mail válidos são obrigatórios.");
  if (requirePassword && password.length < 10) throw httpError(400, "A senha deve ter pelo menos 10 caracteres.");
  if (password && password.length < 10) throw httpError(400, "A senha deve ter pelo menos 10 caracteres.");
  return {
    name, email, password, role, status,
    phone: cleanText(body.phone, 40),
    goal: Math.max(0, Number(body.goal) || 0),
    region: cleanText(body.region, 120),
    color: ["blue-bg", "yellow-bg", "green-bg"].includes(body.color) ? body.color : "blue-bg"
  };
}

function validatedLeadInput(body) {
  const company = cleanText(body.company, 180);
  const contact = cleanText(body.contact, 160);
  const owner = cleanText(body.owner, 120);
  const stage = ["Novo lead", "Qualificação", "Proposta", "Negociação", "Fechado"].includes(body.stage) ? body.stage : "Novo lead";
  if (!company || !contact || !owner) throw httpError(400, "Cliente, contato e responsável são obrigatórios.");
  return {
    company, contact, owner, stage,
    phone: cleanText(body.phone, 40),
    email: cleanText(body.email, 160),
    city: cleanText(body.city, 120),
    product: cleanText(body.product, 120),
    value: Math.max(0, Number(body.value) || 0),
    source: cleanText(body.source, 80),
    nextAction: cleanText(body.nextAction, 200),
    nextDate: cleanText(body.nextDate, 40),
    notes: cleanText(body.notes, 3000)
  };
}

function validatedTaskInput(body) {
  const title = cleanText(body.title, 180);
  const leadId = cleanText(body.leadId, 80);
  const owner = cleanText(body.owner, 120);
  const priority = ["high", "medium", "low"].includes(body.priority) ? body.priority : "medium";
  const dueAt = cleanText(body.dueAt, 40);
  if (!title || !leadId || !owner || !dueAt) throw httpError(400, "Título, lead, responsável e vencimento são obrigatórios.");
  return { title, leadId, owner, priority, dueAt, notes: cleanText(body.notes, 1000) };
}

function mapLead(row) {
  return {
    id: row.id, company: row.company, contact: row.contact, phone: row.phone, email: row.email, city: row.city,
    product: row.product, value: row.value, owner: row.owner, stage: row.stage, source: row.source,
    nextAction: row.next_action, nextDate: row.next_date, notes: row.notes, createdAt: row.created_at, updatedAt: row.updated_at
  };
}

function mapTask(row) {
  return {
    id: row.id, title: row.title, leadId: row.lead_id, owner: row.owner, priority: row.priority, dueAt: row.due_at,
    notes: row.notes, completed: Boolean(row.completed), completedAt: row.completed_at, createdAt: row.created_at
  };
}

function mapActivity(row) {
  return { id: row.id, actor: row.actor, action: row.action, leadId: row.lead_id, createdAt: row.created_at };
}

function publicUser(user) {
  return {
    id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status,
    goal: Number(user.goal) || 0, region: user.region, color: user.color, createdAt: user.created_at, lastAccess: user.last_access
  };
}

function permissionsFor(user) {
  return {
    role: user.role,
    canManageUsers: user.role === "admin",
    canDeleteLeads: user.role === "admin",
    canViewTeam: user.role !== "sales",
    canViewAllLeads: user.role !== "sales",
    canRedistributeLeads: ["admin", "manager"].includes(user.role)
  };
}

function ensureLeadAccess(user, lead) {
  if (user.role === "sales" && lead.owner !== user.name) throw httpError(403, "Acesso não autorizado.");
}

function ensureOwnerExists(owner) {
  const found = db.prepare("SELECT id FROM users WHERE name = ? AND status = 'active' LIMIT 1").get(owner);
  if (!found) throw httpError(400, "Responsável inválido ou inativo.");
}

function requireRole(user, allowed) {
  if (!allowed.includes(user.role)) throw httpError(403, "Acesso não autorizado.");
}

function insertActivity(actor, action, leadId, createdAt) {
  db.prepare("INSERT INTO activities (id, actor, action, lead_id, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(crypto.randomUUID(), actor, action, leadId || null, createdAt || new Date().toISOString());
}

function createDatabaseBackup() {
  const target = path.join(BACKUP_DIR, `crm-${dateStamp()}-${Date.now()}.sqlite`);
  db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  const cutoff = Date.now() - BACKUP_RETENTION_DAYS * 86400000;
  for (const file of fs.readdirSync(BACKUP_DIR)) {
    const filePath = path.join(BACKUP_DIR, file);
    if (file.endsWith(".sqlite") && fs.statSync(filePath).mtimeMs < cutoff) fs.rmSync(filePath);
  }
  return target;
}

function serveStatic(response, pathname) {
  const filename = staticFiles.get(pathname);
  if (!filename) {
    sendJson(response, 404, { error: "Arquivo não encontrado." });
    return;
  }
  const filePath = path.join(ROOT, filename);
  const extension = path.extname(filename);
  const cacheControl = filename === "index.html" || filename === "sw.js" ? "no-cache" : "public, max-age=3600";
  response.writeHead(200, {
    "Content-Type": mimeTypes[extension] || "application/octet-stream",
    "Cache-Control": cacheControl
  });
  fs.createReadStream(filePath).pipe(response);
}

function setSecurityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  if (IS_PRODUCTION) response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
}

function validateOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return;
  const host = request.headers.host;
  try {
    if (!host || new URL(origin).host !== host) throw httpError(403, "Origem não autorizada.");
  } catch (error) {
    if (error.status) throw error;
    throw httpError(403, "Origem não autorizada.");
  }
}

function sendJson(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw httpError(413, "Conteúdo muito grande.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw httpError(400, "JSON inválido.");
  }
}

function setSessionCookie(response, token, expires) {
  response.setHeader("Set-Cookie", `crm_session=${token}; HttpOnly; Path=/; SameSite=Lax; Expires=${expires.toUTCString()}${IS_PRODUCTION ? "; Secure" : ""}`);
}

function parseCookies(header) {
  return Object.fromEntries(header.split(";").map(item => item.trim()).filter(Boolean).map(item => {
    const index = item.indexOf("=");
    return [item.slice(0, index), decodeURIComponent(item.slice(index + 1))];
  }));
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || "").split(":");
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function cleanText(value, maxLength) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function slug(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
}

function dateStamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function isoOffset(days, hour, minute) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60000).toISOString();
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

process.on("uncaughtException", error => console.error("Erro não tratado:", error));
process.on("unhandledRejection", error => console.error("Promessa rejeitada:", error));

export { db, server };
