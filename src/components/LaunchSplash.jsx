export default function LaunchSplash({ exiting = false, stillLoading = false }) {
  return (
    <div
      role="status"
      aria-label="Opening TaskChat"
      className={`fixed inset-0 z-[100] h-[var(--vvh,100dvh)] w-full flex flex-col items-center justify-center overflow-hidden select-none bg-[#0b141a] transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.04] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle studio ambient glow */}
      <div
        aria-hidden="true"
        className="splash-ambient absolute w-72 h-72 rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(13, 148, 136, 0.08) 45%, rgba(11, 20, 26, 0) 72%)',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Expanding pulse ring */}
        <div
          aria-hidden="true"
          className="splash-ring absolute top-0 w-24 h-24 rounded-[28px] border border-emerald-400/50 pointer-events-none"
        />

        {/* Animated TaskChat icon badge */}
        <div className="splash-badge relative w-24 h-24 rounded-[28px] shadow-[0_18px_50px_rgba(5,150,105,0.38)] overflow-hidden">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 128 128"
            className="w-full h-full block"
          >
            <defs>
              <linearGradient id="splashBgGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#059669" />
                <stop offset="100%" stopColor="#0d9488" />
              </linearGradient>
            </defs>
            <rect width="128" height="128" rx="30" fill="url(#splashBgGrad)" />
            <g className="splash-bubble">
              <path
                d="M32 34h64a12 12 0 0 1 12 12v36a12 12 0 0 1-12 12H54l-20 14v-14h-2a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12Z"
                fill="#ffffff"
                fillOpacity="0.97"
              />
            </g>
            <path
              d="M46 65l11 11 25-26"
              fill="none"
              stroke="#059669"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-check"
            />
          </svg>

          {/* Disney+ Hotstar style luminous sheen sweep */}
          <div aria-hidden="true" className="splash-sheen" />
        </div>

        {/* Brand wordmark & tagline */}
        <div className="mt-5 text-center space-y-1">
          <div className="splash-wordmark text-[26px] font-bold tracking-tight text-[#e9edef]">
            Task<span className="text-emerald-400">Chat</span>
          </div>
          <div className="splash-tagline text-[11px] font-medium tracking-[0.16em] uppercase text-[#8696a0]">
            Projects · Voice Notes · Alarms
          </div>
        </div>

        {/* Background sync indicator (shown seamlessly while data still loads in background) */}
        <div
          className={`mt-6 flex flex-col items-center gap-2 transition-opacity duration-300 ${
            stillLoading ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="w-32 h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="splash-loader-bar h-full w-1/2 rounded-full bg-gradient-to-r from-emerald-500 via-teal-300 to-emerald-500" />
          </div>
          <span className="text-[11px] text-[#8696a0]">Loading workspace...</span>
        </div>
      </div>
    </div>
  );
}
