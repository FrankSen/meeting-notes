import React from 'react';

/**
 * Ethereal soft-lavender alpine mountain atmosphere for the Hero section.
 * Upper 55% stays bright, airy lilac-white so dark editorial typography and
 * floating glass cards stay effortlessly legible; lower 45% paints faceted
 * violet snow-dusted mountain ranges dissolving into white clouds at the base.
 */
export const AlpineBackdrop: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
    {/* Soft radiant lavender sky */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 85% 65% at 15% 18%, rgba(235, 224, 255, 0.92), transparent 65%), radial-gradient(ellipse 70% 55% at 88% 12%, rgba(226, 214, 255, 0.72), transparent 60%), linear-gradient(180deg, #FBF9FF 0%, #F4EEFF 46%, #E3D6FF 76%, #F8F7FC 100%)',
      }}
    />

    {/* Layered alpine mountain ranges with sunlit snow facets */}
    <svg
      viewBox="0 0 1600 720"
      preserveAspectRatio="xMidYMax slice"
      className="absolute bottom-0 left-0 w-full h-[78%] min-h-[460px]"
    >
      <defs>
        <linearGradient id="mn-far-range" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFC0FC" stopOpacity="0.58" />
          <stop offset="65%" stopColor="#B8A3FA" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#F8F7FC" stopOpacity="0.1" />
        </linearGradient>

        <linearGradient id="mn-mid-range" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9C7DF8" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#8563F2" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#D7C8FF" stopOpacity="0.2" />
        </linearGradient>

        <linearGradient id="mn-front-shadow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7C5CFF" stopOpacity="0.92" />
          <stop offset="60%" stopColor="#6B48E8" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#EFEAFE" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="mn-snow-ridge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#EDE6FF" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#C4B3FB" stopOpacity="0.1" />
        </linearGradient>

        <linearGradient id="mn-cloud-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8F7FC" stopOpacity="0" />
          <stop offset="52%" stopColor="#F8F7FC" stopOpacity="0.65" />
          <stop offset="82%" stopColor="#F8F7FC" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#F8F7FC" stopOpacity="1" />
        </linearGradient>

        <filter id="mn-mist-blur" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="24" />
        </filter>
      </defs>

      {/* Distant misty horizon range */}
      <path
        d="M-40 520 L130 375 L240 420 L380 315 L520 398 L690 295 L830 370 L1020 260 L1185 352 L1340 278 L1495 348 L1640 310 L1640 720 L-40 720 Z"
        fill="url(#mn-far-range)"
      />

      {/* Mid alpine peaks */}
      <path
        d="M-60 560 L115 415 L235 462 L395 350 L535 435 L715 330 L850 402 L1035 282 L1190 385 L1365 298 L1510 380 L1650 345 L1650 720 L-60 720 Z"
        fill="url(#mn-mid-range)"
      />

      {/* Sunlit snow facets on left and right peaks */}
      <path
        d="M395 350 L458 430 L412 458 L350 420 L318 455 L395 350 Z"
        fill="url(#mn-snow-ridge)"
      />
      <path
        d="M715 330 L785 415 L736 445 L678 408 L636 452 L715 330 Z"
        fill="url(#mn-snow-ridge)"
      />
      <path
        d="M1035 282 L1132 410 L1068 446 L1002 385 L948 452 L1035 282 Z"
        fill="url(#mn-snow-ridge)"
      />
      <path
        d="M1365 298 L1452 408 L1392 438 L1328 386 L1288 436 L1365 298 Z"
        fill="url(#mn-snow-ridge)"
      />

      {/* Foreground dramatic ridge (left-center & right-center alpine massif) */}
      <path
        d="M-40 620 L150 470 L290 528 L460 412 L620 515 L815 395 L985 478 L1145 358 L1315 475 L1485 405 L1640 488 L1640 720 L-40 720 Z"
        fill="url(#mn-front-shadow)"
      />

      {/* Crisp snow highlights on foreground ridges */}
      <path
        d="M460 412 L526 502 L475 516 L432 478 L398 518 L460 412 Z"
        fill="url(#mn-snow-ridge)"
        opacity="0.82"
      />
      <path
        d="M815 395 L895 496 L838 512 L790 468 L745 512 L815 395 Z"
        fill="url(#mn-snow-ridge)"
        opacity="0.86"
      />
      <path
        d="M1145 358 L1245 486 L1178 512 L1116 454 L1064 510 L1145 358 Z"
        fill="url(#mn-snow-ridge)"
        opacity="0.92"
      />

      {/* Soft dreamy white clouds drifting across lower mountain slopes */}
      <g filter="url(#mn-mist-blur)" opacity="0.85">
        <ellipse cx="220" cy="610" rx="280" ry="62" fill="#FFFFFF" />
        <ellipse cx="640" cy="645" rx="340" ry="70" fill="#FFFFFF" />
        <ellipse cx="1090" cy="620" rx="310" ry="68" fill="#FFFFFF" />
        <ellipse cx="1450" cy="640" rx="260" ry="64" fill="#FFFFFF" />
      </g>

      {/* Seamless fade to page background */}
      <rect x="0" y="510" width="1600" height="210" fill="url(#mn-cloud-fade)" />
    </svg>
  </div>
);
