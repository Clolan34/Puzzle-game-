export class NetworkFault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class Network {
  base = "";
  token = "";
  connected = false;
  me: {
    id: string;
    name: string;
    region: string;
    handle: string;
    medals: number;
  } | null = null;
  code = "";
  region = "";
  rows: { name: string; score: number; region: string }[] = [];
  selfRank: { rank: number; score: number } | null = null;
  revision = 0;
  private tokenOrigin = "";

  constructor() {
    try {
      const endpoint = localStorage.getItem("ri-endpoint");
      this.base = endpoint ?? import.meta.env.VITE_ONLINE_URL ?? "";
      const token = sessionStorage.getItem("ri-token");
      // A legacy session may be adopted only for its explicitly saved endpoint.
      const origin = sessionStorage.getItem("ri-token-origin") ?? endpoint;
      if (token && origin && this.address(origin) === this.address(this.base)) {
        this.token = token;
        this.tokenOrigin = this.address(origin);
      }
    } catch {}
  }
  address(raw: string) {
    let url: URL;
    try {
      url = new URL(
        raw || (location.protocol.startsWith("http") ? location.origin : ""),
      );
    } catch {
      throw Error("Enter an HTTPS game server address.");
    }
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
        ))
    )
      throw Error("Enter an HTTPS game server address.");
    return url.origin;
  }
  private forgetSession() {
    this.token = "";
    this.tokenOrigin = "";
    this.me = null;
    this.code = "";
    this.rows = [];
    this.selfRank = null;
    this.revision = 0;
    try {
      sessionStorage.removeItem("ri-token");
      sessionStorage.removeItem("ri-token-origin");
    } catch {}
  }
  private async request(
    origin: string,
    p: string,
    body: unknown,
    method: string,
    token = "",
  ) {
    if (!/^[a-z]+$/.test(p)) throw Error("Invalid game server route.");
    const res = await fetch(origin + "/api/" + p, {
      method,
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new NetworkFault(
        res.status,
        typeof data?.error === "string"
          ? data.error
          : "Network request failed.",
      );
    if (!data || typeof data !== "object")
      throw new NetworkFault(
        res.status,
        "Game server returned an invalid response.",
      );
    return data;
  }
  async api(
    p: string,
    body?: unknown,
    method = body === undefined ? "GET" : "POST",
  ) {
    const origin = this.address(this.base);
    const token = this.tokenOrigin === origin ? this.token : "";
    try {
      return await this.request(origin, p, body, method, token);
    } catch (e) {
      // A failed password check does not also sign the player out.
      if (
        token &&
        e instanceof NetworkFault &&
        e.status === 401 &&
        p === "me" &&
        this.token === token &&
        this.tokenOrigin === origin
      )
        this.forgetSession();
      throw e;
    }
  }
  async connect(v: string) {
    const origin = this.address(v);
    // A handshake never sends a session token and cannot replace a working
    // endpoint unless the selected server speaks the expected protocol.
    const h = await this.request(origin, "health", undefined, "GET");
    if (h.version !== 2) throw Error("Game server unavailable.");
    if (origin !== this.tokenOrigin) this.forgetSession();
    this.base = origin;
    try {
      localStorage.setItem("ri-endpoint", origin);
    } catch {}
    this.connected = true;
    if (this.token) this.me = await this.api("me").catch(() => null);
  }
  async auth(p: string, d: unknown) {
    const origin = this.address(this.base);
    const r = await this.api(p, d);
    if (this.address(this.base) !== origin)
      throw Error("The game server changed.");
    if (typeof r.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(r.token))
      throw Error("Game server returned an invalid session.");
    this.token = r.token;
    this.tokenOrigin = origin;
    this.me = null;
    try {
      sessionStorage.setItem("ri-token", this.token);
      sessionStorage.setItem("ri-token-origin", origin);
    } catch {}
    this.me = await this.api("me");
  }
  async signOut() {
    try {
      await this.api("logout", {});
    } catch (error) {
      if (!(error instanceof NetworkFault && error.status === 401)) throw error;
    }
    this.forgetSession();
  }
  async deleteAccount(password?: string) {
    await this.api(
      "account",
      password === undefined ? {} : { password },
      "DELETE",
    );
    this.forgetSession();
  }
  async board() {
    const r = await this.api("board", { code: this.code, region: this.region });
    this.rows = r.rows;
    this.selfRank = r.self ?? null;
  }
}
