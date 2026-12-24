/** A dark school corridor with someone at the far end. Drawn in code, like School. */
export function Corridor({ className = "" }: { className?: string }) {
  const doors = [
    { near: 8, far: 62 },
    { near: 78, far: 104 },
    { near: 112, far: 124 },
  ];
  // The walls run from the picture's edge to the end wall at x = 132 and 168.
  const ceiling = (x: number) => (x / 132) * 158;
  const floor = (x: number) => 400 - (x / 132) * 186;
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" className={`block size-full ${className}`} aria-hidden>
      <defs>
        <radialGradient id="end-glow" cx=".5" cy=".46" r=".34">
          <stop offset="0" stopColor="#a6d9e4" stopOpacity=".5" />
          <stop offset="1" stopColor="#a6d9e4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wall" x1="0" x2="1">
          <stop offset="0" stopColor="#0b2425" />
          <stop offset="1" stopColor="#123334" />
        </linearGradient>
      </defs>
      <path d="M0 0h300v400H0z" fill="#030b0c" />
      <path d="M0 0 132 158v56L0 400z" fill="url(#wall)" />
      <path d="M0 0 132 158v56L0 400z" fill="url(#wall)" transform="matrix(-1 0 0 1 300 0)" />
      <path d="M0 400 132 214h36l132 186z" fill="#081a1b" />
      {[232, 262, 312].map((y) => {
        const inset = ((400 - y) / 186) * 132;
        return <path key={y} d={`M${inset} ${y}H${300 - inset}`} stroke="#143435" strokeWidth="1" />;
      })}
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : "matrix(-1 0 0 1 300 0)"}>
          {doors.map(({ near, far }) => {
            const top = (x: number) => ceiling(x) + (floor(x) - ceiling(x)) * 0.3;
            return (
              <path
                key={near}
                d={`M${near} ${top(near)}L${far} ${top(far)}V${floor(far)}L${near} ${floor(near)}z`}
                fill="#020809"
                stroke="#1d4646"
                strokeWidth="1.5"
              />
            );
          })}
        </g>
      ))}
      <path d="M132 158h36v56h-36z" fill="#2c5557" />
      <path d="M0 0h300v400H0z" fill="url(#end-glow)" className="lit-window" />
      {/* Long hair, no feet, head a little to one side. */}
      <g fill="#010506">
        <path d="M143 214c-1-14 0-21 3-24-3-7-1-15 5-15s8 7 6 15c3 3 4 10 3 24l-3-4-3 5-3-6-3 5z" />
        <path d="M145 196c-3 6-4 11-4 16l3-2zM158 196c3 6 3 12 2 18l-3-5z" />
      </g>
      <g className="stare" fill="#f0a73a">
        <circle cx="149.2" cy="183.4" r="1.1" />
        <circle cx="153.6" cy="182.6" r="1.1" />
      </g>
    </svg>
  );
}
