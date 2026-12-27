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

export function buildOrthogonalPath(
  p1: Point,
  p2: Point,
  fromPort: PortSide = 'bottom',
  toPort: PortSide = 'top',
  radius = 10
): string {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (Math.abs(dx) < 2 || Math.abs(dy) < 2) {
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const isVertFrom = fromPort === 'top' || fromPort === 'bottom';
  const isVertTo = toPort === 'top' || toPort === 'bottom';
  const sx = dx > 0 ? 1 : -1;
  const sy = dy > 0 ? 1 : -1;

  if (isVertFrom && isVertTo) {
    const midY = p1.y + dy * 0.5;
    if (radius <= 0) {
      return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p1.x.toFixed(1)} ${midY.toFixed(1)} L ${p2.x.toFixed(1)} ${midY.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    const r = Math.min(radius, Math.abs(dx) / 2, Math.abs(dy) / 2);
    return [
      `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
      `L ${p1.x.toFixed(1)} ${(midY - sy * r).toFixed(1)}`,
      `Q ${p1.x.toFixed(1)} ${midY.toFixed(1)} ${(p1.x + sx * r).toFixed(1)} ${midY.toFixed(1)}`,
      `L ${(p2.x - sx * r).toFixed(1)} ${midY.toFixed(1)}`,
      `Q ${p2.x.toFixed(1)} ${midY.toFixed(1)} ${p2.x.toFixed(1)} ${(midY + sy * r).toFixed(1)}`,
      `L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    ].join(' ');
  }

  if (!isVertFrom && !isVertTo) {
    const midX = p1.x + dx * 0.5;
    if (radius <= 0) {
      return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${midX.toFixed(1)} ${p1.y.toFixed(1)} L ${midX.toFixed(1)} ${p2.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    const r = Math.min(radius, Math.abs(dx) / 2, Math.abs(dy) / 2);
    return [
      `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
      `L ${(midX - sx * r).toFixed(1)} ${p1.y.toFixed(1)}`,
      `Q ${midX.toFixed(1)} ${p1.y.toFixed(1)} ${midX.toFixed(1)} ${(p1.y + sy * r).toFixed(1)}`,
      `L ${midX.toFixed(1)} ${(p2.y - sy * r).toFixed(1)}`,
      `Q ${midX.toFixed(1)} ${p2.y.toFixed(1)} ${(midX + sx * r).toFixed(1)} ${p2.y.toFixed(1)}`,
      `L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    ].join(' ');
  }

  if (radius <= 0) {
    return isVertFrom
      ? `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p1.x.toFixed(1)} ${p2.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
      : `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const r = Math.min(radius, Math.abs(dx), Math.abs(dy));
  if (isVertFrom) {
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p1.x.toFixed(1)} ${(p2.y - sy * r).toFixed(1)} Q ${p1.x.toFixed(1)} ${p2.y.toFixed(1)} ${(p1.x + sx * r).toFixed(1)} ${p2.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${(p2.x - sx * r).toFixed(1)} ${p1.y.toFixed(1)} Q ${p2.x.toFixed(1)} ${p1.y.toFixed(1)} ${p2.x.toFixed(1)} ${(p1.y + sy * r).toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}
