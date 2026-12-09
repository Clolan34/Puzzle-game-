import { createHash, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { parseWorkshop, validateWorkshop } from "../src/interactive-extras";

const roles = ["viewer", "editor", "owner"] as const;
type Role = (typeof roles)[number];
type Principal = { name: string; role: Role; digest: Buffer };
export const flagKeys = [
  "tournaments",
  "friendChallenges",
  "crewExpeditions",
  "cloudWrites",
] as const;
export type Flag = (typeof flagKeys)[number];

export class OperatorFault extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
  }
}
function assert(ok: unknown, code: number, message: string): asserts ok {
  if (!ok) throw new OperatorFault(code, message);
}
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}
function parsePrincipals(raw: string): Principal[] {
  if (!raw.trim()) return [];
  const list: unknown = JSON.parse(raw);
  if (!Array.isArray(list) || list.length < 1 || list.length > 16)
    throw Error("Invalid operator configuration.");
  const names = new Set<string>(),
    credentials = new Set<string>();
  return list.map((p: unknown) => {
    if (
      !object(p) ||
      typeof p.name !== "string" ||
      !/^[A-Za-z0-9_-]{3,32}$/.test(p.name) ||
      typeof p.role !== "string" ||
      !roles.includes(p.role as Role) ||
      typeof p.sha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(p.sha256) ||
      names.has(p.name) ||
      credentials.has(p.sha256)
    )
      throw Error("Invalid operator configuration.");
    names.add(p.name);
    credentials.add(p.sha256);
    return {
      name: p.name,
      role: p.role as Role,
      digest: Buffer.from(p.sha256, "hex"),
    };
  });
}
export type Announcement = {
  title: string;
  body: string;
  published: boolean;
  updated: number;
};
export function operatorAnnouncement(db: DatabaseSync): Announcement | null {
  const row = db
    .prepare("SELECT value FROM operator_settings WHERE key='announcement'")
    .get();
  return row ? (JSON.parse(String(row.value)) as Announcement) : null;
}
export function flagEnabled(db: DatabaseSync, key: Flag): boolean {
  return (
    db
      .prepare("SELECT value FROM operator_settings WHERE key=?")
      .get("flag." + key)?.value !== "off"
  );
}
const slugPattern = /^[a-z0-9][a-z0-9-]{1,47}$/;
const tokenPattern = /^rla_[A-Za-z0-9_-]{43}$/;

