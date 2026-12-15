import React from 'react';

interface SettingsToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}

export const SettingsToggle: React.FC<SettingsToggleProps> = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none disabled:opacity-40 ${
      checked ? 'bg-[var(--toggle-on)]' : 'bg-[var(--bg-toggle-off)]'
    }`}
  >
    <span
      className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);
