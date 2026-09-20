import type { PlacedRiver } from "./townLayout";
import { knotsToPath } from "./bezier";

export function RiverBezierEditor({
  river,
  selectedKnot,
}: {
  river: PlacedRiver;
  selectedKnot: number | null;
}) {
  const last = river.knots.length - 1;
  return (
    <g style={{ pointerEvents: "none" }}>
      <path
        d={knotsToPath(river.knots)}
        fill="none"
        stroke="#f59e0b"
        strokeWidth={river.width + 10}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.28"
      />
      {river.knots.map((knot, index) => (
        <g key={index}>
          {index > 0 ? (
            <>
              <line
                x1={knot.p.x}
                y1={knot.p.y}
                x2={knot.hIn.x}
                y2={knot.hIn.y}
                stroke="#fde68a"
                strokeWidth="3"
              />
              <circle
                cx={knot.hIn.x}
                cy={knot.hIn.y}
                r="20"
                fill="#fffbeb"
                stroke="#d97706"
                strokeWidth="4"
              />
            </>
          ) : null}
          {index < last ? (
            <>
              <line
                x1={knot.p.x}
                y1={knot.p.y}
                x2={knot.hOut.x}
                y2={knot.hOut.y}
                stroke="#fde68a"
                strokeWidth="3"
              />
              <circle
                cx={knot.hOut.x}
                cy={knot.hOut.y}
                r="20"
                fill="#fffbeb"
                stroke="#d97706"
                strokeWidth="4"
              />
            </>
          ) : null}
          <rect
            x={knot.p.x - 16}
            y={knot.p.y - 16}
            width="32"
            height="32"
            rx="4"
            fill={selectedKnot === index ? "#f59e0b" : "#fffbeb"}
            stroke={selectedKnot === index ? "#fffbeb" : "#d97706"}
            strokeWidth="4"
          />
        </g>
      ))}
    </g>
  );
}
