interface LinuxboxMarkProps {
  size?: number;
  className?: string;
}

export function LinuxboxMark({ size = 24, className }: LinuxboxMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5.5 26.5V5.5H26.5V26.5H14.5"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <circle cx="5.5" cy="26.5" r="2.2" fill="currentColor" />
    </svg>
  );
}
