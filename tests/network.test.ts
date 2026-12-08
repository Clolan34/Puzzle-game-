import { afterEach, expect, it, vi } from "vitest";
import { Network } from "../src/network";

const a = "https://relic.local.test";
const b = "https://relic-staging.local.test";
const token = "a".repeat(43);
function setup() {
  const storage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
  };
  const local = storage();
  const session = storage();
  local.setItem("ri-endpoint", a);
  session.setItem("ri-token", token);
  session.setItem("ri-token-origin", a);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("location", { protocol: "https:", origin: a });
  return { local, session, net: new Network() };
}
const json = (x: object, status = 200) => Response.json(x, { status });
afterEach(() => vi.unstubAllGlobals());

it("keeps its working endpoint on failed connection and scopes its session to that endpoint", async () => {
  const { local, net, session } = setup();
  const fetcher = vi.fn(async (url: string, options: RequestInit) => {
    const parsed = new URL(url);
    if (parsed.origin === b) return json({ error: "Server unavailable." }, 503);
    if (parsed.pathname === "/api/health") return json({ version: 2 });
    expect(new Headers(options.headers).get("Authorization")).toBe(
      "Bearer " + token,
    );
    return json({ id: "guest" });
  });
  vi.stubGlobal("fetch", fetcher);
  await net.connect(a);
  expect(net.me?.id).toBe("guest");
  await expect(net.connect(b)).rejects.toMatchObject({ status: 503 });
  expect(net.base).toBe(a);
  expect(local.getItem("ri-endpoint")).toBe(a);
  expect(session.getItem("ri-token")).toBe(token);
  const candidate = fetcher.mock.calls.find(([url]) => url.startsWith(b));
  expect(new Headers(candidate?.[1].headers).has("Authorization")).toBe(false);
});

it("drops an online session after account deletion without clearing unrelated local data", async () => {
  const { local, session, net } = setup();
  local.setItem("my-local-campaign", "level-3");
  const fetcher = vi.fn(async (url: string, options: RequestInit) => {
    expect(url).toBe(a + "/api/account");
    expect(options.method).toBe("DELETE");
    expect(options.redirect).toBe("error");
    return json({ ok: true });
  });
  vi.stubGlobal("fetch", fetcher);
  await net.deleteAccount("the-current-password");
  expect(session.getItem("ri-token")).toBeNull();
  expect(net.token).toBe("");
  expect(local.getItem("my-local-campaign")).toBe("level-3");
});
