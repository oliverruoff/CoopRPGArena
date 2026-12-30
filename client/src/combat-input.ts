type Position = { clientX: number; clientY: number };

// Native clicks may be suppressed while another finger holds the stick.
// Wait for release on scrollable lists, so swiping never selects a unit.
export function bindTouchTap(root: HTMLElement, selector: string, tap: (item: HTMLElement) => void) {
  let start: {item: HTMLElement; id: number; x: number; y: number} | undefined;
  root.addEventListener("touchstart", event => {
    const item = (event.target as Element).closest<HTMLElement>(selector);
    const point = event.changedTouches[0];
    if (item && point) start = {item, id: point.identifier, x: point.clientX, y: point.clientY};
  }, {passive: true});
  const finish = (event: TouchEvent) => {
    if (!start) return;
    for (const point of event.changedTouches) {
      if (point.identifier !== start.id) continue;
      const {item, x, y} = start;
      if (event.type === "touchcancel" || Math.hypot(point.clientX - x, point.clientY - y) > 10) {
        start = undefined;
      } else if (event.type === "touchend") {
        start = undefined;
        if (event.cancelable) event.preventDefault();
        if (root.contains(item)) tap(item);
      }
      break;
    }
  };
  root.addEventListener("touchmove", finish, {passive: true});
  root.addEventListener("touchcancel", finish, {passive: true});
  root.addEventListener("touchend", finish, {passive: false});
}
type Contact = {
  enabled?: () => boolean;
  includeMouse?: boolean;
  press: (position: Position) => void;
  move?: (position: Position) => void;
  release?: (position?: Position) => void;
};

// Each control owns its own finger. The pointer and TouchEvent streams can
// both report a single press, with unrelated IDs. The first stream to start
// a contact owns it until release or cancellation, even on a long hold.
export function bindContact(element: HTMLElement, handlers: Contact) {
  let owner: { stream: "touch" | "pointer"; id: number } | null = null;
  const enabled = () => !handlers.enabled || handlers.enabled();
  function finish(position?: Position) {
    if (!owner) return;
    owner = null;
    handlers.release?.(position);
  }
  element.addEventListener("pointerdown", e => {
    if (e.button !== 0 || (e.pointerType === "mouse" && !handlers.includeMouse) || !enabled() || owner) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    owner = { stream: "pointer", id: e.pointerId };
    if (e.isTrusted) element.setPointerCapture(e.pointerId);
    handlers.press(e);
  }, true);
  if (handlers.move) element.addEventListener("pointermove", e => {
    if (owner?.stream === "pointer" && owner.id === e.pointerId) handlers.move!(e);
  }, true);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    element.addEventListener(type, e => {
      if (owner?.stream !== "pointer" || owner.id !== e.pointerId) return;
      if (type === "lostpointercapture" && e.target !== element) return;
      finish(type === "pointerup" ? e : undefined);
    }, true);
  }

  // Safari can dispatch only touchstart for a second finger. Cancel the
  // compatibility mouse events even if pointerdown already handled this tap.
  element.addEventListener("touchstart", e => {
    if (!enabled()) return;
    if (e.cancelable) e.preventDefault();
    if (owner) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    owner = { stream: "touch", id: touch.identifier };
    handlers.press(touch);
  }, { passive: false, capture: true });
  for (const type of ["touchmove", "touchend", "touchcancel"] as const) {
    if (type === "touchmove" && !handlers.move) continue;
    element.addEventListener(type, e => {
      if (owner?.stream !== "touch") return;
      for (const touch of e.changedTouches) {
        if (touch.identifier !== owner.id) continue;
        if (type === "touchmove") handlers.move?.(touch);
        else finish(type === "touchend" ? touch : undefined);
        break;
      }
    }, { passive: true, capture: true });
  }
  const cancel = () => finish();
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); });
  return cancel;
}

export function bindCombatButton(button: HTMLButtonElement, activate: () => void, dragWithMouse = false) {
  let mousePress = false;
  bindContact(button, {
    includeMouse: !dragWithMouse,
    press() {
      mousePress = false;
      button.draggable = false;
      button.classList.add("held");
      activate();
    },
    release: () => button.classList.remove("held"),
  });
  // Desktop mouse presses may turn into slot reorders. Keyboard activation
  // and assistive clicks have no pointer. Touch never waits for a click.
  if (dragWithMouse) button.addEventListener("pointerdown", e => {
    mousePress = e.pointerType === "mouse" && e.button === 0;
    button.draggable = mousePress;
  });
  button.addEventListener("click", e => {
    if (mousePress || e.detail === 0) activate();
    mousePress = false;
  });
  button.addEventListener("contextmenu", e => e.preventDefault());
}
