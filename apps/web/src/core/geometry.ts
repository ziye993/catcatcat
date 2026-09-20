import { pointInPolygon } from "./islandShape";

export type Point = { x: number; y: number };

export function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polylineLength(points: Point[]) {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += distance(points[i - 1], points[i]);
  }
  return length;
}

export function pointAlongPolyline(points: Point[], travel: number) {
  if (points.length === 0) {
    return { point: { x: 0, y: 0 }, angle: 0, done: true };
  }
  if (points.length === 1) {
    return { point: points[0], angle: 0, done: true };
  }

  let remaining = Math.max(0, travel);
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const segment = distance(from, to);
    const isLast = i === points.length - 1;
    if (remaining <= segment || isLast) {
      const t = segment === 0 ? 1 : Math.min(1, remaining / segment);
      return {
        point: {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
        },
        angle: Math.atan2(to.y - from.y, to.x - from.x),
        done: isLast && remaining >= segment,
      };
    }
    remaining -= segment;
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return {
    point: last,
    angle: Math.atan2(last.y - prev.y, last.x - prev.x),
    done: true,
  };
}

export function pointsToPath(points: Point[]) {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
}

export function clientToSvgPoint(
  clientX: number,
  clientY: number,
  svg: SVGSVGElement,
) {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const mapped = point.matrixTransform(ctm.inverse());
  return { x: mapped.x, y: mapped.y };
}

export function pointToSegmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 0.0001) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return distance(p, { x: a.x + dx * t, y: a.y + dy * t });
}

export function pointToPolylineDistance(p: Point, points: Point[]) {
  if (points.length === 0) return Infinity;
  if (points.length === 1) return distance(p, points[0]);
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    best = Math.min(best, pointToSegmentDistance(p, points[i - 1], points[i]));
  }
  return best;
}

export function simplifyPath(points: Point[], minStep = 4): Point[] {
  if (points.length <= 2) return points.map((point) => ({ ...point }));
  const out: Point[] = [{ ...points[0] }];
  for (let i = 1; i < points.length - 1; i += 1) {
    if (distance(out[out.length - 1], points[i]) >= minStep) {
      out.push({ ...points[i] });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

type EllipseObstacle = {
  shape: "ellipse";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

type RectObstacle = {
  shape: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
};

type OutsidePolygonObstacle = {
  shape: "outside-polygon";
  points: { x: number; y: number }[];
};

export type Blocker = EllipseObstacle | RectObstacle | OutsidePolygonObstacle;

function pointInEllipse(p: Point, cx: number, cy: number, rx: number, ry: number) {
  if (rx <= 0 || ry <= 0) return false;
  const nx = (p.x - cx) / rx;
  const ny = (p.y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

function pointInRect(p: Point, x: number, y: number, w: number, h: number) {
  return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

export function pointBlocked(p: Point, obstacles: Blocker[]) {
  for (const obstacle of obstacles) {
    if (obstacle.shape === "ellipse") {
      if (pointInEllipse(p, obstacle.cx, obstacle.cy, obstacle.rx, obstacle.ry)) {
        return obstacle;
      }
    } else if (obstacle.shape === "outside-polygon") {
      if (!pointInPolygon(p, obstacle.points)) {
        return obstacle;
      }
    } else if (obstacle.shape === "rect") {
      if (pointInRect(p, obstacle.x, obstacle.y, obstacle.w, obstacle.h)) {
        return obstacle;
      }
    }
  }
  return null;
}

export function segmentBlocked(a: Point, b: Point, obstacles: Blocker[]) {
  const samples = Math.max(8, Math.ceil(distance(a, b) / 4));
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const hit = pointBlocked(p, obstacles);
    if (hit) return hit;
  }
  return null;
}
