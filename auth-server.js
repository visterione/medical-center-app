// auth-server.js
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import sqlite3 from "sqlite3";
import crypto from "crypto";
import { open } from "sqlite";

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: "5mb" }));

let db;

async function initDB() {
  db = await open({
    filename: "./users.db",
    driver: sqlite3.Database,
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login TEXT UNIQUE,
      name TEXT,
      role TEXT,
      salt TEXT,
      passwordHash TEXT,
      phone TEXT,
      workplace TEXT,
      address TEXT,
      requisites TEXT,
      description TEXT
    )
  `);

  await ensureUserColumns();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id TEXT UNIQUE,
      patient_last_name TEXT,
      patient_first_name TEXT,
      patient_third_name TEXT,
      patient_birth_date TEXT,
      services TEXT,
      created_at TEXT,
      created_by TEXT,
      created_by_login TEXT,
      status TEXT DEFAULT 'created'
    )
  `);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      date_from TEXT,
      date_to TEXT,
      filters TEXT,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await ensureAdminUser();
  await ensureDoctorBonusesTable();
}

async function ensureUserColumns() {
  const requiredColumns = ["phone", "workplace", "address", "requisites", "description"];
  try {
    const columns = await db.all("PRAGMA table_info(users)");
    const existing = new Set(columns.map((column) => column.name));
    for (const name of requiredColumns) {
      if (!existing.has(name)) {
        await db.run(`ALTER TABLE users ADD COLUMN ${name} TEXT`);
      }
    }
  } catch (error) {
    console.error("Failed to ensure user columns:", error);
  }
}

async function ensureAdminUser() {
  const admin = await db.get("SELECT * FROM users WHERE login = ?", ["admin"]);
  if (admin) {
    return;
  }

  const salt = generateSalt();
  const passwordHash = hashPassword("admin123", salt);

  await db.run(
    `INSERT INTO users (login, name, role, salt, passwordHash, phone, workplace, address, requisites, description)
     VALUES (?, ?, ?, ?, ?, '', '', '', '', '')`,
    ["admin", "Администратор системы", "admin", salt, passwordHash]
  );

  console.log("✔ Added default admin user (login: admin, password: admin123)");
}

async function ensureDoctorBonusesTable() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS doctor_bonuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL,
      row_id TEXT,
      doctor_name TEXT NOT NULL,
      doctor_name_normalized TEXT,
      user_id INTEGER,
      user_login TEXT,
      bonus_value REAL NOT NULL DEFAULT 0,
      bonus_text TEXT,
      reference_date TEXT NOT NULL,
      month_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(report_id) REFERENCES reports(id)
    )
  `);

  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_doctor_bonuses_report
    ON doctor_bonuses(report_id)
  `);
  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_doctor_bonuses_user_month
    ON doctor_bonuses(user_id, month_key)
  `);
  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_doctor_bonuses_doctor_month
    ON doctor_bonuses(doctor_name_normalized, month_key)
  `);
}

function hashPassword(password, salt) {
  return crypto.createHash("sha256").update(`${password}${salt}`).digest("hex");
}

function generateSalt() {
  return crypto.randomBytes(16).toString("hex");
}

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

function safeJsonParse(value, fallback = null) {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  try {
    if (typeof value === "string") {
      return JSON.parse(value);
    }
    return value;
  } catch {
    return fallback;
  }
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    login: row.login,
    name: row.name ?? "",
    role: row.role ?? "",
    phone: row.phone ?? "",
    workplace: row.workplace ?? "",
    address: row.address ?? "",
    requisites: row.requisites ?? "",
    description: row.description ?? "",
  };
}

function mapAppointment(row) {
  if (!row) return null;
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    patientData: {
      lastName: row.patient_last_name ?? "",
      firstName: row.patient_first_name ?? "",
      thirdName: row.patient_third_name ?? "",
      birthDate: row.patient_birth_date ?? "",
    },
    services: safeJsonParse(row.services, []),
    createdAt: row.created_at,
    createdBy: row.created_by ?? "",
    createdByLogin: row.created_by_login ?? "",
    status: row.status ?? "created",
  };
}

