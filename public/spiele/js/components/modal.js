import { createNode } from "../core/dom.js";

export function openModal({ title, content }) {
  const overlay = createNode("div", "modal-overlay");
  const panel = createNode("div", "modal-panel layered");
  const header = createNode("div", "modal-header");
  const closeButton = createNode("button", "modal-close layered layered-button", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Schließen");
  header.append(createNode("h2", "modal-title", title), closeButton);
  const body = createNode("div", "modal-body");
  body.append(content);
  panel.append(header, body);
  overlay.append(panel);

  function close() {
    document.removeEventListener("keydown", handleKeydown);
    overlay.remove();
  }

  function handleKeydown(event) {
    if (event.key === "Escape") close();
  }

  closeButton.addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener("keydown", handleKeydown);
  document.body.append(overlay);
  return { close };
}