import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { operator, loopbackOperatorPeer } from "../server/operator";
import { service } from "../server/service";
import { makeWorkshop } from "../src/interactive-extras";
import { generate, solve } from "../src/content";
import { fresh } from "../src/state";

const tokens = {
  viewer: "rla_" + "A".repeat(43),
  editor: "rla_" + "B".repeat(43),
  owner: "rla_" + "C".repeat(43),
};
const settings = JSON.stringify(
  Object.entries(tokens).map(([role, token]) => ({
    role,
    name: role + "-qa",
    sha256: createHash("sha256").update(token).digest("hex"),
  })),
);
const connections: ReturnType<typeof service>[] = [];
function setup() {
  const clock = () => Date.UTC(2026, 11, 8, 12);
  const api = service(":memory:", clock);
  connections.push(api);
  return { api, ops: operator(api.db, settings, clock) };
}
afterEach(() => {
  for (const a of connections.splice(0)) a.db.close();
});

describe("local operator controls", () => {
  it("is disabled without a configuration, fails closed on invalid config, and recognizes direct loopback only", () => {
    const { api } = setup();
    const empty = operator(api.db);
    expect(empty.enabled).toBe(false);
    expect(() => empty.route("GET", "session", {}, tokens.owner)).toThrow();
    expect(operator(api.db, '[{"role":"unknown"}]').misconfigured).toBe(true);
    expect(loopbackOperatorPeer("127.0.0.1", "127.0.0.1:4141", undefined)).toBe(
      true,
    );
    expect(loopbackOperatorPeer("::1", "[::1]:4141", "http://[::1]:4141")).toBe(
      true,
    );
    expect(loopbackOperatorPeer("192.0.2.10", "localhost", undefined)).toBe(
      false,
    );
    expect(loopbackOperatorPeer("127.0.0.1", "example.com", undefined)).toBe(
      false,
    );
    expect(
      loopbackOperatorPeer("127.0.0.1", "localhost", "https://example.com"),
    ).toBe(false);
  });
  it("uses independent operator credentials and limits viewer/editor privileges", async () => {
    const { api, ops } = setup();
    const player = (
      await api.route("POST", "guest", { name: "Test Guest", region: "GH" })
    ).token;
    expect(() => ops.route("GET", "stats", {}, player)).toThrow(/credentials/);
    expect(ops.route("GET", "session", {}, tokens.viewer)).toMatchObject({
      actor: "viewer-qa",
      role: "viewer",
    });
    expect(ops.route("GET", "stats", {}, tokens.viewer)).toMatchObject({
      accounts: 1,
      registered: 0,
    });
    expect(() =>
      ops.route(
        "PUT",
        "announcement",
        { title: "Hello", body: "Welcome", published: true },
        tokens.viewer,
      ),
    ).toThrow(/role/);
    expect(() => ops.route("GET", "drafts", {}, tokens.viewer)).toThrow(/role/);
    expect(() =>
      ops.route(
        "PUT",
        "flag",
        { key: "tournaments", enabled: false },
        tokens.editor,
      ),
    ).toThrow(/role/);
    expect(() => ops.route("GET", "audit", {}, tokens.editor)).toThrow(/role/);
    expect(() =>
      ops.route(
        "PUT",
        "flag",
        { key: "someUnknown", enabled: false },
        tokens.owner,
      ),
    ).toThrow(/feature flag/);
    await expect(
      api.route("GET", "me", {}, tokens.owner),
    ).rejects.toMatchObject({ code: 401 });
  });
  it("changes the public announcement only on publish and retains an administrative record", async () => {
    const { api, ops } = setup();
    const note = {
      title: "Scheduled maintenance",
      body: "The local crew board is available.",
      published: true,
    };
    expect(await api.route("GET", "announcements")).toEqual({
      announcement: null,
    });
    ops.route("PUT", "announcement", note, tokens.editor);
    expect(await api.route("GET", "announcements")).toMatchObject({
      announcement: { title: note.title, body: note.body },
    });
    ops.route(
      "PUT",
      "announcement",
      { ...note, published: false },
      tokens.editor,
    );
    expect(await api.route("GET", "announcements")).toEqual({
      announcement: null,
    });
    const activity = ops.route("GET", "audit", {}, tokens.owner);
    expect(activity).toMatchObject({
      rows: [
        { operation: "unpublish-announcement" },
        { operation: "publish-announcement", actor: "editor-qa" },
      ],
    });
    expect(JSON.stringify(activity)).not.toContain(note.body);
    expect(JSON.stringify(activity)).not.toContain(tokens.editor);
  });
  it("protects validated level drafts and rejects overwriting a newer draft", () => {
    const { ops } = setup();
    const draft = makeWorkshop();
    expect(
      ops.route(
        "PUT",
        "drafts/emerald-isle",
        { revision: 0, draft },
        tokens.editor,
      ),
    ).toMatchObject({ revision: 1 });
    expect(
      ops.route("GET", "drafts/emerald-isle", {}, tokens.editor),
    ).toMatchObject({ revision: 1, draft });
    expect(() =>
      ops.route(
        "PUT",
        "drafts/emerald-isle",
        { revision: 0, draft },
        tokens.editor,
      ),
    ).toThrow(/revision changed/);
    const broken = { ...draft, colors: draft.colors.map(() => 0) };
    expect(() =>
      ops.route(
        "PUT",
        "drafts/emerald-isle",
        { revision: 1, draft: broken },
        tokens.editor,
      ),
    ).toThrow(/pre-existing/);
    expect(
      ops.route(
        "PUT",
        "drafts/emerald-isle",
        { revision: 1, draft: { ...draft, title: "New title" } },
        tokens.editor,
      ),
    ).toMatchObject({ revision: 2 });
    expect(ops.route("GET", "audit", {}, tokens.owner)).toMatchObject({
      rows: [
        { operation: "update-level-draft" },
        { operation: "create-level-draft" },
      ],
    });
  });
  it("actually pauses new ranked or cloud writes without interrupting existing results or restore", async () => {
    const { api, ops } = setup();
    const player = (
      await api.route("POST", "guest", { name: "Test Guest", region: "GH" })
    ).token;
    const save = fresh();
    await api.route("PUT", "save", { revision: 0, save }, player);
    const open = await api.route("POST", "attempts", {}, player);
    for (const key of [
      "tournaments",
      "crewExpeditions",
      "friendChallenges",
      "cloudWrites",
    ])
      ops.route("PUT", "flag", { key, enabled: false }, tokens.owner);
    await expect(
      api.route("POST", "attempts", {}, player),
    ).rejects.toMatchObject({ code: 503 });
    await expect(
      api.route("POST", "attempts", { crew: true }, player),
    ).rejects.toMatchObject({ code: 503 });
    await expect(
      api.route("POST", "friends", {}, player),
    ).rejects.toMatchObject({ code: 503 });
    await expect(
      api.route("PUT", "save", { revision: 1, save }, player),
    ).rejects.toMatchObject({ code: 503 });
    expect(await api.route("GET", "save", {}, player)).toMatchObject({
      revision: 1,
      save,
    });
    const actions = solve(generate(open.index, 1, "Ranked"))!.moves;
    expect(
      await api.route(
        "POST",
        "submit",
        { ticket: open.ticket, actions },
        player,
      ),
    ).toHaveProperty("score");
    ops.route(
      "PUT",
      "flag",
      { key: "tournaments", enabled: true },
      tokens.owner,
    );
    expect(await api.route("POST", "attempts", {}, player)).toHaveProperty(
      "ticket",
    );
  });
});
