// ============================================================
// 望月李氏家谱 · SVG 连接线层（v2 — 圆角折线 + 血脉高亮）
// ============================================================

import { memo, useMemo } from 'react';
import type { ConnectionLine, NodePosition } from '../data/types';
import genealogyData from '../data/genealogy.json';

interface ConnectionLinesProps {
  connections: ConnectionLine[];
  nodes: Map<string, NodePosition>;
  visibleIds: Set<string>;
  bloodlinePath: Set<string>;
  hoveredId: string | null;
}

const CARD_H = 52;
const CORNER_R = 8; // 圆角半径

/**
 * 生成从父节点底部到子节点顶部的圆角折线路径
 * 路径结构：父底 ↓ → 中点水平 → ↓ 子顶
 * 圆角用二次贝塞尔曲线（Q）模拟
 */
function buildPath(x1: number, y1: number, x2: number, y2: number): string {
  const midY = (y1 + y2) / 2;
  const dx = x2 - x1;
  const r = Math.min(CORNER_R, Math.abs(dx) / 2, Math.abs(midY - y1) / 2);

  // 同列直连（无水平段）
  if (Math.abs(dx) < 1) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }

  const dirX = dx > 0 ? 1 : -1;

  return [
    `M ${x1} ${y1}`,                                    // 起点（父底）
    `L ${x1} ${midY - r}`,                               // 垂直下降到拐角前
    `Q ${x1} ${midY} ${x1 + dirX * r} ${midY}`,          // 第一个圆角
    `L ${x2 - dirX * r} ${midY}`,                         // 水平线
    `Q ${x2} ${midY} ${x2} ${midY + r}`,                  // 第二个圆角
    `L ${x2} ${y2}`,                                      // 垂直下降到子顶
  ].join(' ');
}

/**
 * 判断一条连线是否为过继关系
 */
function isAdoptedLine(conn: ConnectionLine): boolean {
  const parent = genealogyData.persons[conn.parentId];
  if (!parent?.childIds) return false;
  const childRef = parent.childIds.find(c => c.id === conn.childId);
  return childRef?.isAdopted === true;
}

export const ConnectionLines = memo(function ConnectionLines({
  connections,
  nodes,
  visibleIds,
  bloodlinePath,
  hoveredId,
}: ConnectionLinesProps) {
  // 只显示两端都可见的连线
  const filtered = useMemo(
    () => connections.filter(c => visibleIds.has(c.parentId) && visibleIds.has(c.childId)),
    [connections, visibleIds]
  );

  // 是否处于高亮模式
  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;

  return (
    <svg className="connection-svg" aria-hidden="true">
      <defs>
        {/* 默认渐变 */}
        <linearGradient id="lineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#c0b5a0" stopOpacity={0.5} />
          <stop offset="50%" stopColor="#a89880" stopOpacity={0.7} />
          <stop offset="100%" stopColor="#c0b5a0" stopOpacity={0.5} />
        </linearGradient>
        {/* 高亮渐变（金色） */}
        <linearGradient id="lineGradientHL" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#c9a84c" stopOpacity={0.8} />
          <stop offset="50%" stopColor="#b8963a" stopOpacity={1} />
          <stop offset="100%" stopColor="#c9a84c" stopOpacity={0.8} />
        </linearGradient>
        {/* 过继虚线渐变 */}
        <linearGradient id="lineGradientAdopt" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9a7a5a" stopOpacity={0.4} />
          <stop offset="100%" stopColor="#9a7a5a" stopOpacity={0.6} />
        </linearGradient>
        {/* 小箭头标记 */}
        <marker id="arrowHL" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
          <path d="M 0 0 L 6 3 L 0 6 Z" fill="#b8963a" opacity={0.8} />
        </marker>
      </defs>

      {filtered.map((conn) => {
        const adopted = isAdoptedLine(conn);
        const isInBloodline = isHighlightMode &&
          bloodlinePath.has(conn.parentId) && bloodlinePath.has(conn.childId);
        const isFaded = isHighlightMode && !isInBloodline;

        const path = buildPath(conn.x1, conn.y1, conn.x2, conn.y2);

        const stroke = isInBloodline
          ? 'url(#lineGradientHL)'
          : adopted
            ? 'url(#lineGradientAdopt)'
            : 'url(#lineGradient)';

        const strokeWidth = isInBloodline ? 2.5 : 1.5;
        const opacity = isFaded ? 0.12 : 1;

        return (
          <g
            key={conn.id}
            className={`conn-group${isInBloodline ? ' conn-hl' : ''}${isFaded ? ' conn-faded' : ''}`}
            style={{ opacity, transition: 'opacity 0.25s ease' }}
          >
            <path
              d={path}
              stroke={stroke}
              strokeWidth={strokeWidth}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={adopted ? '6 4' : 'none'}
              markerEnd={isInBloodline ? 'url(#arrowHL)' : undefined}
            />
            {/* 连接点装饰（高亮时用金色圆点，普通时半透明） */}
            {isInBloodline && (
              <>
                <circle cx={conn.x1} cy={conn.y1} r={3} fill="#b8963a" opacity={0.9} />
                <circle cx={conn.x2} cy={conn.y2} r={3} fill="#b8963a" opacity={0.9} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
});
