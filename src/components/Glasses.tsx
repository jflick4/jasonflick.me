/** Jason's red glasses. The right lens winks: when `wink` is set, or when a parent `group` link is hovered or focused. */
export function Glasses({ wink = false, hoverWink = false, className = "", stroke = 11 }: { wink?: boolean; hoverWink?: boolean; className?: string; stroke?: number }) {
  const open = hoverWink ? "group-hover:opacity-0 group-focus-visible:opacity-0" : wink ? "opacity-0" : "";
  const shut = hoverWink ? "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" : wink ? "" : "opacity-0";
  return (
    <svg aria-hidden viewBox="0 0 264 108" className={className} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <rect x="14" y="16" width="98" height="76" rx="32" />
      <path d="M112 44c10-12 30-12 40 0M14 40 4 32M250 40l10-8" />
      <rect x="152" y="16" width="98" height="76" rx="32" className={open} />
      <path d="M156 48c18 30 72 30 90 0" className={shut} />
    </svg>
  );
}
