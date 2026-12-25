export default function LaunchSplash({ exiting = false, stillLoading = false }) {
  return (
    <div
      role="status"
      aria-label="Opening SelfSpace"
      className={`fixed inset-0 z-[100] h-[var(--vvh,100dvh)] w-full flex flex-col items-center justify-center overflow-hidden select-none bg-[#0b141a] transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.04] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle multi-pillar ambient glow */}
      <div
        aria-hidden="true"
        className="splash-ambient absolute w-80 h-80 rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.24) 0%, rgba(14, 165, 233, 0.09) 42%, rgba(245, 158, 11, 0.04) 62%, rgba(11, 20, 26, 0) 76%)',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Expanding rounded pulse ring */}
        <div
          aria-hidden="true"
          className="splash-ring absolute top-0 w-24 h-24 rounded-[28px] border border-emerald-400/50 pointer-events-none"
        />

        {/* Animated SelfSpace layered-card logo badge */}
        <div className="splash-badge relative w-24 h-24 rounded-[28px] shadow-[0_18px_50px_rgba(5,150,105,0.42)] overflow-hidden">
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
            {/* Back mint card slides diagonally into place */}
            <g className="splash-card-back">
              <rect x="38" y="24" width="66" height="64" rx="16" fill="#a7f3d0" fillOpacity="0.6" />
            </g>
            {/* Front white card pops forward */}
            <g className="splash-card-front">
              <rect x="24" y="38" width="66" height="66" rx="17" fill="#ffffff" />
            </g>
            {/* Crisp emerald checkmark draws across */}
            <path
              d="M42 72l11 11 20-23"
              fill="none"
              stroke="#059669"
              strokeWidth="9.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-check"
            />
          </svg>

          {/* Smooth diagonal sheen sweep */}
          <div aria-hidden="true" className="splash-sheen" />
        </div>

        {/* Brand wordmark & color-coded pillars */}
        <div className="mt-5 text-center space-y-2">
          <div className="splash-wordmark text-[26px] font-bold tracking-tight text-[#e9edef]">
            Self<span className="text-emerald-400">Space</span>
          </div>
          <div className="splash-tagline flex items-center justify-center gap-3 text-[11px] font-semibold tracking-[0.1em] uppercase">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Chats
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-400">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              Saves
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-400">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              Spend
            </span>
          </div>
        </div>

        {/* Background sync indicator (shown seamlessly while data still loads in background) */}
        <div
          className={`mt-6 flex flex-col items-center gap-2 transition-opacity duration-300 ${
            stillLoading ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="w-36 h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="splash-loader-bar h-full w-1/2 rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-400" />
          </div>
          <span className="text-[11px] text-[#8696a0]">Opening your space...</span>
        </div>
      </div>
    </div>
  );
}
