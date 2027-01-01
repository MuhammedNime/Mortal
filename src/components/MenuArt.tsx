import React from 'react';

/** Exact vector conversion of app/src/main/res/drawable/menu_art.xml */
export const MenuArt: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 600 450"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
    className={className}
  >
    <path fill="#101820" d="M0,0h600v450h-600z" />
    <path fill="#142c39" d="M0,0h600v300h-600z" />
    <path fill="#1d4650" d="M0,252h600v198h-600z" />
    <path fill="#e2b95b" d="M0,325h600v5h-600z" />
    <path
      fill="#17303b"
      d="M30,190h65v135h-65zM112,154h70v171h-70zM201,205h51v120h-51zM367,177h72v148h-72zM455,139h78v186h-78zM548,202h35v123h-35z"
    />
    <path
      fill="#d76548"
      d="M214,286l24,-91 25,91 34,0 17,-58 18,58 39,0 0,39h-157z"
    />
    <path fill="#f3e5c2" d="M279,286l30,-102 31,102z" />
    <path fill="#101820" d="M302,286l7,-26 8,26z" />
    <path fill="#e2b95b" d="M72,73h456v5h-456zM125,91h350v3h-350z" />
    <path fill="#f3e5c2" d="M276,43h48v7h-48zM289,31h22v31h-22z" />
    <path fill="#d76548" d="M185,367h230v8h-230zM220,386h160v5h-160z" />
    <path fill="#e2b95b" d="M0,420h600v30h-600z" />
    <path fill="#101820" d="M0,429h600v21h-600z" />
  </svg>
);
