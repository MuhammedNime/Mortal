import React from 'react';
import { MenuArt } from './MenuArt';

interface MenuShellProps {
  title: string;
  ar: boolean;
  children: React.ReactNode;
}

/**
 * Mirrors Arena.java's `page()` layout:
 * 36% artwork pane + 64% scrollable menu list with TL_BR dark crimson gradient.
 */
export const MenuShell: React.FC<MenuShellProps> = ({ title, ar, children }) => (
  <div
    className="arena-menu-bg fixed inset-0 flex flex-row items-stretch p-3 sm:p-4 gap-2 sm:gap-3 overflow-hidden"
    dir="ltr"
  >
    <div className="hidden sm:flex w-[36%] shrink-0 items-center justify-center p-2">
      <MenuArt className="w-full h-full max-h-[88vh]" />
    </div>
    <div
      className="arena-scroll flex-1 overflow-y-auto px-2 sm:px-3 pb-6"
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="mx-auto w-full max-w-2xl flex flex-col">
        <h1 className="text-center text-[#ffc46b] text-[21px] sm:text-[24px] font-semibold leading-snug whitespace-pre-line py-2 px-1 tracking-wide">
          {title}
        </h1>
        {children}
      </div>
    </div>
  </div>
);

export const MenuNote: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <p
    className={`text-center text-[#efdbbd] text-[15px] leading-relaxed whitespace-pre-line py-1.5 px-2 ${className}`}
  >
    {children}
  </p>
);

interface MenuButtonProps {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

export const MenuButton: React.FC<MenuButtonProps> = ({
  onClick,
  children,
  disabled = false,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`arena-btn w-full mt-[6px] px-4 py-2.5 text-[16px] font-medium text-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
  >
    {children}
  </button>
);
