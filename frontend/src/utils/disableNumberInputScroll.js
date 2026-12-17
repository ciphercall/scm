// Stops the browser from incrementing/decrementing a focused
// <input type="number"> on mouse wheel, app-wide. The first wheel
// prevents the increment and blurs the field so the page keeps
// scrolling normally on long forms.
export function installDisableNumberInputScroll() {
  document.addEventListener(
    "wheel",
    (e) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        document.activeElement === target
      ) {
        e.preventDefault();
        target.blur();
      }
    },
    { passive: false }
  );
}
