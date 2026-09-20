/** Block the browser's Ctrl/Cmd + wheel (and pinch) page-zoom for the whole app. */
function blockZoomWheel(e: WheelEvent) {
  if (e.ctrlKey || e.metaKey) e.preventDefault();
}

window.addEventListener('wheel', blockZoomWheel, { passive: false, capture: true });
window.addEventListener('mousewheel', blockZoomWheel as EventListener, {
  passive: false,
  capture: true,
});
