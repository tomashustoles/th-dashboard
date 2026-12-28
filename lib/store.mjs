// Netlify Blobs, plus the encryption for anything private that is kept there.

import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

let open_ = (name) => getStore({ name, consistency: "strong" });
export const store = (name) => open_(name);
export const useStores = (factory) => { open_ = factory; }; // tests bring their own

// AES-256-GCM, key from SESSION_SECRET.
const key = () => crypto.createHash("sha256").update(process.env.SESSION_SECRET || "").digest();

export function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(sealed) {
  const [iv, tag, body] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}
