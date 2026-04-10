// ============================================================
// 望月李氏家谱 · 树形布局引擎（纯函数）
// ============================================================
// 输入：人物数据 → 输出：每个节点的 (x, y) 屏幕坐标

import type { Person, GenealogyData } from '../data/types';

/** 单个节点的布局位置 */
export interface NodePosition {
  id: string;
  x: number;      // 水平中心点 px
  y: number;      // 垂直中心点 px（该代行的 Y 坐标）
  generation: number;
}

/** 连线数据 */
export interface ConnectionLine {
  id: string;     // 唯一标识 "parent_child"
  x1: number;     // 父节点底部中心
  y1: number;
  x2: number;     // 子节点顶部中心
  y2: number;
  parentId: string;
  childId: string;
}

/** 布局引擎返回值 */
export interface LayoutResult {
  nodes: Map<string, NodePosition>;
  connections: ConnectionLine[];
  totalWidth: number;   // 所需总宽度 px
  totalHeight: number;  // 所需总高度 px
  generations: {
    generation: number;
    label: string;
    y: number;
    nodePositions: NodePosition[];
  }[];
}

// ---------- 配置常量 ----------

const CARD_W = 120;       // 节点卡片宽
const CARD_H = 52;        // 节点卡片高
const GAP_X = 28;         // 同代水平间距
const GAP_Y = 80;         // 代际垂直间距
const HEADER_H = 180;     // 头部区域高度（标题+诗诀+工具栏）
const GEN_LABEL_W = 56;   // 世代标签宽度
const PADDING_X = 40;     // 左右边距
const TOP_PAD = 20;       // 首行顶部间距

// ---------- 核心算法 ----------

/**
 * 计算树形布局
 * 策略：按世代分行，每代内按脉系分组排序，子节点尽量居中对齐父节点下方
 */
export function computeLayout(data: GenealogyData): LayoutResult {
  const persons = data.persons;

  // 1. 构建世代列表（按世代号排序）
  const genNumbers = [...new Set(
    Object.values(persons).map(p => p.generation)
  )].sort((a, b) => a - b);

  const genMap = new Map<number, Person[]>();
  for (const g of genNumbers) {
    genMap.set(g, Object.values(persons).filter(p => p.generation === g));
  }

  // 2. 为每代计算节点 X 坐标
  const nodes = new Map<string, NodePosition>();
  const generations: LayoutResult['generations'] = [];

  let currentY = HEADER_H + TOP_PAD;

  for (const genNum of genNumbers) {
    const genPersons = genMap.get(genNum)!;
    const genLabel = getGenLabel(genNum);

    // 排序：按脉系顺序（伯仲叔季）→ 同脉系内按 childIds birthOrder
    const sorted = sortPersonsInGeneration(genPersons, persons);

    let x = PADDING_X + GEN_LABEL_W;
    const positions: NodePosition[] = [];

    for (const person of sorted) {
      const pos: NodePosition = {
        id: person.id,
        x: x + CARD_W / 2,
        y: currentY,
        generation: genNum,
      };
      nodes.set(person.id, pos);
      positions.push(pos);
      x += CARD_W + GAP_X;
    }

    generations.push({
      generation: genNum,
      label: genLabel,
      y: currentY,
      nodePositions: positions,
    });

    currentY += CARD_H + GAP_Y;
  }

  // 3. 计算父子连线
  const connections = computeConnections(nodes, persons);

  // 4. 计算总尺寸
  const lastGen = generations[generations.length - 1];
  const maxX = Math.max(...Array.from(nodes.values()).map(n => n.x));
  const totalWidth = maxX + CARD_W / 2 + PADDING_X;
  const totalHeight = (lastGen?.y ?? 0) + CARD_H + 40;

  return { nodes, connections, totalWidth, totalHeight, generations };
}

// ---------- 内部辅助函数 ----------

function getGenLabel(gen: number): string {
  const labels: Record<number, string> = {
    7: '七世', 8: '八世', 9: '九世', 10: '十世', 11: '十一世',
    12: '十二世', 13: '十三世', 14: '十四世', 15: '十五世',
    16: '十六世', 17: '十七世',
  };
  return labels[gen] || `${gen}世`;
}

/** 脉系排序权重 */
function branchOrder(branch: string): number {
  const order: Record<string, number> = { bo: 0, zhong: 1, shu: 2, ji: 3 };
  return order[branch] ?? 99;
}

/**
 * 排序规则：
 * 1. 按脉系（伯→仲→叔→季）
 * 2. 同脉系内，有 fatherId 的排在前面（保持父子相对位置接近）
 * 3. 同父的子嗣按 birthOrder
 */
function sortPersonsInGeneration(persons: Person[], all: Record<string, Person>): Person[] {
  return [...persons].sort((a, b) => {
    // 先按脉系
    const branchDiff = branchOrder(a.branch) - branchOrder(b.branch);
    if (branchDiff !== 0) return branchDiff;

    // 再按父亲分组——同父亲的排在一起
    if (a.fatherId && b.fatherId && a.fatherId !== b.fatherId) {
      const fa = all[a.fatherId]; const fb = all[b.fatherId];
      if (fa && fb) return branchOrder(fa.branch) - branchOrder(fb.branch);
    }
    if (a.fatherId && !b.fatherId) return -1;
    if (!a.fatherId && b.fatherId) return 1;

    // 最后按名字（保证稳定排序）
    return a.name.localeCompare(b.name, 'zh-CN');
  });
}

/**
 * 计算所有父子连线
 * 从每个有 childIds 的父节点向其子节点画垂直折线
 */
function computeConnections(
  nodePos: Map<string, NodePosition>,
  persons: Record<string, Person>
): ConnectionLine[] {
  const lines: ConnectionLine[] = [];

  for (const [id, person] of Object.entries(persons)) {
    if (!person.childIds || person.childIds.length === 0) continue;

    const parentPos = nodePos.get(id);
    if (!parentPos) continue;

    const parentBottom = parentPos.y + CARD_H / 2;

    for (const childRef of person.childIds) {
      const childPos = nodePos.get(childRef.id);
      if (!childPos) continue;

      const childTop = childPos.y - CARD_H / 2;

      lines.push({
        id: `${id}_${childRef.id}`,
        x1: parentPos.x,
        y1: parentBottom,
        x2: childPos.x,
        y2: childTop,
        parentId: id,
        childId: childRef.id,
      });
    }
  }

  return lines;
}
