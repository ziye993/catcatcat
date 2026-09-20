export function PlazaArt() {
  return (
    <g>
      <rect x="-70" y="-24" width="140" height="90" rx="10" fill="#f3d7a1" />
      <rect x="-82" y="-8" width="28" height="74" rx="6" fill="#e8c48a" />
      <rect x="54" y="-8" width="28" height="74" rx="6" fill="#e8c48a" />
      <circle cx="0" cy="18" r="16" fill="#f8e7c2" />
      <rect x="-24" y="54" width="18" height="18" fill="#c9a36b" />
    </g>
  );
}

export function CafeArt() {
  return (
    <g>
      <rect x="-36" y="-18" width="78" height="52" rx="8" fill="#f6c1a6" />
      <polygon points="-40,-18 3,-46 44,-18" fill="#c45c4a" />
      <rect x="-8" y="8" width="16" height="24" fill="#7a3d2d" />
    </g>
  );
}

export function ClockArt() {
  return (
    <g>
      <rect x="-18" y="0" width="36" height="78" fill="#efe0c4" />
      <polygon points="-28,0 0,-38 28,0" fill="#b45309" />
      <circle cx="0" cy="18" r="8" fill="#fbbf24" />
    </g>
  );
}

export function MarketArt() {
  return (
    <g>
      <rect x="-50" y="-10" width="36" height="44" fill="#f59e0b" />
      <rect x="-8" y="-18" width="40" height="52" fill="#f97316" />
      <rect x="28" y="-6" width="30" height="40" fill="#fb7185" />
    </g>
  );
}

export function FishhouseArt() {
  return (
    <g>
      <rect x="-40" y="-8" width="80" height="48" rx="6" fill="#fef3c7" />
      <rect x="-46" y="-20" width="92" height="16" rx="4" fill="#92400e" />
    </g>
  );
}

export function HarborArt() {
  return (
    <g>
      <rect x="-54" y="0" width="110" height="16" rx="4" fill="#a16207" />
      {[-36, -12, 12, 36].map((x) => (
        <rect key={x} x={x - 4} y="16" width="8" height="22" fill="#78716c" />
      ))}
    </g>
  );
}

export function LighthouseArt() {
  return (
    <g>
      <rect x="-10" y="20" width="20" height="90" fill="#e7e5e4" />
      <polygon points="-28,28 0,-10 28,28" fill="#ef4444" />
      <rect x="10" y="8" width="6" height="34" fill="#f8fafc" />
    </g>
  );
}

export function CatnestArt() {
  return (
    <g>
      <ellipse cx="0" cy="28" rx="34" ry="18" fill="#f5d0a6" />
      <path d="M -28 18 Q 0 -18 28 18" fill="#fb923c" />
    </g>
  );
}

export function TreeArt() {
  return (
    <g>
      <rect x="-4" y="16" width="8" height="18" fill="#7c4a1e" />
      <circle cx="0" cy="8" r="16" fill="#3f7d2c" />
    </g>
  );
}

export function GroveArt() {
  return (
    <g>
      {[
        [-50, 10],
        [-10, -16],
        [36, 8],
        [8, 28],
        [-30, 36],
      ].map(([x, y], index) => (
        <g key={index} transform={`translate(${x} ${y})`}>
          <TreeArt />
        </g>
      ))}
    </g>
  );
}

export function FlowerFieldArt() {
  return (
    <g>
      {[0, 28, 56, 84, 18, 46, 74].map((x, index) => (
        <circle
          key={x}
          cx={x - 40}
          cy={index > 3 ? 18 : 0}
          r="10"
          fill={index % 2 === 0 ? "#fb7185" : "#f472b6"}
        />
      ))}
    </g>
  );
}

export function ParkArt() {
  return (
    <g>
      <circle cx="-24" cy="8" r="18" fill="#4d7c0f" />
      <circle cx="10" cy="0" r="22" fill="#3f6212" />
      <circle cx="30" cy="18" r="16" fill="#65a30d" />
    </g>
  );
}

export function CompassArt() {
  return (
    <g>
      <circle cx="0" cy="0" r="34" fill="#fff7ed" stroke="#b45309" strokeWidth="4" />
      <path d="M 0 -22 L 0 22 M -22 0 L 22 0" stroke="#b45309" strokeWidth="3" />
      <text
        x="0"
        y="52"
        textAnchor="middle"
        fill="#7c2d12"
        fontSize="16"
        fontFamily="Noto Sans SC, sans-serif"
      >
        北
      </text>
    </g>
  );
}

export function MapTitleArt() {
  return (
    <g>
      <rect x="0" y="0" width="220" height="64" rx="16" fill="#fff7ed" opacity="0.92" />
      <text
        x="110"
        y="42"
        textAnchor="middle"
        fill="#9a3412"
        fontSize="30"
        fontFamily="ZCOOL KuaiLe, Noto Sans SC, sans-serif"
      >
        猫猫镇地图
      </text>
    </g>
  );
}

export function HillArt() {
  return <ellipse cx="0" cy="0" rx="80" ry="56" fill="#6fa046" />;
}

export function MeadowArt() {
  return <ellipse cx="0" cy="0" rx="80" ry="44" fill="#e7f3a0" />;
}

export function ForestHillArt() {
  return <ellipse cx="0" cy="0" rx="80" ry="52" fill="#6d9a45" />;
}

export function WaveArt() {
  return (
    <g fill="none" stroke="#dbeafe" strokeWidth="3" strokeLinecap="round">
      <path d="M -60 0 q 14 -8 28 0" />
      <path d="M -20 0 q 14 -8 28 0" />
      <path d="M 20 0 q 14 -8 28 0" />
      <path d="M -46 20 q 14 -8 28 0" />
      <path d="M -6 20 q 14 -8 28 0" />
      <path d="M 34 20 q 14 -8 28 0" />
    </g>
  );
}

