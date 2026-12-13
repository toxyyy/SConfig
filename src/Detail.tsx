import { useEffect, useState } from "react";
import { Overview } from "./Overview";
import { CoverPicker } from "./CoverPicker";
import { useReorder } from "./reorder";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Download,
  FileCog,
  FolderOpen,
  GitCompareArrows,
  ImagePlus,
  ImageOff,
  Layers3,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { Cover, Modal, ContextMenu, menuPoint } from "./components";
import {
  call,
  date,
  pick,
  shortPath,
  basename,
  type Game,
  type Profile,
  type Run,
} from "./api";
type Props = {
  game: Game;
  profiles: Profile[];
  changes: string[];
  back: () => void;
  setup: () => void;
  form: (p?: Profile, duplicate?: boolean) => void;
  activate: (p: Profile) => void;
  remove: (p: Profile) => void;
  run: Run;
  reload: () => Promise<void>;
  notice: (s: string) => void;
  busy: boolean;
  bulk: (pairs: { game: Game; profile: Profile }[]) => Promise<void>;
};
export function Detail({
  game: g,
  profiles,
  changes,
  back,
  setup,
  form,
  activate,
  remove,
  run,
  reload,
  notice,
  busy,
  bulk,
}: Props) {
  const [menu, setMenu] = useState<Profile | null>(null),
    [importPath, setImportPath] = useState(""),
    [compare, setCompare] = useState(false),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState(""),
    [diff, setDiff] = useState<
      {
        file: string;
        state: string;
        lines: { added: boolean; number: number; text: string }[];
        more: boolean;
      }[]
    >([]);
  const [point, setPoint] = useState({ x: 0, y: 0 });
  const [picking, setPicking] = useState(false);
  const { ordered, dragging, shift, handlers } = useReorder(
    profiles,
    (order) =>
      run(async () => {
        await call("reorder", { game: g.id, order });
        await reload();
      }),
  );
  // Each managed folder once, with the slot that opens it.
  const configFolders = [
    ...new Map(g.maps.map((m, i) => [m.root, i] as const)),
  ];
  const [sharing, setSharing] = useState<Profile | null>(null),
    [peers, setPeers] = useState<Game[]>([]),
    [selected, setSelected] = useState<string[]>([]);
  const [activateCopies, setActivateCopies] = useState(true);
  const [fileDialog, setFileDialog] = useState(false),
    [detectedFiles, setDetectedFiles] = useState<string[]>([]),
    [addedFiles, setAddedFiles] = useState<string[]>([]),
    [fileError, setFileError] = useState("");
  useEffect(() => {
    let open = true;
    call<string[]>("managedFiles", { game: g.id })
      .then((paths) => {
        if (open) {
          setDetectedFiles(paths);
          setAddedFiles(paths);
          setFileError("");
        }
      })
      .catch((e) => {
        if (open) setFileError(String(e));
      });
    return () => {
      open = false;
    };
  }, [g.id, g.maps.length]);
  const [cloudNotice, setCloudNotice] = useState(
    () => !localStorage.getItem("cloudDismissed"),
  );
  const active = profiles.find((p) => p.id === g.active);
  const [importing, setImporting] = useState(false),
    [sources, setSources] = useState<string[]>([]),
    [importName, setImportName] = useState("");
  useEffect(() => {
    let closed = false;
    const sub = listen<string>("profile-archive-dropped", (e) => {
      if (!closed && g.maps.length && !document.querySelector("dialog[open]"))
        setImportPath(e.payload);
    });
    return () => {
      closed = true;
      void sub.then((off) => off()).catch(() => {});
    };
  }, [g.id, g.maps.length]);
  const act = (kind: string, p: Profile, msg: string) =>
    void run(async () => {
      const result = await call<boolean | null>(kind, {
        game: g.id,
        profile: p.id,
      });
      setMenu(null);
      await reload();
      if (result !== false) notice(msg);
    });
  return (
    <>
      <button className="back" onClick={back}>
        <ArrowLeft />
        Game library
      </button>
      <div className="detail-head">
        <button
          className="detail-art"
          title="Change cover"
          aria-label="Change cover image"
          disabled={busy}
          onClick={() => setPicking(true)}
        >
          <Cover game={g} />
          <span className="art-edit">
            <Pencil />
          </span>
        </button>
        <div className="detail-title">
          <div className="eyebrow">{g.platform}</div>
          <h1>{g.name}</h1>
          <span className={"status " + (active ? "managed" : "")}>
            <i />
            {active ? active.name : "No active profile"}
          </span>
        </div>
        {g.maps.length > 0 && !g.online && (
          <div className="file-bar">
            <button
              onClick={() => setFileDialog(true)}
              aria-haspopup="dialog"
              title="Manage configuration files"
            >
              <FileCog />
              {g.maps.length} managed {g.maps.length === 1 ? "file" : "files"}
              {detectedFiles.length > 0 ? (
                <span className="count">+{detectedFiles.length}</span>
              ) : (
                <ChevronDown />
              )}
            </button>
            <button
              className="icon"
              aria-label="Open live configuration folder"
              onClick={() =>
                void run(() => call("openFolder", { game: g.id, slot: 0 }))
              }
            >
              <FolderOpen />
            </button>
          </div>
        )}
        {g.id.startsWith("steam-") && (
          <button
            className="launch primary"
            onClick={() =>
              void run(async () => {
                await call("launch", { game: g.id });
                // Same as the close button: to the tray if that is on.
                await call("windowControl", { operation: "close" });
              })
            }
          >
            <Play />
            Launch Game
          </button>
        )}
      </div>
      {cloudNotice && !g.online && (
        <div className="cloud-notice">
          Launcher cloud sync may replace locally switched settings. If that
          happens, pause settings sync in your launcher after choosing which
          copy to keep.
          <button
            onClick={() => {
              localStorage.setItem("cloudDismissed", "1");
              setCloudNotice(false);
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      {!!changes.length && (
        <div className="change-bar">
          <div>
            <strong>Unsaved Changes</strong>
            <details>
              <summary>
                View {changes.length} changed{" "}
                {changes.length === 1 ? "file" : "files"}
              </summary>
              {changes.map((f) => (
                <div key={f}>{shortPath(f)}</div>
              ))}
            </details>
          </div>
          <div className="row">
            <button disabled={busy} onClick={() => active && activate(active)}>
              <RotateCcw />
              Revert
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await call("save", { game: g.id });
                  await reload();
                  notice("Live changes saved to the active profile.");
                })
              }
            >
              <Save />
              Save changes
            </button>
          </div>
        </div>
      )}
      {g.maps.length || g.online ? (
        <>
          <div className="section-head">
            <div>
              <h2>
                Configurations <span className="count">{profiles.length}</span>
              </h2>
            </div>
            <div className="row">
              {profiles.length > 1 && !g.online && (
                <button
                  title="Compare profiles"
                  aria-label="Compare profiles"
                  className="icon"
                  onClick={() => {
                    setFirst(profiles[0].id);
                    setSecond(profiles[1].id);
                    setDiff([]);
                    setCompare(true);
                  }}
                >
                  <GitCompareArrows />
                </button>
              )}
              {!g.online && (
                <button
                  onClick={() => {
                    setSources(g.maps.map(() => ""));
                    setImportName("");
                    setImporting(true);
                  }}
                >
                  <Download />
                  Import
                </button>
              )}
              <button className="primary" onClick={() => form()}>
                <Plus />
                Create configuration
              </button>
            </div>
          </div>
          {profiles.length > 1 && (
            <p className="hint">Drag the bar at the top of a configuration to move it.</p>
          )}
          {!profiles.length && (
            <p className="hint">
              {g.online
                ? "Create a profile and type in your in-game settings."
                : "Capture your current settings to create the first profile."}
            </p>
          )}
          <div className="profile-grid">
            {ordered.map((p) => (
              <article
                key={p.id}
                {...handlers(p.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setPoint(menuPoint(e));
                  setMenu(p);
                }}
                className={
                  "profile-card " +
                  (p.id === g.active ? "active " : "") +
                  (p.id === dragging ? "dragging" : "")
                }
              >
                {ordered.length > 1 && (
                  <span className="grip" aria-hidden="true" />
                )}
                {p.thumbnail && (
                  <img className="profile-thumbnail" src={p.thumbnail} alt="" />
                )}
                <div className="spread">
                  <h3>{p.name}</h3>
                  <button
                    className="icon"
                    aria-label={"Options for " + p.name}
                    onClick={(e) => {
                      setPoint(menuPoint(e));
                      setMenu(p);
                    }}
                  >
                    <MoreHorizontal />
                  </button>
                </div>
                {p.description && <p>{p.description}</p>}
                <Overview values={p.overview} />
                {g.online && !!p.settings?.length && (
                  <button
                    className="copy-settings"
                    onClick={() =>
                      void run(async () => {
                        await navigator.clipboard.writeText(
                          p
                            .settings!.map((f) => f.label + ": " + f.value)
                            .join("\n"),
                        );
                        notice("Settings copied.");
                      })
                    }
                  >
                    <Copy />
                    Copy settings
                  </button>
                )}

                <div className="tags">
                  {p.tags.map((t, i) => (
                    <span key={i}>{t}</span>
                  ))}
                </div>
                <small title={"Created " + date(p.created)}>
                  <Clock3 size={13} />
                  {date(p.modified)}
                </small>
                {!g.online && (
                  <small>
                    <FileCog size={13} />
                    {p.count} managed {p.count === 1 ? "file" : "files"}
                  </small>
                )}
                <button
                  className={
                    p.id === g.active ? "active-button" : "switch-button"
                  }
                  disabled={busy || p.id === g.active}
                  onClick={() => activate(p)}
                >
                  {p.id === g.active ? (
                    <>
                      <Check />
                      Active profile
                    </>
                  ) : (
                    <>
                      <ArrowRightLeft />
                      Switch to profile
                    </>
                  )}
                </button>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="empty">
          <div className="empty-art">
            <FileCog />
          </div>
          <h2>Choose the settings to manage</h2>
          <p>
            Select this game’s executable and configuration files to start
            creating profiles.
          </p>
          <button className="primary" onClick={setup}>
            Set up game
          </button>
        </div>
      )}
      {fileDialog && (
        <Modal
          title="Managed configuration files"
          close={() => setFileDialog(false)}
          busy={busy}
        >
          <details>
            <summary>
              {g.maps.length} files currently saved with each profile
            </summary>
            <ul className="path-list">
              {g.maps.map((m, i) => (
                <li key={i}>
                  {shortPath(m.root)}\{m.name}
                  <button
                    className="icon"
                    aria-label={"Open folder for " + m.name}
                    onClick={() =>
                      void run(() =>
                        call("openFolder", { game: g.id, slot: i }),
                      )
                    }
                  >
                    <FolderOpen />
                  </button>
                </li>
              ))}
            </ul>
          </details>
          <h4>
            {detectedFiles.length
              ? "Additional files detected"
              : "Add configuration files"}
          </h4>
          {fileError && <p role="alert">{fileError}</p>}
          {addedFiles.map((path) => (
            <label className="check-row" key={path}>
              <input
                type="checkbox"
                checked={true}
                onChange={() =>
                  setAddedFiles(addedFiles.filter((p) => p !== path))
                }
              />
              <span>{shortPath(path)}</span>
            </label>
          ))}
          {detectedFiles
            .filter((p) => !addedFiles.includes(p))
            .map((path) => (
              <label className="check-row" key={path}>
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => setAddedFiles([...addedFiles, path])}
                />
                <span>{shortPath(path)}</span>
              </label>
            ))}
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const paths = await pick("files", g.id);
                setAddedFiles((old) => [...new Set([...old, ...paths])]);
              })
            }
          >
            <FolderOpen />
            Choose more files…
          </button>
          <p className="hint">
            Current contents of the added files will be saved into every
            existing configuration profile. Their earlier contents were never
            captured. Older recovery points will continue to restore only the
            files they originally backed up.
          </p>
          <div className="modal-actions">
            <button disabled={busy} onClick={() => setFileDialog(false)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={busy || !addedFiles.length}
              onClick={() =>
                void run(async () => {
                  await call("addFiles", { game: g.id, files: addedFiles });
                  setFileDialog(false);
                  setAddedFiles([]);
                  await reload();
                  notice("Configuration files added to every profile.");
                })
              }
            >
              Add files to profiles
            </button>
          </div>
        </Modal>
      )}
      {menu && (
        <ContextMenu point={point} close={() => setMenu(null)}>
          <div className="menu-list">
            {!g.online &&
              configFolders.map(([folder, slot]) => (
                <button
                  className="open-config"
                  key={folder}
                  title={shortPath(folder)}
                  onClick={() => {
                    setMenu(null);
                    void run(() => call("openFolder", { game: g.id, slot }));
                  }}
                >
                  <FolderOpen />
                  Open config folder
                  {configFolders.length > 1 &&
                    " (" + basename(folder) + ")"}
                </button>
              ))}
            <button
              onClick={() =>
                void run(async () => {
                  const [path] = await pick("cover", g.id);
                  if (path) {
                    await call("thumbnail", {
                      game: g.id,
                      profile: menu.id,
                      path,
                    });
                    setMenu(null);
                    await reload();
                  }
                })
              }
            >
              <ImagePlus />
              Choose PNG thumbnail…
            </button>
            {menu.thumbnail && (
              <button
                onClick={() =>
                  void run(async () => {
                    await call("thumbnail", {
                      game: g.id,
                      profile: menu.id,
                      path: null,
                    });
                    setMenu(null);
                    await reload();
                  })
                }
              >
                <ImageOff />
                Remove thumbnail
              </button>
            )}
            {g.platform === "Prism Launcher" && (
              <button
                onClick={() =>
                  void run(async () => {
                    const games = await call<Game[]>("library");
                    setPeers(
                      games.filter(
                        (x) => x.id !== g.id && x.platform === "Prism Launcher",
                      ),
                    );
                    setSharing(menu);
                    setSelected([]);
                    setMenu(null);
                  })
                }
              >
                <ArrowRightLeft />
                Copy to other instances…
              </button>
            )}
            {ordered.length > 1 && (
              <>
                <button
                  disabled={ordered[0].id === menu.id}
                  onClick={() => {
                    setMenu(null);
                    shift(menu.id, -1);
                  }}
                >
                  <ArrowLeft />
                  Move earlier
                </button>
                <button
                  disabled={ordered[ordered.length - 1].id === menu.id}
                  onClick={() => {
                    setMenu(null);
                    shift(menu.id, 1);
                  }}
                >
                  <ArrowRight />
                  Move later
                </button>
              </>
            )}
            <button
              onClick={() => {
                form(menu);
                setMenu(null);
              }}
            >
              <Pencil />
              Rename or edit
            </button>
            <button
              onClick={() => {
                form(menu, true);
                setMenu(null);
              }}
            >
              <Copy />
              Duplicate profile
            </button>
            {!g.online && (
              <>
                <button
                  onClick={() =>
                    act(
                      "openProfile",
                      menu,
                      "Opened the profile’s editable files.",
                    )
                  }
                >
                  <FolderOpen />
                  Open profile folder
                </button>
                <button
                  onClick={() =>
                    act(
                      "saveProfileFiles",
                      menu,
                      "Saved edits from the profile folder.",
                    )
                  }
                >
                  <Save />
                  Save edits from folder
                </button>
                <button
                  onClick={() => act("export", menu, "Profile exported.")}
                >
                  <Upload />
                  Export archive
                </button>
              </>
            )}
            <button
              className="danger"
              disabled={menu.id === g.active}
              onClick={() => {
                remove(menu);
                setMenu(null);
              }}
            >
              <Trash2 />
              Delete profile
            </button>
          </div>
        </ContextMenu>
      )}
      {picking && (
        <CoverPicker
          game={g}
          close={() => setPicking(false)}
          saved={async () => {
            setPicking(false);
            await reload();
            notice("Cover updated.");
          }}
        />
      )}
      {sharing && (
        <Modal
          title="Copy settings to Prism instances"
          close={() => setSharing(null)}
        >
          <p>
            Copy this configuration to the selected instances. Each activation
            keeps a recovery point and checks for unsaved settings.
          </p>
          {peers.map((p) => (
            <label className="check-row" key={p.id}>
              <input
                type="checkbox"
                value={p.id}
                checked={selected.includes(p.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, p.id]
                      : selected.filter((id) => id !== p.id),
                  )
                }
              />
              {p.name}
            </label>
          ))}
          <label className="check-row">
            <input
              type="checkbox"
              checked={activateCopies}
              onChange={(e) => setActivateCopies(e.target.checked)}
            />
            Activate after copying
          </label>
          <div className="modal-actions">
            <button onClick={() => setSharing(null)}>Cancel</button>
            <button
              className="primary"
              disabled={!selected.length || busy}
              onClick={() =>
                void run(async () => {
                  const copies = await call<{ game: Game; profile: Profile }[]>(
                    "share",
                    {
                      game: g.id,
                      profile: sharing.id,
                      targets: selected,
                    },
                  );
                  setSharing(null);
                  if (activateCopies) {
                    await bulk(copies);
                    return;
                  }
                  notice(
                    "Settings copied. Open an instance to activate its new configuration.",
                  );
                })
              }
            >
              Copy configuration
            </button>
          </div>
        </Modal>
      )}
      {importing && (
        <Modal
          title="Import configuration"
          close={() => setImporting(false)}
          busy={busy}
        >
          <button
            onClick={() =>
              void run(async () => {
                const [p] = await pick("archive", g.id);
                if (p) {
                  setImporting(false);
                  setImportPath(p);
                }
              })
            }
          >
            <Download />
            Choose profile archive
          </button>
          <h4>Import individual files</h4>
          <label>
            Profile name
            <input
              value={importName}
              maxLength={120}
              onChange={(e) => setImportName(e.target.value)}
            />
          </label>
          {g.maps.map((m, i) => (
            <label key={i}>
              Destination · {shortPath(m.root)}\{m.name}
              <button
                onClick={() =>
                  void run(async () => {
                    const [p] = await pick("source", g.id);
                    if (p)
                      setSources((prev) =>
                        prev.map((f, j) => (j === i ? p : f)),
                      );
                  })
                }
              >
                {sources[i] ? shortPath(sources[i]) : "Choose source file…"}
              </button>
            </label>
          ))}
          <div className="modal-actions">
            <button onClick={() => setImporting(false)}>Cancel</button>
            <button
              className="primary"
              disabled={busy || !importName.trim() || sources.some((f) => !f)}
              onClick={() =>
                void run(async () => {
                  await call("importFiles", {
                    game: g.id,
                    name: importName,
                    files: sources,
                  });
                  setImporting(false);
                  await reload();
                  notice("Configuration imported.");
                })
              }
            >
              Import files
            </button>
          </div>
        </Modal>
      )}
      {importPath && (
        <Modal
          title="Confirm destination mapping"
          close={() => setImportPath("")}
          busy={busy}
        >
          <p>
            The imported profile will use these destinations when activated.
            Filenames must match the archive in this order. If the archive
            covers fewer files, the remaining files use their current contents.
          </p>
          <ol className="paths">
            {g.maps.map((m, i) => (
              <li key={i}>
                {shortPath(m.root)}\{m.name}
              </li>
            ))}
          </ol>
          <div className="modal-actions">
            <button onClick={() => setImportPath("")}>Cancel</button>
            <button
              className="primary"
              onClick={() =>
                void run(async () => {
                  await call("import", { game: g.id, path: importPath });
                  setImportPath("");
                  await reload();
                  notice("Profile imported.");
                })
              }
            >
              Import profile
            </button>
          </div>
        </Modal>
      )}
      {compare && (
        <Modal title="Compare configurations" close={() => setCompare(false)}>
          <div className="two-col">
            {[first, second].map((v, i) => (
              <label key={i}>
                {i ? "To profile" : "From profile"}
                <select
                  value={v}
                  onChange={(e) => {
                    (i ? setSecond : setFirst)(e.target.value);
                    setDiff([]);
                  }}
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!!diff.length && (
            <ul className="path-list">
              {diff.map((d, i) => (
                <li key={i}>
                  <div className="diff">
                    <b>
                      {d.file} · {d.state}
                    </b>
                    {d.lines.map((line, k) => (
                      <pre key={k} className={line.added ? "added" : "removed"}>
                        {line.added ? "+" : "−"} {line.number} {line.text}
                      </pre>
                    ))}
                    {d.more && (
                      <small>Showing the first 200 changed lines.</small>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="modal-actions">
            <button
              disabled={first === second}
              onClick={() =>
                void run(async () =>
                  setDiff(await call("compare", { game: g.id, first, second })),
                )
              }
            >
              Compare files
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