export function operator(db: DatabaseSync, raw = "", clock = () => Date.now()) {
  let principals: Principal[];
  try {
    principals = parsePrincipals(raw);
  } catch {
    return {
      enabled: false,
      misconfigured: true,
      route: () => {
        throw new OperatorFault(404, "Operator console unavailable.");
      },
    };
  }
  const enabled = principals.length > 0;
  const tx = <T>(fn: () => T) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const set = (key: string, value: string) =>
    db
      .prepare(
        "INSERT INTO operator_settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(key, value);
  function principal(token: string): Principal {
    assert(enabled, 404, "Operator console unavailable.");
    const digest = createHash("sha256")
      .update(tokenPattern.test(token) ? token : "invalid-operator-token")
      .digest();
    let match: Principal | undefined;
    for (const item of principals)
      if (timingSafeEqual(digest, item.digest)) match = item;
    assert(
      match && tokenPattern.test(token),
      401,
      "Operator credentials required.",
    );
    return match;
  }
  function permit(actor: Principal, min: Role) {
    assert(
      roles.indexOf(actor.role) >= roles.indexOf(min),
      403,
      "Your operator role cannot perform this action.",
    );
  }
  function audit(
    actor: Principal,
    operation: string,
    target: string,
    details: Record<string, unknown>,
  ) {
    db.prepare(
      "INSERT INTO operator_audit(created,actor,role,operation,target,details) VALUES(?,?,?,?,?,?)",
    ).run(
      clock(),
      actor.name,
      actor.role,
      operation,
      target,
      JSON.stringify(details),
    );
  }
  function route(method: string, path: string, body: unknown, token: string) {
    const actor = principal(token);
    assert(object(body), 400, "Invalid request.");
    const flags = () =>
      Object.fromEntries(flagKeys.map((key) => [key, flagEnabled(db, key)]));
    if (method === "GET" && path === "session")
      return { actor: actor.name, role: actor.role, flags: flags() };
    if (method === "GET" && path === "stats") {
      const count = (table: string) =>
        Number(
          db.prepare("SELECT count(*) AS total FROM " + table).get()?.total,
        );
      return {
        accounts: count("users"),
        registered: Number(
          db
            .prepare(
              "SELECT count(*) AS total FROM users WHERE handle IS NOT NULL",
            )
            .get()?.total,
        ),
        cloudSaves: count("saves"),
        scoredEntries: count("scores"),
        crews: count("crews"),
        openAttempts: Number(
          db
            .prepare(
              "SELECT count(*) AS total FROM tickets WHERE result IS NULL AND expires > ?",
            )
            .get(clock())?.total,
        ),
      };
    }
    if (method === "GET" && path === "announcement")
      return { announcement: operatorAnnouncement(db) };
    if (method === "PUT" && path === "announcement") {
      permit(actor, "editor");
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const text = typeof body.body === "string" ? body.body.trim() : "";
      assert(
        title.length >= 3 &&
          title.length <= 80 &&
          text.length >= 3 &&
          text.length <= 600 &&
          typeof body.published === "boolean",
        400,
        "Provide a title (3–80 characters), text (3–600), and a publish choice.",
      );
      const announcement = {
        title,
        body: text,
        published: body.published,
        updated: clock(),
      };
      return tx(() => {
        set("announcement", JSON.stringify(announcement));
        audit(
          actor,
          announcement.published
            ? "publish-announcement"
            : "unpublish-announcement",
          "announcement",
          { published: announcement.published },
        );
        return { announcement };
      });
    }
    if (method === "PUT" && path === "flag") {
      permit(actor, "owner");
      assert(
        typeof body.key === "string" &&
          flagKeys.includes(body.key as Flag) &&
          typeof body.enabled === "boolean",
        400,
        "Unsupported feature flag.",
      );
      const key = body.key as Flag,
        enabled = body.enabled;
      return tx(() => {
        const previous = flagEnabled(db, key);
        if (previous !== enabled) {
          set("flag." + key, enabled ? "on" : "off");
          audit(actor, "toggle-feature", key, { enabled });
        }
        return { flags: flags() };
      });
    }
    if (method === "GET" && path === "audit") {
      permit(actor, "owner");
      const rows = db
        .prepare(
          "SELECT id,created,actor,role,operation,target,details FROM operator_audit ORDER BY id DESC LIMIT 100",
        )
        .all();
      return {
        rows: rows.map(({ details, ...row }) => ({
          ...row,
          details: JSON.parse(String(details)),
        })),
      };
    }
    if (method === "GET" && path === "drafts") {
      permit(actor, "editor");
      return {
        drafts: db
          .prepare(
            "SELECT slug,title,revision,updated FROM operator_drafts ORDER BY updated DESC,slug LIMIT 40",
          )
          .all(),
      };
    }
    const slug = path.startsWith("drafts/") ? path.slice(7) : "";
    if (slugPattern.test(slug)) {
      permit(actor, "editor");
      if (method === "GET") {
        const row = db
          .prepare(
            "SELECT slug,title,revision,updated,payload FROM operator_drafts WHERE slug=?",
          )
          .get(slug);
        assert(row, 404, "Draft not found.");
        const { payload, ...meta } = row;
        return { ...meta, draft: JSON.parse(String(payload)) };
      }
      if (method === "PUT") {
        const revision = body.revision;
        assert(
          typeof revision === "number" &&
            Number.isSafeInteger(revision) &&
            revision >= 0 &&
            revision < 10000000,
          400,
          "Invalid draft revision.",
        );
        let draft;
        try {
          const serialized = JSON.stringify(body.draft);
          draft = parseWorkshop(serialized ?? "");
        } catch {
          throw new OperatorFault(400, "Import a valid workshop JSON draft.");
        }
        const report = validateWorkshop(draft, false);
        assert(
          report.level,
          422,
          report.errors.join(" ") || "Draft has no playable opening.",
        );
        return tx(() => {
          const prior = Number(
            db
              .prepare("SELECT revision FROM operator_drafts WHERE slug=?")
              .get(slug)?.revision ?? 0,
          );
          assert(
            prior === revision,
            409,
            "Draft revision changed. Open the latest draft before saving.",
          );
          const updated = clock();
          db.prepare(
            "INSERT INTO operator_drafts VALUES(?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,revision=excluded.revision,payload=excluded.payload,updated=excluded.updated",
          ).run(
            slug,
            draft.title,
            revision + 1,
            JSON.stringify(draft),
            updated,
          );
          audit(
            actor,
            revision ? "update-level-draft" : "create-level-draft",
            slug,
            { revision: revision + 1 },
          );
          return { slug, revision: revision + 1, updated };
        });
      }
    }
    throw new OperatorFault(404, "Unknown operator route.");
  }
  return { enabled, misconfigured: false, route };
}

export function loopbackOperatorPeer(
  remote: string | undefined,
  host: string | undefined,
  origin: string | undefined,
) {
  if (
    !remote ||
    !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote) ||
    !host ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)
  )
    return false;
  if (origin && origin.toLowerCase() !== "http://" + host.toLowerCase())
    return false;
  return true;
}
