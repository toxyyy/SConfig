import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";

/** Drag cards to rearrange them. Pointer events, because the window already
 * handles file drops, which turns off HTML drag and drop. */
export function useReorder<T extends { id: string }>(
  items: T[],
  save: (ids: string[]) => void,
) {
  const [order, setOrder] = useState<string[] | null>(null),
    [dragging, setDragging] = useState("");
  const start = useRef<{ x: number; y: number; id: string } | null>(null);
  // The saved list has arrived, so the preview is no longer needed.
  useEffect(() => setOrder(null), [items]);
  const ids = order || items.map((i) => i.id);
  const ordered = ids.flatMap((id) => items.find((i) => i.id === id) || []);
  // Slide each card from where it was to where it now is. Layout offsets
  // ignore transforms, so a slide in progress does not distort the next one.
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, { x: number; y: number }>();
    document.querySelectorAll<HTMLElement>("[data-reorder]").forEach((card) => {
      const id = card.dataset.reorder!,
        now = { x: card.offsetLeft, y: card.offsetTop },
        was = places.current.get(id);
      next.set(id, now);
      if (still || !was || (was.x === now.x && was.y === now.y)) return;
      card.animate(
        [
          { transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    });
    places.current = next;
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
    if (dragging && order) save(order);
    start.current = null;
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
        // Controls and selectable values keep their own behaviour.
        if (
          e.button !== 0 ||
          (e.target as Element).closest("button, summary, input, .selectable")
        )
          return;
        // Pressing on leftover selected text would drag the text, not the card.
        getSelection()?.removeAllRanges();
        start.current = { x: e.clientX, y: e.clientY, id };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const from = start.current;
        if (!from) return;
        if (!(e.buttons & 1)) return finish();
        if (!dragging) {
          if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(from.id);
        }
        const card = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest("[data-reorder]");
        const over = card?.getAttribute("data-reorder");
        // A card still sliding past the pointer is not a new destination.
        if (!over || over === from.id || card!.getAnimations().length) return;
        const next = moved(
          from.id,
          ordered.findIndex((i) => i.id === over),
        );
        setOrder(next);
      },
      onPointerUp: finish,
      onPointerCancel: finish,
    }),
  };
}
