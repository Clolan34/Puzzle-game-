import { expect, it } from "vitest";
import { service } from "../server/service";
import { generate, solve } from "../src/content";
import { fresh } from "../src/state";
const user = {
  name: "Ama",
  region: "GH",
  handle: "ama_test",
  password: "a-test-only-passphrase",
};
it("upgrades a guest account, signs in across devices and revokes the old session", async () => {
  const api = service(":memory:");
  try {
    const t = (await api.route("POST", "guest", user)).token,
      first = await api.route("GET", "me", {}, t);
    const reg = await api.route("POST", "register", user, t);
    await expect(api.route("GET", "me", {}, t)).rejects.toMatchObject({
      code: 401,
    });
    const login = await api.route("POST", "login", user);
    expect((await api.route("GET", "me", {}, login.token)).id).toBe(first.id);
    await api.route(
      "PUT",
      "profile",
      { name: "Yaw", region: "OTHER" },
      reg.token,
    );
    expect((await api.route("GET", "me", {}, login.token)).name).toBe("Yaw");
    await api.route("POST", "logout", {}, login.token);
    await expect(api.route("GET", "me", {}, login.token)).rejects.toMatchObject(
      { code: 401 },
    );
  } finally {
    api.db.close();
  }
});
it("isolates cloud saves, validates shape and rejects revision conflicts", async () => {
  const api = service(":memory:");
  try {
    const t = (await api.route("POST", "register", user)).token,
      u = (await api.route("POST", "login", user)).token,
      other = (await api.route("POST", "guest", user)).token,
      s = fresh();
    s.coins = 185;
    expect(await api.route("PUT", "save", { revision: 0, save: s }, t)).toEqual(
      { revision: 1 },
    );
    expect((await api.route("GET", "save", {}, u)).save.coins).toBe(185);
    expect((await api.route("GET", "save", {}, other)).save).toBeNull();
    await expect(
      api.route("PUT", "save", { revision: 0, save: s }, u),
    ).rejects.toMatchObject({ code: 409 });
    await expect(
      api.route("PUT", "save", { revision: 1, save: { ...s, coins: -1 } }, u),
    ).rejects.toMatchObject({ code: 400 });
  } finally {
    api.db.close();
  }
});
it("validates replay ownership and moves, returns one score on retry, settles medals once", async () => {
  let now = Date.UTC(2026, 11, 5);
  const api = service(":memory:", () => now);
  try {
    const t = (await api.route("POST", "guest", user)).token,
      o = (await api.route("POST", "guest", { ...user, region: "OTHER" }))
        .token;
    for (const auth of [t, o]) {
      const a = await api.route("POST", "attempts", {}, auth),
        actions = solve(generate(a.index, 1, "Ranked"))!.moves;
      await expect(
        api.route(
          "POST",
          "submit",
          { ticket: a.ticket, actions },
          auth === t ? o : t,
        ),
      ).rejects.toMatchObject({ code: 409 });
      await expect(
        api.route(
          "POST",
          "submit",
          { ticket: a.ticket, actions: [[0, 99]] },
          auth,
        ),
      ).rejects.toMatchObject({ code: 422 });
      await expect(
        api.route("POST", "submit", { ticket: a.ticket, actions: [] }, auth),
      ).rejects.toMatchObject({ code: 422 });
      const v = await api.route(
        "POST",
        "submit",
        { ticket: a.ticket, actions, score: 1e10 },
        auth,
      );
      expect(v.score).toBeLessThan(1e10);
      expect(
        await api.route("POST", "submit", { ticket: a.ticket, actions }, auth),
      ).toEqual(v);
    }
    expect((await api.route("POST", "board", {}, t)).rows).toHaveLength(2);
    expect(
      (await api.route("POST", "board", { region: "GH" }, t)).rows,
    ).toHaveLength(1);
    now += 7 * 86400000;
    const a = await api.route("GET", "me", {}, t);
    expect(a.medals).toBeGreaterThan(0);
    expect((await api.route("GET", "me", {}, t)).medals).toBe(a.medals);
  } finally {
    api.db.close();
  }
});
it("creates shareable friend challenges with matching seeds and expiry", async () => {
  let now = Date.now();
  const api = service(":memory:", () => now);
  try {
    const t = (await api.route("POST", "guest", user)).token,
      o = (await api.route("POST", "guest", user)).token,
      { code } = await api.route("POST", "friends", {}, t);
    const a = await api.route("POST", "attempts", { code }, t),
      b = await api.route("POST", "attempts", { code }, o);
    expect(a.seed).toBe(b.seed);
    expect(a.ticket).not.toBe(b.ticket);
    await api.route(
      "POST",
      "submit",
      {
        ticket: a.ticket,
        actions: solve(generate(a.index, 1, "Ranked"))!.moves,
      },
      t,
    );
    expect((await api.route("POST", "board", { code }, o)).rows).toHaveLength(
      1,
    );
    expect((await api.route("POST", "board", {}, o)).rows).toHaveLength(0);
    now += 8 * 86400000;
    await expect(
      api.route("POST", "attempts", { code }, t),
    ).rejects.toMatchObject({ code: 404 });
  } finally {
    api.db.close();
  }
});