export function RiverArt() {
  return (
    <g fill="none" strokeLinecap="round">
      <path d="M -70 36 C -38 6, -8 -8, 10 -12 C 38 -18, 50 10, 74 24" stroke="#4f9ec4" strokeWidth="22" />
      <path d="M -70 36 C -38 6, -8 -8, 10 -12 C 38 -18, 50 10, 74 24" stroke="#7fcae6" strokeWidth="11" />
    </g>
  );
}

export function RiverEditorArt() {
  return (
    <g>
      <RiverArt />
      <g fill="none" stroke="#d97706" strokeWidth="2">
        <line x1="-70" y1="36" x2="-38" y2="6" />
        <line x1="10" y1="-12" x2="-8" y2="-8" />
        <line x1="10" y1="-12" x2="38" y2="-18" />
        <line x1="74" y1="24" x2="50" y2="10" />
      </g>
      <circle cx="-38" cy="6" r="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.5" />
      <circle cx="-8" cy="-8" r="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.5" />
      <circle cx="38" cy="-18" r="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.5" />
      <circle cx="50" cy="10" r="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.5" />
      <rect x="-74" y="32" width="8" height="8" rx="1" fill="#f59e0b" stroke="#fffbeb" strokeWidth="1.2" />
      <rect x="6" y="-16" width="8" height="8" rx="1" fill="#fffbeb" stroke="#d97706" strokeWidth="1.2" />
      <rect x="70" y="20" width="8" height="8" rx="1" fill="#fffbeb" stroke="#d97706" strokeWidth="1.2" />
    </g>
  );
}

export function RoadArt() {
  return (
    <path
      d="M -80 20 C -20 0, 20 -8, 80 -16"
      fill="none"
      stroke="#d7b07a"
      strokeWidth="18"
      strokeLinecap="round"
      opacity="0.7"
    />
  );
}

export function SkyArt({ uid = "atlas" }: { uid?: string }) {
  const fill = `sky-${uid}`;
  return (
    <g>
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c9e8ff" />
          <stop offset="42%" stopColor="#f7e7c3" />
          <stop offset="100%" stopColor="#ead7a6" />
        </linearGradient>
      </defs>
      <rect x="-100" y="-100" width="200" height="200" fill={`url(#${fill})`} />
    </g>
  );
}

export function WaterArt({ uid = "atlas" }: { uid?: string }) {
  const fill = `water-${uid}`;
  return (
    <g>
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5eb3d4" />
          <stop offset="100%" stopColor="#2f7ea8" />
        </linearGradient>
      </defs>
      <rect x="-100" y="-100" width="200" height="200" fill={`url(#${fill})`} />
    </g>
  );
}

export function LandArt({ uid = "atlas" }: { uid?: string }) {
  const fill = `land-${uid}`;
  return (
    <g>
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d7ec9a" />
          <stop offset="55%" stopColor="#c3dc7c" />
          <stop offset="100%" stopColor="#a9c45f" />
        </linearGradient>
      </defs>
      <rect x="-100" y="-100" width="200" height="200" fill={`url(#${fill})`} />
    </g>
  );
}

export function PlaceLabelArt({ name }: { name: string }) {
  return (
    <text
      y="6"
      textAnchor="middle"
      fill="#1c1917"
      fontSize="18"
      fontWeight="700"
      fontFamily="ZCOOL KuaiLe, Noto Sans SC, sans-serif"
      style={{ paintOrder: "stroke", stroke: "rgba(255,247,237,0.9)", strokeWidth: 5 }}
    >
      {name}
    </text>
  );
}

export const PIECE_SIZE: Record<string, { w: number; h: number }> = {
  sky: { w: 200, h: 200 },
  land: { w: 200, h: 200 },
  water: { w: 200, h: 200 },
  hill: { w: 180, h: 140 },
  "forest-hill": { w: 180, h: 140 },
  meadow: { w: 180, h: 120 },
  wave: { w: 160, h: 70 },
};

export const PIECE_VIEWBOX: Record<string, string> = {
  sky: "-100 -100 200 200",
  land: "-100 -100 200 200",
  water: "-100 -100 200 200",
  hill: "-90 -70 180 140",
  "forest-hill": "-90 -70 180 140",
  meadow: "-90 -60 180 120",
  wave: "-80 -30 160 70",
};

export function isTownPiece(id: string) {
  return id in PIECE_SIZE;
}

export function TownPieceGraphic({ id, uid, contour }: { id: string; uid?: string; contour?: import('./bezier').BezierKnot[] }) {
  if(contour?.length && ['hill','forest-hill','meadow'].includes(id)) {
    const d=`M ${contour[0].p.x} ${contour[0].p.y} `+contour.map((a,i)=>{const b=contour[(i+1)%contour.length];return `C ${a.hOut.x} ${a.hOut.y} ${b.hIn.x} ${b.hIn.y} ${b.p.x} ${b.p.y}`;}).join(' ')+' Z';
    return <path d={d} fill={id==='forest-hill'?'#6d9a45':id==='hill'?'#6fa046':'#e7f3a0'}/>;
  }
  switch (id) {
    case "sky":
      return <SkyArt uid={uid} />;
    case "land":
      return <LandArt uid={uid} />;
    case "water":
      return <WaterArt uid={uid} />;
    case "hill":
      return <HillArt />;
    case "forest-hill":
      return <ForestHillArt />;
    case "meadow":
      return <MeadowArt />;
    case "wave":
      return <WaveArt />;
    default:
      return null;
  }
}
