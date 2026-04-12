// ============================================================
// 望月李氏家谱 · 主应用（v5 — 虚拟节点 + 配偶并排）
// ============================================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import type { FilterState, Person } from './data/types';
import { DEFAULT_FILTERS, BRANCH_LABELS, REALM_ORDER } from './data/types';
import genealogyData from './data/genealogy.json';

import { computeLayout } from './utils/layoutEngine';
import { useHoverOffsets } from './hooks/useHoverOffsets';
import type { NodeOffset } from './hooks/useHoverOffsets';
import { computeBloodlineBallPaths } from './components/ConnectionLines';
import type { BloodlineBallPath } from './components/ConnectionLines';
// import { useHiddenInCompactMode, useCompactLayout } from './hooks/useCompactLayout';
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
const PADDING_X = 30;
const GEN_LABEL_W = 72;

// layout 是静态数据的纯函数结果，提升为模块级常量，避免 useMemo([], []) 的误导性写法
const layout = computeLayout(genealogyData as unknown as Parameters<typeof computeLayout>[0]);
export default function App() {
  // ---------- 状态 ----------
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  // 折叠模式（已暂时禁用，保留全展开）
  // const [viewMode, setViewMode] = useState<'full' | 'compact'>('compact');
  // const [expandedBranches, setExpandedBranches] = useState<Set<string>>(new Set());

  // 布局引擎已注入虚拟父节点和赘婿处理，直接使用完整人物表
  const allPersons = layout.allPersons;

  // ---------- 折叠模式：后代计数（已暂时禁用） ----------
  // const descendantCountMap = useMemo(() => { ... }, [allPersons]);

  // ---------- 折叠模式：判定哪些节点应被隐藏（已暂时禁用） ----------
  const hiddenInCompactMode = new Set<string>(); // 全展开：无隐藏节点
  // const hiddenInCompactMode = useHiddenInCompactMode(viewMode, expandedBranches, allPersons);

  // ---------- 折叠 toggle 回调（已暂时禁用） ----------
  // const handleToggleCollapse = useCallback((id: string) => { ... }, []);

  // ---------- 筛选逻辑（含折叠模式隐藏） ----------
  const visibleIds = useMemo(() => {
    const ids = new Set<string>();

    for (const [id, person] of Object.entries(allPersons)) {
      // 折叠模式下隐藏的节点直接跳过（当前全展开，hiddenInCompactMode 为空 Set）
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

    // 配偶节点：如果其关联的李氏成员可见，则配偶节点也可见
    for (const [id, person] of Object.entries(allPersons)) {
      if ((person.isSpouseNode || person.isExternal) && person.spouseOfId) {
        if (ids.has(person.spouseOfId)) {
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
  const hoverOffsets = useHoverOffsets(hoveredId, layout, allPersons);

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

  // ---------- 血脉圆球路径（向上追溯 + 向下扩散） ----------
  const bloodlineBallPaths = useMemo(() => {
    if (!isHighlightMode || !hoveredId) return [];
    return computeBloodlineBallPaths(
      bloodlinePath,
      allPersons,
      layout.nodes,
      hoverOffsets,
      layout.connections,
      hoveredId,
    );
  }, [isHighlightMode, bloodlinePath, allPersons, layout.nodes, hoverOffsets, layout.connections, hoveredId]);

  // ---------- 折叠模式紧凑坐标（已暂时禁用，全展开直接用原始坐标） ----------
  // const compactLayout = useCompactLayout(layout, viewMode, visibleIds, allPersons);

  // 获取节点最终 x 坐标（全展开直接用原始坐标）
  const getNodeX = useCallback((id: string): number => {
    return layout.nodes.get(id)?.x ?? 0;
  }, [layout]);

  // 画布宽度
  const effectiveWidth = layout.totalWidth;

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
          // viewMode={viewMode}          // 折叠模式已暂时禁用
          // onViewModeChange={setViewMode}
        />
      </header>

      {/* 树形画布 */}
      <main
        id="tree-container"
        className="tree-canvas"
        style={{ width: effectiveWidth, height: layout.totalHeight }}
      >
        {/* 血脉圆球层（向上追溯 + 向下扩散） */}
        <div className="moon-ball-layer" aria-hidden="true">
          {bloodlineBallPaths.map((ball) => {
            const isUpward = ball.type === 'upward';
            const isDownwardLeaf = ball.type === 'downward' && ball.isLeaf;
            const delay = ball.type === 'downward' ? ball.level * 0.3 : 0;

            return (
              <div
                key={ball.id}
                className={`moon-ball ${isUpward ? 'moon-ball-upward' : 'moon-ball-downward'}${isDownwardLeaf ? ' moon-ball-leaf' : ''}`}
                style={{
                  offsetPath: `path('${ball.d}')`,
                  ['--moon-dur' as string]: `${ball.dur}s`,
                  ['--moon-delay' as string]: `${delay}s`,
                } as React.CSSProperties}
              >
                <div className="moon-ball-outer" />
                <div className="moon-ball-inner" />
                <div className="moon-ball-core" />
              </div>
            );
          })}

          {/* 始祖节点到达光晕：向上球到达始祖后留下的持续天蓝色光晕 */}
          {isHighlightMode && hoveredId && bloodlineBallPaths.some(b => b.type === 'upward') && (() => {
            const ANCESTOR_ID = 'gen07_ligenshui';
            const ancestorPos = layout.nodes.get(ANCESTOR_ID);
            const ancestorOffset = hoverOffsets.get(ANCESTOR_ID);
            if (!ancestorPos) return null;
            const ax = ancestorPos.x + (ancestorOffset?.dx ?? 0);
            const ay = ancestorPos.y;
            return (
              <div
                className="ancestor-arrival-glow"
                style={{ left: ax, top: ay }}
              >
                <div className="arrival-outer" />
                <div className="arrival-inner" />
                <div className="arrival-core" />
              </div>
            );
          })()}
        </div>

        {/* SVG 连线层 */}
        <ConnectionLines
          connections={layout.connections}
          connectionGroups={layout.connectionGroups}
          spouseLinks={layout.spouseLinks}
          visibleIds={visibleIds}
          bloodlinePath={bloodlinePath}
          hoveredId={hoveredId}
          nodeOffsets={hoverOffsets}
          // compactNodeXMap={compactLayout?.newXMap}  // 折叠模式已暂时禁用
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
          // 配偶节点标记
          const isSpouseCard = person.isSpouseNode === true || person.isExternal === true;
          const spouseRole = person.isExternal ? 'husband' : person.spouseRole;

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
                isSpouseCard={isSpouseCard}
                spouseRole={spouseRole}
                // hasCollapsedChildren={...}  // 折叠模式已暂时禁用
                // collapsedDescendantCount={...}
                // isCollapsed={...}
                onClick={handleSelect}
                // onToggleCollapse={() => handleToggleCollapse(id)}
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
