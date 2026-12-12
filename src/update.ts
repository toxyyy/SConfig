import { useEffect, useState } from "react";

const repo = "https://api.github.com/repos/toxyyy/SConfig";
const hours = 60 * 60 * 1000;

/** The short id of the newest commit on GitHub, when it is ahead of this build. */
export function useUpdate() {
  const [update, setUpdate] = useState("");
  useEffect(() => {
    if (!__BUILD_COMMIT__) return;
    const check = async () => {
      try {
        const reply = await fetch(
          repo + "/compare/" + __BUILD_COMMIT__ + "...master",
        );
        if (!reply.ok) return;
        const data: { status: string; commits: { sha: string }[] } =
          await reply.json();
        const newest = data.commits.at(-1);
        setUpdate(
          data.status === "ahead" && newest ? newest.sha.slice(0, 7) : "",
        );
      } catch {
        // Offline or rate limited: stay quiet and try again later.
      }
    };
    void check();
    const timer = setInterval(check, 6 * hours);
    return () => clearInterval(timer);
  }, []);
  return update;
}
