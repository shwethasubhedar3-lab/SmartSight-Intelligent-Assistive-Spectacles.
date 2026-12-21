export function SmartSightLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="9.5"
        cy="13"
        r="6.25"
        className="stroke-sky-600 dark:stroke-sky-400"
        strokeWidth="2.25"
      />
      <circle
        cx="26.5"
        cy="13"
        r="6.25"
        className="stroke-sky-600 dark:stroke-sky-400"
        strokeWidth="2.25"
      />
      <path
        d="M15.75 12.2C16.8 10.7 19.2 10.7 20.25 12.2"
        className="stroke-slate-800 dark:stroke-slate-200"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <path
        d="M1.5 11.2L3.3 12.1M34.5 11.2L32.7 12.1"
        className="stroke-slate-800 dark:stroke-slate-200"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M13.5 3.6C16.1 1.8 19.9 1.8 22.5 3.6"
        className="stroke-sky-600 dark:stroke-sky-400"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
