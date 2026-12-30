/** Clouds and a paper plane flying a letter over: decoration behind a form. */
export default function Sky() {
  const cloud = (x: number, y: number, s: number, o: number) => (
    <path transform={`translate(${x} ${y}) scale(${s})`} opacity={o} fill="#fff" d="M0 60a34 34 0 0 1 14-65 52 52 0 0 1 98-14 40 40 0 0 1 62 28 27 27 0 0 1 2 51z" />
  );
  return (
    <svg aria-hidden viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
      {cloud(60, 150, 1, 0.35)}
      {cloud(930, 90, 1.3, 0.3)}
      {cloud(-60, 640, 2.2, 0.75)}
      {cloud(820, 660, 2.6, 0.85)}
      {cloud(360, 720, 2, 0.6)}
      <path d="M-20 520C120 380 210 330 330 90S760-40 1010 210" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="4 16" strokeLinecap="round" opacity="0.7" />
      <g className="gc-plane" transform="translate(1010 210)">
        <path d="M-52-46L58 22-14 30z" fill="#fff" />
        <path d="M-14 30L58 22-6 62z" fill="#cfe3ff" />
        <path d="M-52-46L-14 30-34 40z" fill="#d63a22" />
      </g>
    </svg>
  );
}
