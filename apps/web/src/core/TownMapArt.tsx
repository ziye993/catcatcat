import { ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH, TERRAIN_BOUNDS } from "./mapData";
import { hashString, knotsToPolyline, organicRoadHalfWidths, riverHalfWidths, variableWidthPath } from "./bezier";
import { PIECE_SIZE, TownPieceGraphic, isTownPiece } from "./townPieces";
import { useTownLayout, type PlacedRiver, type PlacedSprite } from "./townLayout";
import { spriteBox } from "./townSprites";
import { TerrainFoundation } from "./TerrainFoundation";
import { TownWorldPaint } from "./townWorldPaint";

export function PlacedSpriteArt({ sprite }: { sprite: PlacedSprite }) {
  const box = spriteBox(sprite);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  if (isTownPiece(box.id)) {
    const native = PIECE_SIZE[box.id];
    const scale = native ? box.width / native.w : 1;
    return (
      <g
        transform={`rotate(${box.rotate} ${cx} ${cy}) translate(${cx} ${cy}) scale(${scale})`}
        style={{ pointerEvents: "none" }}
      >
        <TownPieceGraphic id={box.id} uid={sprite.uid} contour={sprite.contour} />
      </g>
    );
  }
  return (
    <g style={{ pointerEvents: "none" }} transform={`translate(${cx} ${cy}) rotate(${box.rotate}) scale(${sprite.flip ? -1 : 1} 1) translate(${-cx} ${-cy})`}>
    <image
      href={sprite.src || `https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/${box.id}.png`}
      x={box.x}
      y={box.y}
      width={box.width}
      height={box.height}
      preserveAspectRatio="xMidYMid meet"
      style={{ pointerEvents: "none", ...(sprite.tint ? { filter: `url(#tint-${sprite.tint.slice(1)})` } : {}) }}
    />
    </g>
  );
}

export function TownSpritesLayer({
  sprites,
  pieces = "all",
}: {
  sprites: PlacedSprite[];
  pieces?: "all" | "only" | "skip";
}) {
  const visible =
    pieces === "only"
      ? sprites.filter((sprite) => isTownPiece(sprite.id))
      : pieces === "skip"
        ? sprites.filter((sprite) => !isTownPiece(sprite.id))
        : sprites;
  return (
    <g>
      {[...visible].sort((a, b) => {
        const aa = spriteBox(a), bb = spriteBox(b);
        return (aa.y + aa.height) - (bb.y + bb.height);
      }).map((sprite) => (
        <PlacedSpriteArt key={sprite.uid} sprite={sprite} />
      ))}
    </g>
  );
}

export function RiverStroke({ river }: { river: PlacedRiver }) {
  if (river.style === "road") {
    return <OrganicEditorRoad points={knotsToPolyline(river.knots, 18)} width={river.width} uid={river.uid} />;
  }
  return <RiverBody knots={river.knots} width={river.width} uid={river.uid} />;
}

export function RiverDraftStroke({
  points,
  width,
  style = "river",
}: {
  points: { x: number; y: number }[];
  width: number;
  style?: "river" | "road";
}) {
  if (style === "road") {
    return <OrganicEditorRoad points={points} width={width} uid="draft" />;
  }
  return <RiverBody points={points} width={width} uid="draft" />;
}

function OrganicEditorRoad({
  points,
  width,
  uid,
}: {
  points: { x: number; y: number }[];
  width: number;
  uid: string;
}) {
  if (points.length < 2) return null;
  const seed = hashString(uid);
  const halves = organicRoadHalfWidths(points, width, seed);
  const edge = halves.map((w) => w + 3.2);
  const edgePath = variableWidthPath(points, edge);
  const bodyPath = variableWidthPath(points, halves);
  if (!bodyPath) return null;
  return (
    <g>
      {edgePath ? <path d={edgePath} fill="#c4ce96" opacity=".55" /> : null}
      <path d={bodyPath} fill="#ece6bc" />
    </g>
  );
}

function RiverBody({
  knots,
  points,
  width,
  uid,
}: {
  knots?: PlacedRiver["knots"];
  points?: { x: number; y: number }[];
  width: number;
  uid: string;
}) {
  const samples = knots ? knotsToPolyline(knots, 18) : points ?? [];
  if (samples.length < 2) return null;
  const seed = hashString(uid);
  const outer = riverHalfWidths(samples, width, seed);
  const inner = outer.map((radius) => Math.max(2, radius * 0.52));
  const outerPath = variableWidthPath(samples, outer);
  const innerPath = variableWidthPath(samples, inner);
  if (!outerPath) return null;
  return (
    <g>
      <path d={outerPath} fill="#4f9ec4" />
      {innerPath ? <path d={innerPath} fill="#7fcae6" /> : null}
    </g>
  );
}

