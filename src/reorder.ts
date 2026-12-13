import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";

const ease = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Position in the grid, ignoring transforms. */
const box = (el: HTMLElement) => ({
  x: el.offsetLeft,
  y: el.offsetTop,
  w: el.offsetWidth,
  h: el.offsetHeight,
});

/** Drag cards by their grab bar to rearrange them. The card stays under the
 * pointer while the others slide out of its way. Pointer events, because the
 * window already handles file drops, which turns off HTML drag and drop. */
export function useReorder<T extends { id: string }>(
  items: T[],
  save: (ids: string[]) => void,
) {
  const [order, setOrder] = useState<string[] | null>(null),
    [dragging, setDragging] = useState("");
  const drag = useRef<{
    id: string;
    el: HTMLElement;
    // Pointer and card position when the bar was pressed.
    x: number;
    y: number;
    left: number;
    top: number;
    // Latest pointer movement.
    dx: number;
    dy: number;
  } | null>(null);
  // The saved list has arrived, so the preview is no longer needed.
  useEffect(() => setOrder(null), [items]);
  const ids = order || items.map((i) => i.id);
  const ordered = ids.flatMap((id) => items.find((i) => i.id === id) || []);
  // Keep the dragged card under the pointer even after its slot moves.
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    const x = d.dx - (d.el.offsetLeft - d.left),
      y = d.dy - (d.el.offsetTop - d.top);
    d.el.style.transform = `translate(${x}px, ${y}px) scale(1.03)`;
  };
  // Slide the other cards from where they were to where they now are.
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const next = new Map<string, { x: number; y: number }>();
    document.querySelectorAll<HTMLElement>("[data-reorder]").forEach((card) => {
      const id = card.dataset.reorder!,
        now = { x: card.offsetLeft, y: card.offsetTop },
        was = places.current.get(id);
      next.set(id, now);
      if (id === drag.current?.id) return;
      if (still() || !was || (was.x === now.x && was.y === now.y)) return;
      card.animate(
        [
          { transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 220, easing: ease },
      );
    });
    places.current = next;
    follow();
  });
  const moved = (id: string, to: number) => {
    const next = ordered.map((i) => i.id).filter((i) => i !== id);
    next.splice(to, 0, id);
    return next;
  };
  const commit = (next: string[]) => {
    setOrder(next);
    save(next);
  };
  const finish = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    // Settle into the slot from wherever the card was let go.
    const from = d.el.style.transform;
    d.el.style.transform = "";
    if (from && !still())
      d.el.animate([{ transform: from }, { transform: "none" }], {
        duration: 200,
        easing: ease,
      });
    if (dragging && order) save(order);
    setDragging("");
  };
  return {
    ordered,
    dragging,
    shift(id: string, by: number) {
      commit(moved(id, ordered.findIndex((i) => i.id === id) + by));
    },
    handlers: (id: string) => ({
      "data-reorder": id,
      onPointerDown(e: PointerEvent<HTMLElement>) {
        // Only the grab bar moves a card.
        if (e.button !== 0 || !(e.target as Element).closest(".grip")) return;
        e.preventDefault();
        // Pressing on leftover selected text would drag the text, not the card.
        getSelection()?.removeAllRanges();
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        drag.current = {
          id,
          el,
          x: e.clientX,
          y: e.clientY,
          left: el.offsetLeft,
          top: el.offsetTop,
          dx: 0,
          dy: 0,
        };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const d = drag.current;
        if (!d) return;
        if (!(e.buttons & 1)) return finish();
        d.dx = e.clientX - d.x;
        d.dy = e.clientY - d.y;
        if (!dragging) {
          if (Math.hypot(d.dx, d.dy) < 4) return;
          setDragging(d.id);
        }
        follow();
        // The slot under the middle of the dragged card is its new place.
        const me = box(d.el),
          cx = d.left + d.dx + me.w / 2,
          cy = d.top + d.dy + me.h / 2;
        const over = [
          ...document.querySelectorAll<HTMLElement>("[data-reorder]"),
        ].find((card) => {
          if (card === d.el) return false;
          const b = box(card);
          return cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h;
        })?.dataset.reorder;
        if (!over) return;
        setOrder(moved(d.id, ordered.findIndex((i) => i.id === over)));
      },
      onPointerUp: finish,
      onPointerCancel: finish,
    }),
  };
}
