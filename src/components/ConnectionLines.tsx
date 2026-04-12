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

/** 血脉圆球动画路径数据 */
export interface BloodlineBallPath {
  /** 路径唯一标识（用于 React key） */
  id: string;
  /** SVG path d 字符串，供 CSS offset-path 使用 */
  d: string;
  /** 动画时长（秒） */
  dur: number;
  /** 方向：'upward' 从悬停节点→始祖，'downward' 从父→子 */
  type: 'upward' | 'downward';
  /** 向下扩散层级（0=悬停节点的子女，1=孙辈…），仅 downward 有效 */
  level: number;
  /** 是否为叶节点球（到达后持续脉冲），仅 downward 有效 */
  isLeaf: boolean;
}

/**
 * 计算血脉圆球动画路径列表（向上追溯 + 向下扩散）。
 * 提取为独立函数，供 App.tsx 渲染 HTML 圆球层使用。
 *
 * 向上追溯：从悬停节点出发，沿血脉路径回溯到七世始祖（gen07_ligenshui），
 *          发射一个月白色圆球，方向为 悬停节点→始祖（从下往上）。
 *          8b双重源流：若某人同时有 fatherId 和 adoptedFatherId 且两者都在
 *          bloodlinePath 中，则同时生成两条向上路径。
 *
 * 向下扩散：从悬停节点出发，逐级分裂圆球飞向每个直系后代，
 *          每级延迟 0.3s，叶节点处持续脉冲。
 *
 * @param connections 连线数据，用于判断某段父子关系是否为跨代过继（isCrossGen），
 *                    以便圆球路径与实际绘制的连线完全吻合。
 */
