import { useEffect } from "react";

/** Paints the whole page in one game's look while the calling screen is open. */
export function useGameTheme(theme: string | null | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    // Custom games keep the default colours but are still marked, so Murim-only glyphs can hide.
    if (!theme || theme === "murim") return;
    root.dataset["game"] = theme;
    return () => {
      delete root.dataset["game"];
    };
  }, [theme]);
}
