import {
  AuditAction,
  Prisma,
  SessionType,
  UserRole,
  UserStatus,
  type User,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env, isDevAutoLoginEnabled } from "../../config/env.js";
import {
  COMMON_PASSWORDS,
  generateBackupCodes,
  generateCsrfToken,
  generateRegistrationKey,
  generateSessionToken,
  hashPassword,
  hashValue,
  hashIp,
  isReservedUsername,
  normalizeUsername,
  openSealedText,
  passwordNeedsRehash,
  sanitizeUserAgent,
  sealText,
  verifyPassword,
  verifyPasswordWithDummyHash,
} from "../../security/crypto.js";
import {
  buildTotpQrDataUrl,
  buildTotpUri,
  generateTotpSecret,
  hashBackupCode,
  verifyTotpToken,
} from "../../security/totp.js";
import { getLoginProtectionState, sleepMs } from "../../middleware/rateLimit.js";
import { writeAuditLog, writeAuditLogInBackground } from "../system/auditService.js";
import { runInBackground } from "../system/backgroundTasks.js";
import {
  invalidateCachedSession,
  invalidateCachedSessionsOfUser,
} from "../../middleware/sessionCache.js";
import { span } from "../../perf/timing.js";
import {
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "../../legal/versions.js";

const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[A-Za-z0-9_-]+$/);

const registrationSchema = z
  .object({
    registrationKey: z.string().trim().min(8).max(64),
    username: usernameSchema,
    password: z.string().min(12).max(128),
    passwordConfirm: z.string().min(12).max(128),
    /** Pflicht: Nutzungsbedingungen akzeptiert */
    acceptTerms: z.literal(true, {
      message: "Nutzungsbedingungen muessen akzeptiert werden.",
    }),
    /** Pflicht: Datenschutz gelesen */
    acceptPrivacy: z.literal(true, {
      message: "Datenschutzerklaerung muss bestaetigt werden.",
    }),
    /** Altersgruppe bestätigt (kein Geburtsdatum) */
    ageGroupConfirmed: z.literal(true, {
      message: "Altersbestaetigung erforderlich.",
    }),
    /**
     * true = Nutzer liegt unter der vorläufigen Altersgrenze → Elterneinwilligungs-Platzhalter.
     * Ohne konfiguriertes LEGAL_MIN_AGE wird dies ignoriert, sofern ageGroupConfirmed gesetzt ist.
     */
    underMinAge: z.boolean().optional().default(false),
  })
  .superRefine((value, context) => {
    if (value.password !== value.passwordConfirm) {
      context.addIssue({
        code: "custom",
        path: ["passwordConfirm"],
        message: "Passwoerter stimmen nicht ueberein.",
      });
    }
  });

const adminSetupSchema = z.object({
  setupToken: z.string().min(24),
  password: z.string().min(14).max(128),
});

const loginSchema = z.object({
  username: z.string().trim().min(1).max(20),
  password: z.string().min(1).max(128),
  totpToken: z.string().trim().max(32).optional(),
  remember: z.boolean().optional().default(false),
});

function assertPasswordStrength(password: string, minLength: number) {
  if (password.length < minLength || password.length > 128) {
    throw new Error(
      `Passwort muss zwischen ${minLength} und 128 Zeichen lang sein.`,
    );
  }

  const checks = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];

  if (checks.filter(Boolean).length < 3) {
    throw new Error(
      "Passwort ist zu schwach. Nutze Gross-/Kleinbuchstaben, Zahlen und Sonderzeichen.",
    );
  }

  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    throw new Error("Passwort ist zu haeufig und deshalb nicht erlaubt.");
  }
}

function canonicalizeRegistrationKey(input: string): string {
  return input.replaceAll(/[^A-Za-z0-9]/g, "").toUpperCase();
}

