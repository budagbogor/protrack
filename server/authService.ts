import crypto from "crypto";
import type { Request } from "express";
import { getNeonPool } from "./neonRoutes.js";

export type AppUserRole = "super_admin" | "admin" | "dept_lead" | "member";

export const VALID_ROLES = new Set<AppUserRole>([
  "super_admin",
  "admin",
  "dept_lead",
  "member",
]);
export const SESSION_COOKIE_NAME = "lt_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface PublicAppUser {
  id: string;
  email: string;
  name: string;
  role: AppUserRole;
  department: string;
  phone: string;
  mustChangePassword: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface RawUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  department: string;
  phone: string;
  password_hash: string;
  must_change_password: boolean;
  is_active: boolean;
  token_version: number;
  last_login_at: Date | string | null;
  created_at: Date | string;
}

let _usersTableEnsured = false;

function getSessionSecret(): string {
  return (
    process.env.AI_VAULT_SECRET ||
    process.env.NEON_REALTIME_SECRET ||
    `${process.cwd()}::launchtrack-session-v1`
  );
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = String(storedHash || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(payload: {
  uid: string;
  role: AppUserRole;
  tv: number;
}): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const body = Buffer.from(
    JSON.stringify({ uid: payload.uid, role: payload.role, tv: payload.tv, exp }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string
): { uid: string; role: AppUserRole; tv: number; exp: number } | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(body)
      .digest();
    const actualSig = Buffer.from(sig, "base64url");
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      uid?: unknown;
      role?: unknown;
      tv?: unknown;
      exp?: unknown;
    };
    if (
      typeof decoded.uid !== "string" ||
      !decoded.uid ||
      typeof decoded.role !== "string" ||
      !VALID_ROLES.has(decoded.role as AppUserRole) ||
      typeof decoded.tv !== "number" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      uid: decoded.uid,
      role: decoded.role as AppUserRole,
      tv: decoded.tv,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function canActorManageRole(
  actorRole: AppUserRole,
  targetRole: AppUserRole
): boolean {
  if (actorRole === "super_admin") return true;
  if (actorRole === "admin") {
    return (
      targetRole === "admin" ||
      targetRole === "dept_lead" ||
      targetRole === "member"
    );
  }
  return false;
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

export function buildSessionCookieHeader(token: string | null, req?: Request): string {
  const isSecure =
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.VERCEL) ||
    req?.headers["x-forwarded-proto"] === "https";
  const secureFlag = isSecure ? "; Secure" : "";
  if (!token) {
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`;
}

function toPublicUser(row: RawUserRow): PublicAppUser {
  const role: AppUserRole = VALID_ROLES.has(row.role as AppUserRole)
    ? (row.role as AppUserRole)
    : "member";
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role,
    department: String(row.department || ""),
    phone: String(row.phone || ""),
    mustChangePassword: Boolean(row.must_change_password),
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at
      ? row.last_login_at instanceof Date
        ? row.last_login_at.toISOString()
        : String(row.last_login_at)
      : null,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function getRequiredPool() {
  const pool = getNeonPool();
  if (!pool) {
    throw new Error("Database Neon belum tersedia (DATABASE_URL kosong).");
  }
  return pool;
}

export async function ensureUsersTable(): Promise<void> {
  if (_usersTableEnsured) return;
  const pool = getNeonPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      department TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      must_change_password BOOLEAN NOT NULL DEFAULT true,
      is_active BOOLEAN NOT NULL DEFAULT true,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS app_users_email_idx ON app_users (lower(email));
  `);
  _usersTableEnsured = true;
}

export async function countAppUsers(): Promise<number> {
  const pool = getRequiredPool();
  await ensureUsersTable();
  const res = await pool.query("SELECT COUNT(*)::int AS cnt FROM app_users");
  return Number(res.rows[0]?.cnt ?? 0);
}

export async function listAppUsers(): Promise<PublicAppUser[]> {
  const pool = getRequiredPool();
  await ensureUsersTable();
  const res = await pool.query(
    `SELECT id, email, name, role, department, phone, password_hash,
            must_change_password, is_active, token_version, last_login_at, created_at
     FROM app_users
     ORDER BY
       CASE role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
       created_at ASC`
  );
  return (res.rows as RawUserRow[]).map(toPublicUser);
}

export async function bootstrapSuperAdmin(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: PublicAppUser; token: string }> {
  const pool = getRequiredPool();
  await ensureUsersTable();
  const total = await countAppUsers();
  if (total > 0) {
    const err = new Error("Super Admin sudah diinisialisasi. Silakan login.") as Error & {
      status?: number;
    };
    err.status = 403;
    throw err;
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (!name) throw new Error("Nama lengkap wajib diisi.");
  if (!EMAIL_RE.test(email)) throw new Error("Format email tidak valid.");
  if (!password || password.length < 8) {
    throw new Error("Password Super Admin minimal 8 karakter.");
  }

  const id = `usr-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const hash = hashPassword(password);
  const res = await pool.query(
    `INSERT INTO app_users (
      id, email, name, role, department, phone, password_hash,
      must_change_password, is_active, token_version, last_login_at
    ) VALUES ($1,$2,$3,'super_admin','Manajemen / PMO','',$4,false,true,1,now())
    RETURNING id, email, name, role, department, phone, password_hash,
              must_change_password, is_active, token_version, last_login_at, created_at`,
    [id, email, name, hash]
  );
  const row = res.rows[0] as RawUserRow;
  const user = toPublicUser(row);
  const token = signSessionToken({ uid: user.id, role: user.role, tv: row.token_version });
  return { user, token };
}

export async function authenticateUser(
  rawEmail: string,
  password: string
): Promise<{ user: PublicAppUser; token: string } | null> {
  const pool = getRequiredPool();
  await ensureUsersTable();
  const email = rawEmail.trim().toLowerCase();
  if (!email || !password) return null;

  const res = await pool.query(
    `SELECT id, email, name, role, department, phone, password_hash,
            must_change_password, is_active, token_version, last_login_at, created_at
     FROM app_users
     WHERE lower(email) = $1
     LIMIT 1`,
    [email]
  );
  const row = res.rows[0] as RawUserRow | undefined;
  if (!row || !row.is_active) return null;
  if (!verifyPassword(password, row.password_hash)) return null;

  await pool.query("UPDATE app_users SET last_login_at = now() WHERE id = $1", [row.id]);
  const user = toPublicUser({ ...row, last_login_at: new Date() });
  const token = signSessionToken({ uid: user.id, role: user.role, tv: row.token_version });
  return { user, token };
}

export async function resolveRequestUser(req: Request): Promise<PublicAppUser | null> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const pool = getNeonPool();
  if (!pool) return null;
  try {
    await ensureUsersTable();
    const res = await pool.query(
      `SELECT id, email, name, role, department, phone, password_hash,
              must_change_password, is_active, token_version, last_login_at, created_at
       FROM app_users
       WHERE id = $1
       LIMIT 1`,
      [payload.uid]
    );
    const row = res.rows[0] as RawUserRow | undefined;
    if (!row || !row.is_active) return null;
    if (Number(row.token_version) !== payload.tv) return null;
    return toPublicUser(row);
  } catch {
    return null;
  }
}

export async function createAppUser(
  actor: PublicAppUser,
  input: {
    name: string;
    email: string;
    role: AppUserRole;
    department?: string;
    phone?: string;
    password: string;
  }
): Promise<PublicAppUser> {
  const targetRole: AppUserRole = VALID_ROLES.has(input.role) ? input.role : "member";
  if (!canActorManageRole(actor.role, targetRole)) {
    const err = new Error(
      `Peran "${actor.role}" tidak memiliki izin membuat akun dengan peran "${targetRole}".`
    ) as Error & { status?: number };
    err.status = 403;
    throw err;
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const trimmedDept = (input.department || "").trim();
  if (!name) throw new Error("Nama lengkap wajib diisi.");
  if (!EMAIL_RE.test(email)) throw new Error("Format email tidak valid.");
  if (!password || password.length < 6) {
    throw new Error("Password / PIN sementara minimal 6 karakter.");
  }
  if (targetRole === "dept_lead" && !trimmedDept) {
    throw new Error("Peran Kepala Divisi wajib memiliki Departemen / Divisi.");
  }

  const pool = getRequiredPool();
  await ensureUsersTable();

  const existing = await pool.query("SELECT 1 FROM app_users WHERE lower(email) = $1 LIMIT 1", [
    email,
  ]);
  if ((existing.rowCount ?? 0) > 0) {
    const err = new Error(`Email "${email}" sudah terdaftar.`) as Error & { status?: number };
    err.status = 409;
    throw err;
  }

  const id = `usr-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const hash = hashPassword(password);
  const res = await pool.query(
    `INSERT INTO app_users (
      id, email, name, role, department, phone, password_hash,
      must_change_password, is_active, token_version, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,true,true,1,$8)
    RETURNING id, email, name, role, department, phone, password_hash,
              must_change_password, is_active, token_version, last_login_at, created_at`,
    [
      id,
      email,
      name,
      targetRole,
      trimmedDept,
      (input.phone || "").trim(),
      hash,
      actor.id,
    ]
  );
  return toPublicUser(res.rows[0] as RawUserRow);
}

async function countActiveSuperAdmins(): Promise<number> {
  const pool = getRequiredPool();
  const res = await pool.query(
    "SELECT COUNT(*)::int AS cnt FROM app_users WHERE role = 'super_admin' AND is_active = true"
  );
  return Number(res.rows[0]?.cnt ?? 0);
}

export async function updateAppUser(
  actor: PublicAppUser,
  targetId: string,
  patch: {
    name?: string;
    role?: AppUserRole;
    department?: string;
    phone?: string;
    isActive?: boolean;
    resetPassword?: string;
  }
): Promise<PublicAppUser> {
  const pool = getRequiredPool();
  await ensureUsersTable();
  const found = await pool.query(
    `SELECT id, email, name, role, department, phone, password_hash,
            must_change_password, is_active, token_version, last_login_at, created_at
     FROM app_users WHERE id = $1 LIMIT 1`,
    [targetId]
  );
  const current = found.rows[0] as RawUserRow | undefined;
  if (!current) {
    const err = new Error("Akun pengguna tidak ditemukan.") as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const currentRole = (VALID_ROLES.has(current.role as AppUserRole)
    ? current.role
    : "member") as AppUserRole;

  if (!canActorManageRole(actor.role, currentRole)) {
    const err = new Error("Anda tidak memiliki izin mengubah akun ini.") as Error & {
      status?: number;
    };
    err.status = 403;
    throw err;
  }

  const nextRole: AppUserRole =
    patch.role && VALID_ROLES.has(patch.role) ? patch.role : currentRole;
  if (!canActorManageRole(actor.role, nextRole)) {
    const err = new Error("Anda tidak memiliki izin menetapkan peran tersebut.") as Error & {
      status?: number;
    };
    err.status = 403;
    throw err;
  }

  const nextDepartment =
    patch.department !== undefined ? patch.department.trim() : current.department;
  if (nextRole === "dept_lead" && !nextDepartment) {
    throw new Error("Peran Kepala Divisi wajib memiliki Departemen / Divisi.");
  }

  const nextActive = typeof patch.isActive === "boolean" ? patch.isActive : current.is_active;
  if (
    currentRole === "super_admin" &&
    current.is_active &&
    (nextRole !== "super_admin" || !nextActive)
  ) {
    const admins = await countActiveSuperAdmins();
    if (admins <= 1) {
      throw new Error("Tidak dapat menonaktifkan atau menurunkan peran Super Admin terakhir.");
    }
  }

  let nextHash = current.password_hash;
  let nextMustChange = current.must_change_password;
  let nextTokenVersion = Number(current.token_version) || 1;
  if (typeof patch.resetPassword === "string" && patch.resetPassword.length > 0) {
    if (patch.resetPassword.length < 6) {
      throw new Error("Password reset minimal 6 karakter.");
    }
    nextHash = hashPassword(patch.resetPassword);
    nextMustChange = true;
    nextTokenVersion += 1;
  } else if (!nextActive && current.is_active) {
    nextTokenVersion += 1;
  }

  const res = await pool.query(
    `UPDATE app_users
     SET name = $2,
         role = $3,
         department = $4,
         phone = $5,
         is_active = $6,
         password_hash = $7,
         must_change_password = $8,
         token_version = $9,
         updated_at = now()
     WHERE id = $1
     RETURNING id, email, name, role, department, phone, password_hash,
               must_change_password, is_active, token_version, last_login_at, created_at`,
    [
      targetId,
      patch.name?.trim() || current.name,
      nextRole,
      nextDepartment,
      patch.phone !== undefined ? patch.phone.trim() : current.phone,
      nextActive,
      nextHash,
      nextMustChange,
      nextTokenVersion,
    ]
  );
  return toPublicUser(res.rows[0] as RawUserRow);
}

export async function deleteAppUser(actor: PublicAppUser, targetId: string): Promise<void> {
  if (actor.role !== "super_admin" && actor.role !== "admin") {
    const err = new Error("Anda tidak memiliki izin menghapus akun pengguna.") as Error & {
      status?: number;
    };
    err.status = 403;
    throw err;
  }
  if (actor.id === targetId) {
    throw new Error("Anda tidak dapat menghapus akun Anda sendiri.");
  }
  const pool = getRequiredPool();
  await ensureUsersTable();
  const found = await pool.query("SELECT role, is_active FROM app_users WHERE id = $1", [
    targetId,
  ]);
  const row = found.rows[0] as { role?: string; is_active?: boolean } | undefined;
  if (!row) {
    const err = new Error("Akun pengguna tidak ditemukan.") as Error & { status?: number };
    err.status = 404;
    throw err;
  }
  if (actor.role !== "super_admin" && row.role === "super_admin") {
    const err = new Error("Anda tidak memiliki izin menghapus akun ini.") as Error & {
      status?: number;
    };
    err.status = 403;
    throw err;
  }
  if (row.role === "super_admin" && row.is_active) {
    const admins = await countActiveSuperAdmins();
    if (admins <= 1) {
      throw new Error("Tidak dapat menghapus Super Admin terakhir.");
    }
  }
  await pool.query("DELETE FROM app_users WHERE id = $1", [targetId]);
}

export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ user: PublicAppUser; token: string }> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error("Password baru minimal 6 karakter.");
  }
  const pool = getRequiredPool();
  await ensureUsersTable();
  const found = await pool.query(
    `SELECT id, email, name, role, department, phone, password_hash,
            must_change_password, is_active, token_version, last_login_at, created_at
     FROM app_users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  const row = found.rows[0] as RawUserRow | undefined;
  if (!row) {
    const err = new Error("Akun tidak ditemukan.") as Error & { status?: number };
    err.status = 404;
    throw err;
  }
  if (!verifyPassword(currentPassword, row.password_hash)) {
    const err = new Error("Password saat ini tidak sesuai.") as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const nextHash = hashPassword(newPassword);
  const nextTv = (Number(row.token_version) || 1) + 1;
  const res = await pool.query(
    `UPDATE app_users
     SET password_hash = $2,
         must_change_password = false,
         token_version = $3,
         updated_at = now()
     WHERE id = $1
     RETURNING id, email, name, role, department, phone, password_hash,
               must_change_password, is_active, token_version, last_login_at, created_at`,
    [userId, nextHash, nextTv]
  );
  const updated = res.rows[0] as RawUserRow;
  const user = toPublicUser(updated);
  const token = signSessionToken({ uid: user.id, role: user.role, tv: nextTv });
  return { user, token };
}
