// ============================================================
// 望月李氏家谱 · 主应用
// ============================================================

import { useState, useMemo, useCallback, useEffect } from 'react';
import type { FilterState, Person, Branch, Realm } from './data/types';
import { DEFAULT_FILTERS, BRANCH_LABELS, REALM_ORDER } from './data/types';
import genealogyData from './data/genealogy.json';

import { computeLayout } from './utils/layoutEngine';
import { PersonCard } from './components/PersonCard';
import { GenerationRow } from './components/GenerationRow';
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

export default function App() {
  // ---------- 状态 ----------
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  // ---------- 布局计算（memoized） ----------
  const layout = useMemo(() => computeLayout(genealogyData), []);

  // ---------- 筛选逻辑 ----------
  const visibleIds = useMemo(() => {
    const persons = genealogyData.persons;
    const ids = new Set<string>();

    for (const [id, person] of Object.entries(persons)) {
      // 脉系过滤
      if (filters.branch !== 'all' && person.branch !== filters.branch) continue;
      // 性别过滤
      if (filters.gender !== 'all' && person.gender !== filters.gender) continue;
      // 境界过滤
      if (filters.realm !== 'all' && (!person.cultivation || person.cultivation.realm !== filters.realm)) continue;
      // 搜索（模糊匹配名字、称号、字辈、别名、道号）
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

    return ids;
  }, [filters]);

  const dimmedIds = useMemo(() => {
    if (filters.searchQuery || filters.branch !== 'all' || filters.gender !== 'all' || filters.realm !== 'all') {
      return new Set(
        Object.keys(genealogyData.persons).filter((id) => !visibleIds.has(id))
      );
    }
    return new Set<string>();
  }, [visibleIds]);

  const selectedPerson = selectedId ? genealogyData.persons[selectedId] ?? null : null;

  // ---------- 血脉路径高亮（hover 时计算祖先+后代） ----------
  const bloodlinePath = useMemo(() => {
    const ids = new Set<string>();
    if (!hoveredId) return ids;
    const persons = genealogyData.persons;

    // 向上溯源：收集所有直系祖先
    const traceUp = (id: string) => {
      const p = persons[id];
      if (!p) return;
      ids.add(id);
      if (p.fatherId && !ids.has(p.fatherId)) traceUp(p.fatherId);
      if (p.adoptedFatherId && !ids.has(p.adoptedFatherId)) traceUp(p.adoptedFatherId);
    };

    // 向下追踪：收集所有直系后代
    const traceDown = (id: string) => {
      const p = persons[id];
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
  }, [hoveredId]);

  // ---------- 交互回调 ----------
  const handleSelect = useCallback((id: string) => {
    setSelectedId(prev => prev === id ? null : id);
  }, []);

  const handleClose = useCallback(() => setSelectedId(null), []);

  const handleNavigate = useCallback((id: string) => {
    setSelectedId(id);
    // 滚动到目标节点位置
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
      if (e.target instanceof HTMLInputElement) return; // 搜索框内不拦截
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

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
        {/* SVG 连线层（在节点下方） */}
        <ConnectionLines
          connections={layout.connections}
          nodes={layout.nodes}
          visibleIds={visibleIds}
          bloodlinePath={bloodlinePath}
          hoveredId={hoveredId}
        />

        {/* 世代行 */}
        {layout.generations.map(gen => (
          <GenerationRow
            key={gen.generation}
            generation={gen.generation}
            label={gen.label}
            y={gen.y}
            nodePositions={gen.nodePositions}
            persons={genealogyData.persons}
            selectedId={selectedId}
            dimmedIds={dimmedIds}
            hoveredId={hoveredId}
            bloodlinePath={bloodlinePath}
            onSelect={handleSelect}
            onHover={handleHover}
          />
        ))}
      </main>

      {/* 详情面板 */}
      <DetailPanel person={selectedPerson} onClose={handleClose} onNavigate={handleNavigate} />
    </div>
  );
}
