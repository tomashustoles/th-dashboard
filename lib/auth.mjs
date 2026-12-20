// Google sign-in, sessions and device pairing.
//
// Sessions live in Netlify Blobs:
//   users/<google sub>   { email, name, rt: <encrypted refresh token> }
//   sessions/<random id> { uid, created }
//   pairs/<CODE>         { uid, expires }
// The browser only holds a random session id in an HttpOnly cookie.
// Deleting users/<sub> signs that person out on every device.

import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const SCOPES = [
  "openid", "email", "profile",
  "https://www.googleapis.com/auth/tasks.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

const COOKIE = "dash_sid";
const YEAR = 365 * 24 * 3600;

export function authEnabled() {
  const e = process.env;
  return !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET && e.SESSION_SECRET);
}

// Names (never values) of the sign-in settings that are not set, for setup help.
export function authMissing() {
  return ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET"].filter((k) => !process.env[k]);
}

const store = (name) => getStore({ name, consistency: "strong" });

// ---------- cookies ----------

export function readCookie(req, name) {
  const all = req.headers.get("cookie") || "";
  for (const part of all.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

// ---------- refresh token encryption (AES-256-GCM, key from SESSION_SECRET) ----------

const key = () => crypto.createHash("sha256").update(process.env.SESSION_SECRET || "").digest();

function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

function open(sealed) {
  const [iv, tag, body] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

// ---------- Google OAuth ----------

export function redirectUri(req) {
  return new URL("/api/auth/callback", req.url).toString();
}

export function googleAuthUrl(req, state) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenRequest(params) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      ...params,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google token: ${j.error || res.status}`);
  return j;
}

// Exchange the sign-in code, save the user, start a session. Returns the session id.
export async function finishSignIn(req, code) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri(req) });
  // The id_token came straight from Google's token endpoint over TLS, so its payload can be read as is.
  const claims = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8"));
  const users = store("users");
  const prev = await users.get(claims.sub, { type: "json" });
  const rt = t.refresh_token ? seal(t.refresh_token) : prev?.rt;
  if (!rt) throw new Error("Google did not return a refresh token");
  await users.setJSON(claims.sub, {
    email: claims.email || "", name: claims.given_name || claims.name || claims.email || "",
    rt, scope: t.scope || "", updated: Date.now(),
  });
  return newSession(claims.sub);
}

async function newSession(uid) {
  const sid = crypto.randomBytes(32).toString("base64url");
  await store("sessions").setJSON(sid, { uid, created: Date.now() });
  return sid;
}

export const sessionCookie = (sid) => cookie(COOKIE, sid, YEAR);
export const clearCookie = () => cookie(COOKIE, "", 0);

// ---------- the signed-in user ----------

// uid:<time of last sign-in> -> { token, until }. Keyed by the sign-in time, so a new
// sign-in (say, with more permissions) never reuses a token from an older one.
const accessCache = new Map();

// What an access token is actually allowed to do, from Google: e.g. ["email", "drive.readonly"].
export async function tokenScopes(token) {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(8000),
  });
  const j = await res.json().catch(() => ({}));
  return String(j.scope || "").split(" ").filter(Boolean)
    .map((s) => s.replace("https://www.googleapis.com/auth/", "").replace("userinfo.", ""));
}

// Returns { uid, sid, name, email, scope, token(fresh) } or null.
export async function currentUser(req) {
  if (!authEnabled()) return null;
  const sid = readCookie(req, COOKIE);
  if (!sid) return null;
  const s = await store("sessions").get(sid, { type: "json" });
  if (!s) return null;
  const u = await store("users").get(s.uid, { type: "json" });
  if (!u) return null;
  return {
    uid: s.uid, sid, name: u.name, email: u.email, scope: u.scope || "",
    // fresh: skip the cache and ask Google for a new token.
    async token(fresh) {
      const key = `${s.uid}:${u.updated || 0}`;
      const hit = accessCache.get(key);
      if (!fresh && hit && hit.until > Date.now()) return hit.token;
      const t = await tokenRequest({ refresh_token: open(u.rt), grant_type: "refresh_token" });
      accessCache.set(key, { token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 });
      return t.access_token;
    },
  };
}

export async function signOut(user, everywhere) {
  await store("sessions").delete(user.sid);
  if (everywhere) {
    await store("users").delete(user.uid);
    for (const k of accessCache.keys()) if (k.startsWith(user.uid + ":")) accessCache.delete(k);
  }
}

// ---------- pairing an old browser with a short code ----------

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I

export async function createPairCode(user) {
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  await store("pairs").setJSON(code, { uid: user.uid, expires: Date.now() + 10 * 60e3 });
  return code;
}

export async function claimPairCode(raw) {
  const code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 6) return null;
  const pairs = store("pairs");
  const p = await pairs.get(code, { type: "json" });
  if (!p) return null;
  await pairs.delete(code); // one use only
  if (p.expires < Date.now()) return null;
  if (!(await store("users").get(p.uid))) return null;
  return newSession(p.uid);
}

export function randomState() {
  return crypto.randomBytes(16).toString("base64url");
}
