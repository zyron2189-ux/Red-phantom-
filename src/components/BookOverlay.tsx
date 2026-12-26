interface BookOverlayProps {
  page: number; // 0, 1, 2
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

function RedHandprintSvg() {
  return (
    <svg
      viewBox="0 0 220 260"
      className="w-44 h-52 sm:w-52 sm:h-60 select-none"
      aria-label="Red handprint"
      role="img"
    >
      <defs>
        <filter id="smear" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>

      <g fill="#8c0d14" filter="url(#smear)" opacity="0.9">
        {/* Palm */}
        <path d="M62 128 C58 106, 86 96, 120 98 C154 100, 166 122, 162 154 C158 186, 146 210, 118 214 C88 218, 66 202, 60 174 C56 156, 65 144, 62 128 Z" />
        {/* Thumb */}
        <path d="M66 152 C52 146, 36 132, 26 112 C21 102, 28 94, 38 102 C48 110, 58 124, 70 132 Z" />
        {/* Index finger */}
        <path d="M74 114 C68 88, 64 56, 66 36 C67 24, 80 24, 83 36 C86 56, 88 86, 92 110 Z" />
        {/* Middle finger */}
        <path d="M98 106 C96 76, 96 42, 99 18 C100 7, 114 8, 116 20 C118 44, 117 76, 116 106 Z" />
        {/* Ring finger */}
        <path d="M124 108 C126 80, 130 50, 135 28 C138 18, 150 20, 149 32 C146 54, 141 82, 138 110 Z" />
        {/* Pinky finger */}
        <path d="M144 122 C152 98, 162 76, 170 58 C174 49, 185 54, 182 64 C174 84, 164 108, 156 130 Z" />

        {/* Organic drips down from palm */}
        <path d="M92 208 C92 222, 96 232, 94 242 C92 248, 86 247, 87 240 C88 230, 86 218, 86 208 Z" opacity="0.72" />
        <path d="M126 210 C127 224, 130 236, 128 248 C127 254, 120 253, 121 246 C122 234, 119 222, 120 210 Z" opacity="0.65" />
        <circle cx="144" cy="226" r="4.5" opacity="0.58" />
        <circle cx="72" cy="218" r="3.2" opacity="0.5" />
      </g>

      {/* Pale negative palm creases for realism */}
      <g stroke="#d1c3aa" strokeWidth="2" fill="none" opacity="0.38" strokeLinecap="round">
        <path d="M74 146 Q104 134 146 142" />
        <path d="M84 166 Q116 156 144 168" />
        <path d="M100 130 Q92 162 96 196" />
      </g>
    </svg>
  );
}

export function BookOverlay({ page, onPrev, onNext, onClose }: BookOverlayProps) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center px-5 py-6"
      style={{ backgroundColor: 'rgba(5, 2, 3, 0.88)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="relative flex w-full max-w-md flex-col justify-between border border-[#4a322d] px-7 py-8 sm:px-9 sm:py-10 min-h-[430px]"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #d5c7ad 0%, #c1b093 66%, #8d7a5e 100%)',
          boxShadow: '0 22px 60px rgba(0, 0, 0, 0.85), inset 0 0 46px rgba(34, 18, 12, 0.45)',
        }}
      >
        {/* Subtle top page meta */}
        <div className="flex items-center justify-between border-b border-[#3a2820]/30 pb-3 text-xs tracking-[0.2em] text-[#3a2820] font-mono-tech">
          <span>CELL 333</span>
          <span>{page + 1} / 3</span>
        </div>

        {/* Page body */}
        <div className="flex flex-1 items-center justify-center py-8 text-center">
          {page === 0 && (
            <p className="font-display text-[clamp(1.75rem,6vw,2.35rem)] font-semibold leading-snug tracking-[0.02em] text-[#1f1310] max-w-xs">
              He moves when light dies. Do not look away.
            </p>
          )}
          {page === 1 && (
            <p className="font-display text-[clamp(1.75rem,6vw,2.35rem)] font-semibold leading-snug tracking-[0.02em] text-[#5c0b10] max-w-xs">
              Room 333 is not a room. It is his mouth.
            </p>
          )}
          {page === 2 && (
            <div className="flex items-center justify-center">
              <RedHandprintSvg />
            </div>
          )}
        </div>

        {/* Page navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-[#3a2820]/30 pt-4">
          <button
            type="button"
            disabled={page === 0}
            onClick={onPrev}
            className="h-11 min-w-[78px] border border-[#3a2820]/50 px-4 font-mono-tech text-xs font-semibold tracking-wider text-[#261712] transition-colors enabled:hover:bg-[#3a2820]/10 disabled:opacity-30"
          >
            PREV
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-11 min-w-[88px] bg-[#2a1915] px-5 font-mono-tech text-xs font-semibold tracking-wider text-[#ebe1d0] transition-colors hover:bg-[#3e231d] active:scale-95"
          >
            CLOSE
          </button>

          <button
            type="button"
            disabled={page === 2}
            onClick={onNext}
            className="h-11 min-w-[78px] border border-[#3a2820]/50 px-4 font-mono-tech text-xs font-semibold tracking-wider text-[#261712] transition-colors enabled:hover:bg-[#3a2820]/10 disabled:opacity-30"
          >
            NEXT
          </button>
        </div>
      </div>
    </div>
  );
}
