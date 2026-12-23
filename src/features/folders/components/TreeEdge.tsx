import { NODE_HEIGHT, NODE_WIDTH, type PlacedNode } from '../treeModel';

const RADIUS = 8;

export function TreeEdge({ from, to }: { from: PlacedNode; to: PlacedNode }) {
  const startX = from.x + NODE_WIDTH;
  const startY = from.y + NODE_HEIGHT / 2;
  const endY = to.y + NODE_HEIGHT / 2;
  const middle = (startX + to.x) / 2;
  const path = startY === endY
    ? `M${String(startX)} ${String(startY)}H${String(to.x)}`
    : `M${String(startX)} ${String(startY)}H${String(middle)}V${String(endY - RADIUS)}q0 ${String(RADIUS)} ${String(RADIUS)} ${String(RADIUS)}H${String(to.x)}`;
  return <path d={path} fill="none" stroke="var(--border-control)" strokeOpacity={0.6} />;
}