it("deletes a registered account and its sessions, cloud data and owned challenge only after password verification", async () => {
  const api = service(":memory:");
  try {
    const signUp = (await api.route("POST", "register", user)).token;
    const secondDevice = (await api.route("POST", "login", user)).token;
    const other = (await api.route("POST", "guest", { ...user, name: "Yaw" }))
      .token;
    await api.route("PUT", "save", { revision: 0, save: fresh() }, signUp);
    const { code } = await api.route("POST", "friends", {}, signUp);
    const a = await api.route("POST", "attempts", { code }, other);
    await api.route(
      "POST",
      "submit",
      {
        ticket: a.ticket,
        actions: solve(generate(a.index, 1, "Ranked"))!.moves,
      },
      other,
    );
    await expect(
      api.route(
        "DELETE",
        "account",
        { password: "not-the-right-password" },
        signUp,
      ),
    ).rejects.toMatchObject({ code: 401 });
    expect((await api.route("GET", "save", {}, secondDevice)).revision).toBe(1);

    expect(
      await api.route("DELETE", "account", { password: user.password }, signUp),
    ).toEqual({ ok: true });
    for (const token of [signUp, secondDevice])
      await expect(api.route("GET", "me", {}, token)).rejects.toMatchObject({
        code: 401,
      });
    await expect(api.route("POST", "login", user)).rejects.toMatchObject({
      code: 401,
    });
    await expect(
      api.route("POST", "board", { code }, other),
    ).rejects.toMatchObject({ code: 404 });
    expect((await api.route("GET", "me", {}, other)).name).toBe("Yaw");
    expect(api.db.prepare("SELECT count(*) AS n FROM saves").get()?.n).toBe(0);
    expect(api.db.prepare("SELECT count(*) AS n FROM scores").get()?.n).toBe(0);

    const replacement = (await api.route("POST", "register", user)).token;
    expect((await api.route("GET", "save", {}, replacement)).save).toBeNull();
  } finally {
    api.db.close();
  }
});
it("deletes an authenticated unregistered guest without a password", async () => {
  const api = service(":memory:");
  try {
    const t = (await api.route("POST", "guest", user)).token;
    expect(await api.route("DELETE", "account", {}, t)).toEqual({ ok: true });
    await expect(api.route("GET", "me", {}, t)).rejects.toMatchObject({
      code: 401,
    });
  } finally {
    api.db.close();
  }
});
it("returns the active player's position in global and regional boards without exposing account IDs", async () => {
  const api = service(":memory:");
  try {
    const g = (await api.route("POST", "guest", { ...user, region: "GH" }))
      .token;
    const o = (await api.route("POST", "guest", { ...user, region: "OTHER" }))
      .token;
    for (const auth of [g, o]) {
      const a = await api.route("POST", "attempts", {}, auth);
      await api.route(
        "POST",
        "submit",
        {
          ticket: a.ticket,
          actions: solve(generate(a.index, 1, "Ranked"))!.moves,
        },
        auth,
      );
    }
    const gh = await api.route("POST", "board", { region: "GH" }, g);
    const other = await api.route("POST", "board", { region: "OTHER" }, o);
    expect(gh.rows).toHaveLength(1);
    expect(other.rows).toHaveLength(1);
    expect(gh.self).toEqual({ rank: 1, score: gh.rows[0].score });
    expect(other.self).toEqual({ rank: 1, score: other.rows[0].score });
    expect(gh.rows[0]).not.toHaveProperty("id");
    expect(
      (await api.route("POST", "board", { region: "GH" }, o)).self,
    ).toBeNull();
    const global = await api.route("POST", "board", {}, g);
    expect(global.rows).toHaveLength(2);
    expect(global.self.rank).toBeGreaterThanOrEqual(1);
    expect(global.self.rank).toBeLessThanOrEqual(2);
  } finally {
    api.db.close();
  }
});
it("supports a seeded weekly cooperative guardian with authoritative shared damage and one clear reward", async () => {
  let now = Date.UTC(2026, 11, 5);
  const api = service(":memory:", () => now);
  try {
    const t = (await api.route("POST", "guest", user)).token;
    const o = (await api.route("POST", "guest", { ...user, name: "Yaw" }))
      .token;
    const spectator = (
      await api.route("POST", "guest", { ...user, name: "Kofi" })
    ).token;
    const { crew } = await api.route(
      "POST",
      "crew",
      { name: "Lagoon Guard" },
      t,
    );
    expect(crew.members).toBe(1);
    const joined = await api.route("POST", "crew", { code: crew.code }, o);
    expect(joined.crew.members).toBe(2);
    await expect(
      api.route("POST", "attempts", { crew: true }, spectator),
    ).rejects.toMatchObject({ code: 409 });
    const a = await api.route("POST", "attempts", { crew: true }, t);
    const b = await api.route("POST", "attempts", { crew: true }, o);
    expect(a.seed).toBe(b.seed);
    const actions = solve(generate(a.index, 1, "Ranked"))!.moves;
    const first = await api.route(
      "POST",
      "submit",
      { ticket: a.ticket, actions },
      t,
    );
    const solo = (await api.route("GET", "crew", {}, t)).crew;
    expect(solo.cleared).toBe(false);
    expect(solo.damage).toBe(first.score);
    expect(solo.contributors).toBe(1);
    await api.route("POST", "submit", { ticket: b.ticket, actions }, o);
    await api.route("POST", "submit", { ticket: b.ticket, actions }, o);
    const duo = (await api.route("GET", "crew", {}, t)).crew;
    expect(duo.damage).toBe(first.score * 2);
    expect(duo.contributors).toBe(2);
    // Crew codes select random boards. Two valid wins sometimes total less than
    // the shared damage goal, in which case a third contributor takes it over.
    expect(duo.cleared).toBe(duo.damage >= duo.target);
    if (!duo.cleared) {
      expect((await api.route("GET", "me", {}, t)).medals).toBe(0);
      await api.route("POST", "crew", { code: crew.code }, spectator);
      const c = await api.route("POST", "attempts", { crew: true }, spectator);
      expect(c.seed).toBe(a.seed);
      await api.route(
        "POST",
        "submit",
        { ticket: c.ticket, actions },
        spectator,
      );
      await api.route(
        "POST",
        "submit",
        { ticket: c.ticket, actions },
        spectator,
      );
      const team = (await api.route("GET", "crew", {}, t)).crew;
      expect(team.damage).toBe(first.score * 3);
      expect(team.contributors).toBe(3);
      expect(team.cleared).toBe(true);
    }
    expect((await api.route("GET", "me", {}, t)).medals).toBe(25);
    expect((await api.route("GET", "me", {}, o)).medals).toBe(25);
    expect((await api.route("POST", "board", {}, t)).rows).toHaveLength(0);
    expect((await api.route("DELETE", "crew", {}, o)).crew).toBeNull();
    expect((await api.route("GET", "crew", {}, t)).crew.cleared).toBe(true);
    now += 86400000 * 7;
    expect((await api.route("GET", "crew", {}, t)).crew).toMatchObject({
      damage: 0,
      cleared: false,
    });
  } finally {
    api.db.close();
  }
});
