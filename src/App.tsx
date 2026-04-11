// ============================================================
// 望月李氏家谱 · 主应用（v5 — 虚拟节点 + 配偶并排）
// ============================================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import type { FilterState, Person } from './data/types';
import { DEFAULT_FILTERS, BRANCH_LABELS, REALM_ORDER } from './data/types';
import genealogyData from './data/genealogy.json';

import { computeLayout } from './utils/layoutEngine';
import type { NodePosition } from './utils/layoutEngine';
import { PersonCard } from './components/PersonCard';
import { ConnectionLines } from './components/ConnectionLines';
import { DetailPanel } from './components/DetailPanel';
import { Toolbar } from './components/Toolbar';
import { PoemBanner } from './components/PoemBanner';

import './styles/theme.css';
import './styles/tree.css';
import './styles/card.css';
import './styles/panel.css';
import './styles/toolbar.css';
import './styles/poem.css';

const CARD_W = 120;  // 必须与 theme.css --card-width 一致
const CARD_H = 36;
const SLOT_W = CARD_W + 28; // 与 layoutEngine 保持一致
const SIBLING_GAP = 16;
const PADDING_X = 30;
const GEN_LABEL_W = 72;

/** hover 时节点的偏移量（像素） */
export interface NodeOffset {
  dx: number;
  dy: number;
}

/** 缩起模式：默认展开到的最大世代（十世） */
const COMPACT_MAX_GEN = 10;

