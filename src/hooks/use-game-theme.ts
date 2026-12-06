import { useEffect } from "react";

/** Paints the whole page in one game's look while the calling screen is open. */
export function useGameTheme(theme: string | null | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    if (!theme || theme === "murim" || theme === "custom") return;
    root.dataset["game"] = theme;
    return () => {
      delete root.dataset["game"];
    };
  }, [theme]);
}
