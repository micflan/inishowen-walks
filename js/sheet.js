// A bottom sheet built on <dialog>: slides up, can be dragged down to close (a slow drag
// past a quarter of its height, or a quick flick), animates closed, and stops the page
// behind it from scrolling.
//
// Expected inside the dialog: an element with class .sheet-scroll for the part that
// scrolls. A downward drag there only moves the sheet when it's already scrolled to the
// top, as in iOS. The rest (grabber, title, day picker) always drags.
//
// Touch only: with a mouse, close with ✕, the backdrop or Escape.

const CLOSE_FRACTION = 0.25; // of the sheet's height
const FLICK_SPEED = 0.5;     // px per ms

export function makeSheet(dialog) {
  const root = document.documentElement;
  let closing = false;

  function open() {
    if (dialog.open) return;
    closing = false;
    dialog.classList.remove('closing');
    dialog.style.removeProperty('--drag');
    dialog.showModal();
    root.classList.add('sheet-open');
    // Focus the sheet itself rather than its first button, so ✕ doesn't light up.
    dialog.querySelector('.sheet-body')?.focus({ preventScroll: true });
  }

  function close() {
    if (!dialog.open || closing) return;
    closing = true;
    const done = () => {
      dialog.close();
      dialog.classList.remove('closing');
      dialog.style.removeProperty('--drag');
      closing = false;
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    dialog.classList.add('closing');
    dialog.addEventListener('animationend', done, { once: true });
  }

  dialog.addEventListener('close', () => root.classList.remove('sheet-open'));
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); }); // Escape key
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); }); // backdrop

  // Drag to dismiss.
  let start = null; // { x, y, time } while a touch might become a drag
  let dragging = false;
  let dy = 0;

  dialog.addEventListener('touchstart', e => {
    const scroller = dialog.querySelector('.sheet-scroll');
    if (scroller?.contains(e.target) && scroller.scrollTop > 0) { start = null; return; }
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, time: e.timeStamp, decided: false };
    dragging = false;
    dy = 0;
  }, { passive: true });

  dialog.addEventListener('touchmove', e => {
    if (!start) return;
    const t = e.touches[0];
    const y = t.clientY - start.y;
    const x = t.clientX - start.x;
    if (!start.decided) {
      if (Math.abs(x) < 6 && Math.abs(y) < 6) return; // too small to tell yet
      start.decided = true;
      dragging = y > 0 && Math.abs(y) > Math.abs(x); // downward and mostly vertical
      if (dragging) dialog.classList.add('dragging');
    }
    if (!dragging) return; // sideways (day picker) or upward (scrolling): leave it be
    e.preventDefault();    // the sheet moves instead of the content
    dy = Math.max(0, y);
    dialog.style.setProperty('--drag', `${dy}px`);
  }, { passive: false });

  const end = e => {
    if (!start) return;
    const speed = dy / Math.max(1, e.timeStamp - start.time);
    start = null;
    if (!dragging) return;
    dragging = false;
    dialog.classList.remove('dragging');
    if (dy > dialog.offsetHeight * CLOSE_FRACTION || speed > FLICK_SPEED) close();
    else dialog.style.removeProperty('--drag'); // snaps back (CSS transition)
  };
  dialog.addEventListener('touchend', end);
  dialog.addEventListener('touchcancel', end);

  return { open, close };
}
