export function Monogram({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="10" fill="#1C1E1B" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="8.5" stroke="#2E312C" strokeWidth="2" />
      <path
        d="M12 46V18h7.5l7.5 14.5L34.5 18H42v28h-6.5V28.5L27 43.5l-8.5-15V46H12Z"
        fill="#F2F0E9"
      />
      <path
        d="M46 18h6.5c4.7 0 7.5 3.1 7.5 7.8 0 4.8-2.8 7.9-7.5 7.9H52V46h-6V18Zm6 10.6c1.9 0 2.9-1 2.9-2.8 0-1.7-1-2.7-2.9-2.7h-.5v5.5h.5Z"
        fill="#F2F0E9"
      />
      <rect x="46" y="40" width="6" height="6" fill="#FF6747" />
    </svg>
  )
}
