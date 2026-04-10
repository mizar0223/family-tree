// ============================================================
// 望月李氏家谱 · SVG 连接线层（v4 — T形分组连线）
// ============================================================
// 传统世系表连线方式：
//   父节点底部中心 → 垂直下到中间横线 → 水平横线贯穿所有子节点 → 各子节点垂直下到顶部
//   形成 T 字形或倒 π 形的经典族谱连线

import { memo, useMemo } from 'react';
import type { ConnectionGroup, SpouseLink } from '../utils/layoutEngine';
import genealogyData from '../data/genealogy.json';

interface ConnectionLinesProps {
  connectionGroups: ConnectionGroup[];
  spouseLinks: SpouseLink[];
  visibleIds: Set<string>;
  bloodlinePath: Set<string>;
  hoveredId: string | null;
}

/**
 * 为一个父→多子连接组生成 T 形折线路径
 *
 * 单子节点（同列）：
 *   父底 → 垂直直线 → 子顶
 *
 * 单子节点（不同列）：
 *   父底 → 下到 midY → 水平到子节点X → 下到子顶
 *
 * 多子节点：
 *   父底中心 → 垂直下到 midY
 *   + midY 处水平横线从最左子节点X 到最右子节点X
 *   + 每个子节点X 从 midY 垂直下到子顶
 */
function buildGroupPaths(group: ConnectionGroup): string[] {
  const { parentX, parentBottomY, childrenX, childrenTopY, midY } = group;
  const paths: string[] = [];

  if (childrenX.length === 1) {
    const cx = childrenX[0];
    if (Math.abs(cx - parentX) < 1) {
      // 同列直连
      paths.push(`M ${parentX} ${parentBottomY} L ${cx} ${childrenTopY}`);
    } else {
      // 单子不同列：父→下→横→下→子
      paths.push(`M ${parentX} ${parentBottomY} L ${parentX} ${midY} L ${cx} ${midY} L ${cx} ${childrenTopY}`);
    }
    return paths;
  }

  // 多子节点：T 形连线
  // 1. 父节点中心垂直下到 midY
  paths.push(`M ${parentX} ${parentBottomY} L ${parentX} ${midY}`);

  // 2. midY 处水平横线（从最左到最右子节点）
  const minX = Math.min(...childrenX);
  const maxX = Math.max(...childrenX);
  paths.push(`M ${minX} ${midY} L ${maxX} ${midY}`);

  // 3. 每个子节点从 midY 垂直下到子顶
  for (const cx of childrenX) {
    paths.push(`M ${cx} ${midY} L ${cx} ${childrenTopY}`);
  }

  return paths;
}

export const ConnectionLines = memo(function ConnectionLines({
  connectionGroups,
  spouseLinks,
  visibleIds,
  bloodlinePath,
  hoveredId,
}: ConnectionLinesProps) {
  // 是否处于高亮模式
  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;

  // 过滤：至少有一个可见子节点
  const filtered = useMemo(
    () => connectionGroups.filter(g =>
      visibleIds.has(g.parentId) && g.childIds.some(cid => visibleIds.has(cid))
    ),
    [connectionGroups, visibleIds]
  );

  return (
    <svg className="connection-svg" aria-hidden="true">
      <defs>
        <marker id="arrowHL" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
          <path d="M 0 0 L 6 3 L 0 6 Z" fill="#b8963a" opacity={0.8} />
        </marker>
      </defs>

      {filtered.map((group) => {
        // 判断高亮状态
        const parentInPath = bloodlinePath.has(group.parentId);
        const anyChildInPath = group.childIds.some(cid => bloodlinePath.has(cid));
        const isGroupHighlighted = isHighlightMode && parentInPath && anyChildInPath;
        const isGroupFaded = isHighlightMode && !isGroupHighlighted;

        // 检查过继关系
        const parent = genealogyData.persons[group.parentId];
        const hasAdopted = parent?.childIds?.some(c => c.isAdopted) || false;

        const paths = buildGroupPaths(group);

        const stroke = isGroupHighlighted ? '#b8963a' : '#888';
        const strokeWidth = isGroupHighlighted ? 2 : 1;
        const opacity = isGroupFaded ? 0.1 : 1;

        return (
          <g
            key={group.parentId}
            className={`conn-group${isGroupHighlighted ? ' conn-hl' : ''}${isGroupFaded ? ' conn-faded' : ''}`}
            style={{ opacity, transition: 'opacity 0.25s ease' }}
          >
            {paths.map((d, i) => (
              <path
                key={i}
                d={d}
                stroke={stroke}
                strokeWidth={strokeWidth}
                fill="none"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            ))}
          </g>
        );
      })}

      {/* 配偶连接横线（赘婿） */}
      {spouseLinks.map((link, i) => (
        <line
          key={`spouse-${i}`}
          x1={link.personX}
          y1={link.y}
          x2={link.spouseX}
          y2={link.y}
          stroke="#b8963a"
          strokeWidth={1}
          strokeDasharray="4 3"
          opacity={0.6}
        />
      ))}
    </svg>
  );
});
