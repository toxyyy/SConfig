import { useEffect, useRef, useState, type PointerEvent } from "react";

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
        const over = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest("[data-reorder]")
          ?.getAttribute("data-reorder");
        if (!over || over === from.id) return;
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
