import {
  ShieldCheck,
  Badge,
  Fingerprint,
  Flame,
  Scale,
  BookOpen,
  Landmark,
  Shield,
  Snowflake,
  UserRound,
  Timer,
  Building2,
  Trophy,
  Wallet,
  SlidersHorizontal,
} from "lucide-react";
export const navIcons = [
  UserRound,
  Timer,
  Building2,
  Trophy,
  Wallet,
  SlidersHorizontal,
];
export function Crest({ id }) {
  const Symbol =
    [Shield, ShieldCheck, Badge, Fingerprint, Flame, Scale, BookOpen, Landmark][
      id
    ] || Shield;
  return (
    <span
      className="crest"
      style={{
        color:
          [
            "#8beadd",
            "#77f3c6",
            "#89caff",
            "#b5a7ff",
            "#ff9979",
            "#ffda87",
            "#89f0ff",
            "#ffb4d7",
          ][id] || "#98e6ee",
      }}
    >
      <Symbol size={23} />
    </span>
  );
}
export function Scenery() {
  return (
    <svg
      viewBox="0 0 640 230"
      aria-hidden="true"
      className="land"
      preserveAspectRatio="xMaxYMax slice"
    >
      <defs>
        <radialGradient id="moon">
          <stop stopColor="#ffffe4" />
          <stop offset=".26" stopColor="#fffae1" />
          <stop offset=".28" stopColor="#bffff6" stopOpacity=".4" />
          <stop offset="1" stopColor="#a5efef" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="air" x2="0.5" y2="1">
          <stop stopColor="#123554" />
          <stop offset="1" stopColor="#56b5bc" />
        </linearGradient>
        <g id="fir">
          <path
            fill="#0b3344"
            d="M0 0L-10 26L-5 25L-17 46L-9 44L-24 72L0 67L24 72L9 44L17 46L5 25L10 26Z"
          />
          <path
            fill="#b3ecf7"
            d="M0 0L-10 26L0 17L10 26ZM-5 25L-17 46L0 34L17 46L5 25L0 30ZM-9 44L-24 72L0 54L24 72L9 44L0 49Z"
          />
        </g>
        <g id="tower">
          <path fill="#c6e5eb" d="M-19 0H19V75H-19Z" />
          <path fill="#5792a9" d="M0 0H19V75H0Z" />
          <path d="M-24 0Q-26 -16 0 -35Q26 -16 24 0Z" fill="#186579" />
          <path
            d="M-23 -7Q-20 -20 0 -35Q19 -21 22 -7Q6 -16 -2 -12Z"
            fill="#e1fbff"
          />
          <path stroke="#ffdc8a" strokeWidth="2" d="M0 -32V-51M-5 -45H5" />
          {[-12, 0, 12].map((x) => (
            <rect
              key={x}
              x={x - 3}
              y="10"
              width="6"
              height="15"
              rx="3"
              fill="#ffda89"
            />
          ))}
        </g>
      </defs>
      <rect width="640" height="230" fill="url(#air)" />
      <circle cx="523" cy="63" r="79" fill="url(#moon)" />
      {Array.from({ length: 92 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 179) % 640}
          cy={(i * i * 11) % 141}
          r={i % 4 === 0 ? 1.6 : 0.8}
          fill="white"
          opacity=".8"
        />
      ))}
      <path d="M0 145Q160 20 330 129T640 89V230H0" fill="#467e99" />
      {Array.from({ length: 29 }, (_, i) => (
        <use
          key={i}
          href="#fir"
          transform={
            "translate(" +
            i * 24 +
            " " +
            (115 + ((i * 31) % 29)) +
            ") scale(.9)"
          }
          opacity=".54"
        />
      ))}
      <path d="M0 165Q310 118 640 172V230H0" fill="#94cddd" />
      <use href="#tower" transform="translate(396 121) scale(.8)" />
      <use href="#tower" transform="translate(471 121) scale(.8)" />
      <use href="#tower" transform="translate(434 92) scale(1.25)" />
      <path d="M371 171V149L435 125L498 149V171Z" fill="#456780" />
      <path
        d="M362 150L435 120L506 150"
        fill="none"
        stroke="#dcf8ff"
        strokeWidth="7"
      />
      {Array.from({ length: 7 }, (_, i) => (
        <rect
          key={i}
          x={384 + i * 16}
          y="152"
          width="6"
          height="12"
          rx="3"
          fill="#ffdc86"
        />
      ))}
      <path d="M0 202Q380 134 640 181V230H0" fill="#cce9f4" />
      {[290, 338, 520, 590, 628].map((x, i) => (
        <use
          key={x}
          href="#fir"
          transform={
            "translate(" +
            x +
            " " +
            (174 - [72, 106, 65, 123, 93][i]) +
            ") scale(" +
            [1.4, 1.9, 1.2, 2.1, 1.6][i] +
            ")"
          }
        />
      ))}
      <path d="M0 192Q220 136 470 195T640 180V230H0" fill="#73b3cf" />
      <path d="M0 215Q224 245 640 184V230H0" fill="#def8ff" />
      {Array.from({ length: 21 }, (_, i) => (
        <circle
          key={i}
          cx={590 + Math.sin(i * 12) * i * 1.65}
          cy={95 + i * 5}
          r="2.4"
          fill="#ffde8c"
        />
      ))}
    </svg>
  );
}
export function Brand() {
  return (
    <strong>
      <Snowflake size={29} /> CHERNIHIV<span>RP</span>
    </strong>
  );
}
