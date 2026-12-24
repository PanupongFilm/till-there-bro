/** The school at night, drawn in code. Stands in for ui/cover.webp until it exists. */
export function School() {
  const floors = [0, 1, 2];
  const windows = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg viewBox="0 0 390 330" className="block w-full overflow-visible" role="img" aria-label="อาคารเรียนตอนกลางคืน มีไฟเปิดอยู่ห้องเดียว">
      <defs>
        <radialGradient id="moon-glow">
          <stop offset="0" stopColor="#a6d9e4" stopOpacity=".34" />
          <stop offset="1" stopColor="#a6d9e4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lit-glow">
          <stop offset="0" stopColor="#f0a73a" stopOpacity=".6" />
          <stop offset="1" stopColor="#f0a73a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#051113" />
          <stop offset="1" stopColor="#051113" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="306" cy="58" r="84" fill="url(#moon-glow)" />
      <circle cx="306" cy="58" r="21" fill="#d5e3dc" />
      <path d="M288 63c12-5 24 3 39-2" stroke="#0a2122" strokeWidth="5" opacity=".55" />

      <path d="M36 118 195 74l159 44v10H36z" fill="#030c0d" />
      <path d="M48 126h294v154H48z" fill="#06181a" />
      <path d="M172 98h46v182h-46z" fill="#051315" />
      <path d="M195 46v36M195 48l23 6-23 7" stroke="#030c0d" strokeWidth="3" fill="#30504f" />
      <circle cx="195" cy="110" r="9" fill="#0d2425" stroke="#28504e" />
      <path d="M195 110v-6m0 6 4 2" stroke="#96b8b1" strokeWidth="1.3" />

      {floors.map((floor) => (
        <g key={floor}>
          <path d={`M44 ${172 + floor * 49}h302`} stroke="#0f2c2d" strokeWidth="4" />
          <path d={`M48 ${164 + floor * 49}h294`} stroke="#173a3a" strokeWidth="1" />
          {windows.map((column) => {
            if (column === 3) return null;
            const isLit = floor === 1 && column === 5;
            const [x, y] = [58 + column * 40.5, 135 + floor * 49];
            return (
              <g key={column}>
                {isLit && <circle cx={x + 14} cy={y + 12} r="46" fill="url(#lit-glow)" className="lit-window" />}
                <path
                  d={`M${x} ${y}h28v25h-28z`}
                  fill={isLit ? "#f0a73a" : "#020a0b"}
                  className={isLit ? "lit-window" : undefined}
                />
                {isLit && (
                  // Somebody is standing at the only lit window.
                  <path d={`M${x + 9} ${y + 25}c0-7 2-9 4-9.5a4.5 4.5 0 1 1 4 0c2 .5 4 2.5 4 9.5z`} fill="#1a0d05" />
                )}
                <path d={`M${x + 14} ${y}v25M${x} ${y + 9}h28`} stroke={isLit ? "#6d3f0c" : "#0f2c2d"} strokeWidth="1.5" />
              </g>
            );
          })}
        </g>
      ))}
      <path d="M181 244h28v36h-28z" fill="#010506" />

      <path
        d="M22 288V168m0 34-15-23m15 9 17-26m-17 58-13-11m13-4 11-13"
        stroke="#020809"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M0 278h390v52H0z" fill="url(#ground)" />
      {/* Four friends and a dog, seen from behind. */}
      {[128, 152, 214, 239].map((x, i) => (
        <g key={x} fill="#010607">
          <circle cx={x} cy={269 - (i % 2) * 4} r="6.5" />
          <path d={`M${x - 9} 308v-24c0-6 4-9 9-9s9 3 9 9v24z`} />
          <path d={`M${x + 7} 286 ${x + (i < 2 ? 34 : 26)} 214l22 10z`} fill="#f0a73a" opacity=".14" />
        </g>
      ))}
      <path d="M176 308v-13l-3-9 6 4h13c4 0 6-2 8-6l1 6c0 4-2 6-4 7v11h-4v-8h-10v8z" fill="#010607" />
    </svg>
  );
}
