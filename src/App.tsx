// ============================================================
// 望月李氏家谱 · 主应用（v5 — 虚拟节点 + 配偶并排）
// ============================================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import type { FilterState, Person } from './data/types';
import { DEFAULT_FILTERS, BRANCH_LABELS, REALM_ORDER } from './data/types';
import genealogyData from './data/genealogy.json';

import { computeLayout } from './utils/layoutEngine';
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

const CARD_W = 90;
const CARD_H = 36;

export default function App() {
  // ---------- 状态 ----------
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  // ---------- 布局计算（含虚拟节点注入） ----------
  const layout = useMemo(() => computeLayout(genealogyData), []);

  // 扩展的 persons 表（包含虚拟节点），从 layout.nodes 获取所有节点 ID
  // 布局引擎内部生成了虚拟节点，我们需要从 nodes 推导出完整 person 数据
  // 真实人物用 genealogyData.persons，虚拟节点从 layout.nodes 的 isPhantom 标记识别
  const allPersons = useMemo(() => {
    const base = genealogyData.persons as Record<string, Person>;
    const extended: Record<string, Person> = { ...base };

    // 从 layout.nodes 中找出虚拟节点，生成临时 Person 对象
    for (const [id, pos] of layout.nodes.entries()) {
      if (pos.isPhantom && !extended[id]) {
        // 虚拟节点的名字从 ID 推导
        const parts = id.match(/phantom_(\w+)_gen(\d+)/);
        const branch = parts?.[1] || 'bo';
        const gen = parseInt(parts?.[2] || '0');
        extended[id] = {
          id,
          name: `李某（${gen}世）`,
          gender: 'male',
          generation: gen,
          branch: branch as Person['branch'],
          status: 'unknown',
          specialTag: '身份未详',
        } as Person;
      }
    }
    return extended;
  }, [layout]);

  // ---------- 筛选逻辑 ----------
  const visibleIds = useMemo(() => {
    const ids = new Set<string>();

    for (const [id, person] of Object.entries(allPersons)) {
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
  }, [filters, allPersons, layout]);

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
        />
      </header>

      {/* 树形画布 */}
      <main
        id="tree-container"
        className="tree-canvas"
        style={{ width: layout.totalWidth, height: layout.totalHeight }}
      >
        {/* SVG 连线层 */}
        <ConnectionLines
          connectionGroups={layout.connectionGroups}
          spouseLinks={layout.spouseLinks}
          visibleIds={visibleIds}
          bloodlinePath={bloodlinePath}
          hoveredId={hoveredId}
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

        {/* 所有节点（扁平渲染） */}
        {Array.from(layout.nodes.entries()).map(([id, pos]) => {
          const person = allPersons[id];
          if (!person) return null;

          const isInBloodline = isHighlightMode && bloodlinePath.has(id);
          const isBloodlineFaded = isHighlightMode && !isInBloodline;

          return (
            <div
              key={id}
              className="tree-node"
              style={{
                left: pos.x - CARD_W / 2,
                top: pos.y - CARD_H / 2,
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
                onClick={handleSelect}
              />
            </div>
          );
        })}
      </main>

      {/* 详情面板 */}
      <DetailPanel person={selectedPerson} onClose={handleClose} onNavigate={handleNavigate} />
    </div>
  );
}
