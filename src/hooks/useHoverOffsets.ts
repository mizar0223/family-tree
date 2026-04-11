import { useMemo } from 'react';
import type { LayoutResult, NodePosition } from '../utils/layoutEngine';
import type { Person } from '../data/types';

/** hover 时节点的偏移量（像素） */
export interface NodeOffset {
  dx: number;
  dy: number;
}

const CARD_W = 120;
const SLOT_W = CARD_W + 28;
const SIBLING_GAP = 16;
const PADDING_X = 30;
const GEN_LABEL_W = 72;

/**
 * 计算 hover 时祖先/子孙节点的对齐偏移量。
 * 核心思路：将 hover 节点的所有祖先对齐到其正上方，
 * 同时将 hover 节点的所有子孙以 hover 为中心重新布局，形成完美树状图。
 * 特殊处理：当 hover 节点有过继关系时，生父和嗣父并排排列。
 */
export function useHoverOffsets(
  hoveredId: string | null,
  layout: LayoutResult,
  allPersons: Record<string, Person>,
): Map<string, NodeOffset> {
  return useMemo(() => {
    const offsets = new Map<string, NodeOffset>();
    if (!hoveredId) return offsets;

    const hoveredPos = layout.nodes.get(hoveredId);
    if (!hoveredPos) return offsets;

    const hoveredPerson = allPersons[hoveredId];
    if (!hoveredPerson) return offsets;

    const hoveredX = hoveredPos.x;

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
        const bioDad = currentPerson.fatherId;
        const adoptedDad = currentPerson.adoptedFatherId;
        const hasDual = bioDad && adoptedDad && bioDad !== adoptedDad;
        const origPos = layout.nodes.get(currentId);
        if (origPos && Math.abs(origPos.x - centerX) > 0.5) {
          offsets.set(currentId, { dx: centerX - origPos.x, dy: 0 });
        }
        if (hasDual) {
          const DUAL_FATHER_GAP = SLOT_W;
          const bioFatherX = centerX - DUAL_FATHER_GAP / 2;
          const adoptedFatherX = centerX + DUAL_FATHER_GAP / 2;
          const bioDadPos = layout.nodes.get(bioDad);
          if (bioDadPos && Math.abs(bioFatherX - bioDadPos.x) > 0.5) {
            offsets.set(bioDad, { dx: bioFatherX - bioDadPos.x, dy: 0 });
          }
          const adoptedDadPos = layout.nodes.get(adoptedDad);
          if (adoptedDadPos && Math.abs(adoptedFatherX - adoptedDadPos.x) > 0.5) {
            offsets.set(adoptedDad, { dx: adoptedFatherX - adoptedDadPos.x, dy: 0 });
          }
          const bioDadNext = allPersons[bioDad]?.fatherId || allPersons[bioDad]?.adoptedFatherId;
          if (bioDadNext) traceAncestorLine(bioDadNext, bioFatherX);
          const adoptedDadNext = allPersons[adoptedDad]?.fatherId || allPersons[adoptedDad]?.adoptedFatherId;
          if (adoptedDadNext) traceAncestorLine(adoptedDadNext, adoptedFatherX);
          return;
        }
        currentId = currentPerson.fatherId || currentPerson.adoptedFatherId;
      }
    };

    // === 祖先处理 ===
    const bioFatherId = hoveredPerson.fatherId;
    const adoptedFatherId = hoveredPerson.adoptedFatherId;
    const hasDualFathers = bioFatherId && adoptedFatherId && bioFatherId !== adoptedFatherId;

    if (hasDualFathers) {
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
      const firstFatherId = bioFatherId || adoptedFatherId;
      if (firstFatherId) traceAncestorLine(firstFatherId, hoveredX);
    }

    // 从 hover 节点开始向下递归布局子孙
    assignSubtreeX(hoveredId, hoveredX);

    // === 配偶节点同步偏移 ===
    // 配偶节点的 X 坐标在布局引擎中是相对于其 spouseOfId（李氏成员）静态计算的，
    // 因此当李氏成员获得 hover 偏移时，其所有配偶节点必须继承相同的 dx。
    for (const [id, person] of Object.entries(allPersons)) {
      if ((person.isSpouseNode || person.isExternal) && person.spouseOfId) {
        const partnerOffset = offsets.get(person.spouseOfId);
        if (partnerOffset && Math.abs(partnerOffset.dx) > 0.5) {
          offsets.set(id, { dx: partnerOffset.dx, dy: 0 });
        }
      }
    }

    return offsets;
  }, [hoveredId, layout, allPersons]);
}
