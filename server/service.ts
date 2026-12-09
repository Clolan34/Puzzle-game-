import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { generate, hash, week } from "../src/content";
import { valid } from "../src/state";
import { open, swap, status } from "../src/engine";
import { flagEnabled, operatorAnnouncement } from "./operator";
const derive = promisify(scrypt),
  token = () => randomBytes(32).toString("base64url"),
  digest = (v: string) => createHash("sha256").update(v).digest("hex");
export class Fault extends Error {
  constructor(
    public code: number,
    m: string,
  ) {
    super(m);
  }
}
function check(
  condition: unknown,
  code: number,
  msg: string,
): asserts condition {
  if (!condition) throw new Fault(code, msg);
}
type Row = Record<string, any>;
export function service(path = "relic.sqlite", clock = () => Date.now()) {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const one = (sql: string, ...args: any[]): Row | undefined =>
      db.prepare(sql).get(...args),
    run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
  function tx<T>(job: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = job();
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function session(id: string) {
    const t = token();
    run(
      "INSERT INTO sessions VALUES(?,?,?)",
      digest(t),
      id,
      clock() + 30 * 86400000,
    );
    return { token: t };
  }
  function authenticated(auth: string, now = clock()) {
    return /^[A-Za-z0-9_-]{43}$/.test(auth)
      ? one(
          "SELECT u.* FROM users u JOIN sessions s ON s.uid=u.id WHERE s.hash=? AND s.expires>?",
          digest(auth),
          now,
        )
      : undefined;
  }
  async function verifies(password: string, stored: unknown) {
    const parts = typeof stored === "string" ? stored.split(".") : [];
    const salt = parts[0] || "unused";
    const hex = parts[1] ?? "0".repeat(128);
    const key = (await derive(password, salt, 64)) as Buffer;
    return (
      parts.length === 2 &&
      /^[0-9a-f]{128}$/.test(hex) &&
      timingSafeEqual(key, Buffer.from(hex, "hex"))
    );
  }
  const nameOk = (b: Row) =>
    typeof b.name === "string" &&
    /^[\p{L}\p{N} _-]{2,26}$/u.test(b.name) &&
    ["GH", "OTHER"].includes(b.region);
  const passOk = (b: Row) =>
    typeof b.handle === "string" &&
    /^[a-z0-9_]{3,24}$/.test(b.handle) &&
    typeof b.password === "string" &&
    b.password.length >= 12 &&
    b.password.length <= 128;
  const crewTarget = 6000;
  const crewGroup = (code: string, now: number) =>
    "crew-" + code + "-" + week(now);
  const memberCrew = (id: string) =>
    one(
      "SELECT c.code,c.name FROM crews c JOIN crew_members m ON m.code=c.code WHERE m.uid=?",
      id,
    );
  function crewStatus(id: string, now: number) {
    const crew = memberCrew(id);
    if (!crew) return { crew: null };
    const group = crewGroup(crew.code, now);
    const totals = one(
      "SELECT coalesce(sum(s.score),0) damage,count(*) contributors FROM scores s JOIN crew_members m ON m.uid=s.uid AND m.code=? WHERE s.bracket=? AND s.score>0",
      crew.code,
      group,
    );
    const members = Number(
      one("SELECT count(*) n FROM crew_members WHERE code=?", crew.code)?.n,
    );
    const damage = Number(totals?.damage ?? 0),
      contributors = Number(totals?.contributors ?? 0);
    return {
      crew: {
        name: String(crew.name),
        code: String(crew.code),
        members,
        damage,
        contributors,
        target: crewTarget,
        cleared:
          Boolean(
            one(
              "SELECT 1 FROM crew_clears WHERE code=? AND bracket=?",
              crew.code,
              group,
            ),
          ) ||
          (damage >= crewTarget && contributors >= 2),
        ownDamage: Number(
          one("SELECT score FROM scores WHERE bracket=? AND uid=?", group, id)
            ?.score ?? 0,
        ),
      },
    };
  }
  function leaveCrew(id: string) {
    const crew = memberCrew(id);
    if (!crew) return;
    const prefix = "crew-" + crew.code + "-%";
    // Invalidate old crew attempts and damage for this player when they leave.
    run("DELETE FROM tickets WHERE uid=? AND bracket LIKE ?", id, prefix);
    run("DELETE FROM scores WHERE uid=? AND bracket LIKE ?", id, prefix);
    run("DELETE FROM crew_members WHERE uid=?", id);
    run(
      "DELETE FROM crews WHERE code=? AND NOT EXISTS (SELECT 1 FROM crew_members WHERE code=?)",
      crew.code,
      crew.code,
    );
  }
  async function route(
    method: string,
    p: string,
    b: Row = {},
    auth = "",
  ): Promise<any> {
    const now = clock(),
      bracket = "week-" + week(now),
      u = authenticated(auth, now);
    if (p === "health" && method === "GET") return { version: 2 };
    if (p === "announcements" && method === "GET") {
      const note = operatorAnnouncement(db);
      return {
        announcement: note?.published
          ? { title: note.title, body: note.body, updated: note.updated }
          : null,
      };
    }
    if (p === "guest" && method === "POST") {
      check(nameOk(b), 400, "Choose an explorer name and region.");
      const id = randomUUID();
      run("INSERT INTO users VALUES(?,?,?,NULL,NULL)", id, b.name, b.region);
      return session(id);
    }
    if (p === "register" && method === "POST") {
      check(
        nameOk(b) && passOk(b),
        400,
        "Use a 3–24 character lowercase handle and a 12–128 character password.",
      );
      check(!auth || u, 401, "Sign in again.");
      check(!u?.handle, 409, "Already registered.");
      const salt = token(),
        key = (await derive(b.password, salt, 64)) as Buffer;
      return tx(() => {
        check(
          !one("SELECT id FROM users WHERE handle=?", b.handle),
          409,
          "Handle unavailable.",
        );
        const id = u?.id ?? randomUUID(),
          pwd = salt + "." + key.toString("hex");
        if (u) {
          const current = authenticated(auth);
          check(current && current.id === id, 401, "Sign in again.");
          check(!current.handle, 409, "Already registered.");
          run(
            "UPDATE users SET handle=?,pwd=?,name=?,region=? WHERE id=? AND handle IS NULL",
            b.handle,
            pwd,
            b.name,
            b.region,
            id,
          );
          run("DELETE FROM sessions WHERE uid=?", id);
        } else
          run(
            "INSERT INTO users VALUES(?,?,?,?,?)",
            id,
            b.name,
            b.region,
            b.handle,
            pwd,
          );
        return session(id);
      });
    }
    if (p === "login" && method === "POST") {
      check(passOk(b), 401, "Invalid credentials.");
      const account = one("SELECT * FROM users WHERE handle=?", b.handle);
      const matches = await verifies(b.password, account?.pwd);
      check(account && matches, 401, "Invalid credentials.");
      return tx(() => {
        const current = one("SELECT pwd FROM users WHERE id=?", account.id);
        check(current?.pwd === account.pwd, 401, "Invalid credentials.");
        return session(account.id);
      });
    }
    check(u, 401, "Sign in or connect a guest first.");
    const id = u.id;
    if (p === "account" && method === "DELETE") {
      if (u.handle) {
        check(
          typeof b.password === "string" &&
            b.password.length >= 12 &&
            b.password.length <= 128,
          401,
          "Current password required.",
        );
        check(await verifies(b.password, u.pwd), 401, "Invalid credentials.");
      }
      return tx(() => {
        const current = authenticated(auth);
        check(
          current && current.id === id && current.pwd === u.pwd,
          401,
          "Sign in again.",
        );
        leaveCrew(id);
        run("DELETE FROM sessions WHERE uid=?", id);
        run("DELETE FROM saves WHERE uid=?", id);
        run("DELETE FROM medals WHERE uid=?", id);
        // Challenge codes belong to the deleted account. Retire those boards,
        // including player attempts/results within those boards.
        for (const table of ["tickets", "scores"]) {
          run(
            "DELETE FROM " +
              table +
              " WHERE uid=? OR bracket IN (SELECT 'friend-' || code FROM friends WHERE owner=?)",
            id,
            id,
          );
        }
        run("DELETE FROM friends WHERE owner=?", id);
        run("DELETE FROM users WHERE id=?", id);
        return { ok: true };
      });
    }
    if (p === "me" && method === "GET") {
      for (const old of db
        .prepare(
          "SELECT bracket,score FROM scores WHERE uid=? AND bracket LIKE 'week-%' AND bracket<?",
        )
        .all(id, bracket) as Row[]) {
        const rank =
          1 +
          Number(
            one(
              "SELECT count(*) n FROM scores WHERE bracket=? AND (score>? OR (score=? AND uid<?))",
              old.bracket,
              old.score,
              old.score,
              id,
            )?.n,
          );
        run(
          "INSERT OR IGNORE INTO medals VALUES(?,?,?)",
          id,
          old.bracket,
          rank === 1 ? 50 : rank <= 10 ? 25 : 5,
        );
      }
      return {
        id,
        name: u.name,
        region: u.region,
        handle: u.handle ?? "",
        medals: Number(
          one("SELECT coalesce(sum(award),0) n FROM medals WHERE uid=?", id)?.n,
        ),
      };
    }
    if (p === "profile" && method === "PUT") {
      check(nameOk(b), 400, "Invalid profile.");
      run("UPDATE users SET name=?,region=? WHERE id=?", b.name, b.region, id);
      return { ok: true };
    }
    if (p === "logout" && method === "POST") {
      run("DELETE FROM sessions WHERE hash=?", digest(auth));
      return { ok: true };
    }
    if (p === "save" && method === "GET") {
      const s = one("SELECT * FROM saves WHERE uid=?", id);
      return {
        revision: s?.revision ?? 0,
        save: s ? JSON.parse(s.data) : null,
      };
    }
    if (p === "save" && method === "PUT") {
      check(
        flagEnabled(db, "cloudWrites"),
        503,
        "Cloud save uploads are paused. Existing saves may still be restored.",
      );
      check(
        Number.isSafeInteger(b.revision) &&
          b.revision >= 0 &&
          valid(b.save) &&
          !b.save.active?.ticket,
        400,
        "Invalid snapshot or active ranked attempt.",
      );
      return tx(() => {
        const rev =
          one("SELECT revision FROM saves WHERE uid=?", id)?.revision ?? 0;
        check(
          rev === b.revision,
          409,
          "Cloud progress changed. Reopen the cloud screen before saving.",
        );
        run(
          "INSERT INTO saves VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET revision=excluded.revision,data=excluded.data",
          id,
          rev + 1,
          JSON.stringify(b.save),
        );
        return { revision: rev + 1 };
      });
    }
    if (p === "friends" && method === "POST") {
      check(
        flagEnabled(db, "friendChallenges"),
        503,
        "New friend challenges are paused.",
      );
      const code = randomBytes(5).toString("hex").toUpperCase();
      run(
        "INSERT INTO friends VALUES(?,?,?,?)",
        code,
        id,
        1 + (hash(code) % 90000),
        now + 7 * 86400000,
      );
      return { code };
    }
    if (p === "crew" && method === "GET") return crewStatus(id, now);
    if (p === "crew" && method === "POST") {
      return tx(() => {
        check(!memberCrew(id), 409, "Leave your current crew first.");
        if (b.code !== undefined) {
          check(
            typeof b.code === "string" && /^[0-9A-F]{10}$/.test(b.code),
            400,
            "Invalid crew code.",
          );
          check(
            one("SELECT code FROM crews WHERE code=?", b.code),
            404,
            "Unknown crew code.",
          );
          check(
            Number(
              one("SELECT count(*) AS n FROM crew_members WHERE code=?", b.code)
                ?.n,
            ) < 12,
            409,
            "This crew is full.",
          );
          run("INSERT INTO crew_members VALUES(?,?)", id, b.code);
        } else {
          check(
            typeof b.name === "string" &&
              /^[\p{L}\p{N} _-]{2,26}$/u.test(b.name),
            400,
            "Choose a crew name with 2–26 letters, numbers or spaces.",
          );
          const code = randomBytes(5).toString("hex").toUpperCase();
          run("INSERT INTO crews VALUES(?,?)", code, b.name);
          run("INSERT INTO crew_members VALUES(?,?)", id, code);
        }
        return crewStatus(id, now);
      });
    }
    if (p === "crew" && method === "DELETE") {
      return tx(() => {
        leaveCrew(id);
        return { crew: null };
      });
    }
    if (p === "attempts" && method === "POST") {
      let group = bracket,
        index = 1 + (hash(bracket) % 90000),
        close = Date.parse(week(now)) + 7 * 86400000;
      if (b.crew === true) {
        check(
          flagEnabled(db, "crewExpeditions"),
          503,
          "New crew expeditions are paused.",
        );
        check(!b.code, 400, "Choose either the crew or a friend challenge.");
        const crew = memberCrew(id);
        check(crew, 409, "Join a crew first.");
        group = crewGroup(crew.code, now);
        index = 1 + (hash(group) % 90000);
      } else if (b.code) {
        check(
          flagEnabled(db, "friendChallenges"),
          503,
          "New friend challenges are paused.",
        );
        check(
          typeof b.code === "string" && /^[0-9A-F]{10}$/.test(b.code),
          400,
          "Invalid challenge code.",
        );
        const f = one(
          "SELECT * FROM friends WHERE code=? AND expires>?",
          b.code,
          now,
        );
        check(f, 404, "Challenge expired or unknown.");
        group = "friend-" + b.code;
        index = f.idx;
        close = f.expires;
      }
      if (!b.code && b.crew !== true)
        check(
          flagEnabled(db, "tournaments"),
          503,
          "New tournaments are paused.",
        );
      const ticket = token(),
        expires = Math.min(close, now + 30 * 60000),
        l = generate(index, 1, "Ranked");
      run(
        "INSERT INTO tickets VALUES(?,?,?,?,?,NULL)",
        ticket,
        id,
        group,
        index,
        expires,
      );
      return { ticket, index, seed: l.seed, expires };
    }
    if (p === "submit" && method === "POST") {
      check(
        typeof b.ticket === "string" &&
          b.ticket.length < 100 &&
          Array.isArray(b.actions) &&
          b.actions.length <= 24,
        400,
        "Invalid replay.",
      );
      const a = one(
        "SELECT * FROM tickets WHERE id=? AND uid=? AND expires>?",
        b.ticket,
        id,
        now,
      );
      check(a, 409, "Attempt expired or unavailable.");
      if (a.result !== null) return { score: a.result };
      const r = open(generate(a.idx, 1, "Ranked"));
      for (const move of b.actions)
        check(
          Array.isArray(move) &&
            move.length === 2 &&
            move.every(Number.isInteger) &&
            swap(r, move[0], move[1]),
          422,
          "Invalid replay move.",
        );
      check(status(r) !== "playing", 422, "Complete the puzzle first.");
      const score = r.score + (status(r) === "won" ? r.moves * 100 : 0);
      return tx(() => {
        const latest = one(
          "SELECT bracket,result FROM tickets WHERE id=? AND uid=? AND expires>?",
          b.ticket,
          id,
          clock(),
        );
        check(latest, 409, "Attempt expired or unavailable.");
        const crew = latest.bracket.startsWith("crew-") ? memberCrew(id) : null;
        if (latest.bracket.startsWith("crew-")) {
          check(
            crew && latest.bracket === crewGroup(crew.code, clock()),
            409,
            "Crew expedition no longer available.",
          );
        }
        if (latest.result !== null) return { score: latest.result };
        run("UPDATE tickets SET result=? WHERE id=?", score, b.ticket);
        run(
          "INSERT INTO scores VALUES(?,?,?) ON CONFLICT(bracket,uid) DO UPDATE SET score=max(score,excluded.score)",
          latest.bracket,
          id,
          score,
        );
        if (crew && crewStatus(id, clock()).crew?.cleared) {
          run(
            "INSERT OR IGNORE INTO crew_clears VALUES(?,?)",
            crew.code,
            latest.bracket,
          );
          run(
            "INSERT OR IGNORE INTO medals SELECT s.uid, ?, 25 FROM scores s JOIN crew_members m ON m.uid=s.uid AND m.code=? WHERE s.bracket=? AND s.score>0",
            "crew-cleared-" + week(clock()),
            crew.code,
            latest.bracket,
          );
        }
        return { score };
      });
    }
    if (p === "board" && method === "POST") {
      check(
        !b.code ||
          (typeof b.code === "string" && /^[0-9A-F]{10}$/.test(b.code)),
        400,
        "Invalid challenge code.",
      );
      if (b.code) {
        check(
          one(
            "SELECT code FROM friends WHERE code=? AND expires>?",
            b.code,
            now,
          ),
          404,
          "Challenge expired or unknown.",
        );
      }
      check(
        b.region === undefined || ["", "GH", "OTHER"].includes(b.region),
        400,
        "Invalid leaderboard region.",
      );
      const region = b.region ?? "";
      const group = b.code ? "friend-" + b.code : bracket;
      const rows = db
        .prepare(
          "SELECT u.name,u.region,s.score FROM scores s JOIN users u ON s.uid=u.id WHERE s.bracket=? AND (?='' OR u.region=?) ORDER BY s.score DESC,s.uid LIMIT 50",
        )
        .all(group, region, region);
      const own =
        !region || u.region === region
          ? one("SELECT score FROM scores WHERE bracket=? AND uid=?", group, id)
          : null;
      const self = own
        ? {
            score: Number(own.score),
            rank:
              1 +
              Number(
                one(
                  "SELECT count(*) AS n FROM scores s JOIN users u ON s.uid=u.id WHERE s.bracket=? AND (?='' OR u.region=?) AND (s.score>? OR (s.score=? AND s.uid<?))",
                  group,
                  region,
                  region,
                  own.score,
                  own.score,
                  id,
                )?.n,
              ),
          }
        : null;
      return { rows, self };
    }
    throw new Fault(404, "Unknown route.");
  }
  return { db, route };
}
