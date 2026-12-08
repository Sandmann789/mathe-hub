const root = document.documentElement;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);

function update() {
  root.dataset.bg = saveData || document.hidden ? "paused" : "running";
}

document.addEventListener("visibilitychange", update);
update();
