import type { ReactNode } from "react";

type IconProps = {
  className?: string;
};

function Svg({
  children,
  className
}: Readonly<{
  children: ReactNode;
  className?: string;
}>) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M6 9L12 15L18 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function DocumentIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M8 3.5H14.5L18 7V20.5H8V3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M14.5 3.5V7H18" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10.5 10H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.5 13.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.5 17H13.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

export function LockIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M7 11V8.5C7 5.46243 9.46243 3 12.5 3C15.5376 3 18 5.46243 18 8.5V11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6.5 11H18.5V19H6.5V11Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </Svg>
  );
}

export function InfoIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 17V11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 8H12.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
    </Svg>
  );
}

export function ExternalIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M10 5H5V19H19V14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 13L19 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M13 5H19V11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SparkIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 3L13.8 8.2L19 10L13.8 11.8L12 17L10.2 11.8L5 10L10.2 8.2L12 3Z" fill="currentColor" />
      <path d="M6 16L6.8 18.2L9 19L6.8 19.8L6 22L5.2 19.8L3 19L5.2 18.2L6 16Z" fill="currentColor" />
    </Svg>
  );
}

export function ChatIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M5 5H19V14H12L8 18V14H5V5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8.5 9.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8.5 12.5H12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

export function PersonIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M6.5 19C6.5 15.9624 8.96243 13.5 12 13.5C15.0376 13.5 17.5 15.9624 17.5 19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function GearIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 8.5C10.067 8.5 8.5 10.067 8.5 12C8.5 13.933 10.067 15.5 12 15.5C13.933 15.5 15.5 13.933 15.5 12C15.5 10.067 13.933 8.5 12 8.5Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M19 12L21 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 12L5 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 3L12 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 19L12 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16.95 7.05L18.36 5.64" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5.64 18.36L7.05 16.95" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16.95 16.95L18.36 18.36" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5.64 5.64L7.05 7.05" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}
