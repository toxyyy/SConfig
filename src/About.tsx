import { useState } from "react";
import { FileText, FolderOpen, ListTree, RefreshCw, SquareArrowOutUpRight } from "lucide-react";
import { call, type Run } from "./api";
import { Modal } from "./components";
import changes from "../CHANGELOG.md?raw";
import logo from "./logo.png";
import type { useUpdate } from "./update";

export function About({
  update,
  run,
}: {
  update: ReturnType<typeof useUpdate>;
  run: Run;
}) {
  const [news, setNews] = useState(false);
  const open = (page: string) => void run(() => call("openPage", { page }));
  const built = new Date(__BUILD_DATE__).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <section className="about" aria-label="About">
      <h2>About</h2>
      <div className="about-app">
        <img src={logo} alt="" />
        <div>
          <b>SConfig {update.info?.version}</b>
          <p>Game settings profiles for Windows. Built with Tauri, Rust and React.</p>
          <small>
            {__BUILD_COMMIT__ && "Build " + __BUILD_COMMIT__.slice(0, 7) + " · "}
            {built}
          </small>
        </div>
      </div>
      <div className="about-actions">
        <button onClick={() => void update.check()}>
          <RefreshCw />
          Check for updates
        </button>
        <button onClick={() => setNews(true)}>
          <ListTree />
          What’s new
        </button>
        <button onClick={() => open("releases")}>
          <SquareArrowOutUpRight />
          Release notes
        </button>
        <button onClick={() => open("source")}>
          <FileText />
          Source code
        </button>
        <button onClick={() => open("logs")}>
          <FolderOpen />
          Log files
        </button>
      </div>
      <p className="about-status" role="status">
        {update.status}
      </p>
      {update.info?.latest && (
        <button
          className="primary"
          disabled={update.installing}
          onClick={() => void update.install()}
        >
          {update.installing ? "Updating…" : "Update to " + update.info.latest}
        </button>
      )}
      {news && (
        <Modal title="What’s new" close={() => setNews(false)}>
          <pre className="changelog">{changes.replace(/^# .*\n+/, "")}</pre>
        </Modal>
      )}
    </section>
  );
}
