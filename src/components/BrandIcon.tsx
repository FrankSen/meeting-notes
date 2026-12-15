import React from 'react';

export const BrandIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <circle cx="16" cy="16" r="14.5" stroke="currentColor" strokeWidth="2.4" />
    <rect x="9.5" y="12" width="2.8" height="8" rx="1.4" fill="currentColor" />
    <rect x="14.6" y="8" width="2.8" height="16" rx="1.4" fill="currentColor" />
    <rect x="19.7" y="12" width="2.8" height="8" rx="1.4" fill="currentColor" />
  </svg>
);
