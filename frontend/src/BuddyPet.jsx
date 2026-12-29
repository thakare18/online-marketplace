import React from "react";

export function BuddyPet({ thinking = false }) {
  return (
    <svg
      className="buddy-pet"
      data-thinking={thinking}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <ellipse cx="32" cy="58" rx="18" ry="3" fill="#11160e" opacity=".45" />
      <g
        className="pet-body"
        stroke="#342921"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M23 48l-2 7h-5m24-7 3 7h5" fill="none" />
        <path className="pet-hand" d="m49 36 5-3 3-6" fill="none" />
        <path d="m14 35-6 4-3-4" fill="none" />
        <path d="M16 21h31l5 28q-16 7-39 0z" fill="#ffa968" />
        <path d="m43 22 4 26 5 1-5-28z" fill="#dc7648" />
        <path
          d="M24 23C21 5 41 5 39 23"
          fill="none"
          stroke="#a6de87"
          strokeWidth="4"
        />
        <g className="pet-face" fill="#342921">
          <circle cx="24" cy="34" r="1.4" />
          <circle cx="37" cy="34" r="1.4" />
        </g>
        <path d="M27 39q4 5 8 0" fill="none" />
      </g>
    </svg>
  );
}
