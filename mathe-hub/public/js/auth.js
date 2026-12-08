import { initPasswordToggles } from "./password-toggle.js";

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("mathehub-csrf="));

  return csrfCookie ? decodeURIComponent(csrfCookie.split("=")[1]) : "";
}

const MAX_ATTEMPTS = 4;

async function postForm(endpoint, payload) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-csrf-token": getCsrfToken(),
      },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    // 503 = Datenbank wacht gerade auf; es wurde nichts gespeichert → erneut versuchen.
    if (response.status === 503 && data.retry && attempt < MAX_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      continue;
    }
    if (!response.ok) {
      throw new Error(data.error || "Anfrage fehlgeschlagen.");
    }

    return data;
  }
}

function setStatus(target, message, isError = false) {
  target.textContent = message;
  target.classList.toggle("error", isError);
  target.classList.toggle("success", !isError && message.length > 0);
}

for (const form of document.querySelectorAll("[data-form]")) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const htmlForm = event.currentTarget;
    const formId = htmlForm.dataset.form;
    const status = document.querySelector(`[data-status="${formId}"]`);
    const values = Object.fromEntries(new FormData(htmlForm).entries());
    values.remember = values.remember === "on";
    values.acceptTerms = values.acceptTerms === "on";
    values.acceptPrivacy = values.acceptPrivacy === "on";
    values.ageBand = values.ageBand === "ok" || values.ageBand === "on" ? "ok" : values.ageBand;
    values.ageGroupConfirmed = values.ageBand === "ok";
    values.underMinAge = false;

    if (
      formId === "register" &&
      String(values.password ?? "") !== String(values.passwordConfirm ?? "")
    ) {
      setStatus(status, "Passwörter stimmen nicht überein.", true);
      return;
    }

    // Bei Kaltstart/aufwachender Datenbank sichtbar machen, dass noch gearbeitet wird.
    const slowTimer = setTimeout(() => setStatus(status, "Verbinde …"), 1500);
    try {
      setStatus(status, "Wird gesendet...");
      const result = await postForm(htmlForm.dataset.endpoint, values).finally(() =>
        clearTimeout(slowTimer),
      );

      if (formId === "setup") {
        const resultBox = document.getElementById("setup-result");
        resultBox.classList.remove("hidden");
        resultBox.textContent = "";

        const heading = document.createElement("h2");
        heading.textContent = "2FA sicher speichern";
        resultBox.appendChild(heading);

        const notice = document.createElement("p");
        notice.textContent =
          "Scanne den QR-Code jetzt mit deiner Authenticator-App. Die Backup-Codes sind danach nur noch hier sichtbar.";
        resultBox.appendChild(notice);

        const image = document.createElement("img");
        image.src = result.qrCodeDataUrl;
        image.alt = "TOTP QR-Code";
        image.className = "qr-preview";
        resultBox.appendChild(image);

        const secret = document.createElement("p");
        secret.textContent = `TOTP-Secret: ${result.totpSecret}`;
        resultBox.appendChild(secret);

        const list = document.createElement("ul");
        for (const code of result.backupCodes) {
          const li = document.createElement("li");
          li.textContent = code;
          list.appendChild(li);
        }
        resultBox.appendChild(list);
        setStatus(status, "Admin erstellt. Diese Setup-Seite ist jetzt gesperrt.");
        return;
      }

      if (result.redirectTo) {
        window.location.href = result.redirectTo;
        return;
      }

      setStatus(status, result.message || "Erfolgreich.");
      htmlForm.reset();
    } catch (error) {
      setStatus(status, error.message, true);
    }
  });
}

initPasswordToggles();
