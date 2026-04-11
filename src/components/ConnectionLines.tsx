// ============================================================
// 望月李氏家谱 · SVG 连接线层（v5 — T形连线 + 过继/跨代视觉区分）
// ============================================================

import { memo, useMemo, useCallback } from 'react';
import type { ConnectionLine, ConnectionGroup, SpouseLink } from '../utils/layoutEngine';
import type { NodeOffset } from '../App';

interface ConnectionLinesProps {
  connections: ConnectionLine[];
  connectionGroups: ConnectionGroup[];
  spouseLinks: SpouseLink[];
  visibleIds: Set<string>;
  bloodlinePath: Set<string>;
  hoveredId: string | null;
  nodeOffsets: Map<string, NodeOffset>;
  /** 折叠模式下节点的紧凑 x 坐标映射（id → newX），用于覆盖原始布局坐标 */
  compactNodeXMap?: Map<string, number>;
}

/**
 * 为一个父→多子连接组生成 T 形折线路径
 */
function buildGroupPaths(group: ConnectionGroup): string[] {
  const { parentX, parentBottomY, childrenX, childrenTopY, midY } = group;
  const paths: string[] = [];

  if (childrenX.length === 1) {
    const cx = childrenX[0];
    if (Math.abs(cx - parentX) < 1) {
      paths.push(`M ${parentX} ${parentBottomY} L ${cx} ${childrenTopY}`);
    } else {
      paths.push(`M ${parentX} ${parentBottomY} L ${parentX} ${midY} L ${cx} ${midY} L ${cx} ${childrenTopY}`);
    }
    return paths;
  }

  // 多子节点 T 形
  paths.push(`M ${parentX} ${parentBottomY} L ${parentX} ${midY}`);
  const minX = Math.min(...childrenX);
  const maxX = Math.max(...childrenX);
  paths.push(`M ${minX} ${midY} L ${maxX} ${midY}`);
  for (const cx of childrenX) {
    paths.push(`M ${cx} ${midY} L ${cx} ${childrenTopY}`);
  }

  return paths;
}

