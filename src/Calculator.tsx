import { useState } from "react";
import { ArrowUpDown, Check, Copy, Lock, LockOpen } from "lucide-react";

// Degrees turned per count = a * sens + b. Games whose turn rate depends on
// FOV (Paladins, PUBG, Splitgate) are left out.
const GAMES: { name: string; a: number; b?: number }[] = [
  { name: "Apex Legends", a: 0.022 },
  { name: "Batallion", a: 0.017501 },
  { name: "Battlefield 6", a: 0.0017362342283, b: 0.002314981532 },
  { name: "Battlefield V/1/Hardline", a: 0.0034377486, b: 0.011459162 },
  { name: "Call of Duty", a: 0.0066 },
  { name: "CS2 / CS:GO", a: 0.022 },
  { name: "Deadlock", a: 0.044 },
  { name: "Delta Force", a: 0.03 },
  { name: "Destiny 2", a: 0.0066 },
  { name: "Diabotical", a: 1 / 60 },
  { name: "Fortnite", a: 0.005555 },
  { name: "Fragpunk", a: 0.05555 },
  { name: "GTA 5", a: 0.005446, b: 0.032809 },
  { name: "Gundam Evolution", a: 0.0003888500001 },
  { name: "Halo", a: 0.022222 },
  { name: "Hunt: Showdown", a: 0.0429718162181364 },
  { name: "Marvel Rivals", a: 0.0175 },
  { name: "Overwatch 2", a: 0.0066 },
  { name: "Quake Champions", a: 0.022 },
  { name: "Quake / Source", a: 0.022 },
  { name: "Rainbow Six Siege", a: 0.018 / Math.PI },
  { name: "Reflex Arena", a: 0.018 / Math.PI },
  { name: "Roblox", a: 1.01061008 },
  { name: "Roblox Arsenal", a: 0.375 },
  { name: "Rust", a: 0.1125 },
  { name: "Strinova", a: 0.01388194363 },
  { name: "The FINALS", a: 0.001 },
  { name: "UE4", a: 0.07 },
  { name: "Valorant", a: 0.06996 },
];
const turn = (g: (typeof GAMES)[number], sens: number) => g.a * sens + (g.b ?? 0);
const sensFor = (g: (typeof GAMES)[number], dpc: number) => (dpc - (g.b ?? 0)) / g.a;
const idx = (n: string) => GAMES.findIndex((g) => g.name === n);

