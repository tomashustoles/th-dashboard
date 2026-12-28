// Google sign-in, sessions, device pairing, and the separate Drive and Tasks connections.
//
// Sessions live in Netlify Blobs:
//   users/<google sub>             { email, name, since }
//                                  Accounts from before separate connections also have { rt, scope }:
//                                  one refresh token for both services.
//   connections/<sub>/<service>    { status: "ok" | "expired" | "off", rt, at }
//   sessions/<random id>           { uid, created, paired }
//   pairs/<CODE>                   { uid, expires }
// The browser only holds a random session id in an HttpOnly cookie.
// Deleting users/<sub> signs that person out on every device.

import crypto from "node:crypto";
import { store, seal, unseal } from "./store.mjs";

// Signing in asks for name and email only. Each service is asked for when it is connected.
const SIGN_IN = ["openid", "email", "profile"];
export const SERVICES = {
  drive: "https://www.googleapis.com/auth/drive.readonly",
  tasks: "https://www.googleapis.com/auth/tasks.readonly",
};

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

// ---------- Google OAuth ----------

export function redirectUri(req) {
  return new URL("/api/auth/callback", req.url).toString();
}

// service: "drive" or "tasks" to connect it, or nothing to sign in.
export function googleAuthUrl(req, state, service, email) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: (service ? ["openid", SERVICES[service]] : SIGN_IN).join(" "),
    state,
  });
  if (service) {
    // Its own refresh token, for this permission only (so no include_granted_scopes).
    q.set("access_type", "offline");
    q.set("prompt", "consent");
    if (email) q.set("login_hint", email);
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

// access: Google says no until the person connects again. Anything else may work next time.
export class GoogleError extends Error {
  constructor(message, access = false) { super(message); this.access = access; }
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
  if (!res.ok) throw new GoogleError(`Google token: ${j.error || res.status}`, j.error === "invalid_grant");
  return j;
}

// The id_token came straight from Google's token endpoint over TLS, so its payload can be read as is.
const claimsOf = (t) => JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8"));
const exchange = (req, code) => tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri(req) });

// Exchange the sign-in code, save the user, start a session. Returns the session id.
export async function finishSignIn(req, code) {
  const claims = claimsOf(await exchange(req, code));
  const users = store("users");
  const prev = await users.get(claims.sub, { type: "json" });
  await users.setJSON(claims.sub, {
    ...prev,
    email: claims.email || "", name: claims.given_name || claims.name || claims.email || "",
    // Sessions from before a "Sign out all devices" stay signed out after a new sign-in.
    since: prev ? prev.since || 0 : Date.now(),
  });
  return newSession(claims.sub, false);
}

// Exchange the code for one service. Returns "ok", "denied" or "wrong" (another Google account).
export async function finishConnect(req, code, user, service) {
  const t = await exchange(req, code);
  if (claimsOf(t).sub !== user.uid) return "wrong";
  if (!String(t.scope || "").split(" ").includes(SERVICES[service])) return "denied";
  if (!t.refresh_token) throw new Error("Google did not return a refresh token");
  await store("connections").setJSON(`${user.uid}/${service}`, { status: "ok", rt: seal(t.refresh_token), at: Date.now() });
  return "ok";
}

async function newSession(uid, paired) {
  const sid = crypto.randomBytes(32).toString("base64url");
  await store("sessions").setJSON(sid, { uid, created: Date.now(), paired });
  return sid;
}

export const sessionCookie = (sid) => cookie(COOKIE, sid, YEAR);
export const clearCookie = () => cookie(COOKIE, "", 0);

// ---------- the signed-in user ----------

// Returns { uid, sid, name, email, paired, legacy } or null.
export async function currentUser(req) {
  if (!authEnabled()) return null;
  const sid = readCookie(req, COOKIE);
  if (!sid) return null;
  const s = await store("sessions").get(sid, { type: "json" });
  if (!s) return null;
  const u = await store("users").get(s.uid, { type: "json" });
  if (!u || s.created < (u.since || 0)) return null;
  return {
    uid: s.uid, sid, name: u.name, email: u.email, paired: !!s.paired,
    legacy: u.rt ? { rt: u.rt, scope: u.scope || "", at: u.updated || 0 } : null,
  };
}

export async function signOut(user, everywhere) {
  await store("sessions").delete(user.sid);
  if (!everywhere) return;
  for (const service of Object.keys(SERVICES)) {
    const c = await connection(user, service);
    if (c.status !== "none") await store("connections").setJSON(`${user.uid}/${service}`, { status: "off", at: Date.now() });
    await store("recent").delete(`${user.uid}/${service}`);
  }
  await store("users").delete(user.uid);
}

// ---------- connections ----------

// { status, rt, at }. "none": never connected. "off": the person disconnected it.
export async function connection(user, service) {
  const c = await store("connections").get(`${user.uid}/${service}`, { type: "json" });
  if (c) return c;
  const old = user.legacy;
  if (old && (!old.scope || old.scope.split(" ").includes(SERVICES[service]))) return { status: "ok", rt: old.rt, at: old.at, legacy: true };
  return { status: "none" };
}

// Google said no: remember it, so nothing asks again until the person reconnects.
export async function markExpired(user, service, at) {
  const c = await connection(user, service);
  if (c.status === "ok" && c.at === at) await store("connections").setJSON(`${user.uid}/${service}`, { status: "expired", at: Date.now() });
}

export async function disconnect(user, service) {
  const c = await connection(user, service);
  const other = service === "drive" ? "tasks" : "drive";
  const o = await connection(user, other);
  const off = { status: "off", at: Date.now() };
  await store("connections").setJSON(`${user.uid}/${service}`, off);
  await store("recent").delete(`${user.uid}/${service}`);
  if (user.legacy) {
    // The old token opens both services, so it has to go. The other one needs reconnecting.
    if (o.legacy) await store("connections").setJSON(`${user.uid}/${other}`, { status: "expired", at: Date.now() });
    const { rt, scope, updated, ...rest } = await store("users").get(user.uid, { type: "json" });
    await store("users").setJSON(user.uid, rest);
  }
  // Google can only revoke everything at once, so tell it when nothing else is still in use.
  if (c.rt && (o.status !== "ok" || o.legacy)) {
    try {
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST", body: new URLSearchParams({ token: unseal(c.rt) }), signal: AbortSignal.timeout(8000),
      });
    } catch (e) { console.log("revoke:", e.message); }
  }
}

// <uid>:<service>:<time of connecting> -> { token, until }, so a new connection never
// reuses a token from an older one.
const accessCache = new Map();

// fresh: skip the cache and ask Google for a new token.
export async function accessToken(user, service, c, fresh) {
  const key = `${user.uid}:${service}:${c.at}`;
  const hit = accessCache.get(key);
  if (!fresh && hit && hit.until > Date.now()) return hit.token;
  let rt;
  try { rt = unseal(c.rt); }
  catch { throw new GoogleError("stored token can't be read", true); } // SESSION_SECRET changed
  const t = await tokenRequest({ refresh_token: rt, grant_type: "refresh_token" });
  accessCache.set(key, { token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 });
  return t.access_token;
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
  return newSession(p.uid, true);
}

export function randomState() {
  return crypto.randomBytes(16).toString("base64url");
}
