// ============================================================
// 望月李氏家谱 · 竖向家族树节点（递归渲染子树）
// ============================================================

import { memo } from 'react';
import type { Person, NodePosition } from '../data/types';
import { PersonCard } from './PersonCard';

interface FamilyTreeNodeProps {
  personId: string;
  persons: Record<string, Person>;
  nodes: Map<string, NodePosition>;
  selectedId: string | null;
  dimmedIds: Set<string>;
  hoveredId: string | null;
  bloodlinePath: Set<string>;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

export const FamilyTreeNode = memo(function FamilyTreeNode({
  personId,
  persons,
  nodes,
  selectedId,
  dimmedIds,
  hoveredId,
  bloodlinePath,
  onSelect,
  onHover,
}: FamilyTreeNodeProps) {
  const person = persons[personId];
  const pos = nodes.get(personId);
  if (!person || !pos) return null;

  const isHighlightMode = hoveredId !== null && bloodlinePath.size > 0;
  const isInBloodline = isHighlightMode && bloodlinePath.has(personId);
  const isBloodlineFaded = isHighlightMode && !isInBloodline;

  // 递归渲染子节点
  const childIds = person.childIds || [];

  return (
    <>
      {/* 当前人物卡片 */}
      <div
        className="tree-node"
        style={{
          left: pos.x - 60,  // CARD_W/2
          top: pos.y - 26,    // CARD_H/2
        }}
        onMouseEnter={() => onHover(personId)}
        onMouseLeave={() => onHover(null)}
      >
        <PersonCard
          person={person}
          isSelected={selectedId === personId}
          isDimmed={dimmedIds.has(personId)}
          isBloodlineHighlight={isInBloodline}
          isBloodlineFaded={isBloodlineFaded}
          isHovered={hoveredId === personId}
          onClick={onSelect}
        />
      </div>

      {/* 递归渲染子节点 */}
      {childIds.map(childRef => (
        <FamilyTreeNode
          key={childRef.id}
          personId={childRef.id}
          persons={persons}
          nodes={nodes}
          selectedId={selectedId}
          dimmedIds={dimmedIds}
          hoveredId={hoveredId}
          bloodlinePath={bloodlinePath}
          onSelect={onSelect}
          onHover={onHover}
        />
      ))}
    </>
  );
});
