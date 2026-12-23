/**
 * Ref for the panel at the foot of the hall. Its height is published to the hall as
 * --dock, so the name plates above it can make room however much the panel holds.
 */
export function dockHeight(panel: HTMLElement | null) {
  const hall = panel?.closest<HTMLElement>(".hall");
  if (!panel || !hall) return;
  const observer = new ResizeObserver(() => hall.style.setProperty("--dock", `${panel.offsetHeight}px`));
  observer.observe(panel);
  return () => {
    observer.disconnect();
    hall.style.removeProperty("--dock");
  };
}