const num = (s: string) => {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const fmt = (n: number, d = 2) => (n ? String(parseFloat(n.toFixed(d))) : "—");

// Speed bar covers 9–81 cm/360, fastest on the left.
const MIN = 9;
const MAX = 81;
const TICKS = [20, 35, 50, 65];
const at = (cm: number) =>
  Math.min(100, Math.max(0, ((cm - MIN) / (MAX - MIN)) * 100));

export function Calculator() {
  const [mode, setMode] = useState<"game" | "cm">("game");
  const [from, setFrom] = useState(idx("Valorant"));
  const [to, setTo] = useState(idx("CS2 / CS:GO"));
  const [sens, setSens] = useState("1");
  const [cmIn, setCmIn] = useState("30");
  const [dpi, setDpi] = useState("800");
  const [locked, setLocked] = useState(false);
  const [copied, setCopied] = useState(false);

  const dpiN = num(dpi);
  const cm =
    mode === "cm"
      ? num(cmIn)
      : num(sens) && dpiN
        ? ((360 / turn(GAMES[from], num(sens))) / dpiN) * 2.54
        : 0;
  const inches = cm / 2.54;
  const raw = cm && dpiN ? sensFor(GAMES[to], (360 * 2.54) / (cm * dpiN)) : 0;
  const result = raw > 0 ? raw : 0;
  const edpi = num(sens) && dpiN && mode === "game" ? num(sens) * dpiN : 0;

  function changeDpi(v: string) {
    // With cm/360 locked, a new DPI rescales the sensitivity to keep it.
    if (locked && mode === "game" && num(sens) && dpiN && num(v))
      setSens(String(parseFloat(((num(sens) * dpiN) / num(v)).toFixed(4))));
    setDpi(v);
  }
  // Dragging the speed bar sets cm/360, or the sensitivity that produces it.
  function slide(v: number) {
    if (mode === "cm") return setCmIn(String(v));
    const next = sensFor(GAMES[from], (360 * 2.54) / (v * dpiN));
    if (next > 0) setSens(String(parseFloat(next.toFixed(4))));
  }
  function swap() {
    if (mode === "game" && result) setSens(String(parseFloat(result.toFixed(4))));
    setFrom(to);
    setTo(from);
  }
  function copy() {
    if (!result) return;
    void navigator.clipboard?.writeText(String(parseFloat(result.toFixed(4))));
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }
  const games = (value: number, set: (n: number) => void, label: string) => (
    <label>
      {label}
      <select value={value} onChange={(e) => set(+e.target.value)}>
        {GAMES.map((g, i) => (
          <option key={g.name} value={i}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="calc" aria-label="Sensitivity converter">
      <h1>Sensitivity converter</h1>
      <p className="calc-lede">
        Convert sensitivity between games. Pick the game where you are happy
        with your sens first, then the game you want to convert to.
      </p>
      <div className="calc-mode">
        <span>Convert from</span>
        <div className="seg" role="tablist">
          {(["game", "cm"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "game" ? "Game" : "cm/360"}
            </button>
          ))}
        </div>
      </div>

      <div className="calc-card">
        {mode === "game" ? (
          <>
            {games(from, setFrom, "Game to convert from")}
            <label>
              Sensitivity
              <input
                inputMode="decimal"
                placeholder="Sensitivity"
                value={sens}
                onChange={(e) => setSens(e.target.value)}
              />
            </label>
            <button className="calc-swap" title="Swap games" onClick={swap}>
              <ArrowUpDown />
            </button>
          </>
        ) : (
          <label>
            cm/360
            <input
              inputMode="decimal"
              placeholder="cm/360"
              value={cmIn}
              onChange={(e) => setCmIn(e.target.value)}
            />
          </label>
        )}
        {games(to, setTo, "Game to convert to")}
        <div className="calc-answer">
          <div>
            <small>Sensitivity in {GAMES[to].name}</small>
            <b>{fmt(result, 4)}</b>
          </div>
          <button title="Copy" onClick={copy} disabled={!result}>
            {copied ? <Check /> : <Copy />}
          </button>
        </div>
        <label>
          Mouse DPI
          <div className="calc-dpi">
            <input
              inputMode="decimal"
              placeholder="800"
              value={dpi}
              onChange={(e) => changeDpi(e.target.value)}
            />
            <button
              type="button"
              title="Lock cm/360"
              aria-pressed={locked}
              disabled={mode === "cm"}
              onClick={() => setLocked(!locked)}
            >
              {locked ? <Lock /> : <LockOpen />}
            </button>
          </div>
        </label>
      </div>

      <div className="calc-stats">
        <div className="big">
          <b>{fmt(cm)}</b>
          <small>cm/360</small>
        </div>
        <div>
          <b>{fmt(inches)}</b>
          <small>in/360</small>
        </div>
        <div>
          <b>{edpi ? fmt(edpi, 0) : "—"}</b>
          <small>eDPI</small>
        </div>
      </div>

      <div className="calc-speed">
        <div className="calc-scale">
          {cm > 0 && (
            <span className="now" style={{ left: at(cm) + "%" }}>
              {fmt(cm)} cm
            </span>
          )}
          {TICKS.filter((t) => Math.abs(t - cm) > 5).map((t) => (
            <span key={t} style={{ left: at(t) + "%" }}>
              {t}
            </span>
          ))}
        </div>
        <input
          type="range"
          className="calc-track"
          aria-label="Turn speed in cm/360"
          min={MIN}
          max={MAX}
          step={0.1}
          value={cm || MIN}
          disabled={!dpiN}
          onChange={(e) => slide(+e.target.value)}
        />
        <div className="calc-ends">
          <span>FASTEST</span>
          <span>SLOWEST</span>
        </div>
      </div>
    </section>
  );
}
