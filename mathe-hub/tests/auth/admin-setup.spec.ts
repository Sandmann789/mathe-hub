import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createAgent, getCsrf, setupAdmin } from "./helpers.js";

describe("Admin-Setup", () => {
  it("sperrt ein zweites Admin-Setup dauerhaft", async () => {
    const app = createApp();
    const agent = createAgent(app);

    const first = await setupAdmin(agent);
    expect(first.status).toBe(200);

    const secondPage = await agent.get(`/setup?token=${process.env.SETUP_TOKEN}`);
    expect(secondPage.status).toBe(404);

    const attacker = createAgent(app);
    const csrf = await getCsrf(attacker, "/login");
    const second = await attacker.post("/api/setup").set("x-csrf-token", csrf).send({
      setupToken: process.env.SETUP_TOKEN,
      password: "NochEinSehrSicheresPasswort!42",
    });
    expect(second.status).toBe(404);
  });
});
