import type { EdgeCurve, EffectiveNode, PortSide } from '../schema/flowpic';

export interface Point {
  x: number;
  y: number;
}

export function getPortCoord(node: EffectiveNode, port: PortSide = 'bottom', offset = 0.5): Point {
  const off = typeof offset === 'number' ? offset : 0.5;
  switch (port) {
    case 'top':
      return { x: node.x + node.w * off, y: node.y };
    case 'bottom':
      return { x: node.x + node.w * off, y: node.y + node.h };
    case 'left':
      return { x: node.x, y: node.y + node.h * off };
    case 'right':
      return { x: node.x + node.w, y: node.y + node.h * off };
  }
}

export function buildEdgePath(
  p1: Point,
  p2: Point,
  fromPort: PortSide = 'bottom',
  toPort: PortSide = 'top',
  curve: EdgeCurve = 'orthogonal',
  radius = 10
): string {
  if (!Number.isFinite(p1.x) || !Number.isFinite(p1.y) || !Number.isFinite(p2.x) || !Number.isFinite(p2.y)) {
    return 'M 0 0 L 0 0';
  }

  if (curve === 'straight') {
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  if (curve === 'step') {
    return buildOrthogonalPath(p1, p2, fromPort, toPort, 0);
  }

  if (curve === 'bezier') {
    const dist = Math.max(40, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.42);
    const c1 = offsetByPort(p1, fromPort, dist);
    const c2 = offsetByPort(p2, toPort, dist);
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return buildOrthogonalPath(p1, p2, fromPort, toPort, radius);
}

function offsetByPort(p: Point, port: PortSide, dist: number): Point {
  switch (port) {
    case 'top': return { x: p.x, y: p.y - dist };
    case 'bottom': return { x: p.x, y: p.y + dist };
    case 'left': return { x: p.x - dist, y: p.y };
    case 'right': return { x: p.x + dist, y: p.y };
  }
}

/**
 * Converts a polyline of orthogonal points into a crisp SVG path with rounded corners.
 */
function pointsToRoundedPath(pts: Point[], radius: number): string {
  if (pts.length < 2) return '';
  // Deduplicate adjacent coincident points
  const clean: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= 0.5) {
      clean.push(pts[i]);
    }
  }
  if (clean.length === 2 || radius <= 0) {
    return clean.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }

  const segs: string[] = [`M ${clean[0].x.toFixed(1)} ${clean[0].y.toFixed(1)}`];
  for (let i = 1; i < clean.length - 1; i++) {
    const prev = clean[i - 1];
    const curr = clean[i];
    const next = clean[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 0.5) {
      segs.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }
    const ax = curr.x - ((curr.x - prev.x) / d1) * r;
    const ay = curr.y - ((curr.y - prev.y) / d1) * r;
    const bx = curr.x + ((next.x - curr.x) / d2) * r;
    const by = curr.y + ((next.y - curr.y) / d2) * r;
    segs.push(`L ${ax.toFixed(1)} ${ay.toFixed(1)}`);
    segs.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`);
  }
  const last = clean[clean.length - 1];
  segs.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return segs.join(' ');
}

/**
 * React Flow getSmoothStepPath-inspired orthogonal router with 20px port exit clearance
 * so wires never hug or clip card borders even on back-edges or tight bends.
 */
export function buildOrthogonalPath(
  p1: Point,
  p2: Point,
  fromPort: PortSide = 'bottom',
  toPort: PortSide = 'top',
  radius = 10,
  exitOffset = 20
): string {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const isVertFrom = fromPort === 'top' || fromPort === 'bottom';
  const isVertTo = toPort === 'top' || toPort === 'bottom';

  // Straight aligned fast-path when ports face each other cleanly
  if (isVertFrom && isVertTo && Math.abs(dx) < 2) {
    const forward = (fromPort === 'bottom' && dy > 0) || (fromPort === 'top' && dy < 0);
    if (forward) return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  if (!isVertFrom && !isVertTo && Math.abs(dy) < 2) {
    const forward = (fromPort === 'right' && dx > 0) || (fromPort === 'left' && dx < 0);
    if (forward) return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const o1 = offsetByPort(p1, fromPort, exitOffset);
  const o2 = offsetByPort(p2, toPort, exitOffset);

  if (isVertFrom && isVertTo) {
    const forward = (fromPort === 'bottom' && toPort === 'top' && dy > exitOffset * 1.4) ||
      (fromPort === 'top' && toPort === 'bottom' && dy < -exitOffset * 1.4);
    if (forward) {
      const midY = p1.y + dy * 0.5;
      return pointsToRoundedPath([p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2], radius);
    }
    // Back-edge or same-side loop: respect 20px exit clearance on both ports
    const midX = Math.abs(dx) > 40 ? (o1.x + o2.x) / 2 : Math.max(o1.x, o2.x) + 44;
    return pointsToRoundedPath([p1, o1, { x: midX, y: o1.y }, { x: midX, y: o2.y }, o2, p2], radius);
  }

  if (!isVertFrom && !isVertTo) {
    const forward = (fromPort === 'right' && toPort === 'left' && dx > exitOffset * 1.4) ||
      (fromPort === 'left' && toPort === 'right' && dx < -exitOffset * 1.4);
    if (forward) {
      const midX = p1.x + dx * 0.5;
      return pointsToRoundedPath([p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2], radius);
    }
    const midY = Math.abs(dy) > 40 ? (o1.y + o2.y) / 2 : Math.min(o1.y, o2.y) - 44;
    return pointsToRoundedPath([p1, o1, { x: o1.x, y: midY }, { x: o2.x, y: midY }, o2, p2], radius);
  }

  // Perpendicular ports (one vertical, one horizontal)
  if (isVertFrom) {
    const corner = { x: o1.x, y: o2.y };
    return pointsToRoundedPath([p1, o1, corner, o2, p2], radius);
  }
  const corner = { x: o2.x, y: o1.y };
  return pointsToRoundedPath([p1, o1, corner, o2, p2], radius);
}
