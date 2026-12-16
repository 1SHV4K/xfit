// Inline rendering of assets/brand/logo-adaptive.svg for both shadow DOM and popup.
export function BookmarkLogo({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      style={{ flex: "none", verticalAlign: "middle" }}
    >
      <path
        d="M47 24 H88 Q92 24 92 29 V85 L80 77"
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.55"
      />
      <path
        d="M28 36 H69 Q73 36 73 40 V96 L50.5 81 L28 96 Z"
        fill="currentColor"
        strokeLinejoin="round"
      />
    </svg>
  );
}
