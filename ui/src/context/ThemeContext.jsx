import { createContext, useContext, useEffect } from "react";

const ThemeContext = createContext(null);

// The UI is dark-only (near-black charcoal directory theme), so the theme is
// pinned: the `dark` class is always on <html>, every `dark:` variant always
// applies, and consumers reading `dark` (e.g. chart colors) always get true.
// `toggle` is kept as a no-op so existing callers keep working.
export function ThemeProvider({ children }) {
  useEffect(() => {
    document.documentElement.classList.add("dark");
    localStorage.setItem("lynch-theme", "dark");
  }, []);

  return (
    <ThemeContext.Provider value={{ dark: true, toggle: () => {} }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