export const ConnectionLines = memo(function ConnectionLines({
  connections,
  connectionGroups,
  spouseLinks,
  visibleIds,
  bloodlinePath,
  hoveredId,
  nodeOffsets,
  compactNodeXMap,
}: ConnectionLinesProps) {
  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;

  // 获取节点的最终 x 坐标（紧凑模式优先）
  const getX = useCallback((id: string, originalX: number): number => {
    if (compactNodeXMap?.has(id)) return compactNodeXMap.get(id)!;
    return originalX;
  }, [compactNodeXMap]);

  // 过滤正常连线组（非生父关系的），同时应用偏移和紧凑坐标
  const filtered = useMemo(() => {
    const offsetX = (id: string): number => nodeOffsets.get(id)?.dx ?? 0;
    return connectionGroups.filter(g =>
      visibleIds.has(g.parentId) && g.childIds.some(cid => visibleIds.has(cid))
    ).map(g => ({
      ...g,
      parentX: getX(g.parentId, g.parentX) + offsetX(g.parentId),
      parentBottomY: g.parentBottomY,
      childrenX: g.childrenX.map((cx, i) => getX(g.childIds[i], cx) + offsetX(g.childIds[i])),
      childrenTopY: g.childrenTopY,
    }));
  }, [connectionGroups, visibleIds, nodeOffsets, getX]);

  // 生父→过继子的灰色虚线（单独渲染），同时应用偏移和紧凑坐标
  const birthParentLines = useMemo(() => {
    const offsetX = (id: string): number => nodeOffsets.get(id)?.dx ?? 0;
    return connections.filter(c => c.isBirthParent && visibleIds.has(c.parentId) && visibleIds.has(c.childId))
    .map(c => ({
      ...c,
      x1: getX(c.parentId, c.x1) + offsetX(c.parentId),
      y1: c.y1,
      x2: getX(c.childId, c.x2) + offsetX(c.childId),
      y2: c.y2,
    }));
  }, [connections, visibleIds, nodeOffsets, getX]);

  // 跨代过继独立虚线（不参与 T 形组，直连），同时应用偏移和紧凑坐标
  const crossGenLines = useMemo(() => {
    const offsetX = (id: string): number => nodeOffsets.get(id)?.dx ?? 0;
    return connections.filter(c => c.isCrossGen && !c.isBirthParent && visibleIds.has(c.parentId) && visibleIds.has(c.childId))
    .map(c => ({
      ...c,
      x1: getX(c.parentId, c.x1) + offsetX(c.parentId),
      y1: c.y1,
      x2: getX(c.childId, c.x2) + offsetX(c.childId),
      y2: c.y2,
    }));
  }, [connections, visibleIds, nodeOffsets, getX]);

  return (
    <svg className="connection-svg" aria-hidden="true">
      <defs>
        <marker id="arrowHL" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
          <path d="M 0 0 L 6 3 L 0 6 Z" fill="#b8963a" opacity={0.8} />
        </marker>
      </defs>

      {/* 正常连线组（T形） */}
      {filtered.map((group) => {
        const parentInPath = bloodlinePath.has(group.parentId);
        const anyChildInPath = group.childIds.some(cid => bloodlinePath.has(cid));
        const isGroupHighlighted = isHighlightMode && parentInPath && anyChildInPath;
        const isGroupFaded = isHighlightMode && !isGroupHighlighted;

        const isAdopted = group.isAdopted || false;
        const isCrossGen = group.isCrossGen || false;
        const paths = buildGroupPaths(group);

        // 颜色和样式
        let stroke = '#888';
        let strokeWidth = 1;
        let dashArray = 'none';

        if (isGroupHighlighted) {
          stroke = '#b8963a';
          strokeWidth = 2;
        }

        if (isAdopted || isCrossGen) {
          stroke = isGroupHighlighted ? '#b8963a' : '#9a6fbf'; // 紫色表示过继
          dashArray = isCrossGen ? '8 4 2 4' : '6 4'; // 跨代用长短交替虚线
          strokeWidth = isGroupHighlighted ? 2 : 1.2;
        }

        const opacity = isGroupFaded ? 0.1 : 1;

        return (
          <g
            key={group.groupKey}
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
                strokeDasharray={dashArray}
              />
            ))}
            {/* 跨代过继标注文字 */}
            {isCrossGen && (
              <text
                x={group.parentX + 8}
                y={(group.parentBottomY + group.childrenTopY) / 2}
                fill="#9a6fbf"
                fontSize={10}
                opacity={0.8}
              >
                跨代过继
              </text>
            )}
          </g>
        );
      })}

      {/* 跨代过继独立虚线（紫色长短交替虚线直连，不参与 T 形横线） */}
      {crossGenLines.map((conn) => {
        const parentInPath = bloodlinePath.has(conn.parentId);
        const childInPath = bloodlinePath.has(conn.childId);
        const isHighlighted = isHighlightMode && parentInPath && childInPath;
        const isFaded = isHighlightMode && !isHighlighted;

        const stroke = isHighlighted ? '#b8963a' : '#9a6fbf';
        const strokeWidth = isHighlighted ? 2 : 1.2;
        const opacity = isFaded ? 0.1 : 0.85;

        // 直连虚线：从父底部到子顶部
        const midY = (conn.y1 + conn.y2) / 2;

        return (
          <g
            key={conn.id}
            className="conn-group"
            style={{ opacity, transition: 'opacity 0.25s ease' }}
          >
            <path
              d={`M ${conn.x1} ${conn.y1} L ${conn.x1} ${midY} L ${conn.x2} ${midY} L ${conn.x2} ${conn.y2}`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray="8 4 2 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x={Math.min(conn.x1, conn.x2) + 8}
              y={midY - 4}
              fill={stroke}
              fontSize={10}
              opacity={0.8}
            >
              过继
            </text>
          </g>
        );
      })}

      {/* 生父→过继子 灰色虚线（默认隐藏，hover 时显示） */}
      {birthParentLines.map((conn) => {
        const isHoveredParent = hoveredId === conn.parentId;
        const isHoveredChild = hoveredId === conn.childId;
        const isHovered = isHoveredParent || isHoveredChild;

        const isInBloodline = isHighlightMode &&
          bloodlinePath.has(conn.parentId) && bloodlinePath.has(conn.childId);

        // 默认隐藏，hover 到父或子时显示，血脉高亮且在路径中也显示
        const show = isHovered || isInBloodline;
        const opacity = show ? 0.6 : 0;

        return (
          <g
            key={conn.id}
            className="conn-group"
            style={{ opacity, transition: 'opacity 0.3s ease' }}
          >
            <path
              d={`M ${conn.x1} ${conn.y1} L ${conn.x1} ${(conn.y1 + conn.y2) / 2} L ${conn.x2} ${(conn.y1 + conn.y2) / 2} L ${conn.x2} ${conn.y2}`}
              stroke="#aaa"
              strokeWidth={0.8}
              fill="none"
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
            <text
              x={(conn.x1 + conn.x2) / 2}
              y={(conn.y1 + conn.y2) / 2 - 4}
              fill="#aaa"
              fontSize={9}
              textAnchor="middle"
              opacity={0.7}
            >
              生父
            </text>
          </g>
        );
      })}

      {/* 配偶连接横线（赘婿） */}
      {spouseLinks.map((link, i) => {
        // 配偶连线也应用偏移（需要找到对应的节点 ID）
        // spouseLinks 没有携带 ID，暂时不做偏移（赘婿节点一般不在子树内）
        return (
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
        );
      })}
    </svg>
  );
});
