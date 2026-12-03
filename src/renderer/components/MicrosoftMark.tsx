interface MicrosoftMarkProps {
  size?: number;
}

export function MicrosoftMark({ size = 20 }: MicrosoftMarkProps) {
  return (
    <span
      className="ms-mark"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
