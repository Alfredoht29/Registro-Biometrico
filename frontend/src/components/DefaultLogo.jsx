import React from 'react';

export default function DefaultLogo({ className = "h-28 w-28 text-slate-800" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      fill="none"
      className={className}
      aria-label="Logo biométrico"
    >
      {/* Marco de escaneo biométrico */}
      <path d="M22 40V28C22 24.6863 24.6863 22 28 22H40" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <path d="M98 40V28C98 24.6863 95.3137 22 92 22H80" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <path d="M22 80V92C22 95.3137 24.6863 98 28 98H40" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <path d="M98 80V92C98 95.3137 95.3137 98 92 98H80" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />

      {/* Silueta facial geométrica */}
      <circle cx="60" cy="48" r="14" stroke="currentColor" strokeWidth="4.5" />
      <path d="M36 86C36 74.9543 46.7452 66 60 66C73.2548 66 84 74.9543 84 86" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />

      {/* Línea de escaneo activa */}
      <line x1="28" y1="58" x2="92" y2="58" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeDasharray="4 4" />
      <circle cx="60" cy="58" r="3.5" fill="#10B981" />
    </svg>
  );
}
