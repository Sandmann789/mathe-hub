const CONSENT_KEY = "mathehub-cookie-consent";
const CONSENT_COOKIE = "mathehub-cookie-consent";
const CONSENT_MAX_AGE_DAYS = 365;

function readConsent() {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    /* ignore */
  }

  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${CONSENT_COOKIE}=`));
  if (!match) {
    return null;
  }

  try {
    return JSON.parse(decodeURIComponent(match.split("=").slice(1).join("=")));
  } catch {
    return null;
  }
}

function writeConsent(consent) {
  const payload = {
    ...consent,
    updatedAt: new Date().toISOString(),
    version: 1,
  };
  const encoded = encodeURIComponent(JSON.stringify(payload));
  localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
  document.cookie = `${CONSENT_COOKIE}=${encoded}; path=/; max-age=${CONSENT_MAX_AGE_DAYS * 24 * 60 * 60}; SameSite=Lax`;
  return payload;
}

function hideBanner() {
  const banner = document.getElementById("cookie-banner");
  if (banner) {
    banner.classList.add("hidden");
    banner.setAttribute("aria-hidden", "true");
  }
}

function showBanner(mode = "main") {
  const banner = document.getElementById("cookie-banner");
  if (!banner) {
    return;
  }

  banner.classList.remove("hidden");
  banner.setAttribute("aria-hidden", "false");
  const main = banner.querySelector("[data-cookie-panel='main']");
  const edit = banner.querySelector("[data-cookie-panel='edit']");
  if (main && edit) {
    main.classList.toggle("hidden", mode !== "main");
    edit.classList.toggle("hidden", mode !== "edit");
  }
}

function applyConsent(choice) {
  const necessary = true;
  const analytics = Boolean(choice.analytics);
  const marketing = Boolean(choice.marketing);

  writeConsent({
    necessary,
    analytics,
    marketing,
    status: choice.status,
  });

  hideBanner();
}

function ensureBanner() {
  if (document.getElementById("cookie-banner")) {
    return;
  }

  const banner = document.createElement("div");
  banner.id = "cookie-banner";
  banner.className = "cookie-banner hidden";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-modal", "true");
  banner.setAttribute("aria-labelledby", "cookie-banner-title");
  banner.innerHTML = `
    <div class="cookie-banner-panel" data-cookie-panel="main">
      <h2 id="cookie-banner-title">Cookie-Einstellungen</h2>
      <p>
        Wir verwenden technisch notwendige Cookies für Login und Sicherheit.
        Analyse- und Marketing-Cookies sind derzeit nicht aktiv.
        Du kannst alle akzeptieren, optionale Kategorien ablehnen oder die Einstellungen bearbeiten.
        Details: <a href="/cookies">Cookie-Hinweise</a> und <a href="/datenschutz">Datenschutz</a>.
      </p>
      <div class="cookie-banner-actions">
        <button type="button" class="button primary" data-cookie-action="accept">Akzeptieren</button>
        <button type="button" class="button secondary" data-cookie-action="reject">Ablehnen</button>
        <button type="button" class="button secondary" data-cookie-action="edit">Bearbeiten</button>
      </div>
    </div>
    <div class="cookie-banner-panel hidden" data-cookie-panel="edit">
      <h2>Einstellungen bearbeiten</h2>
      <p>Technisch notwendige Cookies sind immer erforderlich und können nicht deaktiviert werden.</p>
      <label class="cookie-toggle">
        <input type="checkbox" checked disabled />
        <span><strong>Notwendig</strong> – Sitzung, CSRF, Sicherheit</span>
      </label>
      <label class="cookie-toggle">
        <input type="checkbox" id="cookie-opt-analytics" />
        <span><strong>Analyse</strong> – derzeit nicht eingesetzt</span>
      </label>
      <label class="cookie-toggle">
        <input type="checkbox" id="cookie-opt-marketing" />
        <span><strong>Marketing</strong> – derzeit nicht eingesetzt</span>
      </label>
      <div class="cookie-banner-actions">
        <button type="button" class="button primary" data-cookie-action="save">Auswahl speichern</button>
        <button type="button" class="button secondary" data-cookie-action="back">Zurück</button>
      </div>
    </div>
  `;
  document.body.appendChild(banner);

  banner.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const action = target.getAttribute("data-cookie-action");
    if (action === "accept") {
      applyConsent({ status: "accepted", analytics: true, marketing: true });
    } else if (action === "reject") {
      applyConsent({ status: "rejected", analytics: false, marketing: false });
    } else if (action === "edit") {
      showBanner("edit");
    } else if (action === "back") {
      showBanner("main");
    } else if (action === "save") {
      const analytics = Boolean(document.getElementById("cookie-opt-analytics")?.checked);
      const marketing = Boolean(document.getElementById("cookie-opt-marketing")?.checked);
      applyConsent({
        status: analytics || marketing ? "custom" : "rejected",
        analytics,
        marketing,
      });
    }
  });
}

function openSettings() {
  ensureBanner();
  const existing = readConsent();
  if (existing) {
    const analytics = document.getElementById("cookie-opt-analytics");
    const marketing = document.getElementById("cookie-opt-marketing");
    if (analytics) analytics.checked = Boolean(existing.analytics);
    if (marketing) marketing.checked = Boolean(existing.marketing);
  }
  showBanner("edit");
}

ensureBanner();

const existing = readConsent();
if (!existing) {
  showBanner("main");
}

document.querySelectorAll("[data-open-cookie-settings]").forEach((node) => {
  node.addEventListener("click", (event) => {
    event.preventDefault();
    openSettings();
  });
});
