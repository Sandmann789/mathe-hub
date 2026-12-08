import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { buildTotpUri } from "../../src/security/totp.js";
import { renderErrorPage } from "../../src/utils/html.js";
import {
  createAgent,
  createRegistrationKeyViaApi,
  currentAdminTotp,
  loginAdmin,
  loginUser,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

/**
 * Begriffe, die vor dem Login nirgends auftauchen dürfen – weder im HTML noch in
 * eingebundenen Dateien oder deren Namen. Rechtstexte sind ausgenommen.
 */
const FORBIDDEN_TERMS: Array<[label: string, pattern: RegExp]> = [
  ["Spiel", /(?<![a-zäöüß])spiel/i],
  ["zocken", /zock/i],
  ["Casino", /casino|kasino/i],
  ["Coins", /\bcoins?\b/i],
  ["Gems", /\bgems?\b/i],
  ["Lobby", /lobby/i],
  ["Level", /\blevel/i],
  ["Games", /\bgam(e|es|ing|er)\b/i],
  ["Jackpot", /jackpot/i],
  ["Münzen", /münze|muenze/i],
  ["Währung", /währung|waehrung/i],
  ["Wetten", /\bwett(e|en|einsatz)\b/i],
  ["Gewinn", /gewinn/i],
  ["Loot", /\bloot/i],
  ["Shop", /\bshop\b/i],
  ["Bestenliste", /highscore|bestenliste|leaderboard/i],
];

const LEGAL_PATHS = new Set(["/impressum", "/datenschutz", "/nutzungsbedingungen"]);

function findForbidden(text: string): string[] {
  return FORBIDDEN_TERMS.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
}

function referencedPaths(html: string): string[] {
  const paths = new Set<string>();
  for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    paths.add(match[1]);
  }
  return [...paths];
}

function cssUrls(css: string): string[] {
  return [...css.matchAll(/url\("?(\/[^")]+)"?\)/g)].map((match) => match[1]);
}

type Agent = ReturnType<typeof createAgent>;

async function collectPublicPages(agent: Agent): Promise<Array<[string, string]>> {
  const pages: Array<[string, string]> = [];
  for (const path of [
    "/",
    "/login",
    "/register",
    "/admin-login",
    `/setup?token=${process.env.SETUP_TOKEN}`,
  ]) {
    const response = await agent.get(path);
    expect(response.status, path).toBe(200);
    pages.push([path, response.text]);
  }

  const notFound = await agent.get("/diese-seite-gibt-es-nicht");
  expect(notFound.status).toBe(404);
  pages.push(["404", notFound.text]);

  const setupClosed = await agent.get("/setup");
  expect(setupClosed.status).toBe(404);
  pages.push(["/setup ohne Token", setupClosed.text]);

  pages.push(["500", renderErrorPage(500)]);
  return pages;
}

