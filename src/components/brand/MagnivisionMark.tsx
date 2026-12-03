// Magnivision brand mark: a violet tile with a rounded "m" and a lavender dot (the camera eye).
export function MagnivisionMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Magnivision"
      className={`shrink-0 ${className}`}
    >
      <rect width="48" height="48" rx="12" fill="#6E56CF" />
      <path
        d="M15 31V17 M15 21.5a4.5 4.5 0 0 1 9 0V31 M24 21.5a4.5 4.5 0 0 1 9 0V31"
        fill="none"
        stroke="#fff"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="37" cy="12.5" r="3" fill="#C3B5F5" />
    </svg>
  );
}

// Lowercase wordmark: "magni" in ink, "vision" in violet.
export function MagnivisionWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-[-0.03em] text-ink ${className}`}>
      magni<span className="text-accent">vision</span>
    </span>
  );
}
