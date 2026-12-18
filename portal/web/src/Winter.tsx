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
  return <div aria-hidden="true" className="land" />;
}
export function Brand() {
  return (
    <strong className="brand">
      <i>
        <Snowflake size={24} />
      </i>
      Chernihiv<span>RP</span>
    </strong>
  );
}
