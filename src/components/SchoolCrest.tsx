import React, { useState } from 'react';

interface SchoolCrestProps {
  logoUrl?: string;
  schoolName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const SchoolCrest: React.FC<SchoolCrestProps> = ({
  logoUrl,
  schoolName = 'SIPPS',
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  if (logoUrl && !imgError) {
    return (
      <img
        src={logoUrl}
        alt={`Logo ${schoolName}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims} rounded-lg object-cover border border-slate-200 bg-white shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center shrink-0 border border-[#38BDF8]/30`}
      aria-label={`Logo ${schoolName}`}
    >
      <svg
        viewBox="0 0 36 36"
        className="w-2/3 h-2/3"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M18 3L5 8.5V17.5C5 25.5 10.6 31.8 18 34C25.4 31.8 31 25.5 31 17.5V8.5L18 3Z"
          stroke="#93C5FD"
          strokeWidth="2"
          fill="#172554"
        />
        <path
          d="M11.5 14.5C13.5 13.5 16 13.5 18 15C20 13.5 22.5 13.5 24.5 14.5V23.5C22.5 22.5 20 22.5 18 24C16 22.5 13.5 22.5 11.5 23.5V14.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M18 15V24" stroke="#93C5FD" strokeWidth="1.6" />
      </svg>
    </div>
  );
};
