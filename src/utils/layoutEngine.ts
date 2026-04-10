// ============================================================
// 望月李氏家谱 · 树形布局引擎（传统世系表风格 v4）
// ============================================================
// 参考：中国传统族谱世系表排版
//   - 始祖在顶部，子嗣向下展开
//   - 同一父节点的所有子节点排成一行，整组居中在父节点下方
//   - 连线：父底 → 垂直下到中间水平线 → 水平横线贯穿所有子节点 → 各子节点垂直上到顶部
//   - 不同世代 Y 坐标统一（同代同行）

import type { Person, GenealogyData } from '../data/types';

/** 单个节点的布局位置 */
export interface NodePosition {
  id: string;
  x: number;      // 水平中心点 px
  y: number;      // 垂直中心点 px
  generation: number;
}

/** 连线数据（改为"父节点→子节点组"模式） */
export interface ConnectionLine {
  id: string;
  parentId: string;
  childId: string;
  x1: number;     // 父节点底部中心 X
  y1: number;     // 父节点底部 Y
  x2: number;     // 子节点顶部中心 X
  y2: number;     // 子节点顶部 Y
}

/** 一个父节点到其所有子节点的连接组（用于画 T 形连线） */
export interface ConnectionGroup {
  parentId: string;
  parentX: number;
  parentBottomY: number;
  childrenX: number[];        // 每个子节点的 X 中心
  childrenTopY: number;       // 子节点顶部 Y（同代同高）
  childIds: string[];
  midY: number;               // 水平横线的 Y 坐标
}

/** 布局引擎返回值 */
export interface LayoutResult {
  nodes: Map<string, NodePosition>;
  connections: ConnectionLine[];     // 保留兼容
  connectionGroups: ConnectionGroup[]; // 新的分组连线数据
  totalWidth: number;
  totalHeight: number;
  generations: {
    generation: number;
    label: string;
    y: number;
    nodePositions: NodePosition[];
  }[];
}

// ---------- 配置常量 ----------

const CARD_W = 90;        // 卡片宽度
const CARD_H = 36;        // 卡片高度
const GAP_X = 16;         // 同代节点最小水平间距
const GAP_Y = 56;         // 代际垂直间距
const HEADER_H = 180;     // 头部区域高度
const GEN_LABEL_W = 72;   // 世代标签宽度
const PADDING_X = 30;     // 左右边距
const TOP_PAD = 20;       // 首行顶部间距

// 每个节点占据的"槽位宽度" = 卡片宽 + 间距
const SLOT_W = CARD_W + GAP_X;

// ---------- 子树数据结构 ----------

interface SubTree {
  id: string;
  person: Person;
  children: SubTree[];
  width: number;       // 此子树占据的总水平宽度（px）
  relX: number;        // 此节点在子树内的相对 X 中心偏移
}

// ---------- 核心算法 ----------

