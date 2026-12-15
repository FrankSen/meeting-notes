import React from 'react';

/**
 * Ethereal soft-lavender alpine mountain atmosphere for the Hero section.
 * Upper ~58% stays bright, luminous lilac-white sky so display typography and
 * floating glass UI remain crystal clear; lower ~42% paints soft, multi-layered
 * alpine ridges and drifting clouds fading cleanly into #F8F7FC.
 */
export const AlpineBackdrop: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
    {/* Bright airy lavender sky gradient */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 90% 60% at 14% 12%, rgba(236, 226, 255, 0.88), transparent 65%), radial-gradient(ellipse 75% 55% at 88% 10%, rgba(228, 217, 255, 0.68), transparent 62%), linear-gradient(180deg, #FCFBFD 0%, #F6F1FF 44%, #EAE0FF 72%, #F8F7FC 100%)',
      }}
    />

    {/* Soft atmospheric haze behind the lower peaks */}
    <div
      className="absolute inset-x-0 bottom-[18%] h-[36%]"
      style={{
        background:
          'radial-gradient(ellipse 70% 55% at 50% 60%, rgba(164, 138, 252, 0.24), transparent 72%)',
      }}
    />

    {/* Layered alpine mountain ranges anchored neatly in the lower ~44% of the hero */}
    <svg
      viewBox="0 0 1800 560"
      preserveAspectRatio="xMidYMax slice"
      className="absolute bottom-0 left-0 w-full h-[52%] min-h-[340px] max-h-[520px]"
    >
      <defs>
        <linearGradient id="mn-far-range" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D6C7FD" stopOpacity="0.56" />
          <stop offset="65%" stopColor="#BFA9FB" stopOpacity="0.44" />
          <stop offset="100%" stopColor="#F8F7FC" stopOpacity="0.06" />
        </linearGradient>

        <linearGradient id="mn-mid-range" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A68AF9" stopOpacity="0.74" />
          <stop offset="58%" stopColor="#8E6DF4" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#E4DAFF" stopOpacity="0.14" />
        </linearGradient>

        <linearGradient id="mn-front-shadow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8565F5" stopOpacity="0.82" />
          <stop offset="56%" stopColor="#704EEB" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#F3EEFF" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="mn-snow-ridge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#F1EBFF" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#CBBBFB" stopOpacity="0.08" />
        </linearGradient>

        <linearGradient id="mn-cloud-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8F7FC" stopOpacity="0" />
          <stop offset="48%" stopColor="#F8F7FC" stopOpacity="0.62" />
          <stop offset="80%" stopColor="#F8F7FC" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#F8F7FC" stopOpacity="1" />
        </linearGradient>

        <filter id="mn-mist-blur" x="-12%" y="-12%" width="124%" height="124%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
      </defs>

      {/* Distant soft alpine silhouette */}
      <path
        d="M-40 390 L120 278 L210 302 L325 228 L420 264 L545 198 L675 268 L820 212 L970 258 L1130 165 L1275 236 L1420 175 L1575 245 L1700 205 L1840 260 L1840 560 L-40 560 Z"
        fill="url(#mn-far-range)"
      />

      {/* Mid alpine range with secondary crags */}
      <path
        d="M-60 430 L95 322 L195 346 L340 258 L445 304 L575 232 L705 302 L865 246 L995 294 L1155 188 L1295 268 L1460 205 L1610 282 L1735 240 L1860 296 L1860 560 L-60 560 Z"
        fill="url(#mn-mid-range)"
      />

      {/* Sunlit snow facets on mid peaks */}
      <path d="M340 258 L398 320 L355 342 L302 310 L272 340 Z" fill="url(#mn-snow-ridge)" opacity="0.72" />
      <path d="M575 232 L636 298 L590 322 L538 290 L504 322 Z" fill="url(#mn-snow-ridge)" opacity="0.75" />
      <path d="M1155 188 L1245 295 L1185 326 L1120 276 L1068 326 Z" fill="url(#mn-snow-ridge)" opacity="0.86" />
      <path d="M1460 205 L1540 296 L1485 324 L1424 278 L1382 320 Z" fill="url(#mn-snow-ridge)" opacity="0.8" />

      {/* Foreground ridge */}
      <path
        d="M-40 478 L160 362 L295 402 L475 302 L640 388 L835 305 L1015 372 L1205 248 L1380 356 L1565 288 L1720 355 L1840 330 L1840 560 L-40 560 Z"
        fill="url(#mn-front-shadow)"
      />

      {/* Crisp snow highlights on foreground massif */}
      <path d="M475 302 L542 376 L490 392 L446 356 L412 392 Z" fill="url(#mn-snow-ridge)" opacity="0.78" />
      <path d="M835 305 L905 384 L854 398 L808 360 L770 398 Z" fill="url(#mn-snow-ridge)" opacity="0.78" />
      <path d="M1205 248 L1300 358 L1236 382 L1176 330 L1124 380 Z" fill="url(#mn-snow-ridge)" opacity="0.9" />

      {/* Soft drifting clouds along the mountain base */}
      <g filter="url(#mn-mist-blur)" opacity="0.9">
        <ellipse cx="220" cy="465" rx="320" ry="56" fill="#FFFFFF" />
        <ellipse cx="680" cy="490" rx="380" ry="62" fill="#FFFFFF" />
        <ellipse cx="1180" cy="470" rx="360" ry="60" fill="#FFFFFF" />
        <ellipse cx="1620" cy="488" rx="300" ry="56" fill="#FFFFFF" />
      </g>

      {/* Seamless fade to #F8F7FC */}
      <rect x="0" y="380" width="1800" height="180" fill="url(#mn-cloud-fade)" />
    </svg>
  </div>
);
