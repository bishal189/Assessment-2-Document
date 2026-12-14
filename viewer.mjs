export const MIN = 50, MAX = 400, STEP = 25;

// FIX: keep zoom between 50% and 400% (before: 0% to 800%).
export function clampZoom(z) {
  return Math.min(MAX, Math.max(MIN, z));
}

export function openViewer(items, opener) {
  let index = 0, zoom = 100, panX = 0, panY = 0, drag = null;
  const root = document.createElement("div");
  root.className = "viewer";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "File viewer");
  root.innerHTML = `
    <div class="viewer-bar">
      <div class="viewer-tabs"></div>
      <div class="viewer-zoom">
        <button type="button" data-a="out" aria-label="Zoom out">-</button>
        <span class="zl" aria-live="polite">100%</span>
        <button type="button" data-a="in" aria-label="Zoom in">+</button>
        <button type="button" data-a="reset" aria-label="Reset zoom to fit">Fit</button>
      </div>
      <button type="button" data-a="close" aria-label="Close viewer">Close</button>
    </div>
    <div class="viewer-stage"></div>`;
  document.body.appendChild(root);
  const stage = root.querySelector(".viewer-stage");
  const label = root.querySelector(".zl");
  const zoomBox = root.querySelector(".viewer-zoom");
  const tabs = root.querySelector(".viewer-tabs");

  function draw() {
    const it = items[index];
    const isPdf = it.type === "application/pdf";
    zoomBox.hidden = isPdf;
    stage.innerHTML = isPdf
      ? `<iframe src="${it.url}" title="${it.label}"></iframe>`
      : `<img src="${it.url}" alt="${it.label}" draggable="false">`;
    tabs.innerHTML = items.length > 1
      ? items.map((x, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === index}">${x.label}</button>`).join("")
      : "";
    apply();
  }
  function apply() {
    const img = stage.querySelector("img");
    if (img) img.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom / 100})`;
    label.textContent = zoom + "%";
  }
  function setZoom(z) {
    zoom = clampZoom(z);
    if (zoom === 100) { panX = 0; panY = 0; }
    apply();
  }
  function close() {
    document.removeEventListener("keydown", onKey);
    root.remove();
    if (opener) opener.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") close();
    else if (e.key === "+" || e.key === "=") setZoom(zoom + STEP);
    else if (e.key === "-") setZoom(zoom - STEP);
    else if (e.key === "0") setZoom(100);
  }
  root.addEventListener("click", (e) => {
    if (e.target === root) return close();
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.a === "in") setZoom(zoom + STEP);
    if (b.dataset.a === "out") setZoom(zoom - STEP);
    if (b.dataset.a === "reset") setZoom(100);
    if (b.dataset.a === "close") close();
    if (b.dataset.tab) { index = Number(b.dataset.tab); zoom = 100; panX = panY = 0; draw(); }
  });
  stage.addEventListener("wheel", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? STEP : -STEP));
  }, { passive: false });
  stage.addEventListener("pointerdown", (e) => { if (zoom > 100) drag = { x: e.clientX - panX, y: e.clientY - panY }; });
  window.addEventListener("pointermove", (e) => { if (drag) { panX = e.clientX - drag.x; panY = e.clientY - drag.y; apply(); } });
  window.addEventListener("pointerup", () => { drag = null; });
  document.addEventListener("keydown", onKey);
  draw();
  root.querySelector("[data-a=close]").focus();
}
