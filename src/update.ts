import { useEffect, useState } from "react";
import { call } from "./api";

const hours = 60 * 60 * 1000;
export type UpdateInfo = { version: string; latest: string | null };

/** The installed version and, when GitHub has one, a newer release. */
export function useUpdate(failed: (message: string) => void) {
  const [info, setInfo] = useState<UpdateInfo | null>(null),
    [status, setStatus] = useState(""),
    [installing, setInstalling] = useState(false);
  const check = async () => {
    setStatus("Checking…");
    try {
      const found = await call<UpdateInfo>("checkUpdate");
      setInfo(found);
      setStatus(
        found.latest
          ? "Version " + found.latest + " is available."
          : "You’re on the latest version.",
      );
    } catch {
      // Offline or rate limited: try again later.
      setStatus("Could not check for updates.");
    }
  };
  useEffect(() => {
    void check();
    const timer = setInterval(() => void check(), 6 * hours);
    return () => clearInterval(timer);
  }, []);
  const install = async () => {
    setInstalling(true);
    try {
      // The app closes itself and the installer starts the new version.
      await call("installUpdate");
    } catch (e) {
      setInstalling(false);
      failed(String(e));
    }
  };
  return { info, status, installing, check, install };
}
