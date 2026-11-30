import { createNode } from "../core/dom.js";
import { applyTitleStyle } from "./title-text.js";

export function createRewardDisplay(className) {
  const node = createNode("div", `reward-display ${className}`.trim());
  const image = createNode("img", "reward-display-image");
  image.alt = "";
  image.hidden = true;
  const kind = createNode("div", "reward-display-kind text-outline");
  kind.hidden = true;
  const text = createNode("div", "reward-display-text text-outline");
  text.hidden = true;
  const title = createNode("div", "reward-display-title title-text");
  title.hidden = true;
  node.append(image, kind, text, title);

  function show({ image: imageSource = null, kind: kindText = null, text: mainText = "", title: titleItem = null }) {
    image.hidden = !imageSource;
    if (imageSource) image.src = imageSource;
    kind.hidden = !kindText;
    kind.textContent = kindText ?? "";
    text.hidden = Boolean(titleItem) || !mainText;
    text.textContent = mainText;
    title.hidden = !titleItem;
    if (titleItem) {
      title.textContent = titleItem.name;
      applyTitleStyle(title, titleItem);
    }
  }

  return { node, show };
}