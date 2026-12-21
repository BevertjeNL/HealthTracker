// The Pulse mark: a progress ring with a heartbeat through it and a coral runner dot at the ring's head.
// Colours are fixed in the SVG on purpose so the mark looks the same in light and dark mode (same design as the app icon).
export function AppLogo() {
  return (
    <>
      <span className="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 512 512">
          <rect width="512" height="512" rx="112" fill="#14402f" />
          <path d="M282 108.3A150 150 0 1 1 115 204.7" fill="none" stroke="#d0ed77" strokeWidth="46" strokeLinecap="round" />
          <path d="M66 272H186L220 196L262 348L298 246L324 272H446" fill="none" stroke="#f5f4ef" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="115" cy="204.7" r="34" fill="#ee7350" stroke="#14402f" strokeWidth="10" />
        </svg>
      </span>
      <span>
        Pulse<span className="brand-dot">.</span>
      </span>
    </>
  );
}
