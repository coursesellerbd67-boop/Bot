export function JubayrixLogo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="14" fill="#060c09" stroke="rgba(52,211,153,0.45)" strokeWidth="1.5" />
      <path
        d="M24 9L36 33H29.6L24 21.4L18.4 33H12L24 9Z"
        fill="url(#jb_grad)"
      />
      <path
        d="M17 36.5H31"
        stroke="#34d399"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="24" cy="30.5" r="2.6" fill="#ecfdf5" />
      <defs>
        <linearGradient id="jb_grad" x1="24" y1="9" x2="24" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ee7b7" />
          <stop offset="0.6" stopColor="#10b981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
    </svg>
  );
}