async function createSession(options: {
  user: Pick<User, "id" | "role">;
  remember: boolean;
  ip: string;
  userAgent?: string;
}) {
  const rawToken = generateSessionToken();
  const csrfToken = generateCsrfToken();
  const now = new Date();
  const isAdmin = options.user.role === UserRole.admin;
  const idleMs = isAdmin
    ? env.ADMIN_IDLE_MINUTES * 60_000
    : env.USER_IDLE_DAYS * 24 * 60 * 60_000;
  const absoluteMs = isAdmin
    ? env.ADMIN_ABSOLUTE_HOURS * 60 * 60_000
    : env.USER_ABSOLUTE_DAYS * 24 * 60 * 60_000;

  const session = await prisma.session.create({
    data: {
      userId: options.user.id,
      sessionHash: hashValue(rawToken),
      csrfToken,
      type: isAdmin ? SessionType.admin : SessionType.user,
      persistent: !isAdmin && options.remember,
      expiresAt: new Date(now.getTime() + idleMs),
      absoluteExpiresAt: new Date(now.getTime() + absoluteMs),
      ipHash: hashIp(options.ip),
      userAgent: sanitizeUserAgent(options.userAgent),
    },
  });

  return {
    rawToken,
    session,
  };
}

async function recordLoginAttempt(input: {
  username: string;
  ip: string;
  success: boolean;
  userId?: string;
}) {
  await span("loginAttempt", () =>
    prisma.loginAttempt.create({
      data: {
        usernameLower: normalizeUsername(input.username),
        userId: input.userId,
        ipHash: hashIp(input.ip),
        success: input.success,
      },
    }),
  );
}

async function rehashPasswordIfNeeded(user: Pick<User, "id" | "passwordHash">, password: string) {
  if (!passwordNeedsRehash(user.passwordHash)) {
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });
}

export async function adminExists(): Promise<boolean> {
  const count = await prisma.user.count({ where: { role: UserRole.admin } });
  return count > 0;
}

