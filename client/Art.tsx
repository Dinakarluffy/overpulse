import { memo } from "react";
export function Flag({ india }: { india: boolean }) {
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden>
      {india ? (
        <>
          <path fill="#ff933a" d="M0 0H60V14H0z" />
          <path fill="white" d="M0 13H60V27H0z" />
          <path fill="#12954d" d="M0 27H60V40H0z" />
          <g stroke="#183484" fill="none">
            <circle cx="30" cy="20" r="5.6" strokeWidth="1.2" />
            {Array.from({ length: 12 }, (_, i) => (
              <path
                key={i}
                d="M30 14.5V25.5"
                strokeWidth=".38"
                transform={"rotate(" + i * 15 + " 30 20)"}
              />
            ))}
          </g>
        </>
      ) : (
        <>
          <path fill="#103584" d="M0 0H60V40H0z" />
          <svg width="30" height="20" viewBox="0 0 30 20">
            <path stroke="white" strokeWidth="4" d="M0 0L30 20M30 0L0 20" />
            <path stroke="#ef3555" strokeWidth="1.6" d="M0 0L30 20M30 0L0 20" />
            <path stroke="white" strokeWidth="6" d="M15 0V20M0 10H30" />
            <path stroke="#ef3555" strokeWidth="3.5" d="M15 0V20M0 10H30" />
          </svg>
          {[
            [15, 30, 6],
            [45, 9, 3.5],
            [36, 18, 3.5],
            [53, 16, 3.5],
            [45, 32, 3.5],
            [49, 23, 2],
          ].map(([x, y, r]) => (
            <path
              key={x + "-" + y}
              fill="white"
              d="M0-6L1.2-2.5 4.7-3.7 2.7-.6 5.9 1.3 2.2 1.7 2.6 5.4 0 3 -2.6 5.4 -2.2 1.7 -5.9 1.3 -2.7-.6 -4.7-3.7 -1.2-2.5Z"
              transform={"translate(" + x + " " + y + ") scale(" + r / 6 + ")"}
            />
          ))}
        </>
      )}
    </svg>
  );
}
export const Stadium = memo(function Stadium() {
  const random = (i: number) =>
    ((i * 17431 + Math.floor(i * i * 31.85)) % 997) / 997;
  return (
    <svg
      className="stadium"
      viewBox="0 0 1200 270"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
    >
      <defs>
        <radialGradient id="sky" cx=".5" cy=".7" r=".56">
          <stop stopColor="#647fda" />
          <stop offset=".4" stopColor="#2744a0" />
          <stop offset=".77" stopColor="#112868" />
          <stop offset="1" stopColor="#101e47" />
        </radialGradient>
        <radialGradient id="glow">
          <stop stopColor="white" />
          <stop offset=".2" stopColor="#bce0ff" stopOpacity=".84" />
          <stop offset="1" stopColor="#7197ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="grass" x2="0" y2="1">
          <stop stopColor="#39b5a2" />
          <stop offset="1" stopColor="#0e5167" />
        </linearGradient>
        <pattern id="fans" width="90" height="17" patternUnits="userSpaceOnUse">
          {Array.from({ length: 135 }, (_, i) => (
            <circle
              key={i}
              cx={90 * random(i)}
              cy={random(i + 231) * 17}
              r={0.3 + random(i + 50)}
              opacity={random(i + 3)}
              fill={["#f4d7a4", "#7d96fa", "#fff", "#c3edf5", "#273bbb"][i % 5]}
            />
          ))}
        </pattern>
        <pattern id="lights" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.9" fill="#fff" />
        </pattern>
        <linearGradient id="edge">
          <stop stopColor="#081941" />
          <stop offset=".23" stopColor="#0d2155" stopOpacity=".95" />
          <stop offset=".42" stopColor="#142c62" stopOpacity=".09" />
          <stop offset=".58" stopColor="#142c62" stopOpacity=".09" />
          <stop offset=".77" stopColor="#0d2155" stopOpacity=".95" />
          <stop offset="1" stopColor="#081941" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H1200V270H0z" />
      {Array.from({ length: 112 }, (_, i) => (
        <circle
          key={i}
          cx={300 + 600 * random(i + 5)}
          cy={155 * random(i + 46)}
          r={random(i + 8) * 0.9}
          fill="#dae2ff"
          opacity={random(i + 9) * 0.7}
        />
      ))}
      {[-1, 1].map((d) => (
        <g key={d} transform={"translate(600 0) scale(" + d + " 1)"}>
          {Array.from({ length: 38 }, (_, i) => (
            <rect
              key={i}
              x={i * 7}
              y={116 + random(i) * 25}
              width="8"
              height="45"
              fill="#253976"
              opacity=".62"
            />
          ))}
          {[
            [161, 54, 1],
            [78, 111, 0.42],
          ].map(([x, y, s]) => (
            <g
              key={x}
              transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
            >
              <path d="M-6 0L-2 130H8L4 0" fill="#17295e" />
              <path d="M-25 12L-155 127H28L23 0" fill="#b0deff" opacity=".1" />
              <ellipse rx="105" ry="80" fill="url(#glow)" />
              <g transform="rotate(-12)">
                <rect
                  x="-27"
                  y="-14"
                  width="54"
                  height="28"
                  rx="3"
                  fill="#b7e1ff"
                />
                <rect
                  x="-25"
                  y="-13"
                  width="50"
                  height="25"
                  fill="url(#lights)"
                />
              </g>
            </g>
          ))}
        </g>
      ))}
      <path d="M0 74Q600 206 1200 74V270H0Z" fill="#101e52" />
      {[0, 28, 56].map((i) => (
        <g key={i} transform={"translate(0 " + i + ")"}>
          <path
            d="M0 74Q600 206 1200 74"
            stroke="#97baff"
            strokeWidth="2"
            fill="none"
          />
          <path d="M0 80Q600 212 1200 80V99Q600 231 0 99Z" fill="url(#fans)" />
          <path
            d="M0 77Q600 209 1200 77"
            stroke="#adceff"
            strokeWidth="2"
            strokeDasharray="10 4"
            fill="none"
          />
        </g>
      ))}
      <ellipse
        cx="600"
        cy="267"
        rx="406"
        ry="59"
        fill="url(#grass)"
        stroke="#76cfd9"
        strokeWidth="4"
      />
      {[300, 231, 172, 110].map((r) => (
        <ellipse
          key={r}
          cx="600"
          cy="267"
          rx={r}
          ry={r * 0.143}
          fill="none"
          stroke="#60ecba"
          strokeWidth="7"
          opacity=".12"
        />
      ))}
      <path d="M0 0H1200V270H0z" fill="url(#edge)" />
    </svg>
  );
});
