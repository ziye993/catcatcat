import { GAME_CONFIG } from "./mapData";

export function SpawnMark({
  name,
  taken = false,
  active = false,
  highlight = false,
  showName = true,
}: {
  name?: string;
  taken?: boolean;
  active?: boolean;
  highlight?: boolean;
  showName?: boolean;
}) {
  return (
    <g>
      {highlight || active ? (
        <circle
          r="28"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="4"
          className="pulse-ring"
        />
      ) : null}
      <circle
        r="18"
        fill={taken || active ? "#f59e0b" : "#fff7ed"}
        stroke="#9a3412"
        strokeWidth="3"
      />
      <text
        y="5"
        textAnchor="middle"
        fill="#1c1917"
        fontSize="11"
        fontWeight="800"
        fontFamily="Noto Sans SC, sans-serif"
      >
        起
      </text>
      {showName && name ? (
        <text
          y="-28"
          textAnchor="middle"
          fill="#1c1917"
          fontSize="16"
          fontWeight="700"
          fontFamily="ZCOOL KuaiLe, Noto Sans SC, sans-serif"
          style={{ paintOrder: "stroke", stroke: "rgba(255,247,237,0.9)", strokeWidth: 5 }}
        >
          {name}
        </text>
      ) : null}
    </g>
  );
}

export function FinishMark({ showName = true }: { showName?: boolean }) {
  return (
    <g>
      <circle
        r={GAME_CONFIG.finishRadius}
        fill="rgba(251, 113, 133, 0.12)"
        stroke="#fb7185"
        strokeWidth="3"
        strokeDasharray="8 8"
      />
      <circle r="18" fill="#fb7185" stroke="#9f1239" strokeWidth="3" />
      <text
        y="6"
        textAnchor="middle"
        fill="#fff7ed"
        fontSize="12"
        fontWeight="800"
        fontFamily="Noto Sans SC, sans-serif"
      >
        终
      </text>
      {showName ? (
        <text
          y="-58"
          textAnchor="middle"
          fill="#9f1239"
          fontSize="18"
          fontWeight="700"
          fontFamily="ZCOOL KuaiLe, Noto Sans SC, sans-serif"
          style={{ paintOrder: "stroke", stroke: "rgba(255,247,237,0.92)", strokeWidth: 5 }}
        >
          终点
        </text>
      ) : null}
    </g>
  );
}

export function FishMark({
  empty = false,
  dim = 1,
}: {
  empty?: boolean;
  dim?: number;
}) {
  return (
    <g opacity={empty ? 0.32 : 0.55 + dim * 0.45}>
      <circle r="22" fill="rgba(255, 247, 237, 0.7)" stroke="#ea580c" strokeWidth="2" />
      <ellipse cx="-1" cy="1" rx="11" ry="7" fill="#fb923c" />
      <polygon points="9,1 18,-5 18,7" fill="#f97316" />
      <circle cx="-5" cy="-1" r="1.6" fill="#1c1917" />
    </g>
  );
}

export function PlayZoneMark({ r = 40 }: { r?: number }) {
  return (
    <circle
      r={r}
      fill="rgba(125, 153, 103, 0.04)"
      stroke="#96ae7d"
      strokeWidth="2"
      strokeDasharray="6 8"
      opacity="0.55"
    />
  );
}

export function RouteMark({ mark }: { mark: 1 | 2 }) {
  const outer = mark === 1 ? "#fb923c" : "#9a3412";
  const inner = mark === 1 ? "#fff7ed" : "#fdba74";
  const d = "M -70 18 C -20 -8, 20 -8, 70 18";
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={outer}
        strokeWidth={mark === 1 ? 10 : 12}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.95"
      />
      <path
        d={d}
        fill="none"
        stroke={inner}
        strokeWidth="4"
        strokeDasharray={mark === 1 ? "10 12" : "7 10"}
        strokeLinecap="round"
      />
    </g>
  );
}