export default function App() {
  // ---------- 状态 ----------
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  // 折叠模式
  const [viewMode, setViewMode] = useState<'full' | 'compact'>('compact');
  const [expandedBranches, setExpandedBranches] = useState<Set<string>>(new Set());

  // ---------- 布局计算（含虚拟节点注入） ----------
  const layout = useMemo(() => computeLayout(genealogyData), []);

  // 布局引擎已注入虚拟父节点和赘婿处理，直接使用完整人物表
  const allPersons = layout.allPersons;

  // ---------- 折叠模式：后代计数 ----------
  const descendantCountMap = useMemo(() => {
    const map = new Map<string, number>();
    const count = (id: string): number => {
      if (map.has(id)) return map.get(id)!;
      const p = allPersons[id];
      if (!p?.childIds || p.childIds.length === 0) { map.set(id, 0); return 0; }
      let total = 0;
      for (const child of p.childIds) {
        total += 1 + count(child.id);
      }
      map.set(id, total);
      return total;
    };
    for (const id of Object.keys(allPersons)) count(id);
    return map;
  }, [allPersons]);

  // ---------- 折叠模式：判定哪些节点应被隐藏（compact 模式） ----------
  // 注意：必须定义在 getHiddenDescendantCount 之前，后者依赖此变量
  const hiddenInCompactMode = useMemo(() => {
    if (viewMode === 'full') return new Set<string>();
    const hidden = new Set<string>();

    // isExpanded 只检查显式展开的分支（expandedBranches），
    // 不再把 gen <= COMPACT_MAX_GEN 视为"展开"——gen<=10 只是基准可见层，
    // 它们的后代仍需默认折叠。
    const isExplicitlyExpanded = (id: string): boolean => {
      return expandedBranches.has(id);
    };

    const shouldHide = (id: string): boolean => {
      if (hidden.has(id)) return true;
      const person = allPersons[id];
      if (!person) return false;
      // gen <= COMPACT_MAX_GEN 始终可见（基准层）
      if (person.generation <= COMPACT_MAX_GEN) return false;
      // gen > COMPACT_MAX_GEN：检查是否有显式展开的祖先
      let current = person.fatherId || person.adoptedFatherId;
      while (current) {
        if (isExplicitlyExpanded(current)) return false;
        current = allPersons[current]?.fatherId || allPersons[current]?.adoptedFatherId;
      }
      return true;
    };
    for (const id of Object.keys(allPersons)) {
      if (shouldHide(id)) hidden.add(id);
    }
    return hidden;
  }, [viewMode, expandedBranches, allPersons]);

  /** 某个可见节点有多少个后代被折叠隐藏了 */
  const getHiddenDescendantCount = useCallback((id: string): number => {
    if (viewMode !== 'full' && hiddenInCompactMode.size > 0) {
      let count = 0;
      const collectHidden = (pid: string) => {
        const p = allPersons[pid];
        if (!p?.childIds) return;
        for (const child of p.childIds) {
          if (hiddenInCompactMode.has(child.id)) count++;
          // 即使子节点没被隐藏，它的后代可能也被隐藏
          collectHidden(child.id);
        }
      };
      collectHidden(id);
      return count;
    }
    return 0;
  }, [allPersons, viewMode, hiddenInCompactMode]);

  // ---------- 折叠 toggle 回调 ----------
  const handleToggleCollapse = useCallback((id: string) => {
    setExpandedBranches(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  // ---------- 筛选逻辑（含折叠模式隐藏） ----------
  const visibleIds = useMemo(() => {
    const ids = new Set<string>();

    for (const [id, person] of Object.entries(allPersons)) {
      // 折叠模式下隐藏的节点直接跳过
      if (hiddenInCompactMode.has(id)) continue;
      if (filters.branch !== 'all' && person.branch !== filters.branch) continue;
      if (filters.gender !== 'all' && person.gender !== filters.gender) continue;
      if (filters.realm !== 'all' && (!person.cultivation || person.cultivation.realm !== filters.realm)) continue;
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        const fields = [
          person.name,
          ...(person.title || []),
          person.char || '',
          ...(person.aliases || []),
          person.daoName || '',
          person.specialTag || '',
        ].join(' ').toLowerCase();
        if (!fields.includes(q)) continue;
      }
      ids.add(id);
    }

    // 虚拟节点：如果其任一子节点可见，则虚拟节点也可见
    for (const [id, pos] of layout.nodes.entries()) {
      if (pos.isPhantom && !ids.has(id)) {
        // 检查是否有可见子节点
        const person = allPersons[id];
        if (person?.childIds?.some(c => ids.has(c.id))) {
          ids.add(id);
        }
      }
    }

    return ids;
  }, [filters, allPersons, layout, hiddenInCompactMode]);

  const dimmedIds = useMemo(() => {
    if (filters.searchQuery || filters.branch !== 'all' || filters.gender !== 'all' || filters.realm !== 'all') {
      return new Set(
        Object.keys(allPersons).filter((id) => !visibleIds.has(id))
      );
    }
    return new Set<string>();
  }, [visibleIds, allPersons]);

  const selectedPerson = selectedId ? allPersons[selectedId] ?? null : null;

  // ---------- 血脉路径高亮 ----------
  const bloodlinePath = useMemo(() => {
    const ids = new Set<string>();
    if (!hoveredId) return ids;

    const traceUp = (id: string) => {
      const p = allPersons[id];
      if (!p) return;
      ids.add(id);
      if (p.fatherId && !ids.has(p.fatherId)) traceUp(p.fatherId);
      if (p.adoptedFatherId && !ids.has(p.adoptedFatherId)) traceUp(p.adoptedFatherId);
    };

    const traceDown = (id: string) => {
      const p = allPersons[id];
      if (!p) return;
      ids.add(id);
      if (p.childIds) {
        for (const child of p.childIds) {
          if (!ids.has(child.id)) traceDown(child.id);
        }
      }
    };

    traceUp(hoveredId);
    traceDown(hoveredId);
    return ids;
  }, [hoveredId, allPersons]);

  // ---------- hover 局部树对齐偏移 ----------
  // 核心思路：hover 时，将 hover 节点的所有祖先对齐到其正上方，
  // 同时将 hover 节点的所有子孙以 hover 为中心重新布局，形成完美树状图。
  // 特殊处理：当 hover 节点有过继关系时，生父和嗣父并排排列，
  // hover 节点对齐到两者中线，表达生父和嗣父在礼法上的同等重要性。
  const hoverOffsets = useMemo(() => {
    const offsets = new Map<string, NodeOffset>();
    if (!hoveredId) return offsets;

    const hoveredPos = layout.nodes.get(hoveredId);
    if (!hoveredPos) return offsets;

    const hoveredPerson = allPersons[hoveredId];
    if (!hoveredPerson) return offsets;

    const hoveredX = hoveredPos.x; // hover 节点原 X 作为树中心

    // 收集 hover 节点的所有子孙（递归）
    const descendantIds = new Set<string>();
    const collectDescendants = (id: string) => {
      descendantIds.add(id);
      const p = allPersons[id];
      if (p?.childIds) {
        for (const child of p.childIds) {
          if (!descendantIds.has(child.id)) collectDescendants(child.id);
        }
      }
    };
    collectDescendants(hoveredId);

    const LEFT_BOUND = PADDING_X + GEN_LABEL_W;

    // 递归计算子孙子树宽度
    const subtreeWidth = (id: string): number => {
      const p = allPersons[id];
      if (!p?.childIds || p.childIds.length === 0) return SLOT_W;

      const kids = p.childIds.filter(c => descendantIds.has(c.id));
      if (kids.length === 0) return SLOT_W;

      const kidsWidth = kids.reduce((sum, c) => sum + subtreeWidth(c.id), 0)
        + (kids.length - 1) * SIBLING_GAP;
      return Math.max(SLOT_W, kidsWidth);
    };

    // 递归分配子孙新 X 坐标（以指定中心对称展开）
    // 仅做左边界 clamp，右侧靠碰撞推开解决
    const assignSubtreeX = (id: string, centerX: number) => {
      if (id !== hoveredId) {
        const origPos = layout.nodes.get(id);
        if (origPos && Math.abs(centerX - origPos.x) > 0.5) {
          offsets.set(id, { dx: centerX - origPos.x, dy: 0 });
        }
      }

      const p = allPersons[id];
      if (!p?.childIds) return;

      const kids = p.childIds.filter(c => descendantIds.has(c.id));
      if (kids.length === 0) return;

      const kidsWidths = kids.map(c => subtreeWidth(c.id));
      const totalKidsWidth = kidsWidths.reduce((s, w) => s + w, 0)
        + (kids.length - 1) * SIBLING_GAP;

      let cursor = centerX - totalKidsWidth / 2;
      // 左边界 clamp
      if (cursor < LEFT_BOUND) cursor = LEFT_BOUND;
      for (let i = 0; i < kids.length; i++) {
        const kidCenterX = cursor + kidsWidths[i] / 2;
        assignSubtreeX(kids[i].id, kidCenterX);
        cursor += kidsWidths[i] + SIBLING_GAP;
      }
    };

    // 沿单条祖先链向上追溯，全部对齐到指定 centerX
    // 如果途中有节点有过继关系，在该处分叉为双柱
    const traceAncestorLine = (startId: string, centerX: number) => {
      let currentId: string | undefined = startId;
      const visited = new Set<string>();
      while (currentId && allPersons[currentId] && !visited.has(currentId)) {
        visited.add(currentId);
        const currentPerson = allPersons[currentId];

        // 检查此节点是否有过继关系 → 产生双柱分叉
        const bioDad = currentPerson.fatherId;
        const adoptedDad = currentPerson.adoptedFatherId;
        const hasDual = bioDad && adoptedDad && bioDad !== adoptedDad;

        const origPos = layout.nodes.get(currentId);
        if (origPos && Math.abs(origPos.x - centerX) > 0.5) {
          offsets.set(currentId, { dx: centerX - origPos.x, dy: 0 });
        }

        if (hasDual) {
          // 双父分叉：此节点对齐到 centerX，生父和嗣父各偏移到左右
          const DUAL_FATHER_GAP = SLOT_W;
          const bioFatherX = centerX - DUAL_FATHER_GAP / 2;
          const adoptedFatherX = centerX + DUAL_FATHER_GAP / 2;

          // 生父移到左位
          const bioDadPos = layout.nodes.get(bioDad);
          if (bioDadPos && Math.abs(bioFatherX - bioDadPos.x) > 0.5) {
            offsets.set(bioDad, { dx: bioFatherX - bioDadPos.x, dy: 0 });
          }
          // 嗣父移到右位
          const adoptedDadPos = layout.nodes.get(adoptedDad);
          if (adoptedDadPos && Math.abs(adoptedFatherX - adoptedDadPos.x) > 0.5) {
            offsets.set(adoptedDad, { dx: adoptedFatherX - adoptedDadPos.x, dy: 0 });
          }

          // 生父的祖先链继续向上（对齐到生父 X）
          const bioDadNext = allPersons[bioDad]?.fatherId || allPersons[bioDad]?.adoptedFatherId;
          if (bioDadNext) traceAncestorLine(bioDadNext, bioFatherX);
          // 嗣父的祖先链继续向上（对齐到嗣父 X）
          const adoptedDadNext = allPersons[adoptedDad]?.fatherId || allPersons[adoptedDad]?.adoptedFatherId;
          if (adoptedDadNext) traceAncestorLine(adoptedDadNext, adoptedFatherX);
          // 双父已处理完毕，此分支结束
          return;
        }

        // 无过继关系，继续沿单线上溯
        currentId = currentPerson.fatherId || currentPerson.adoptedFatherId;
      }
    };

    // === 祖先处理 ===
    // 从 hover 节点的父节点开始向上追溯
    // 如果 hover 节点自身有过继关系，直接分叉
    // 否则沿单线向上，遇到任何过继节点时自动分叉
    const bioFatherId = hoveredPerson.fatherId;
    const adoptedFatherId = hoveredPerson.adoptedFatherId;
    const hasDualFathers = bioFatherId && adoptedFatherId && bioFatherId !== adoptedFatherId;

    if (hasDualFathers) {
      // hover 节点自身就是过继人物 → 直接双柱
      const DUAL_FATHER_GAP = SLOT_W;
      const bioFatherX = hoveredX - DUAL_FATHER_GAP / 2;
      const adoptedFatherX = hoveredX + DUAL_FATHER_GAP / 2;

      const bioFatherPos = layout.nodes.get(bioFatherId);
      if (bioFatherPos && Math.abs(bioFatherX - bioFatherPos.x) > 0.5) {
        offsets.set(bioFatherId, { dx: bioFatherX - bioFatherPos.x, dy: 0 });
      }
      const adoptedFatherPos = layout.nodes.get(adoptedFatherId);
      if (adoptedFatherPos && Math.abs(adoptedFatherX - adoptedFatherPos.x) > 0.5) {
        offsets.set(adoptedFatherId, { dx: adoptedFatherX - adoptedFatherPos.x, dy: 0 });
      }

      const bioFatherNext = allPersons[bioFatherId]?.fatherId || allPersons[bioFatherId]?.adoptedFatherId;
      if (bioFatherNext) traceAncestorLine(bioFatherNext, bioFatherX);
      const adoptedFatherNext = allPersons[adoptedFatherId]?.fatherId || allPersons[adoptedFatherId]?.adoptedFatherId;
      if (adoptedFatherNext) traceAncestorLine(adoptedFatherNext, adoptedFatherX);
    } else {
      // 单线向上追溯，遇到过继节点时自动分叉
      const firstFatherId = bioFatherId || adoptedFatherId;
      if (firstFatherId) traceAncestorLine(firstFatherId, hoveredX);
    }

    // 从 hover 节点开始向下递归布局子孙
    assignSubtreeX(hoveredId, hoveredX);

    return offsets;
  }, [hoveredId, layout, allPersons]);

  // ---------- 交互回调 ----------
  const handleSelect = useCallback((id: string) => {
    setSelectedId(prev => prev === id ? null : id);
  }, []);

  const handleClose = useCallback(() => setSelectedId(null), []);

  const handleNavigate = useCallback((id: string) => {
    setSelectedId(id);
    const nodePos = layout.nodes.get(id);
    if (nodePos) {
      const container = document.getElementById('tree-container');
      if (container) {
        container.scrollTo({
          top: nodePos.y - 200,
          left: Math.max(0, nodePos.x - window.innerWidth / 2),
          behavior: 'smooth',
        });
      }
    }
  }, [layout]);

  const handleHover = useCallback((id: string | null) => {
    setHoveredId(id);
  }, []);

  // ---------- 键盘导航 ----------
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // ---------- 高亮模式 ----------
  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;

  // 折叠模式下重新计算紧凑坐标（每代可见节点紧密排列，不留隐藏节点的空位）
  const compactLayout = useMemo(() => {
    if (!layout) return null;
    if (viewMode === 'full') return null; // 全展开模式不需要压缩

    // 使用已有的常量（SLOT_W = CARD_W + 28 已在文件顶部定义）
    const SPOUSE_SLOT = CARD_W + 28; // 配偶占用宽度

    // 按代分组可见节点，保持原始顺序
    type NodeEntry = { id: string; pos: NodePosition };
    const genNodes = new Map<number, NodeEntry[]>();
    for (const [id, pos] of layout.nodes.entries()) {
      if (!visibleIds.has(id)) continue;
      const gen = pos.generation;
      if (!genNodes.has(gen)) genNodes.set(gen, []);
      genNodes.get(gen)!.push({ id, pos });
    }

    // 第一遍：计算每代的紧凑宽度
    const LEFT_MARGIN = PADDING_X + GEN_LABEL_W;
    const genWidths = new Map<number, number>();
    for (const [gen, nodes] of genNodes) {
      let w = 0;
      for (const { id } of nodes) {
        const person = allPersons[id];
        const hasVisibleSpouse = person?.spouses?.some(s => visibleIds.has(s.id)) ?? false;
        w += SLOT_W + (hasVisibleSpouse ? SPOUSE_SLOT : 0);
      }
      genWidths.set(gen, w);
    }

    // 找到最宽一代的宽度
    let maxGenWidth = 0;
    for (const w of genWidths.values()) {
      if (w > maxGenWidth) maxGenWidth = w;
    }

    // 总画布宽度 = 左边距 + 最宽代宽度 + 右边距
    const totalWidth = LEFT_MARGIN + maxGenWidth + PADDING_X;

    // 第二遍：每代居中排列（在 maxGenWidth 范围内居中）
    const newXMap = new Map<string, number>();
    for (const [gen, nodes] of genNodes) {
      const genW = genWidths.get(gen) || 0;
      const offsetX = LEFT_MARGIN + (maxGenWidth - genW) / 2; // 居中偏移
      let x = offsetX;
      for (const { id } of nodes) {
        // newXMap 存的是卡片中心 x（与 getNodeX 用法一致）
        newXMap.set(id, x + CARD_W / 2);
        const person = allPersons[id];
        const hasVisibleSpouse = person?.spouses?.some(s => visibleIds.has(s.id)) ?? false;
        x += SLOT_W + (hasVisibleSpouse ? SPOUSE_SLOT : 0);
      }
    }

    return { newXMap, totalWidth };
  }, [layout, viewMode, visibleIds, allPersons]);

  // 获取节点最终 x 坐标（折叠模式用紧凑坐标，全展开用原始坐标）
  const getNodeX = useCallback((id: string): number => {
    if (compactLayout?.newXMap.has(id)) {
      return compactLayout.newXMap.get(id)!;
    }
    return layout.nodes.get(id)?.x ?? 0;
  }, [compactLayout, layout]);

  // 紧凑模式下的画布宽度
  const effectiveWidth = compactLayout?.totalWidth ?? layout.totalWidth;

  return (
    <div className="app-container">
      {/* 头部区域 */}
      <header className="app-header">
        <h1 className="app-title">
          <span className="title-deco">◆</span>
          望月李氏家谱
        </h1>
        <p className="app-subtitle">《接引法》· 七世至十七世</p>
        <PoemBanner poem={genealogyData.meta.poem} />
        <Toolbar
          filters={filters}
          onFiltersChange={setFilters}
          totalPersons={genealogyData.meta.totalPersons}
          visibleCount={visibleIds.size}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      </header>

      {/* 树形画布 */}
      <main
        id="tree-container"
        className="tree-canvas"
        style={{ width: effectiveWidth, height: layout.totalHeight }}
      >
        {/* SVG 连线层 */}
        <ConnectionLines
          connections={layout.connections}
          connectionGroups={layout.connectionGroups}
          spouseLinks={layout.spouseLinks}
          visibleIds={visibleIds}
          bloodlinePath={bloodlinePath}
          hoveredId={hoveredId}
          nodeOffsets={hoverOffsets}
          compactNodeXMap={compactLayout?.newXMap}
          allPersons={allPersons}
          nodePositions={layout.nodes}
        />

        {/* 世代标签 */}
        {layout.generations.map(gen => (
          <div
            key={`label-${gen.generation}`}
            className="gen-label"
            style={{ top: gen.y - CARD_H / 2 }}
          >
            <span>【{gen.label}】</span>
          </div>
        ))}

        {/* 所有节点（扁平渲染，仅渲染可见节点） */}
        {Array.from(layout.nodes.entries()).map(([id, pos]) => {
          const person = allPersons[id];
          if (!person) return null;
          // 折叠模式：不在 visibleIds 中的节点不渲染
          if (!visibleIds.has(id)) return null;

          const finalX = getNodeX(id);
          const isInBloodline = isHighlightMode && bloodlinePath.has(id);
          const isBloodlineFaded = isHighlightMode && !isInBloodline;
          const offset = hoverOffsets.get(id);

          return (
            <div
              key={id}
              className={`tree-node${offset ? ' tree-node-offset' : ''}`}
              style={{
                left: finalX - CARD_W / 2,
                top: pos.y - CARD_H / 2,
                ...(offset ? { transform: `translateX(${offset.dx}px)` } : {}),
              }}
              onMouseEnter={() => handleHover(id)}
              onMouseLeave={() => handleHover(null)}
            >
              <PersonCard
                person={person}
                isSelected={selectedId === id}
                isDimmed={dimmedIds.has(id)}
                isBloodlineHighlight={isInBloodline}
                isBloodlineFaded={isBloodlineFaded}
                isHovered={hoveredId === id}
                isPhantom={pos.isPhantom || false}
                hasCollapsedChildren={viewMode === 'compact' && !hiddenInCompactMode.has(id) && getHiddenDescendantCount(id) > 0}
                collapsedDescendantCount={getHiddenDescendantCount(id)}
                isCollapsed={viewMode === 'compact' && expandedBranches.has(id)}
                onClick={handleSelect}
                onToggleCollapse={() => handleToggleCollapse(id)}
              />
            </div>
          );
        })}
      </main>

      {/* 详情面板 */}
      <DetailPanel person={selectedPerson} allPersons={allPersons} onClose={handleClose} onNavigate={handleNavigate} />
    </div>
  );
}
