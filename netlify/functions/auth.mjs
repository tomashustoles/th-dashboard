// /api/auth/login      start Google sign-in
// /api/auth/connect    ?service=drive or tasks, signed in: ask Google for that one permission
// /api/auth/callback   Google sends the person back here
// /api/auth/logout     sign out this device (?all=1: every device)
// /api/pair            POST, signed in: make a 6-character code for another device
// /api/pair/claim      GET ?code=ABC123 from the /pair page: sign this device in

import { updateSettings } from "../../lib/settings.mjs";
import {
  authEnabled, googleAuthUrl, finishSignIn, finishConnect, SERVICES, currentUser, signOut, createPairCode, claimPairCode,
  sessionCookie, clearCookie, cookie, readCookie, randomState,
} from "../../lib/auth.mjs";

const STATE = "dash_state";

const redirect = (to, cookies = []) => {
  const h = new Headers({ Location: to, "Cache-Control": "no-store" });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers: h });
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (!authEnabled()) {
    return path === "/api/pair" ? json({ error: "Sign-in is not set up" }, 404) : redirect("/?signin=off");
  }

  try {
    if (path === "/api/auth/login") {
      const state = randomState();
      return redirect(googleAuthUrl(req, state), [cookie(STATE, state, 600)]);
    }

    if (path === "/api/auth/connect") {
      const service = url.searchParams.get("service");
      const user = await currentUser(req);
      if (!user || user.paired || !Object.hasOwn(SERVICES, service)) return redirect("/");
      const state = `${randomState()}.${service}`;
      return redirect(googleAuthUrl(req, state, service, user.email), [cookie(STATE, state, 600)]);
    }

    if (path === "/api/auth/callback") {
      const state = readCookie(req, STATE), done = [cookie(STATE, "", 0)];
      const service = (state || "").split(".")[1];
      const back = (result) => redirect(service ? `/?connect=${service}&result=${result}` : `/?signin=${result}`, done);
      if (!state || state !== url.searchParams.get("state")) return back("failed");
      if (url.searchParams.get("error")) return back("cancelled");
      const code = url.searchParams.get("code");
      if (!service) return redirect("/", [sessionCookie(await finishSignIn(req, code)), ...done]);
      try {
        const user = await currentUser(req);
        if (!user || user.paired) return back("failed");
        const result = await finishConnect(req, code, user, service);
        if (result === "ok") await updateSettings(user, { dismiss: { [service]: false } });
        return back(result);
      } catch (e) {
        console.log("connect error:", e.message);
        return back("failed");
      }
    }

    if (path === "/api/auth/logout") {
      const user = await currentUser(req);
      if (user) await signOut(user, url.searchParams.get("all") === "1");
      return redirect("/", [clearCookie()]);
    }

    if (path === "/api/pair" && req.method === "POST") {
      const user = await currentUser(req);
      if (!user) return json({ error: "Sign in first" }, 401);
      return json({ code: await createPairCode(user), minutes: 10 });
    }

    if (path === "/api/pair/claim") {
      const sid = await claimPairCode(url.searchParams.get("code"));
      return sid ? redirect("/", [sessionCookie(sid)]) : redirect("/pair.html?wrong=1");
    }
  } catch (e) {
    console.log("auth error:", e.message);
    return path.startsWith("/api/pair") && req.method === "POST" ? json({ error: "Something went wrong" }, 500) : redirect("/?signin=failed");
  }

  return json({ error: "Not found" }, 404);
};

export const config = { path: ["/api/auth/login", "/api/auth/connect", "/api/auth/callback", "/api/auth/logout", "/api/pair", "/api/pair/claim"] };