export function computeBloodlineBallPaths(
  bloodlinePath: Set<string>,
  allPersons: Record<string, Person>,
  nodePositions: Map<string, { x: number; y: number; generation: number }>,
  nodeOffsets: Map<string, NodeOffset>,
  connections: ConnectionLine[],
  hoveredId: string,
  compactNodeXMap?: Map<string, number>,
): BloodlineBallPath[] {
  if (bloodlinePath.size === 0 || !hoveredId) return [];

  const CARD_H = 36;
  const CROSS_GEN_GAP_Y = 56;
  const ANCESTOR_ID = 'gen07_ligenshui'; // 七世始祖李根水

  // 跨代过继连线集合
  const crossGenSet = new Set<string>(
    connections
      .filter(c => c.isCrossGen && !c.isBirthParent)
      .map(c => `${c.parentId}|${c.childId}`)
  );

  const offsetX = (id: string): number => nodeOffsets.get(id)?.dx ?? 0;
  const getNodeFinalX = (id: string): number => {
    const pos = nodePositions.get(id);
    if (!pos) return 0;
    const cx = compactNodeXMap?.has(id) ? compactNodeXMap.get(id)! : pos.x;
    return cx + offsetX(id);
  };
  const getNodeY = (id: string): number => nodePositions.get(id)?.y ?? 0;

  // 构建单段父子→SVG折线（父底→midY→子顶）
  const buildSegmentD = (parentId: string, childId: string, needMoveTo: boolean): string => {
    const px = getNodeFinalX(parentId);
    const py = getNodeY(parentId) + CARD_H / 2;
    const cx = getNodeFinalX(childId);
    const cy = getNodeY(childId) - CARD_H / 2;
    const isCrossGenSeg = crossGenSet.has(`${parentId}|${childId}`);
    const midY = isCrossGenSeg
      ? py + CROSS_GEN_GAP_Y / 2
      : py + (cy - py) * 0.4;

    const segs: string[] = [];
    if (needMoveTo) segs.push(`M ${px} ${py}`);
    segs.push(`L ${px} ${midY}`);
    segs.push(`L ${cx} ${midY}`);
    segs.push(`L ${cx} ${cy}`);
    return segs.join(' ');
  };

  // 判断节点是否有后代在血脉路径中
  const hasChildInPath = (id: string): boolean => {
    const p = allPersons[id];
    return p?.childIds?.some(c => bloodlinePath.has(c.id)) ?? false;
  };

  const results: BloodlineBallPath[] = [];

  // ======================== 向上追溯路径 ========================
  // 从悬停节点 H 沿血脉路径回溯到始祖，构建 H→始祖 的完整路径
  // 8b双重源流：同时走生父线和嗣父线
  const buildUpwardPath = (startId: string, traceKey: 'fatherId' | 'adoptedFatherId'): string[] => {
    const chain: string[] = [];
    let cur: string | undefined = startId;
    const visited = new Set<string>();
    while (cur && bloodlinePath.has(cur) && !visited.has(cur)) {
      visited.add(cur);
      chain.unshift(cur); // 始祖在前，悬停节点在后
      const p = allPersons[cur];
      if (!p) break;
      // 优先走指定类型的父节点
      const nextId = traceKey === 'adoptedFatherId' ? p.adoptedFatherId : p.fatherId;
      if (nextId && bloodlinePath.has(nextId)) {
        cur = nextId;
      } else if (traceKey === 'adoptedFatherId' && p.fatherId && bloodlinePath.has(p.fatherId)) {
        // 嗣父线不通时尝试生父线
        cur = p.fatherId;
      } else if (traceKey === 'fatherId' && p.adoptedFatherId && bloodlinePath.has(p.adoptedFatherId)) {
        // 生父线不通时尝试嗣父线
        cur = p.adoptedFatherId;
      } else {
        break;
      }
    }
    return chain;
  };

  const hoveredPerson = allPersons[hoveredId];
  const hasBothParents = hoveredPerson?.fatherId
    && hoveredPerson.adoptedFatherId
    && bloodlinePath.has(hoveredPerson.fatherId)
    && bloodlinePath.has(hoveredPerson.adoptedFatherId);

  const upwardChains: Array<{ chain: string[]; label: string }> = [];

  if (hasBothParents) {
    // 8b双重源流：同时走生父线和嗣父线
    upwardChains.push({ chain: buildUpwardPath(hoveredId, 'fatherId'), label: 'bio' });
    upwardChains.push({ chain: buildUpwardPath(hoveredId, 'adoptedFatherId'), label: 'adopt' });
  } else {
    // 单一源流：优先嗣父线（过继关系优先），其次生父线
    const chain = buildUpwardPath(hoveredId, hoveredPerson?.adoptedFatherId ? 'adoptedFatherId' : 'fatherId');
    upwardChains.push({ chain, label: 'main' });
  }

  for (const { chain, label } of upwardChains) {
    if (chain.length < 2) continue;
    // 路径方向：chain[0]=始祖 ... chain[last]=悬停节点
    // 动画方向：悬停→始祖（从下往上），所以从 chain 末尾向开头遍历
    // 每段：当前节点(childId,靠下) 顶部 → 父节点(parentId,靠上) 底部
    const segments: string[] = [];
    for (let i = chain.length - 1; i >= 1; i--) {
      const childId = chain[i];     // 靠下的节点
      const parentId = chain[i - 1]; // 靠上的节点

      // 当前节点的中心x和顶部y（起点）
      const cx = getNodeFinalX(childId);
      const cy = getNodeY(childId) - CARD_H / 2;
      // 父节点的中心x和底部y（终点）
      const px = getNodeFinalX(parentId);
      const py = getNodeY(parentId) + CARD_H / 2;

      const isCrossGenSeg = crossGenSet.has(`${parentId}|${childId}`);
      // 向上方向的 midY：与实际连线拐弯点一致
      const midY = isCrossGenSeg
        ? py + CROSS_GEN_GAP_Y / 2
        : py + (cy - py) * 0.4;

      if (i === chain.length - 1) {
        // 首段：从悬停节点顶部出发
        segments.push(`M ${cx} ${cy}`);
      } else {
        // 非首段：上段终点在 parentId 底部 (px_prev, py_prev)
        // 本段起点应该是同一节点(childId)的顶部
        // childId === 上段的 parentId，所以需要从上段终点(底部)连到本段起点(顶部)
        // 即从节点底部垂直到节点顶部
        const prevPx = getNodeFinalX(childId);
        const prevPy = getNodeY(childId) + CARD_H / 2; // 节点底部（上段终点）
        // 如果 x 坐标一致，直接从底部垂直上移到顶部
        if (Math.abs(prevPx - cx) < 1 && Math.abs(prevPy - cy) < CARD_H + 1) {
          segments.push(`L ${cx} ${cy}`);
        } else {
          segments.push(`M ${cx} ${cy}`);
        }
      }
      segments.push(`L ${cx} ${midY}`);
      segments.push(`L ${px} ${midY}`);
      segments.push(`L ${px} ${py}`);
    }
    const d = segments.join(' ');
    if (!d) continue;
    const dur = Math.max(3, chain.length * 2.0);
    results.push({
      id: `up-${hoveredId}-${label}`,
      d,
      dur,
      type: 'upward',
      level: 0,
      isLeaf: false,
    });
  }

  // ======================== 向下扩散路径 ========================
  // 从悬停节点出发，每个子节点一段路径，逐级分裂
  const LEVEL_DELAY = 0.3; // 每级延迟0.3s

  const buildDownwardPaths = (parentId: string, level: number) => {
    const p = allPersons[parentId];
    if (!p?.childIds) return;

    const childrenInPath = p.childIds.filter(c => bloodlinePath.has(c.id));
    for (const childRef of childrenInPath) {
      const childId = childRef.id;
      // 构建从 parent 底部 → child 顶部 的单段路径
      const d = buildSegmentD(parentId, childId, true);
      if (!d) continue;

      const childIsLeaf = !hasChildInPath(childId);
      const dur = 1.8; // 4a: 各级相同速度

      results.push({
        id: `down-${childId}-L${level}`,
        d,
        dur,
        type: 'downward',
        level,
        isLeaf: childIsLeaf,
      });

      // 如果子节点不是叶节点，继续递归
      if (!childIsLeaf) {
        buildDownwardPaths(childId, level + 1);
      }
    }
  };

  buildDownwardPaths(hoveredId, 0);

  return results;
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

      {/* 配偶连接横线（婚姻线） */}
      {spouseLinks.map((link, i) => {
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
