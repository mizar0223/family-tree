// ============================================================
// 望月李氏家谱 · SVG 连接线层（v5 — T形连线 + 过继/跨代视觉区分）
// ============================================================

import { memo, useMemo, useCallback } from 'react';
import type { ConnectionLine, ConnectionGroup, SpouseLink } from '../utils/layoutEngine';
import type { NodeOffset } from '../hooks/useHoverOffsets';
import type { Person } from '../data/types';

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
  /** 全人物表（用于血脉路径追踪） */
  allPersons?: Record<string, Person>;
  /** 节点坐标映射（用于血脉路径圆点动画） */
  nodePositions?: Map<string, { x: number; y: number; generation: number }>;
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
  allPersons,
  nodePositions,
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
          <path d="M 0 0 L 6 3 L 0 6 Z" fill="#cc6b62" opacity={0.8} />
        </marker>
        {/* 朱红色发光滤镜 */}
        <filter id="bloodlineGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* 月光光晕滤镜 — 银白色柔光 */}
        <filter id="moonGlow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur1" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur2" />
          <feMerge>
            <feMergeNode in="blur2" />
            <feMergeNode in="blur1" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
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
          stroke = '#cc6b62';
          strokeWidth = 2.5;
        }

        if (isAdopted || isCrossGen) {
          stroke = isGroupHighlighted ? '#cc6b62' : '#9a6fbf'; // 紫色表示过继
          dashArray = isCrossGen ? '8 4 2 4' : '6 4'; // 跨代用长短交替虚线
          strokeWidth = isGroupHighlighted ? 2.5 : 1.2;
        }

        const opacity = isGroupFaded ? 0.1 : 1;

        return (
          <g
            key={group.groupKey}
            className={`conn-group${isGroupHighlighted ? ' conn-hl' : ''}${isGroupFaded ? ' conn-faded' : ''}`}
            style={{ opacity, transition: 'opacity 0.25s ease' }}
          >
            {/* 高亮时底层发光层 */}
            {isGroupHighlighted && paths.map((d, i) => (
              <path
                key={`glow-${i}`}
                d={d}
                stroke="#cc6b62"
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.15}
                filter="url(#bloodlineGlow)"
              />
            ))}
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
            {/* 高亮时流光层 */}
            {isGroupHighlighted && paths.map((d, i) => (
              <path
                key={`flow-${i}`}
                d={d}
                stroke="#ed7b6f"
                strokeWidth={2}
                fill="none"
                strokeLinecap="round"
                strokeDasharray="6 20"
                className="bloodline-flow"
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

        const stroke = isHighlighted ? '#cc6b62' : '#9a6fbf';
        const strokeWidth = isHighlighted ? 2.5 : 1.2;
        const opacity = isFaded ? 0.1 : 0.85;

        // 跨代过继连线：midY 与父节点 T 形连线组的横线齐平
        // 从横线水平延伸到最右再垂直下连，和兄弟节点共享同一横线高度
        const GAP_Y = 56;
        const midY = conn.y1 + GAP_Y / 2;

        return (
          <g
            key={conn.id}
            className="conn-group"
            style={{ opacity, transition: 'opacity 0.25s ease' }}
          >
            {isHighlighted && (
              <path
                d={`M ${conn.x1} ${conn.y1} L ${conn.x1} ${midY} L ${conn.x2} ${midY} L ${conn.x2} ${conn.y2}`}
                stroke="#cc6b62"
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                opacity={0.15}
                filter="url(#bloodlineGlow)"
              />
            )}
            <path
              d={`M ${conn.x1} ${conn.y1} L ${conn.x1} ${midY} L ${conn.x2} ${midY} L ${conn.x2} ${conn.y2}`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray="8 4 2 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {isHighlighted && (
              <path
                d={`M ${conn.x1} ${conn.y1} L ${conn.x1} ${midY} L ${conn.x2} ${midY} L ${conn.x2} ${conn.y2}`}
                stroke="#ed7b6f"
                strokeWidth={2}
                fill="none"
                strokeLinecap="round"
                strokeDasharray="6 20"
                className="bloodline-flow"
              />
            )}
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

      {/* 血脉路径圆点动画 */}
      {isHighlightMode && allPersons && nodePositions && (() => {
        // 构建血脉路径的树结构：从 hoveredId 向上到根 + 向下到叶
        // 找出所有"分支路径"（根→叶），每条路径一个圆点
        const offsetX = (id: string): number => nodeOffsets.get(id)?.dx ?? 0;
        const getNodeFinalX = (id: string): number => {
          const pos = nodePositions.get(id);
          if (!pos) return 0;
          const cx = compactNodeXMap?.has(id) ? compactNodeXMap.get(id)! : pos.x;
          return cx + offsetX(id);
        };
        const getNodeY = (id: string): number => nodePositions.get(id)?.y ?? 0;
        const CARD_H = 36;

        // 从 bloodlinePath 中找到根节点（没有父亲在路径中的）
        const pathIds = Array.from(bloodlinePath);
        const roots: string[] = [];
        const leaves: string[] = [];

        for (const id of pathIds) {
          const p = allPersons[id];
          if (!p) continue;
          const parentInPath = (p.fatherId && bloodlinePath.has(p.fatherId)) ||
                              (p.adoptedFatherId && bloodlinePath.has(p.adoptedFatherId));
          if (!parentInPath) roots.push(id);

          // 叶子：没有子节点在路径中
          const hasChildInPath = p.childIds?.some(c => bloodlinePath.has(c.id)) ?? false;
          if (!hasChildInPath) leaves.push(id);
        }

        // 从根到每个叶子构建路径
        const buildPathToLeaf = (leafId: string): string[] => {
          // 从叶子向上追溯到根
          const chain: string[] = [];
          let cur: string | undefined = leafId;
          while (cur && bloodlinePath.has(cur)) {
            chain.unshift(cur);
            const p = allPersons[cur];
            if (!p) break;
            // 优先走嗣父（adoptedFatherId），如果在路径中
            if (p.adoptedFatherId && bloodlinePath.has(p.adoptedFatherId)) {
              cur = p.adoptedFatherId;
            } else if (p.fatherId && bloodlinePath.has(p.fatherId)) {
              cur = p.fatherId;
            } else {
              break;
            }
          }
          return chain;
        };

        // 把节点链转换为 SVG path（沿 T 形连线走，父底→midY→子顶）
        const chainToSvgPath = (chain: string[]): string => {
          if (chain.length < 2) return '';
          const segments: string[] = [];
          for (let i = 0; i < chain.length - 1; i++) {
            const parentId = chain[i];
            const childId = chain[i + 1];
            const px = getNodeFinalX(parentId);
            const py = getNodeY(parentId) + CARD_H / 2; // 父底
            const cx = getNodeFinalX(childId);
            const cy = getNodeY(childId) - CARD_H / 2; // 子顶
            const midY = py + (cy - py) * 0.4; // 中间横线 Y

            if (i === 0) {
              segments.push(`M ${px} ${py}`);
            }
            // 父底 → 下到 midY → 横移到子 X → 下到子顶
            segments.push(`L ${px} ${midY}`);
            segments.push(`L ${cx} ${midY}`);
            segments.push(`L ${cx} ${cy}`);
          }
          return segments.join(' ');
        };

        const animPaths = leaves.map(leafId => ({
          leafId,
          d: chainToSvgPath(buildPathToLeaf(leafId)),
        })).filter(p => p.d.length > 0);

        // 根据路径长度计算动画时长（每代约0.8秒）
        return animPaths.map(({ leafId, d }) => {
          const chain = buildPathToLeaf(leafId);
          const dur = Math.max(3, chain.length * 2.5);
          return (
            <g key={`dot-${leafId}`}>
              <path id={`bp-${leafId}`} d={d} fill="none" stroke="none" />
              {/* 月光光晕（最外层，大而柔） */}
              <circle className="moon-outer" r="10" fill="#d4e5f7" opacity="0.15" filter="url(#moonGlow)">
                <animateMotion
                  dur={`${dur}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#bp-${leafId}`} xlinkHref={`#bp-${leafId}`} />
                </animateMotion>
              </circle>
              {/* 内层光晕 */}
              <circle className="moon-inner" r="6" fill="#e8f0fa" opacity="0.35" filter="url(#moonGlow)">
                <animateMotion
                  dur={`${dur}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#bp-${leafId}`} xlinkHref={`#bp-${leafId}`} />
                </animateMotion>
              </circle>
              {/* 银白色实心圆点 */}
              <circle className="moon-core" r="3" fill="#f5f9ff" opacity="0.95" filter="url(#bloodlineGlow)">
                <animateMotion
                  dur={`${dur}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#bp-${leafId}`} xlinkHref={`#bp-${leafId}`} />
                </animateMotion>
              </circle>
            </g>
          );
        });
      })()}

      {/* 配偶连接横线（婚姻线） */}
      {spouseLinks.map((link, i) => {
        // 通过 spouseId 查配偶节点偏移，通过 spouseOfId 查李氏成员偏移
        const spouseDx = link.spouseId ? (nodeOffsets.get(link.spouseId)?.dx ?? 0) : 0;
        const partnerId = link.spouseId && allPersons ? allPersons[link.spouseId]?.spouseOfId : undefined;
        const partnerDx = partnerId ? (nodeOffsets.get(partnerId)?.dx ?? 0) : 0;
        return (
          <line
            key={`spouse-${i}`}
            x1={link.personX + partnerDx}
            y1={link.y}
            x2={link.spouseX + spouseDx}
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
