import type { ComponentChildren } from "preact";
import { PersonShape } from "./Person.tsx";
import { pictureFile } from "./pictures.ts";
import "../styles/visuals.css";

/** The place of each dialogue, as far as the first line on the screen already tells it. Nothing here answers a question. */
const P = ({ n, x, y, s, flip }: { n: string; x: number; y: number; s: number; flip?: boolean }) => <image href={pictureFile(n)} x={flip ? -x - s : x} y={y} width={s} height={s} {...(flip ? { transform: "scale(-1 1)" } : {})} />;
const Who = ({ n, x, y = 62, s = 74 }: { n: string; x: number; y?: number; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s / 64})`}><PersonShape who={n} /></g>;
const Room = ({ wall, floor, children }: { wall: string; floor: string; children?: ComponentChildren }) => <><path fill={wall} d="M0 0h340v112H0z" /><path fill={floor} d="M0 112h340v38H0z" />{children}</>;
const Window = ({ x, w = 74, night }: { x: number; w?: number; night?: boolean }) => (
  <g transform={`translate(${x} 18)`}><rect width={w} height="58" rx="5" fill="#fffdf6" /><rect x="5" y="5" width={w - 10} height="48" rx="2" fill={night ? "#31466b" : "#b9dfe6"} />
    {night ? <><circle cx={w - 22} cy="18" r="6" fill="#ffe3a0" /><path fill="#fff" d="M16 16h1.5v1.5H16zM28 26h1.5v1.5H28zM36 12h1.5v1.5H36z" /></> : <path fill="#fff" opacity=".9" d="M14 26a6 6 0 0 1 11-3 5 5 0 0 1 8 3z" />}
    <path stroke="#fffdf6" stroke-width="4" d={`M${w / 2} 3v52`} /></g>
);
const Towers = () => <><path fill="#bcd3cf" d="M0 58h34V34h30v24h20V22h36v36h26V44h40V16h34v42h28V36h30v22h32V28h30v84H0z" /><path fill="#e3efe9" d="M42 42h5v6h-5zM53 42h5v6h-5zM92 32h6v7h-6zM106 32h6v7h-6zM92 48h6v7h-6zM196 26h6v7h-6zM208 26h6v7h-6zM196 42h6v7h-6zM258 44h5v6h-5zM318 38h6v7h-6z" /></>;
const Lamp = ({ x }: { x: number }) => <><path stroke="#6d5a46" stroke-width="2" d={`M${x} 0v16`} /><path fill="#e8a33d" d={`M${x - 13} 28a13 13 0 0 1 26 0z`} /></>;

const SCENES: Record<string, () => ComponentChildren> = {
  d1: () => <Room wall="#f4e6cf" floor="#d9bf98"><Window x={133} /><P n="potted-plant" x={284} y={64} s={52} /><path fill="#a9774f" d="M92 104h156v8H92zM102 112h8v28h-8zM230 112h8v28h-8z" /><P n="teacup-without-handle" x={128} y={80} s={26} /><P n="teacup-without-handle" x={186} y={80} s={26} /><Who n="Tanaka" x={36} y={62} s={74} /><Who n="Li" x={226} y={62} s={74} /></Room>,
  d2: () => <><path fill="#cfe8ea" d="M0 0h340v150H0z" /><Towers /><path fill="#c9cdc6" d="M0 112h340v38H0z" /><path stroke="#fff" stroke-width="4" stroke-dasharray="22 16" d="M8 138h330" /><P n="convenience-store" x={12} y={50} s={66} /><P n="deciduous-tree" x={272} y={48} s={66} /><Who n="Li" x={104} y={64} s={66} /><Who n="Woman" x={178} y={64} s={66} /></>,
  d3: () => <Room wall="#f6dcd0" floor="#dcb89f"><path fill="#fff6ee" d="M24 22h176v5H24zM24 64h120v5H24z" /><P n="handbag" x={34} y={26} s={38} /><P n="backpack" x={84} y={27} s={36} /><P n="briefcase" x={136} y={28} s={36} /><P n="shopping-bags" x={276} y={62} s={56} /><Lamp x={236} /><Who n="Li" x={76} y={70} s={72} /><Who n="Shop assistant" x={188} y={68} s={74} /></Room>,
  d4: () => <Room wall="#dce9e4" floor="#b9c9c0"><Window x={20} w={90} /><g transform="translate(258 20)"><circle cx="22" cy="22" r="20" fill="#fffdf6" /><circle cx="22" cy="22" r="20" fill="none" stroke="#14594b" stroke-width="3" /><path stroke="#192521" stroke-width="2.5" stroke-linecap="round" d="M22 22V11M22 22l8 5" /></g><path fill="#8c6a4c" d="M122 106h150v8H122zM132 114h8v30h-8zM254 114h8v30h-8z" /><P n="laptop" x={176} y={70} s={42} /><Who n="Sato" x={52} y={66} s={76} /><Who n="Li" x={252} y={66} s={74} /></Room>,
  d5: () => <Room wall="#efe0c2" floor="#a9523f"><Lamp x={80} /><Lamp x={260} /><path fill="#d8c096" d="M128 14h84v50h-84z" /><path fill="#fff6e2" d="M136 22h16v10h-16zM162 22h16v10h-16zM188 22h16v10h-16zM136 42h16v10h-16zM162 42h16v10h-16zM188 42h16v10h-16z" /><Who n="Hotel staff" x={196} y={48} s={72} /><path fill="#8a5a3a" d="M150 96h166v44H150z" /><path fill="#b27c51" d="M144 90h178v9H144z" /><P n="bellhop-bell" x={160} y={66} s={28} /><Who n="Li" x={52} y={64} s={74} /><P n="luggage" x={16} y={88} s={48} /><P n="luggage" x={114} y={94} s={42} /></Room>,
  d6: () => <Room wall="#dfe3f2" floor="#b9a68c"><Window x={24} /><P n="television" x={136} y={34} s={70} /><path fill="#7a5c44" d="M130 102h84v10h-84z" /><P n="popcorn" x={156} y={106} s={34} /><Who n="Mai" x={42} y={70} s={72} /><Who n="Li" x={226} y={70} s={72} /></Room>,
  d7: () => <><path fill="#dce9e4" d="M0 0h170v150H0z" /><path fill="#efe1f0" d="M170 0h170v150H170z" /><path fill="#b9c9c0" d="M0 112h170v38H0z" /><path fill="#cfb8d3" d="M170 112h170v38H170z" /><Window x={14} w={60} /><Window x={264} w={60} /><path stroke="#fffefa" stroke-width="5" d="M170 0v150" /><Who n="Li" x={56} y={62} s={74} /><P n="mobile-phone" x={124} y={78} s={30} /><Who n="Mai" x={214} y={62} s={74} /><P n="mobile-phone" x={186} y={78} s={30} /></>,
};
export function Scene({ id, small }: { id: string; small?: boolean }) {
  const draw = SCENES[id];
  return draw ? <div class={`scene ${small ? "small" : ""}`} aria-hidden="true"><svg viewBox="0 0 340 150" preserveAspectRatio="xMidYMid slice">{draw()}</svg></div> : null;
}