export function computeLayout(data: GenealogyData): LayoutResult {
  const persons = data.persons;

  // 1. 构建父→子映射
  const childrenMap = new Map<string, string[]>();
  for (const [id, person] of Object.entries(persons)) {
    if (person.childIds && person.childIds.length > 0) {
      const kids = person.childIds.map(c => c.id).filter(cid => persons[cid]);
      if (kids.length > 0) {
        childrenMap.set(id, kids);
      }
    }
  }

  // 2. 找根节点（不被任何人作为子节点引用的节点）
  const referenced = new Set<string>();
  for (const kids of childrenMap.values()) {
    for (const kid of kids) referenced.add(kid);
  }
  const rootIds = Object.keys(persons).filter(id => !referenced.has(id));
  rootIds.sort((a, b) => {
    const pa = persons[a], pb = persons[b];
    const gd = pa.generation - pb.generation;
    if (gd !== 0) return gd;
    return branchOrder(pa.branch) - branchOrder(pb.branch);
  });

  // 3. 递归构建子树 + 自底向上计算宽度
  const visited = new Set<string>();

  function buildSubTree(id: string): SubTree {
    if (visited.has(id)) {
      return { id, person: persons[id], children: [], width: SLOT_W, relX: SLOT_W / 2 };
    }
    visited.add(id);

    const kids = childrenMap.get(id) || [];
    if (kids.length === 0) {
      return { id, person: persons[id], children: [], width: SLOT_W, relX: SLOT_W / 2 };
    }

    const childTrees = kids.map(kid => buildSubTree(kid));

    // 子节点组的总宽度
    const totalChildrenWidth = childTrees.reduce((sum, c) => sum + c.width, 0);

    // 此子树的宽度 = max(自身一个槽位, 子节点总宽度)
    const treeWidth = Math.max(SLOT_W, totalChildrenWidth);

    // 父节点 relX = 子节点组居中后的第一个和最后一个子节点中心的平均值
    const childGroupLeft = (treeWidth - totalChildrenWidth) / 2;
    let acc = childGroupLeft;
    const childCenters: number[] = [];
    for (const ct of childTrees) {
      childCenters.push(acc + ct.relX);
      acc += ct.width;
    }

    const firstCenter = childCenters[0];
    const lastCenter = childCenters[childCenters.length - 1];
    const parentRelX = (firstCenter + lastCenter) / 2;

    return {
      id,
      person: persons[id],
      children: childTrees,
      width: treeWidth,
      relX: parentRelX,
    };
  }

  const trees = rootIds.map(id => buildSubTree(id));
  const orphanIds = Object.keys(persons).filter(id => !visited.has(id));

  // 4. 分配全局 X 坐标（后序遍历赋值）
  const xMap = new Map<string, number>();
  const LEFT_OFFSET = PADDING_X + GEN_LABEL_W;
  let cursor = LEFT_OFFSET;

  function assignGlobalX(node: SubTree, treeLeft: number): void {
    xMap.set(node.id, treeLeft + node.relX);

    if (node.children.length > 0) {
      const totalChildrenWidth = node.children.reduce((s, c) => s + c.width, 0);
      const childGroupLeft = (node.width - totalChildrenWidth) / 2;

      let childCursor = treeLeft + childGroupLeft;
      for (const child of node.children) {
        assignGlobalX(child, childCursor);
        childCursor += child.width;
      }
    }
  }

  for (const tree of trees) {
    assignGlobalX(tree, cursor);
    cursor += tree.width + GAP_X * 2; // 树间加宽间距
  }

  // 孤立节点（按世代分组追加到右侧）
  for (const id of orphanIds) {
    xMap.set(id, cursor + SLOT_W / 2);
    cursor += SLOT_W;
  }

  // 5. 按世代分配统一 Y 坐标
  const genNumbers = [...new Set(
    Object.values(persons).map(p => p.generation)
  )].sort((a, b) => a - b);

  const genYMap = new Map<number, number>();
  const nodes = new Map<string, NodePosition>();
  const generations: LayoutResult['generations'] = [];
  let currentY = HEADER_H + TOP_PAD;

  for (const genNum of genNumbers) {
    genYMap.set(genNum, currentY);
    const genLabel = getGenLabel(genNum);
    const genPersons = Object.values(persons)
      .filter(p => p.generation === genNum)
      .sort((a, b) => (xMap.get(a.id) || 0) - (xMap.get(b.id) || 0));

    const positions: NodePosition[] = [];
    for (const person of genPersons) {
      const x = xMap.get(person.id) || 0;
      const pos: NodePosition = { id: person.id, x, y: currentY, generation: genNum };
      nodes.set(person.id, pos);
      positions.push(pos);
    }

    generations.push({
      generation: genNum,
      label: genLabel,
      y: currentY,
      nodePositions: positions,
    });

    currentY += CARD_H + GAP_Y;
  }

  // 6. 计算连线组（按父节点分组）
  const connectionGroups: ConnectionGroup[] = [];
  const connections: ConnectionLine[] = [];

  for (const [parentId, kidIds] of childrenMap.entries()) {
    const parentPos = nodes.get(parentId);
    if (!parentPos) continue;

    const validKids = kidIds.filter(kid => nodes.has(kid));
    if (validKids.length === 0) continue;

    const parentBottomY = parentPos.y + CARD_H / 2;
    const childPositions = validKids.map(kid => nodes.get(kid)!);
    const childrenTopY = childPositions[0].y - CARD_H / 2;
    const midY = (parentBottomY + childrenTopY) / 2;

    connectionGroups.push({
      parentId,
      parentX: parentPos.x,
      parentBottomY,
      childrenX: childPositions.map(cp => cp.x),
      childrenTopY,
      childIds: validKids,
      midY,
    });

    // 兼容旧的 ConnectionLine 格式
    for (const kid of validKids) {
      const childPos = nodes.get(kid)!;
      connections.push({
        id: `${parentId}_${kid}`,
        parentId,
        childId: kid,
        x1: parentPos.x,
        y1: parentBottomY,
        x2: childPos.x,
        y2: childrenTopY,
      });
    }
  }

  // 7. 总尺寸
  const allX = Array.from(nodes.values()).map(n => n.x);
  const maxX = Math.max(...allX, 0);
  const totalWidth = maxX + SLOT_W / 2 + PADDING_X + 40;
  const lastGen = generations[generations.length - 1];
  const totalHeight = (lastGen?.y ?? 0) + CARD_H + 80;

  return { nodes, connections, connectionGroups, totalWidth, totalHeight, generations };
}

// ---------- 辅助函数 ----------

function getGenLabel(gen: number): string {
  const labels: Record<number, string> = {
    7: '七世', 8: '八世', 9: '九世', 10: '十世', 11: '十一世',
    12: '十二世', 13: '十三世', 14: '十四世', 15: '十五世',
    16: '十六世', 17: '十七世',
  };
  return labels[gen] || `${gen}世`;
}

function branchOrder(branch: string): number {
  const order: Record<string, number> = { bo: 0, zhong: 1, shu: 2, ji: 3 };
  return order[branch] ?? 99;
}