export function TownMapBase({ surfaceOnly = false, decorate = true }: { surfaceOnly?: boolean; decorate?: boolean }) {
  const waves: {x:number;y:number}[]=[];
  for(let row=0;row<12;row++)for(let col=0;col<20;col++) {
    const x=38+col*139+(row%2)*47,y=35+row*119;
    if(x<=MAP_WIDTH&&y<=MAP_HEIGHT&&!ISLAND_SHAPE.contains(x,y))waves.push({x,y});
  }
  return <g>
    <defs>
      <radialGradient id="ocean" cx="50%" cy="50%" r="72%"><stop offset="0%" stopColor="#9bc7c6"/><stop offset="100%" stopColor="#73a9b1"/></radialGradient>
      <radialGradient id="land" cx="50%" cy="48%" r="78%"><stop offset="0%" stopColor="#c9d48c"/><stop offset="100%" stopColor="#becb82"/></radialGradient>
      <pattern id="ground-hatching" width="57" height="43" patternUnits="userSpaceOnUse"><path d="M 5 16 l 8 -3 M 8 21 l 10 -4 M 36 35 l 6 -2" fill="none" stroke="#586345" strokeWidth="1.2" opacity=".26"/></pattern>
      <pattern id="sand-grain" width="31" height="27" patternUnits="userSpaceOnUse"><circle cx="5" cy="9" r=".9" fill="#aa8751" opacity=".25"/><path d="M 17 20 l 5 -1" stroke="#fff2cb" strokeWidth="1.3" opacity=".6"/></pattern>
      <filter id="tint-ffe6d2"><feColorMatrix type="matrix" values="1.12 0.08 0.04 0 0  0.06 0.96 0.04 0 0  0.04 0.06 0.88 0 0  0 0 0 1 0"/></filter>
      <filter id="tint-e4eedc"><feColorMatrix type="matrix" values="0.9 0.04 0.02 0 0  0.06 1.04 0.04 0 0  0.04 0.08 0.92 0 0  0 0 0 1 0"/></filter>
      <filter id="tint-f2c4d4"><feColorMatrix type="matrix" values="1.08 0.12 0.08 0 0  0.08 0.86 0.08 0 0  0.1 0.06 0.92 0 0  0 0 0 1 0"/></filter>
      <filter id="tint-f0e0b8"><feColorMatrix type="matrix" values="1.08 0.08 0.02 0 0  0.08 0.98 0.04 0 0  0.04 0.06 0.78 0 0  0 0 0 1 0"/></filter>
      <linearGradient id="hillFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8fbf63"/><stop offset="100%" stopColor="#5f8d3d"/></linearGradient>
      <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="8" floodOpacity="0.22"/></filter>
      <clipPath id="island-clip"><path d={ISLAND_SHAPE.landPath}/></clipPath>
    </defs>
    <rect x={TERRAIN_BOUNDS.x-(TERRAIN_BOUNDS.right-TERRAIN_BOUNDS.x)} y={TERRAIN_BOUNDS.y-(TERRAIN_BOUNDS.bottom-TERRAIN_BOUNDS.y)} width={(TERRAIN_BOUNDS.right-TERRAIN_BOUNDS.x)*3} height={(TERRAIN_BOUNDS.bottom-TERRAIN_BOUNDS.y)*3} fill="url(#ocean)"/>
    <g opacity="0.18">{waves.map((w,i)=><path key={i} d={`M ${w.x} ${w.y} q 14 -8 28 0`} fill="none" stroke="#dbeafe" strokeWidth="3" strokeLinecap="round"/>)}</g>
    <path d={ISLAND_SHAPE.sandPath} fill="none" stroke="#c1dcd1" strokeWidth="22" opacity="0.55"/>
    {!surfaceOnly && <TerrainFoundation />}
    <path d={ISLAND_SHAPE.sandPath} fill="#c8b181" stroke="#f2e7c7" strokeWidth="3"/>
    <path d={ISLAND_SHAPE.wetPath} fill="#e6c888"/>
    <path d={ISLAND_SHAPE.sandPath} fill="url(#sand-grain)"/>
    <path d={ISLAND_SHAPE.landPath} fill="url(#land)"/>
    {decorate ? (
    <g clipPath="url(#island-clip)">
      <path d="M 290 260 Q 670 130 990 320 T 1700 230 L 2070 400 Q 1570 350 1270 500 T 340 540 Z" fill="#76845d" opacity=".16"/>
      <path d="M 350 940 Q 710 820 1000 1040 T 1930 1030 L 2200 1340 L 300 1340 Z" fill="#d3bc83" opacity=".3"/>
      <TownWorldPaint />
    </g>
    ) : null}
  </g>;
}

export function TownMapArt() {
  const { layout } = useTownLayout();
  return (
    <g>
      <TownMapBase />
      <TownSpritesLayer sprites={layout.sprites} pieces="only" />
      {layout.rivers.map((river) => (
        <RiverStroke key={river.uid} river={river} />
      ))}
      <TownSpritesLayer sprites={layout.sprites} pieces="skip" />
    </g>
  );
}
