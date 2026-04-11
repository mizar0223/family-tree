import { useMemo } from 'react';
import type { LayoutResult } from '../utils/layoutEngine';
import type { Person } from '../data/types';

const CARD_W = 120;
const SLOT_W = CARD_W + 28;
const PADDING_X = 30;
const GEN_LABEL_W = 72;

/** 折叠模式：默认展开到的最大世代（十世） */
const COMPACT_MAX_GEN = 10;

export interface CompactLayoutResult {
  newXMap: Map<string, number>;
  totalWidth: number;
}

/**
 * 计算折叠模式下哪些节点应被隐藏。
 * gen <= COMPACT_MAX_GEN 始终可见；gen > COMPACT_MAX_GEN 需有显式展开的祖先才可见。
 */
export function useHiddenInCompactMode(
  viewMode: 'full' | 'compact',
  expandedBranches: Set<string>,
  allPersons: Record<string, Person>,
): Set<string> {
  return useMemo(() => {
    if (viewMode === 'full') return new Set<string>();
    const hidden = new Set<string>();

    const isExplicitlyExpanded = (id: string): boolean => expandedBranches.has(id);

    const shouldHide = (id: string): boolean => {
      if (hidden.has(id)) return true;
      const person = allPersons[id];
      if (!person) return false;
      if (person.generation <= COMPACT_MAX_GEN) return false;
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
}

/**
 * 折叠模式下重新计算紧凑坐标：每代可见节点紧密排列，不留隐藏节点的空位。
 * 全展开模式返回 null。
 */
export function useCompactLayout(
  layout: LayoutResult,
  viewMode: 'full' | 'compact',
  visibleIds: Set<string>,
  allPersons: Record<string, Person>,
): CompactLayoutResult | null {
  return useMemo(() => {
    if (!layout) return null;
    if (viewMode === 'full') return null;

    const SPOUSE_SLOT = CARD_W + 28;

    type NodeEntry = { id: string };
    const genNodes = new Map<number, NodeEntry[]>();
    for (const [id, pos] of layout.nodes.entries()) {
      if (!visibleIds.has(id)) continue;
      const gen = pos.generation;
      if (!genNodes.has(gen)) genNodes.set(gen, []);
      genNodes.get(gen)!.push({ id });
    }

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

    let maxGenWidth = 0;
    for (const w of genWidths.values()) {
      if (w > maxGenWidth) maxGenWidth = w;
    }

    const totalWidth = LEFT_MARGIN + maxGenWidth + PADDING_X;

    const newXMap = new Map<string, number>();
    for (const [gen, nodes] of genNodes) {
      const genW = genWidths.get(gen) || 0;
      const offsetX = LEFT_MARGIN + (maxGenWidth - genW) / 2;
      let x = offsetX;
      for (const { id } of nodes) {
        newXMap.set(id, x + CARD_W / 2);
        const person = allPersons[id];
        const hasVisibleSpouse = person?.spouses?.some(s => visibleIds.has(s.id)) ?? false;
        x += SLOT_W + (hasVisibleSpouse ? SPOUSE_SLOT : 0);
      }
    }

    return { newXMap, totalWidth };
  }, [layout, viewMode, visibleIds, allPersons]);
}