describe("Öffentliche Seiten (neutral als Mathe Hub)", () => {
  it("enthalten keine verbotenen Begriffe – auch nicht in eingebundenen Dateien", async () => {
    const app = createApp();
    const agent = createAgent(app);
    const pages = await collectPublicPages(agent);

    const assets = new Set<string>();
    for (const [name, html] of pages) {
      expect(findForbidden(html), `Seite ${name}`).toEqual([]);
      for (const path of referencedPaths(html)) {
        if (!LEGAL_PATHS.has(path) && /\.[a-z0-9]+$/i.test(path)) {
          assets.add(path);
        }
      }
    }

    expect(assets.size).toBeGreaterThan(4);
    for (const path of [...assets]) {
      expect(findForbidden(path), `Dateiname ${path}`).toEqual([]);
      const response = await agent.get(path).buffer(true);
      expect(response.status, path).toBe(200);
      if (/\.(css|js|svg|txt)$/.test(path)) {
        const text = response.text ?? Buffer.from(response.body).toString("utf8");
        expect(findForbidden(text), `Inhalt ${path}`).toEqual([]);
        if (path.endsWith(".css")) {
          for (const nested of cssUrls(text)) {
            expect(findForbidden(nested), `Dateiname ${nested}`).toEqual([]);
            const nestedResponse = await agent.get(nested).buffer(true);
            expect(nestedResponse.status, nested).toBe(200);
            const nestedText = Buffer.isBuffer(nestedResponse.body)
              ? nestedResponse.body.toString("utf8")
              : (nestedResponse.text ?? "");
            expect(findForbidden(nestedText), `Inhalt ${nested}`).toEqual([]);
          }
        }
      }
    }
  });

  it("tragen den Namen Mathe Hub, noindex und kein Inline-JavaScript", async () => {
    const app = createApp();
    const agent = createAgent(app);
    const pages = await collectPublicPages(agent);

    for (const [name, html] of pages) {
      expect(html, name).toMatch(/<title>Mathe Hub( – [^<]+)?<\/title>/);
      expect(html, name).toContain('<meta name="robots" content="noindex, nofollow" />');
      expect(html, name).toContain('<meta property="og:site_name" content="Mathe Hub" />');
      expect(html, name).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
      expect(html, name).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
      expect(html, name).toContain('class="math-bg" aria-hidden="true"');
      expect(html, name).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
      expect(html, name).not.toMatch(/\son[a-z]+\s*=/i);
      expect(html, name).not.toMatch(/\sstyle\s*=/i);
      expect(html, name).not.toContain("/css/app.css");
    }

    const home = await agent.get("/");
    expect(home.text).toContain('<h1 id="seitentitel">Mathe Hub</h1>');
    expect(home.text).toContain('href="/login">Anmelden</a>');
    expect(home.text).toContain('href="/register">Konto erstellen</a>');
    expect(home.headers["content-security-policy"]).toContain("script-src 'self'");
    expect(home.headers["content-security-policy"]).not.toContain("unsafe-inline");
    expect(home.headers["content-security-policy"]).not.toContain("unsafe-eval");
  });

  it("setzt passende autocomplete-Attribute und Passwort-anzeigen-Buttons", async () => {
    const app = createApp();
    const agent = createAgent(app);

    const login = (await agent.get("/login")).text;
    expect(login).toMatch(/name="username"[^>]*autocomplete="username"/);
    expect(login).toMatch(/name="password" type="password"[^>]*autocomplete="current-password"/);
    expect(login).toContain('class="password-toggle"');

    const register = (await agent.get("/register")).text;
    expect(register).toContain("Zugangscode");
    expect(register).not.toContain("Registrierungsschlüssel");
    expect(register).toMatch(/name="registrationKey"[^>]*autocomplete="off"/);
    expect(register).toMatch(/name="password" type="password"[^>]*autocomplete="new-password"/);
    expect(register).toMatch(/name="passwordConfirm" type="password"[^>]*autocomplete="new-password"/);

    const adminLogin = (await agent.get("/admin-login")).text;
    expect(adminLogin).toMatch(/name="totpToken"[^>]*autocomplete="one-time-code"/);
  });

  it("sperrt Suchmaschinen per robots.txt", async () => {
    const app = createApp();
    const response = await createAgent(app).get("/robots.txt");
    expect(response.status).toBe(200);
    expect(response.text).toMatch(/User-agent: \*\s+Disallow: \/\s*$/);
  });

  it("leitet alte Adressen weiter und liefert interne Skripte nur mit Login aus", async () => {
    const app = createApp();
    const agent = createAgent(app);

    const spiele = await agent.get("/spiele");
    expect(spiele.status).toBe(301);
    expect(spiele.headers.location).toBe("/app/");

    const spieleAsset = await agent.get("/spiele/css/main.css?v=1");
    expect(spieleAsset.status).toBe(301);
    expect(spieleAsset.headers.location).toBe("/app/css/main.css?v=1");

    const lobby = await agent.get("/lobby");
    expect(lobby.status).toBe(301);
    expect(lobby.headers.location).toBe("/konto");

    for (const path of ["/app/", "/konto", "/js/konto.js"]) {
      const response = await agent.get(path);
      expect(response.status, path).toBe(302);
      expect(response.headers.location, path).toBe("/login");
    }

    expect((await agent.get("/js/admin.js")).status).toBe(404);
    expect((await agent.get("/js/lobby.js")).status).toBe(404);
    expect((await agent.get("/assets/ui/casino-stars.png")).status).toBe(404);
  });

  it("führt nach dem Login auf /app/ und zeigt Mathe Hub im Tab", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const key = (await createRegistrationKeyViaApi(adminAgent)).body.key;

    const adminPage = await adminAgent.get("/admin");
    expect(adminPage.status).toBe(200);
    expect(adminPage.text).toContain("<title>Mathe Hub – Admin</title>");
    expect((await adminAgent.get("/js/admin.js")).status).toBe(200);

    const userAgent = createAgent(app);
    expect((await registerUserViaApi(userAgent, { key, username: "rechnerin" })).status).toBe(201);
    const login = await loginUser(userAgent, { username: "rechnerin" });
    expect(login.status).toBe(200);
    expect(login.body.redirectTo).toBe("/app/");

    const workspace = await userAgent.get("/app/");
    expect(workspace.status).toBe(200);
    expect(workspace.text).toContain("<title>Mathe Hub</title>");

    // /app ohne Slash nur einmal umleiten – sonst ERR_TOO_MANY_REDIRECTS (Express matched beides).
    const withoutSlash = await userAgent.get("/app").redirects(0);
    expect([301, 302]).toContain(withoutSlash.status);
    expect(withoutSlash.headers.location).toBe("/app/");
    const followed = await userAgent.get("/app/");
    expect(followed.status).toBe(200);

    const konto = await userAgent.get("/konto");
    expect(konto.status).toBe(200);
    expect(konto.text).toContain("<title>Mathe Hub – Konto</title>");
    expect((await userAgent.get("/js/konto.js")).status).toBe(200);
    expect((await userAgent.get("/js/admin.js")).status).toBe(403);
  });

  it("verwendet Mathe Hub als Anzeigename im Authenticator", () => {
    const raw = buildTotpUri("JBSWY3DPEHPK3PXP", "Admin");
    const uri = new URL(raw);
    expect(uri.searchParams.get("issuer")).toBe("Mathe Hub");
    expect(decodeURIComponent(raw)).toMatch(/^otpauth:\/\/totp\/Mathe Hub:Admin\?/);
  });
});
