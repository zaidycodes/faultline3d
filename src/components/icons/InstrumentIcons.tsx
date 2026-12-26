import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** Sharp square frame split by an offset diagonal seismic fault line. */
export function FaultlineMark({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <rect x="2.5" y="2.5" width="15" height="15" stroke="#F4F3EE" strokeWidth="1.5" />
      <path d="M2.5 13.5L8.2 9.4" stroke="#F4F3EE" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M8.2 9.4L11.8 11.4" stroke="#FF4D2E" strokeWidth="1.6" strokeLinecap="square" />
      <path d="M11.8 11.4L17.5 6.5" stroke="#F4F3EE" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

/** 3 tiny geometric nodes connected by hairline vectors. */
export function ConstellationMark({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <path d="M3.5 11.5L8 4L12.5 10.5L3.5 11.5Z" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
      <circle cx="8" cy="4" r="1.5" fill="currentColor" />
      <circle cx="3.5" cy="11.5" r="1.5" fill="currentColor" />
      <circle cx="12.5" cy="10.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

/** Minimal geometric play reticle with stepped baseline. */
export function DemoPlayMark({ size = 13, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <path d="M2 12.5H5V8.5H8V4.5H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
      <path d="M10.5 2.5L13.5 4.5L10.5 6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    </svg>
  );
}

/** Minimal 3-bar architectural coordinate mark. */
export function TelemetryGridMark({ size = 13, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <path d="M2 13.5H14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="square" />
      <path d="M4.5 11V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M8 11V4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M11.5 11V6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

/** Minimal geometric reticle crosshair for Socratic clue toggle. */
export function HintCrosshairMark({ size = 12, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <circle cx="8" cy="8" r="4.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 1.5V4M8 12V14.5M1.5 8H4M12 8H14.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="square" />
      <circle cx="8" cy="8" r="1" fill="currentColor" />
    </svg>
  );
}

/** Crisp 6px hardware LED indicator dot for live engine badge. */
export function EngineDot({ live }: { live: boolean }) {
  const color = live ? '#34D399' : '#E5B454';
  return (
    <span className="relative inline-flex items-center justify-center w-2.5 h-2.5 shrink-0">
      {live && (
        <span
          className="absolute w-1.5 h-1.5 rounded-full led-pulse-ring"
          style={{ backgroundColor: color }}
        />
      )}
      <span
        className="relative w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
    </span>
  );
}
