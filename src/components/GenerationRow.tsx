// ============================================================
// 望月李氏家谱 · 世代行容器（v3 — 修复坐标对齐）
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

const CARD_W = 90;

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
    <>
      {/* 世代标签 — 绝对定位在行左侧 */}
      <div
        className="gen-label"
        style={{ position: 'absolute', left: 0, top: y - 12, width: 72 }}
      >
        <span>{label}</span>
      </div>

      {/* 每个节点直接绝对定位在画布上 */}
      {nodePositions.map((pos) => {
        const person = persons[pos.id];
        if (!person) return null;

        const isInBloodline = isHighlightMode && bloodlinePath.has(pos.id);
        const isBloodlineFaded = isHighlightMode && !isInBloodline;

        return (
          <div
            key={pos.id}
            className="tree-node"
            style={{
              position: 'absolute',
              left: pos.x - CARD_W / 2,
              top: pos.y - 18, // CARD_H / 2
              width: CARD_W,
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
    </>
  );
});