export async function setupAdmin(input: { setupToken: string; password: string; ip: string }) {
  const parsed = adminSetupSchema.parse(input);

  if (parsed.setupToken !== env.SETUP_TOKEN) {
    throw new Error("Setup nicht verfuegbar.");
  }

  assertPasswordStrength(parsed.password, 14);

  const totpSecret = generateTotpSecret();
  const backupCodes = generateBackupCodes();

  try {
    const admin = await prisma.$transaction(
      async (tx) => {
        const existingAdmin = await tx.user.count({
          where: { role: UserRole.admin },
        });

        if (existingAdmin > 0) {
          throw new Error("ADMIN_EXISTS");
        }

        return tx.user.create({
          data: {
            username: "Admin",
            usernameLower: "admin",
            passwordHash: await hashPassword(parsed.password),
            role: UserRole.admin,
            totpEnabled: true,
            totpSecret: sealText(totpSecret),
            totpBackupCodes: sealText(JSON.stringify(backupCodes.map(hashBackupCode))),
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    const ipHash = hashIp(input.ip);
    await writeAuditLog({
      actorId: admin.id,
      action: AuditAction.admin_setup,
      targetType: "user",
      targetId: admin.id,
      detail: "Initialer Admin erstellt",
      ipHash,
    });

    return {
      qrCodeDataUrl: await buildTotpQrDataUrl(totpSecret, "Admin"),
      totpSecret,
      totpUri: buildTotpUri(totpSecret, "Admin"),
      backupCodes,
    };
  } catch (error) {
    await writeAuditLog({
      action: AuditAction.admin_setup_failed,
      detail: "Admin-Setup fehlgeschlagen",
      ipHash: hashIp(input.ip),
    });

    if (error instanceof Error && error.message === "ADMIN_EXISTS") {
      throw new Error("Setup nicht verfuegbar.");
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error("Setup nicht verfuegbar.");
    }

    throw error;
  }
}

export async function registerUser(input: {
  registrationKey: string;
  username: string;
  password: string;
  passwordConfirm: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  ageGroupConfirmed: boolean;
  underMinAge?: boolean;
  ip: string;
}) {
  let parsed: z.infer<typeof registrationSchema>;
  try {
    parsed = registrationSchema.parse(input);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const mismatch = error.issues.find((issue) => issue.path.includes("passwordConfirm"));
      if (mismatch) {
        throw new Error("Passwoerter stimmen nicht ueberein.");
      }
      throw new Error(error.issues[0]?.message ?? "Ungueltige Registrierungsdaten.");
    }
    throw error;
  }
  assertPasswordStrength(parsed.password, 12);

  if (isReservedUsername(parsed.username)) {
    throw new Error("Dieser Benutzername ist reserviert.");
  }

  if (parsed.underMinAge && env.LEGAL_MIN_AGE > 0) {
    throw new Error("Registrierung fuer diese Altersangabe ist nicht freigeschaltet.");
  }

  const usernameLower = normalizeUsername(parsed.username);
  const keyHash = hashValue(canonicalizeRegistrationKey(parsed.registrationKey));
  const now = new Date();
  // Hash vor der Transaktion berechnen: die Serializable-Transaktion bleibt so kurz offen.
  const passwordHash = await hashPassword(parsed.password);

  try {
    const user = await span("registerTx", () => prisma.$transaction(
      async (tx) => {
        const existingUser = await tx.user.findUnique({
          where: { usernameLower },
          select: { id: true },
        });

        if (existingUser) {
          throw new Error("USERNAME_EXISTS");
        }

        const registrationKey = await tx.registrationKey.findUnique({
          where: { keyHash },
        });

        if (
          !registrationKey ||
          registrationKey.status !== "open" ||
          (registrationKey.expiresAt && registrationKey.expiresAt <= now)
        ) {
          throw new Error("INVALID_KEY");
        }

        const newUser = await tx.user.create({
          data: {
            username: parsed.username.trim(),
            usernameLower,
            passwordHash,
            role: UserRole.user,
            termsVersion: TERMS_VERSION,
            privacyVersion: PRIVACY_VERSION,
            acceptedAt: now,
            ageGroupConfirmed: true,
            ageConfirmedAt: now,
          },
        });

        const updatedKey = await tx.registrationKey.updateMany({
          where: {
            id: registrationKey.id,
            status: "open",
            usedById: null,
          },
          data: {
            status: "used",
            usedById: newUser.id,
            usedAt: now,
          },
        });

        if (updatedKey.count !== 1) {
          throw new Error("INVALID_KEY");
        }

        await tx.user.update({
          where: { id: newUser.id },
          data: {
            registrationKeyId: registrationKey.id,
          },
        });

        return newUser;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    ));

    writeAuditLogInBackground({
      actorId: user.id,
      action: AuditAction.user_registered,
      targetType: "user",
      targetId: user.id,
      detail: `Registrierung fuer ${user.username}`,
      ipHash: hashIp(input.ip),
    });

    runInBackground("register:activity", () =>
      prisma.activityEvent.create({
        data: {
          userId: user.id,
          type: "register",
          detail: "Account erstellt",
        },
      }),
    );

    return user;
  } catch (error) {
    writeAuditLogInBackground({
      action: AuditAction.registration_failed,
      detail: "Registrierung fehlgeschlagen",
      ipHash: hashIp(input.ip),
    });

    if (error instanceof Error && error.message === "INVALID_KEY") {
      throw new Error("Ungültiger oder bereits verwendeter Zugangscode");
    }

    if (error instanceof Error && error.message === "USERNAME_EXISTS") {
      throw new Error("Benutzername ist bereits vergeben.");
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error("Benutzername ist bereits vergeben.");
    }

    throw error;
  }
}

export async function login(input: {
  username: string;
  password: string;
  totpToken?: string;
  remember?: boolean;
  ip: string;
  userAgent?: string;
  kind: "admin" | "user";
}) {
  const parsed = loginSchema.parse(input);
  // Rate-Limit-Zählung und Nutzersuche sind unabhängig → ein gemeinsamer DB-Roundtrip.
  // Das Ergebnis der Suche wird erst nach bestandener Sperrprüfung verwendet.
  const [protection, user] = await Promise.all([
    span("rateLimit", () => getLoginProtectionState(parsed.username, input.ip)),
    span("userLookup", () =>
      prisma.user.findUnique({
        where: { usernameLower: normalizeUsername(parsed.username) },
      }),
    ),
  ]);

  if (protection.delayMs > 0) {
    await sleepMs(protection.delayMs);
  }

  if (protection.isLocked) {
    throw new Error("Zu viele Fehlversuche. Bitte spaeter erneut versuchen.");
  }

  if (!user) {
    await verifyPasswordWithDummyHash(parsed.password);
    // Fehlversuch synchron speichern: das Rate-Limit muss sofort greifen.
    await recordLoginAttempt({
      username: parsed.username,
      ip: input.ip,
      success: false,
    });
    writeAuditLogInBackground({
      action:
        input.kind === "admin"
          ? AuditAction.admin_login_failed
          : AuditAction.user_login_failed,
      detail: "Unbekannter Username",
      ipHash: protection.ipHash,
    });
    throw new Error("Benutzername oder Passwort falsch");
  }

  if (user.role !== (input.kind === "admin" ? UserRole.admin : UserRole.user)) {
    await verifyPasswordWithDummyHash(parsed.password);
    await recordLoginAttempt({
      username: parsed.username,
      ip: input.ip,
      success: false,
      userId: user.id,
    });
    throw new Error("Benutzername oder Passwort falsch");
  }

  if (user.status !== UserStatus.active) {
    const activeBan =
      user.status === UserStatus.banned
        ? await prisma.ban.findFirst({
            where: {
              userId: user.id,
              state: "active",
            },
            orderBy: { createdAt: "desc" },
          })
        : null;

    await recordLoginAttempt({
      username: parsed.username,
      ip: input.ip,
      success: false,
      userId: user.id,
    });
    if (activeBan && input.kind === "user") {
      const untilText = activeBan.permanent
        ? "permanent"
        : activeBan.endsAt
          ? `bis ${activeBan.endsAt.toLocaleString("de-DE")}`
          : "voruebergehend";
      throw new Error(`Account gesperrt (${activeBan.category}, ${untilText}).`);
    }
    throw new Error("Benutzername oder Passwort falsch");
  }

  let passwordOk = false;
  try {
    passwordOk = await verifyPassword(user.passwordHash, parsed.password);
  } catch {
    passwordOk = false;
  }

  if (!passwordOk) {
    await recordLoginAttempt({
      username: parsed.username,
      ip: input.ip,
      success: false,
      userId: user.id,
    });
    writeAuditLogInBackground({
      actorId: user.id,
      action:
        input.kind === "admin"
          ? AuditAction.admin_login_failed
          : AuditAction.user_login_failed,
      detail: "Falsches Passwort",
      ipHash: protection.ipHash,
    });
    throw new Error("Benutzername oder Passwort falsch");
  }

  if (user.role === UserRole.admin) {
    const totpSecret = user.totpSecret ? openSealedText(user.totpSecret) : null;
    const backupCodeHashes = user.totpBackupCodes
      ? (JSON.parse(openSealedText(user.totpBackupCodes)) as string[])
      : [];
    const normalizedToken = parsed.totpToken?.trim() ?? "";

    const validTotp =
      !!totpSecret &&
      normalizedToken.length > 0 &&
      verifyTotpToken(totpSecret, normalizedToken);

    const backupHash = hashBackupCode(normalizedToken);
    const backupIndex = backupCodeHashes.findIndex((item) => item === backupHash);

    if (!validTotp && backupIndex === -1) {
      await recordLoginAttempt({
        username: parsed.username,
        ip: input.ip,
        success: false,
        userId: user.id,
      });
      throw new Error("Benutzername oder Passwort falsch");
    }

    if (backupIndex !== -1) {
      backupCodeHashes.splice(backupIndex, 1);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          totpBackupCodes: sealText(JSON.stringify(backupCodeHashes)),
        },
      });
    }
  }

  const createdSession = await span("sessionCreate", async () => {
    invalidateCachedSessionsOfUser(user.id);
    await prisma.session.updateMany({
      where: {
        userId: user.id,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    return createSession({
      user,
      remember: !!parsed.remember,
      ip: input.ip,
      userAgent: input.userAgent,
    });
  });

  // Rehash bleibt synchron (betrifft das gespeicherte Passwort, läuft nur bei alten Parametern).
  await rehashPasswordIfNeeded(user, parsed.password);

  // Ab hier nur noch Protokoll/Statistik – nach der Antwort, mit Wiederholung.
  const loginAt = new Date();
  // updateMany: wirft nicht, falls der Account zwischenzeitlich gelöscht wurde.
  runInBackground("login:lastLogin", () =>
    prisma.user.updateMany({ where: { id: user.id }, data: { lastLogin: loginAt } }),
  );
  runInBackground("login:attempt", () =>
    prisma.loginAttempt.create({
      data: {
        usernameLower: normalizeUsername(parsed.username),
        userId: user.id,
        ipHash: protection.ipHash,
        success: true,
        createdAt: loginAt,
      },
    }),
  );
  writeAuditLogInBackground({
    actorId: user.id,
    action:
      input.kind === "admin"
        ? AuditAction.admin_login_success
        : AuditAction.user_login_success,
    targetType: "session",
    targetId: createdSession.session.id,
    detail: "Login erfolgreich",
    ipHash: protection.ipHash,
  });
  runInBackground("login:activity", () =>
    prisma.activityEvent.create({
      data: {
        userId: user.id,
        type: "login",
        detail: input.kind === "admin" ? "Admin-Login" : "Spieler-Login",
        createdAt: loginAt,
      },
    }),
  );

  return {
    user,
    sessionToken: createdSession.rawToken,
    csrfToken: createdSession.session.csrfToken,
  };
}

export async function logout(sessionId: string, actorId: string | null, ip: string) {
  // Widerruf synchron; updateMany wirft nicht, wenn die Zeile schon weg ist.
  const existing = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { userId: true, sessionHash: true },
  });
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (existing) {
    invalidateCachedSession(existing.sessionHash);
  }

  writeAuditLogInBackground({
    actorId,
    action: AuditAction.logout,
    targetType: "session",
    targetId: sessionId,
    ipHash: hashIp(ip),
  });

  if (existing) {
    runInBackground("logout:activity", () =>
      prisma.activityEvent.create({
        data: {
          userId: existing.userId,
          type: "logout",
          detail: "Abgemeldet",
        },
      }),
    );
  }
}

const DEV_AUTO_LOGIN_USERNAME = "DevSpieler";

/**
 * Legt bei Bedarf einen lokalen Testspieler an und gibt eine Session aus.
 * Nur mit DEV_AUTO_LOGIN=true und NODE_ENV=development.
 */
export async function issueDevAutoLoginSession(input: {
  ip: string;
  userAgent?: string;
}) {
  if (!isDevAutoLoginEnabled) {
    throw new Error("Dev-Auto-Login ist nicht aktiv.");
  }

  const usernameLower = normalizeUsername(DEV_AUTO_LOGIN_USERNAME);
  let user = await prisma.user.findUnique({
    where: { usernameLower },
  });

  if (!user) {
    const now = new Date();
    user = await prisma.user.create({
      data: {
        username: DEV_AUTO_LOGIN_USERNAME,
        usernameLower,
        passwordHash: await hashPassword(
          `dev-auto-login-${generateSessionToken()}`,
        ),
        role: UserRole.user,
        status: UserStatus.active,
        termsVersion: TERMS_VERSION,
        privacyVersion: PRIVACY_VERSION,
        acceptedAt: now,
        ageGroupConfirmed: true,
        ageConfirmedAt: now,
      },
    });
  }

  if (user.role !== UserRole.user || user.status !== UserStatus.active) {
    throw new Error("Dev-Auto-Login-Spieler ist nicht nutzbar.");
  }

  invalidateCachedSessionsOfUser(user.id);
  await prisma.session.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  const createdSession = await createSession({
    user,
    remember: true,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return {
    user,
    sessionToken: createdSession.rawToken,
    csrfToken: createdSession.session.csrfToken,
  };
}

export function cookieOptions(persistent: boolean) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: env.COOKIE_SECURE,
    path: "/",
    maxAge: persistent ? env.USER_IDLE_DAYS * 24 * 60 * 60_000 : undefined,
  };
}

export function clearCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: env.COOKIE_SECURE,
    path: "/",
  };
}

export function makeNewRegistrationKey() {
  const key = generateRegistrationKey();
  return {
    key,
    keyHash: hashValue(canonicalizeRegistrationKey(key)),
  };
}
