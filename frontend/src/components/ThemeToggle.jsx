import React from "react";
import { Sun, Moon } from "lucide-react";

/**
 * Light / Dark switch with both options visible, so it is clear what the button does.
 *   dark      true when dark mode is on
 *   onChange  called with true (dark) or false (light)
 *   labels    show the words "Light" and "Dark" next to the icons (used on My Profile)
 */
export default function ThemeToggle({ dark, onChange, labels = false }) {
  const option = (isDark, Icon, text) => {
    const active = dark === isDark;
    return (
      <button
        type="button"
        onClick={() => onChange(isDark)}
        aria-pressed={active}
        aria-label={`${text} theme`}
        title={`${text} theme`}
        className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors ${labels ? "px-3 py-1.5 text-sm" : "p-1.5"} ${
          active
            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
      >
        <Icon size={labels ? 16 : 17} className={active && !isDark ? "text-amber-500" : ""} />
        {labels && <span>{text}</span>}
      </button>
    );
  };

  return (
    <div role="group" aria-label="Theme" className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
      {option(false, Sun, "Light")}
      {option(true, Moon, "Dark")}
    </div>
  );
}

/** "Appearance" card for the My Profile page */
export function AppearanceCard({ dark, onChange }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold">Appearance</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Choose a light or dark theme. Your choice is remembered on this device.</p>
        </div>
        <ThemeToggle dark={dark} onChange={onChange} labels />
      </div>
    </section>
  );
}