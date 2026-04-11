// ============================================================
// 望月李氏家谱 · 工具栏（筛选/搜索/统计）
// ============================================================

import { useState } from 'react';
import type { Branch, FilterState } from '../data/types';
import { BRANCH_LABELS, DEFAULT_FILTERS, Realm } from '../data/types';

interface ToolbarProps {
  filters: FilterState;
  onFiltersChange: (f: FilterState) => void;
  totalPersons: number;
  visibleCount: number;
  // [折叠功能已暂时注释] viewMode?: 'full' | 'compact';
  // [折叠功能已暂时注释] onViewModeChange?: (mode: 'full' | 'compact') => void;
}

const BRANCHES: (Branch | 'all')[] = ['all', 'bo', 'zhong', 'shu', 'ji'];
const GENDER_OPTS = ['all', 'male', 'female'] as const;
const REALM_OPTS: (Realm | 'all')[] = ['all', Realm.MORTAL, Realm.TAI_XI, Realm.LIAN_QI, Realm.ZHU_JI, Realm.ZI_FU];

export function Toolbar({ filters, onFiltersChange, totalPersons, visibleCount /*, viewMode = 'full', onViewModeChange */ }: ToolbarProps) {
  const [searchFocused, setSearchFocused] = useState(false);

  return (
    <div className="toolbar">
      {/* 左侧：脉系 Tab */}
      <div className="toolbar-tabs">
        <span className="toolbar-label">脉系</span>
        {BRANCHES.map(b => (
          <button
            key={b}
            className={`tab-btn ${filters.branch === b ? 'active' : ''}`}
            onClick={() => onFiltersChange({ ...filters, branch: b })}
          >
            {b === 'all' ? '全部' : BRANCH_LABELS[b]}
          </button>
        ))}
      </div>

      {/* 右侧：其他筛选 + 搜索 + 统计 */}
      <div className="toolbar-right">
        {/* 性别筛选 */}
        <select
          className="filter-select"
          value={filters.gender}
          onChange={e => onFiltersChange({ ...filters, gender: e.target.value as FilterState['gender'] })}
        >
          <option value="all">全部性别</option>
          <option value="male">仅男丁</option>
          <option value="female">仅女丁</option>
        </select>

        {/* 境界筛选 */}
        <select
          className="filter-select"
          value={filters.realm}
          onChange={e => onFiltersChange({ ...filters, realm: e.target.value as FilterState['realm'] })}
        >
          <option value="all">全部境界</option>
          <option value="mortal">凡人</option>
          <option value="tai_xi">胎息</option>
          <option value="lian_qi">练气</option>
          <option value="zhu_ji">筑基</option>
          <option value="zi_fu">紫府</option>
        </select>

        {/* 搜索框 */}
        <div className={`search-box ${searchFocused ? 'focused' : ''}`}>
          <svg className="search-icon" viewBox="0 0 20 20" fill="none"><circle cx="8.5" cy="8.5" r="6" stroke="currentColor" strokeWidth="1.5"/><path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
          <input
            type="text"
            className="search-input"
            placeholder="搜索人物名/称号/字辈…"
            value={filters.searchQuery}
            onChange={e => onFiltersChange({ ...filters, searchQuery: e.target.value })}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
          {filters.searchQuery && (
            <button
              className="search-clear"
              onClick={() => onFiltersChange({ ...filters, searchQuery: '' })}
            >✕</button>
          )}
        </div>

        {/* 统计数字 */}
        <div className="stat-badge">
          <span className="stat-num">{visibleCount}</span> / {totalPersons} 人
        </div>

        {/* [折叠功能已暂时注释] 模式切换按钮 */}
        {/* {onViewModeChange && (
          <button
            className="view-mode-btn"
            onClick={() => onViewModeChange(viewMode === 'full' ? 'compact' : 'full')}
            title={viewMode === 'full' ? '切换到缩起模式' : '切换到全展开模式'}
          >
            {viewMode === 'full' ? '⊟ 缩起' : '⊞ 全展开'}
          </button>
        )} */}
      </div>
    </div>
  );
}
