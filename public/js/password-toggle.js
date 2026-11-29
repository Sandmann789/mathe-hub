function setToggleState(button, input, visible) {
  input.type = visible ? "text" : "password";
  button.setAttribute("aria-pressed", visible ? "true" : "false");
  button.setAttribute("aria-label", visible ? "Passwort verbergen" : "Passwort anzeigen");
  button.textContent = visible ? "Verbergen" : "Anzeigen";
}

function bindToggle(button) {
  if (button.dataset.bound === "1") return;
  const control = button.closest(".password-field-control");
  const input = control?.querySelector('input[type="password"], input[type="text"]');
  if (!input) return;
  button.dataset.bound = "1";
  button.addEventListener("click", () => {
    const visible = input.type === "password";
    setToggleState(button, input, visible);
  });
}

function enhancePasswordInput(input) {
  if (input.closest(".password-field-control")) return;
  if (input.dataset.passwordEnhanced === "1") return;
  input.dataset.passwordEnhanced = "1";

  const wrapper = document.createElement("span");
  wrapper.className = "password-field-control";
  input.parentNode?.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "password-toggle";
  setToggleState(button, input, false);
  wrapper.appendChild(button);
  bindToggle(button);
}

export function initPasswordToggles(root = document) {
  root.querySelectorAll(".password-toggle").forEach((button) => bindToggle(button));
  root
    .querySelectorAll('input[type="password"]')
    .forEach((input) => enhancePasswordInput(input));
}

initPasswordToggles();
