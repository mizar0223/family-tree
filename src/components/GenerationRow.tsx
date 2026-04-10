// ============================================================
// 望月李氏家谱 · 世代行容器（v2 — 支持 hover 血脉高亮）
// ============================================================

import { memo } from 'react';
import type { Person, NodePosition } from '../data/types';
import { PersonCard } from './PersonCard';

interface GenerationRowProps {
  generation: number;
  label: string;
  y: number;
  nodePositions: NodePosition[];
  persons: Record<string, Person>;
  selectedId: string | null;
  dimmedIds: Set<string>;
  hoveredId: string | null;
  bloodlinePath: Set<string>;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

export const GenerationRow = memo(function GenerationRow({
  generation,
  label,
  y,
  nodePositions,
  persons,
  selectedId,
  dimmedIds,
  hoveredId,
  bloodlinePath,
  onSelect,
  onHover,
}: GenerationRowProps) {
  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;

  return (
    <div className="generation-row" style={{ top: y }}>
      {/* 左侧世代标签 */}
      <div className="gen-label">
        <span>{label}</span>
      </div>

      {/* 节点容器 */}
      <div className="gen-nodes">
        {nodePositions.map((pos) => {
          const person = persons[pos.id];
          if (!person) return null;

          const isInBloodline = isHighlightMode && bloodlinePath.has(pos.id);
          const isBloodlineFaded = isHighlightMode && !isInBloodline;

          return (
            <div
              key={pos.id}
              className="node-wrapper"
              style={{
                left: pos.x - 60, // CARD_W/2
                top: 0,
              }}
              onMouseEnter={() => onHover(pos.id)}
              onMouseLeave={() => onHover(null)}
            >
              <PersonCard
                person={person}
                isSelected={selectedId === pos.id}
                isDimmed={dimmedIds.has(pos.id)}
                isBloodlineHighlight={isInBloodline}
                isBloodlineFaded={isBloodlineFaded}
                isHovered={hoveredId === pos.id}
                onClick={onSelect}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
