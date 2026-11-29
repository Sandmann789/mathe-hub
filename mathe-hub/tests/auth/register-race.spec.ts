import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import {
  createAgent,
  createRegistrationKeyViaApi,
  currentAdminTotp,
  loginAdmin,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

describe("Registrierung parallel", () => {
  it("verbraucht denselben Schluessel nur einmal", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);

    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());

    const keyResponse = await createRegistrationKeyViaApi(adminAgent);
    const key = keyResponse.body.key as string;

    const [first, second] = await Promise.all([
      registerUserViaApi(createAgent(app), {
        key,
        username: "parallel1",
      }),
      registerUserViaApi(createAgent(app), {
        key,
        username: "parallel2",
      }),
    ]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);
  });
});