function mapReport(row, { includePayload = false } = {}) {
  if (!row) return null;
  const base = {
    id: row.id,
    title: row.title,
    type: row.type,
    dateFrom: row.date_from ?? "",
    dateTo: row.date_to ?? "",
    filters: safeJsonParse(row.filters, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includePayload) {
    base.payload = safeJsonParse(row.payload, {});
  }

  return base;
}

function normalizePersonLabel(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

function parseBonusValue(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    return raw;
  }
  const text = String(raw).trim();
  if (!text) return null;
  let normalized = text.replace(/[^0-9,.-]/g, "");
  normalized = normalized.replace(/,/g, ".");
  if (!normalized || normalized === "-" || normalized === "." || normalized === "-." || normalized === ".-") {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return value;
}

function parseDateValue(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function resolveBonusReferenceDate(dateFrom, dateTo, payload) {
  const fallback = new Date();
  const candidates = [
    dateTo,
    payload && payload.filters ? payload.filters.dateTo : null,
    dateFrom,
    payload && payload.filters ? payload.filters.dateFrom : null,
    payload ? payload.generatedAt : null,
    fallback.toISOString(),
  ];
  for (const candidate of candidates) {
    const parsed = parseDateValue(candidate);
    if (parsed) return parsed;
  }
  return fallback;
}

function monthKeyFromDate(date) {
  const target = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  if (Number.isNaN(target.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
}

function monthRangeFromKey(monthKey) {
  if (typeof monthKey !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    const now = new Date();
    const fallbackStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const fallbackEnd = new Date(fallbackStart);
    fallbackEnd.setMonth(fallbackEnd.getMonth() + 1);
    return { from: fallbackStart.toISOString(), to: fallbackEnd.toISOString() };
  }
  const parts = monthKey.split("-");
  const start = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

async function syncDoctorBonusesForReport(reportId, options = {}) {
  const { type, payload, dateFrom, dateTo } = options;
  if (!reportId) return;

  const isPeriodReport = type === "period" && payload && payload.type === "period";
  if (!isPeriodReport || typeof payload !== "object" || payload === null) {
    await db.run("DELETE FROM doctor_bonuses WHERE report_id = ?", [reportId]);
    return;
  }

  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) {
    await db.run("DELETE FROM doctor_bonuses WHERE report_id = ?", [reportId]);
    return;
  }

  const referenceDate = resolveBonusReferenceDate(dateFrom, dateTo, payload);
  const referenceIso = referenceDate.toISOString();
  const monthKey = monthKeyFromDate(referenceDate);
  const nowIso = new Date().toISOString();

  const users = await db.all("SELECT id, login, name FROM users");
  const usersByName = new Map();
  const usersByLogin = new Map();
  users.forEach((user) => {
    const normalizedName = normalizePersonLabel(user.name);
    if (normalizedName) {
      usersByName.set(normalizedName, user);
    }
    const normalizedLogin = normalizePersonLabel(user.login);
    if (normalizedLogin) {
      usersByLogin.set(normalizedLogin, user);
    }
  });

  await db.run("DELETE FROM doctor_bonuses WHERE report_id = ?", [reportId]);

  const stmt = await db.prepare(`
    INSERT INTO doctor_bonuses (
      report_id,
      row_id,
      doctor_name,
      doctor_name_normalized,
      user_id,
      user_login,
      bonus_value,
      bonus_text,
      reference_date,
      month_key,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  try {
    for (const row of rows) {
      const rowData = (row && row.data) || {};
      const doctorRaw =
        rowData.doctor ??
        (row ? row.doctor : null) ??
        rowData.doctor_name ??
        (row ? row.doctor_name : null) ??
        "";
      const doctorName = String(doctorRaw ?? "").trim();
      if (!doctorName) continue;

      const bonusRaw = rowData.bonus ?? (row ? row.bonus : null) ?? "";
      const bonusValue = parseBonusValue(bonusRaw);
      if (bonusValue === null) continue;

      const normalizedDoctor = normalizePersonLabel(doctorName);
      const matchedUser =
        (normalizedDoctor && (usersByName.get(normalizedDoctor) || usersByLogin.get(normalizedDoctor))) ||
        null;

      const bonusText =
        typeof bonusRaw === "string"
          ? bonusRaw
          : bonusRaw === undefined || bonusRaw === null
            ? ""
            : String(bonusRaw);

      await stmt.run(
        reportId,
        row && row.id !== undefined && row.id !== null ? String(row.id) : null,
        doctorName,
        normalizedDoctor || null,
        matchedUser ? matchedUser.id : null,
        matchedUser ? matchedUser.login : null,
        bonusValue,
        bonusText,
        referenceIso,
        monthKey,
        nowIso
      );
    }
  } finally {
    await stmt.finalize();
  }
}

app.post("/api/login", async (req, res) => {
  const { login, password } = req.body || {};
  if (!login || !password) {
    return res.json({ success: false, message: "Логин и пароль обязательны" });
  }

  try {
    const user = await db.get("SELECT * FROM users WHERE login = ?", [login]);
    if (!user) {
      return res.json({ success: false, message: "Неверный логин или пароль" });
    }

    const candidateHash = hashPassword(password, user.salt || "");
    if (candidateHash !== user.passwordHash) {
      return res.json({ success: false, message: "Неверный логин или пароль" });
    }

    const token = generateToken();
    res.json({
      success: true,
      data: {
        token,
        user: mapUser(user),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/register", async (req, res) => {
  const { login, password, name, role, phone, workplace, address, requisites, description } = req.body || {};
  if (!login || !password || !name) {
    return res.json({ success: false, message: "Не заполнены обязательные поля" });
  }

  try {
    const existing = await db.get("SELECT id FROM users WHERE login = ?", [login]);
    if (existing) {
      return res.json({ success: false, message: "Пользователь с таким логином уже существует" });
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);

    await db.run(
      `INSERT INTO users (login, name, role, salt, passwordHash, phone, workplace, address, requisites, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        login,
        name,
        role || "operator",
        salt,
        passwordHash,
        phone || "",
        workplace || "",
        address || "",
        requisites || "",
        description || "",
      ]
    );

    const created = await db.get("SELECT * FROM users WHERE login = ?", [login]);
    res.json({ success: true, user: mapUser(created) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/users", async (_req, res) => {
  try {
    const rows = await db.all("SELECT * FROM users ORDER BY id ASC");
    res.json({ success: true, users: rows.map(mapUser) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/users", async (req, res) => {
  const { login, password, name, role, phone, workplace, address, requisites, description } = req.body || {};
  if (!login || !password || !name) {
    return res.json({ success: false, message: "Заполните обязательные поля" });
  }

  try {
    const existing = await db.get("SELECT id FROM users WHERE login = ?", [login]);
    if (existing) {
      return res.json({ success: false, message: "Логин уже занят" });
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);

    await db.run(
      `INSERT INTO users (login, name, role, salt, passwordHash, phone, workplace, address, requisites, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        login,
        name,
        role || "operator",
        salt,
        passwordHash,
        phone || "",
        workplace || "",
        address || "",
        requisites || "",
        description || "",
      ]
    );

    const created = await db.get("SELECT * FROM users WHERE login = ?", [login]);
    res.json({ success: true, user: mapUser(created) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.put("/api/users/:id", async (req, res) => {
  const { id } = req.params;
  const { name, role, phone, workplace, address, requisites, description, password, login } = req.body || {};

  try {
    const existing = await db.get("SELECT * FROM users WHERE id = ?", [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Пользователь не найден" });
    }

    const fields = [];
    const values = [];

    if (name !== undefined) {
      fields.push("name = ?");
      values.push(name);
    }
    if (role !== undefined) {
      fields.push("role = ?");
      values.push(role);
    }
    if (phone !== undefined) {
      fields.push("phone = ?");
      values.push(phone);
    }
    if (workplace !== undefined) {
      fields.push("workplace = ?");
      values.push(workplace);
    }
    if (address !== undefined) {
      fields.push("address = ?");
      values.push(address);
    }
    if (requisites !== undefined) {
      fields.push("requisites = ?");
      values.push(requisites);
    }
    if (description !== undefined) {
      fields.push("description = ?");
      values.push(description);
    }

    if (login !== undefined) {
      const trimmedLogin = typeof login === "string" ? login.trim() : "";
      if (!trimmedLogin) {
        return res.status(400).json({ success: false, message: "Логин не может быть пустым" });
      }
      if (trimmedLogin !== existing.login) {
        const duplicate = await db.get("SELECT id FROM users WHERE login = ?", [trimmedLogin]);
        if (duplicate) {
          return res.status(400).json({ success: false, message: "Логин уже занят" });
        }
      }
      fields.push("login = ?");
      values.push(trimmedLogin);
    }

    if (typeof password === "string" && password.trim() !== "") {
      const salt = generateSalt();
      const passwordHash = hashPassword(password, salt);
      fields.push("salt = ?");
      values.push(salt);
      fields.push("passwordHash = ?");
      values.push(passwordHash);
    }

    if (fields.length === 0) {
      return res.json({ success: false, message: "Нет данных для обновления" });
    }

    values.push(id);
    await db.run(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, values);

    const updated = await db.get("SELECT * FROM users WHERE id = ?", [id]);
    res.json({ success: true, user: mapUser(updated) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.delete("/api/users/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.run("DELETE FROM users WHERE id = ?", [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Пользователь не найден" });
    }
    res.json({ success: true, message: "Пользователь удален" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/appointments", async (_req, res) => {
  try {
    const rows = await db.all("SELECT * FROM appointments ORDER BY id DESC");
    res.json({ success: true, appointments: rows.map(mapAppointment) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/appointments", async (req, res) => {
  const { appointmentId, patientData = {}, services = [], createdBy, createdByLogin, status } = req.body || {};

  try {
    const countRow = await db.get("SELECT COUNT(*) AS count FROM appointments");
    const nextNumber = String((countRow?.count ?? 0) + 1).padStart(7, "0");
    const generatedId = appointmentId || `#${nextNumber}`;

    const createdAt = new Date().toISOString();

    await db.run(
      `INSERT INTO appointments (
        appointment_id,
        patient_last_name,
        patient_first_name,
        patient_third_name,
        patient_birth_date,
        services,
        created_at,
        created_by,
        created_by_login,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        generatedId,
        patientData.lastName || "",
        patientData.firstName || "",
        patientData.thirdName || "",
        patientData.birthDate || "",
        JSON.stringify(Array.isArray(services) ? services : []),
        createdAt,
        createdBy || "",
        createdByLogin || "",
        status || "created",
      ]
    );

    const created = await db.get("SELECT * FROM appointments WHERE id = last_insert_rowid()");
    res.json({
      success: true,
      message: "Запись успешно создана",
      appointment: mapAppointment(created),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.delete("/api/appointments/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.run("DELETE FROM appointments WHERE id = ?", [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    res.json({ success: true, message: "Запись удалена" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.patch("/api/appointments/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!status) {
    return res.status(400).json({ success: false, message: "Статус не передан" });
  }

  try {
    const result = await db.run("UPDATE appointments SET status = ? WHERE id = ?", [status, id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    const updated = await db.get("SELECT * FROM appointments WHERE id = ?", [id]);
    res.json({ success: true, appointment: mapAppointment(updated) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/appointments/:id/confirm", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.run("UPDATE appointments SET status = 'confirmed' WHERE id = ?", [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    res.json({ success: true, message: "Запись подтверждена", status: "confirmed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/appointments/:id/unconfirm", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.run("UPDATE appointments SET status = 'created' WHERE id = ?", [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    res.json({ success: true, message: "Запись снята с подтверждения", status: "created" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/appointments/confirm", async (req, res) => {
  const { appointmentId } = req.body || {};
  if (!appointmentId) {
    return res.status(400).json({ success: false, message: "Не передан идентификатор записи" });
  }
  try {
    const result = await db.run("UPDATE appointments SET status = 'confirmed' WHERE appointment_id = ?", [appointmentId]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    res.json({ success: true, message: "Запись подтверждена", status: "confirmed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/appointments/unconfirm", async (req, res) => {
  const { appointmentId } = req.body || {};
  if (!appointmentId) {
    return res.status(400).json({ success: false, message: "Не передан идентификатор записи" });
  }
  try {
    const result = await db.run("UPDATE appointments SET status = 'created' WHERE appointment_id = ?", [appointmentId]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }
    res.json({ success: true, message: "Статус записи обновлен", status: "created" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.put("/api/appointments/:id", async (req, res) => {
  const { id } = req.params;
  const { patientData = {}, services, createdBy, createdByLogin, status } = req.body || {};

  try {
    const existing = await db.get("SELECT * FROM appointments WHERE id = ?", [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Запись не найдена" });
    }

    const fields = [];
    const values = [];

    if (patientData.lastName !== undefined) {
      fields.push("patient_last_name = ?");
      values.push(patientData.lastName);
    }
    if (patientData.firstName !== undefined) {
      fields.push("patient_first_name = ?");
      values.push(patientData.firstName);
    }
    if (patientData.thirdName !== undefined) {
      fields.push("patient_third_name = ?");
      values.push(patientData.thirdName);
    }
    if (patientData.birthDate !== undefined) {
      fields.push("patient_birth_date = ?");
      values.push(patientData.birthDate);
    }
    if (services !== undefined) {
      fields.push("services = ?");
      values.push(JSON.stringify(Array.isArray(services) ? services : []));
    }
    if (createdBy !== undefined) {
      fields.push("created_by = ?");
      values.push(createdBy);
    }
    if (createdByLogin !== undefined) {
      fields.push("created_by_login = ?");
      values.push(createdByLogin);
    }
    if (status !== undefined) {
      fields.push("status = ?");
      values.push(status);
    }

    if (fields.length === 0) {
      return res.json({ success: false, message: "Нет данных для обновления" });
    }

    values.push(id);
    await db.run(`UPDATE appointments SET ${fields.join(", ")} WHERE id = ?`, values);
    const updated = await db.get("SELECT * FROM appointments WHERE id = ?", [id]);
    res.json({ success: true, appointment: mapAppointment(updated) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/reports", async (_req, res) => {
  try {
    const rows = await db.all(`
      SELECT id, title, type, date_from, date_to, filters, created_at, updated_at
      FROM reports
      ORDER BY datetime(created_at) DESC, id DESC
    `);
    const reports = rows.map((row) => mapReport(row));
    res.json({ success: true, reports });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/reports/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const row = await db.get("SELECT * FROM reports WHERE id = ?", [id]);
    if (!row) {
      return res.status(404).json({ success: false, message: "Отчет не найден" });
    }
    res.json({ success: true, report: mapReport(row, { includePayload: true }) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post("/api/reports", async (req, res) => {
  const { title, type, dateFrom, dateTo, filters, payload } = req.body || {};
  if (!title || !type || !payload) {
    return res.status(400).json({ success: false, message: "Необходимо передать название, тип и данные отчета" });
  }

  try {
    const now = new Date().toISOString();
    const result = await db.run(
      `INSERT INTO reports (title, type, date_from, date_to, filters, payload, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        type,
        dateFrom || "",
        dateTo || "",
        filters ? JSON.stringify(filters) : "{}",
        JSON.stringify(payload),
        now,
        now,
      ]
    );

    await syncDoctorBonusesForReport(result.lastID, {
      type,
      payload,
      dateFrom,
      dateTo,
    });

    const created = await db.get("SELECT * FROM reports WHERE id = ?", [result.lastID]);
    res.json({ success: true, report: mapReport(created, { includePayload: true }) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.delete("/api/reports/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.run("DELETE FROM reports WHERE id = ?", [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Отчет не найден" });
    }
    await db.run("DELETE FROM doctor_bonuses WHERE report_id = ?", [id]);
    res.json({ success: true, message: "Отчет удален" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/doctor-bonuses/rating", async (req, res) => {
  try {
    const { month } = req.query || {};

    const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
    const targetMonth =
      typeof month === "string" && monthPattern.test(month)
        ? month
        : monthKeyFromDate(new Date());

    const rows = await db.all(
      `
      WITH base AS (
        SELECT
          doctor_name,
          COALESCE(doctor_name_normalized, doctor_name, '') AS normalized_key,
          bonus_value,
          report_id,
          user_id
        FROM doctor_bonuses
        WHERE month_key = ?
      ),
      aggregated AS (
        SELECT
          COALESCE(MAX(doctor_name), '') AS doctor_name,
          normalized_key,
          SUM(bonus_value) AS total_bonus,
          COUNT(*) AS entries_count,
          COUNT(DISTINCT report_id) AS reports_count,
          MAX(user_id) AS user_id
        FROM base
        GROUP BY normalized_key
      )
      SELECT
        aggregated.*,
        COALESCE(users.workplace, '') AS workplace
      FROM aggregated
      LEFT JOIN users ON users.id = aggregated.user_id
      ORDER BY total_bonus DESC, doctor_name ASC
    `,
      [targetMonth]
    );

    const usersList = await db.all(
      `SELECT id, login, name, workplace FROM users`
    );

    const usersById = new Map();
    const usersByLogin = new Map();
    const usersByName = new Map();

    usersList.forEach((user) => {
      if (!user || !user.id) return;
      usersById.set(user.id, user);
      const login = (user.login || "").trim().toLowerCase();
      if (login) {
        usersByLogin.set(login, user);
      }
      const normalizedName = normalizePersonLabel(user.name || "");
      if (normalizedName) {
        usersByName.set(normalizedName, user);
      }
    });

    const range = monthRangeFromKey(targetMonth);

    const ratingMap = new Map();
    let fallbackCounter = 0;

    const registerEntry = (key, entry = {}) => {
      const mapKey = key || `agg:${fallbackCounter++}`;
      const existing =
        ratingMap.get(mapKey) || {
          normalizedKey: mapKey,
          doctorName: "Не указан",
          totalBonus: 0,
          entriesCount: 0,
          reportsCount: 0,
          workplace: "",
          userId: null,
          servicesCount: 0,
          servicesTotal: 0,
        };
      const merged = { ...existing, ...entry };
      ratingMap.set(mapKey, merged);
      return merged;
    };

    rows.forEach((row) => {
      let finalKey = null;
      let resolvedUser = null;

      if (row.user_id && usersById.has(row.user_id)) {
        resolvedUser = usersById.get(row.user_id);
        finalKey = `user:${row.user_id}`;
      } else {
        const normalizedName = normalizePersonLabel(row.doctor_name || "");
        if (normalizedName && usersByName.has(normalizedName)) {
          resolvedUser = usersByName.get(normalizedName);
          finalKey = `user:${resolvedUser.id}`;
        } else {
          const lowerTitle = (row.doctor_name || "").trim().toLowerCase();
          if (lowerTitle && usersByLogin.has(lowerTitle)) {
            resolvedUser = usersByLogin.get(lowerTitle);
            finalKey = `user:${resolvedUser.id}`;
          }
        }
      }

      if (!finalKey) {
        finalKey =
          (row.normalized_key && row.normalized_key.trim().toLowerCase()) ||
          normalizePersonLabel(row.doctor_name) ||
          `agg:${fallbackCounter++}`;
      }

      const entry = registerEntry(finalKey, {
        doctorName: row.doctor_name || "Не указан",
        totalBonus: Number(row.total_bonus || 0),
        entriesCount: Number(row.entries_count || 0),
        reportsCount: Number(row.reports_count || 0),
        workplace: row.workplace || "",
        userId: row.user_id || null,
      });
      if (resolvedUser) {
        entry.doctorName = resolvedUser.name || resolvedUser.login || entry.doctorName;
        entry.workplace = resolvedUser.workplace || entry.workplace;
        entry.userId = resolvedUser.id;
        ratingMap.set(finalKey, entry);
      }
    });

    usersList.forEach((user) => {
      const name = (user?.name || "").trim();
      const login = (user?.login || "").trim();
      const preferredLabel = name || login;
      if (!preferredLabel) return;

      const normalizedLogin = (login || "").trim().toLowerCase();
      const normalizedName = normalizePersonLabel(name);

      const normalizedKey = `user:${user.id}`;

      const existing = registerEntry(normalizedKey, {});
      if (!existing.userId) {
        existing.userId = user.id;
      }
      if (!existing.workplace) {
        existing.workplace = user.workplace || "";
      }
      if (!existing.doctorName || existing.doctorName === "Не указан") {
        existing.doctorName = preferredLabel;
      }
      ratingMap.set(normalizedKey, existing);
    });

    const parseServicesBlob = (raw) => {
      if (!raw) return [];
      if (Array.isArray(raw)) return raw;
      if (typeof raw === "string") {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
      return [];
    };

    const parseMoneyValue = (value) => {
      if (typeof value === "number" && Number.isFinite(value)) {
        return value;
      }
      if (typeof value === "string") {
        const normalized = value.replace(/\s+/g, "").replace(/[^0-9,.-]/g, "").replace(/,/g, ".");
        if (!normalized) return 0;
        const num = Number(normalized);
        return Number.isFinite(num) ? num : 0;
      }
      return 0;
    };

    const deriveDoctorIdentity = (service, appointment) => {
      const nameCandidates = [
        service?.doctor?.name,
        service?.doctor_name,
        service?.doctorName,
        service?.doctorFullName,
      ];
      const loginCandidates = [
        service?.doctor?.login,
        service?.doctor_login,
        service?.doctorLogin,
        appointment?.created_by_login,
      ];

      let label = "";
      let normalizedKey = null;
      let matchedUser = null;

      for (const candidate of nameCandidates) {
        const trimmed = (candidate || "").trim();
        if (!trimmed) continue;
        const normalized = normalizePersonLabel(trimmed);
        if (normalized) {
          normalizedKey = normalized;
          label = trimmed;
          if (usersByName.has(normalized)) {
            matchedUser = usersByName.get(normalized);
          }
          break;
        }
      }

      if (!normalizedKey) {
        for (const candidate of loginCandidates) {
          const trimmed = (candidate || "").trim();
          if (!trimmed) continue;
          const loginKey = trimmed.toLowerCase();
          normalizedKey = normalizePersonLabel(trimmed) || loginKey;
          if (usersByLogin.has(loginKey)) {
            matchedUser = usersByLogin.get(loginKey);
            normalizedKey = `user:${matchedUser.id}`;
            label = matchedUser.name || trimmed;
            break;
          }
          if (!label) {
            label = trimmed;
          }
          break;
        }
      }

      if (!normalizedKey) {
        const fallback = (appointment?.created_by || "").trim();
        if (fallback) {
          const normalized = normalizePersonLabel(fallback);
          if (normalized && usersByName.has(normalized)) {
            matchedUser = usersByName.get(normalized);
            normalizedKey = `user:${matchedUser.id}`;
            label = matchedUser.name || fallback;
          } else {
            normalizedKey = normalized;
            label = label || fallback;
          }
        }
      }

      return {
        normalizedKey,
        label: label || "Не указан",
        matchedUser,
      };
    };

    const appointmentsForMonth = await db.all(
      `
        SELECT services, created_by, created_by_login
        FROM appointments
        WHERE created_at >= ? AND created_at < ?
      `,
      [range.from, range.to]
    );

    appointmentsForMonth.forEach((appointment) => {
      const services = parseServicesBlob(appointment?.services);
      services.forEach((service) => {
        const identity = deriveDoctorIdentity(service, appointment);
        if (!identity.normalizedKey) {
          return;
        }
        const entry = registerEntry(
          identity.matchedUser ? `user:${identity.matchedUser.id}` : identity.normalizedKey,
          {}
        );
        if (!entry.doctorName || entry.doctorName === "Не указан") {
          entry.doctorName =
            identity.matchedUser?.name ||
            identity.label ||
            identity.matchedUser?.login ||
            entry.doctorName;
        }
        if (identity.matchedUser) {
          entry.userId = identity.matchedUser.id;
          if (!entry.workplace) {
            entry.workplace = identity.matchedUser.workplace || entry.workplace;
          }
        }
        entry.servicesCount = (entry.servicesCount || 0) + 1;
        const priceValue = parseMoneyValue(
          service?.price ?? service?.cost ?? service?.amount ?? service?.total ?? 0
        );
        if (priceValue > 0) {
          entry.servicesTotal = (entry.servicesTotal || 0) + priceValue;
        }
        ratingMap.set(identity.normalizedKey, entry);
      });
    });

    const rating = Array.from(ratingMap.values())
      .sort((a, b) => {
        if (b.totalBonus !== a.totalBonus) {
          return b.totalBonus - a.totalBonus;
        }
        return (a.doctorName || "").localeCompare(b.doctorName || "", "ru");
      })
      .map((entry, idx) => ({
        rank: idx + 1,
        doctorName: entry.doctorName || "Не указан",
        normalizedKey: entry.normalizedKey || `doctor-${idx + 1}`,
        totalBonus: entry.totalBonus,
        entriesCount: entry.entriesCount,
        reportsCount: entry.reportsCount,
        servicesCount: entry.servicesCount || 0,
        servicesTotal: entry.servicesTotal || 0,
        workplace: entry.workplace || "",
      }));

    const totalBonus = rating.reduce((sum, doctor) => sum + doctor.totalBonus, 0);

    res.json({
      success: true,
      month: targetMonth,
      range,
      rating,
      totalBonus,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/api/doctor-bonuses/summary", async (req, res) => {
  try {
    const { userId, doctorName, month } = req.query || {};

    let resolvedUserId = null;
    if (userId !== undefined) {
      const parsed = Number(userId);
      if (!Number.isNaN(parsed)) {
        resolvedUserId = parsed;
      } else {
        return res.status(400).json({ success: false, message: "Некорректный идентификатор пользователя" });
      }
    }

    let normalizedDoctor = "";
    if (!resolvedUserId && doctorName) {
      normalizedDoctor = normalizePersonLabel(doctorName);
    }

    if (!resolvedUserId && !normalizedDoctor) {
      return res.status(400).json({ success: false, message: "Не указан пользователь или имя врача" });
    }

    const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
    const targetMonth =
      typeof month === "string" && monthPattern.test(month)
        ? month
        : monthKeyFromDate(new Date());

    const filters = ["month_key = ?"];
    const values = [targetMonth];

    if (resolvedUserId !== null) {
      filters.push("user_id = ?");
      values.push(resolvedUserId);
    } else if (normalizedDoctor) {
      filters.push("doctor_name_normalized = ?");
      values.push(normalizedDoctor);
    }

    const row = await db.get(
      `SELECT COALESCE(SUM(bonus_value), 0) AS total FROM doctor_bonuses WHERE ${filters.join(" AND ")}`,
      values
    );

    const range = monthRangeFromKey(targetMonth);
    res.json({
      success: true,
      total: Number(row && row.total ? row.total : 0),
      month: targetMonth,
      range,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

const PORT = 3011;

initDB()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Auth server running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialise database:", error);
    process.exit(1);
  });
