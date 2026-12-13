import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Search } from "lucide-react";
import { Modal } from "./components";
import { call, pick, type Game } from "./api";

type Found = { title: string; source: string; image: string };
// The crop frame on screen, and the stored cover. Both are 2:3.
const W = 240,
  H = 360,
  OUT = 2.5;

export function CoverPicker({
  game,
  close,
  saved,
}: {
  game: Game;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [query, setQuery] = useState(game.name),
    [results, setResults] = useState<Found[] | null>(null),
    [image, setImage] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function work(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files || [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (!file) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => setImage(String(reader.result));
      reader.readAsDataURL(file);
    };
    addEventListener("paste", paste);
    return () => removeEventListener("paste", paste);
  }, []);
  return (
    <Modal title="Change cover" close={close} busy={busy}>
      {image ? (
        <Crop
          src={image}
          busy={busy}
          back={() => setImage("")}
          save={(jpeg) =>
            void work(async () => {
              await call("setCover", { game: game.id, image: jpeg });
              await saved();
            })
          }
        />
      ) : (
        <>
          <form
            className="cover-search"
            onSubmit={(e) => {
              e.preventDefault();
              void work(async () =>
                setResults(await call<Found[]>("coverSearch", { query })),
              );
            }}
          >
            <input
              aria-label="Game name to search for"
              value={query}
              maxLength={120}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="primary" disabled={busy || !query.trim()}>
              <Search />
              Search online
            </button>
          </form>
          <button
            disabled={busy}
            onClick={() =>
              void work(async () => {
                const [path] = await pick("cover");
                if (path)
                  setImage(await call<string>("coverFile", { path }));
              })
            }
          >
            <ImagePlus />
            Choose from this PC
          </button>
          <p className="hint" role="status">
            {busy
              ? "Working…"
              : results && !results.length
                ? "No covers found. Try the game's full name."
                : ""}
          </p>
          <div className="cover-results">
            {results?.map((r, i) => (
              <button
                key={i}
                title={r.title + " · " + r.source}
                onClick={() => setImage(r.image)}
              >
                <img src={r.image} alt={r.title} />
                <small>{r.title}</small>
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}

function Crop({
  src,
  busy,
  back,
  save,
}: {
  src: string;
  busy: boolean;
  back: () => void;
  save: (jpeg: string) => void;
}) {
  const img = useRef<HTMLImageElement>(null),
    drag = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }),
    [zoom, setZoom] = useState(1),
    // How far the image centre sits from the frame centre.
    [pan, setPan] = useState({ x: 0, y: 0 });
  const scale = size.w ? Math.max(W / size.w, H / size.h) * zoom : 1,
    width = size.w * scale,
    height = size.h * scale;
  // The image always covers the frame, so the cover never has empty edges.
  const clamp = (v: number, spare: number) =>
    Math.max(-spare / 2, Math.min(spare / 2, v));
  const x = clamp(pan.x, width - W),
    y = clamp(pan.y, height - H),
    left = (W - width) / 2 + x,
    top = (H - height) / 2 + y;
  const move = (dx: number, dy: number) =>
    setPan({ x: clamp(x + dx, width - W), y: clamp(y + dy, height - H) });
  const zoomTo = (z: number) => setZoom(Math.max(1, Math.min(4, z)));
  return (
    <div className="crop">
      <div
        className="crop-frame"
        tabIndex={0}
        aria-label="Cover position. Drag or use the arrow keys."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          move(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => zoomTo(zoom - e.deltaY / 500)}
        onKeyDown={(e) => {
          const step = {
            ArrowLeft: [-8, 0],
            ArrowRight: [8, 0],
            ArrowUp: [0, -8],
            ArrowDown: [0, 8],
          }[e.key];
          if (!step) return;
          e.preventDefault();
          move(step[0], step[1]);
        }}
      >
        <img
          ref={img}
          src={src}
          alt=""
          draggable={false}
          style={{ width, height, left, top }}
          onLoad={(e) =>
            setSize({
              w: e.currentTarget.naturalWidth,
              h: e.currentTarget.naturalHeight,
            })
          }
        />
      </div>
      <label>
        Zoom
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
        />
      </label>
      <div className="modal-actions">
        <button disabled={busy} onClick={back}>
          Back
        </button>
        <button
          className="primary"
          disabled={busy || !size.w}
          onClick={() => {
            const canvas = document.createElement("canvas");
            canvas.width = W * OUT;
            canvas.height = H * OUT;
            const paint = canvas.getContext("2d")!;
            paint.fillStyle = "#000";
            paint.fillRect(0, 0, canvas.width, canvas.height);
            paint.imageSmoothingQuality = "high";
            paint.drawImage(
              img.current!,
              left * OUT,
              top * OUT,
              width * OUT,
              height * OUT,
            );
            save(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]);
          }}
        >
          <Check />
          Use this cover
        </button>
      </div>
    </div>
  );
}
