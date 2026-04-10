// ============================================================
// 望月李氏家谱 · 树形布局引擎（传统世系表风格 v5）
// ============================================================
// v5 新增：虚拟父节点（phantom）+ 赘婿配偶并排

import type { Person, GenealogyData, Branch } from '../data/types';

/** 单个节点的布局位置 */
export interface NodePosition {
  id: string;
  x: number;
  y: number;
  generation: number;
  isPhantom?: boolean;    // 虚拟占位节点
  isSpouseOf?: string;    // 配偶节点（赘婿），紧挨此 ID 的人物
}

/** 连线数据 */
export interface ConnectionLine {
  id: string;
  parentId: string;
  childId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** 一个父节点到其所有子节点的连接组（用于画 T 形连线） */
export interface ConnectionGroup {
  parentId: string;
  parentX: number;
  parentBottomY: number;
  childrenX: number[];
  childrenTopY: number;
  childIds: string[];
  midY: number;
}

/** 配偶连接（水平短线） */
export interface SpouseLink {
  personX: number;
  spouseX: number;
  y: number;    // 中心 Y
}

/** 布局引擎返回值 */
export interface LayoutResult {
  nodes: Map<string, NodePosition>;
  connections: ConnectionLine[];
  connectionGroups: ConnectionGroup[];
  spouseLinks: SpouseLink[];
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

const CARD_W = 90;
const CARD_H = 36;
const GAP_X = 16;
const GAP_Y = 56;
const HEADER_H = 180;
const GEN_LABEL_W = 72;
const PADDING_X = 30;
const TOP_PAD = 20;
const SLOT_W = CARD_W + GAP_X;
const SPOUSE_GAP = 8;  // 配偶卡片间距

// ---------- 字辈映射 ----------

const GEN_CHARS: Record<number, { male: string; female: string }> = {
  10: { male: '玄', female: '景' },
  11: { male: '渊', female: '清' },
  12: { male: '曦', female: '月' },
  13: { male: '承', female: '明' },
  14: { male: '周', female: '行' },
  15: { male: '绛', female: '阙' },
  16: { male: '遂', female: '语' },
  17: { male: '青', female: '元' },
};

// ---------- 子树数据结构 ----------

interface SubTree {
  id: string;
  person: Person;
  children: SubTree[];
  width: number;
  relX: number;
}

// ---------- 虚拟节点生成 ----------

/**
 * 预处理：为无父节点人物生成虚拟父节点链，接入主树
 * 规则：
 *   1. 找出所有无 fatherId 且非始祖(gen>最小世代) 且非赘婿(isExternal) 的人物
 *   2. 按「脉系 × 世代」分组
 *   3. 每组生成 1 个虚拟父节点（李{字辈}某）
 *   4. 如果虚拟父节点仍然无法接入主树（该脉该代也没人），递归向上生成直到接上
 */
function injectPhantomNodes(
  persons: Record<string, Person>,
  minGen: number
): Record<string, Person> {
  const result = { ...persons };

  // 找出赘婿 ID 列表（排除处理）
  const externalIds = new Set(
    Object.keys(result).filter(id => result[id].isExternal)
  );

  // 找需要虚拟父的人物（无 fatherId、非始祖世代、非赘婿）
  const orphans: Person[] = [];
  for (const [id, p] of Object.entries(result)) {
    if (!p.fatherId && p.generation > minGen && !externalIds.has(id)) {
      orphans.push(p);
    }
  }

  if (orphans.length === 0) return result;

  // 按「脉系 × 世代」分组
  const groups = new Map<string, Person[]>();
  for (const p of orphans) {
    const key = `${p.branch}_${p.generation}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }

  // 为每组生成虚拟父节点
  for (const [key, children] of groups.entries()) {
    const [branch, genStr] = key.split('_');
    const childGen = parseInt(genStr);
    const parentGen = childGen - 1;

    // 生成虚拟父节点的名字
    const charInfo = GEN_CHARS[parentGen];
    const phantomName = charInfo ? `李${charInfo.male}某` : `李某（${parentGen}世）`;
    const phantomId = `phantom_${branch}_gen${parentGen}_for${childGen}`;

    // 检查此虚拟节点是否已存在
    if (result[phantomId]) {
      // 追加子节点
      for (const child of children) {
        result[child.id] = { ...child, fatherId: phantomId };
      }
      continue;
    }

    // 创建虚拟父节点
    const phantomPerson: Person = {
      id: phantomId,
      name: phantomName,
      gender: 'male',
      generation: parentGen,
      branch: branch as Branch,
      status: 'unknown',
      isCore: false,
      specialTag: '身份未详',
    };

    result[phantomId] = phantomPerson;

    // 把子节点的 fatherId 指向此虚拟节点
    for (const child of children) {
      result[child.id] = { ...child, fatherId: phantomId };
    }

    // 虚拟节点的 childIds
    result[phantomId] = {
      ...result[phantomId],
      childIds: children.map(c => ({ id: c.id })),
    };

    // 递归：检查这个虚拟节点自己能不能接入主树
    // 它需要找到同脉上一代(parentGen)中有 fatherId 的节点，或者本身就是根节点(gen==minGen)
    if (parentGen > minGen) {
      // 检查同脉同代是否有任何已有节点
      const sameBranchSameGen = Object.values(result).filter(
        p => p.branch === branch && p.generation === parentGen && p.id !== phantomId
      );

      if (sameBranchSameGen.length === 0) {
        // 没有！需要继续向上造虚拟节点
        // 递归策略：把当前 phantom 当作"孤儿"再走一遍
        // 为简化实现，直接循环向上
        let currentPhantom = result[phantomId];
        let curGen = parentGen;

        while (curGen > minGen) {
          const upperGen = curGen - 1;
          const upperCharInfo = GEN_CHARS[upperGen];
          const upperName = upperCharInfo ? `李${upperCharInfo.male}某` : `李某（${upperGen}世）`;
          const upperId = `phantom_${branch}_gen${upperGen}_for${curGen}`;

          if (result[upperId]) {
            // 上层虚拟节点已存在，挂上去
            result[currentPhantom.id] = { ...currentPhantom, fatherId: upperId };
            // 追加 childIds
            const existing = result[upperId].childIds || [];
            result[upperId] = {
              ...result[upperId],
              childIds: [...existing, { id: currentPhantom.id }],
            };
            break;
          }

          // 检查同脉同代是否有已有节点
          const existingUpper = Object.values(result).filter(
            p => p.branch === branch && p.generation === upperGen && !p.id.startsWith('phantom_')
          );

          if (existingUpper.length > 0) {
            // 找到真实人物！让虚拟节点无父（它会被算法当成根节点处理）
            // 实际上不能随便挂到某个真实人物下面（不知道真实血缘）
            // 所以让它保持无父，但至少它的子链完整了
            break;
          }

          // 创建更上层的虚拟节点
          const upperPhantom: Person = {
            id: upperId,
            name: upperName,
            gender: 'male',
            generation: upperGen,
            branch: branch as Branch,
            status: 'unknown',
            isCore: false,
            specialTag: '身份未详',
            childIds: [{ id: currentPhantom.id }],
          };
          result[upperId] = upperPhantom;
          result[currentPhantom.id] = { ...result[currentPhantom.id], fatherId: upperId };

          currentPhantom = result[upperId];
          curGen = upperGen;
        }
      }
    }
  }

  return result;
}

// ---------- 赘婿处理 ----------

/**
 * 找出所有赘婿(isExternal)，返回 spouseId→配偶Id 的映射
 */
function findSpouseMapping(persons: Record<string, Person>): Map<string, string> {
  const map = new Map<string, string>();

  for (const [id, p] of Object.entries(persons)) {
    if (p.isExternal && p.spouses && p.spouses.length > 0) {
      // 找配偶的 ID
      const spouseName = p.spouses[0].name;
      const spouseEntry = Object.entries(persons).find(
        ([, sp]) => sp.name === spouseName
      );
      if (spouseEntry) {
        map.set(id, spouseEntry[0]);
      }
    }
  }

  return map;
}

// ---------- 核心算法 ----------

export function computeLayout(data: GenealogyData): LayoutResult {
  const rawPersons = data.persons as Record<string, Person>;

  // 0. 找最小世代
  const allGens = Object.values(rawPersons).map(p => p.generation);
  const minGen = Math.min(...allGens);

  // 1. 注入虚拟父节点
  const persons = injectPhantomNodes(rawPersons, minGen);

  // 2. 赘婿映射
  const spouseMap = findSpouseMapping(persons); // 赘婿ID → 配偶ID
  const externalIds = new Set(spouseMap.keys());

  // 3. 构建父→子映射（排除赘婿作为独立节点）
  const childrenMap = new Map<string, string[]>();
  for (const [id, person] of Object.entries(persons)) {
    if (externalIds.has(id)) continue; // 赘婿不参与父子树
    if (person.childIds && person.childIds.length > 0) {
      const kids = person.childIds
        .map(c => c.id)
        .filter(cid => persons[cid] && !externalIds.has(cid));
      if (kids.length > 0) {
        childrenMap.set(id, kids);
      }
    }
  }

  // 4. 找根节点
  const referenced = new Set<string>();
  for (const kids of childrenMap.values()) {
    for (const kid of kids) referenced.add(kid);
  }
  // 根节点 = 不被任何人引用 且 非赘婿
  const rootIds = Object.keys(persons).filter(
    id => !referenced.has(id) && !externalIds.has(id)
  );
  rootIds.sort((a, b) => {
    const pa = persons[a], pb = persons[b];
    const gd = pa.generation - pb.generation;
    if (gd !== 0) return gd;
    return branchOrder(pa.branch) - branchOrder(pb.branch);
  });

  // 5. 递归构建子树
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
    const totalChildrenWidth = childTrees.reduce((sum, c) => sum + c.width, 0);
    const treeWidth = Math.max(SLOT_W, totalChildrenWidth);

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

    return { id, person: persons[id], children: childTrees, width: treeWidth, relX: parentRelX };
  }

  const trees = rootIds.map(id => buildSubTree(id));
  // 还有未访问的非赘婿节点算孤儿
  const orphanIds = Object.keys(persons).filter(
    id => !visited.has(id) && !externalIds.has(id)
  );

  // 6. 分配全局 X 坐标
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
    cursor += tree.width + GAP_X * 2;
  }

  // 孤立节点
  for (const id of orphanIds) {
    xMap.set(id, cursor + SLOT_W / 2);
    cursor += SLOT_W;
  }

  // 7. 赘婿 X 坐标 = 配偶 X + 卡片宽 + 间距
  for (const [spouseId, partnerId] of spouseMap.entries()) {
    const partnerX = xMap.get(partnerId);
    if (partnerX !== undefined) {
      xMap.set(spouseId, partnerX + CARD_W + SPOUSE_GAP);
    } else {
      xMap.set(spouseId, cursor + SLOT_W / 2);
      cursor += SLOT_W;
    }
  }

  // 8. 按世代分配统一 Y 坐标
  const allPersons = Object.values(persons);
  const genNumbers = [...new Set(allPersons.map(p => p.generation))].sort((a, b) => a - b);

  const genYMap = new Map<number, number>();
  const nodes = new Map<string, NodePosition>();
  const generations: LayoutResult['generations'] = [];
  let currentY = HEADER_H + TOP_PAD;

  for (const genNum of genNumbers) {
    genYMap.set(genNum, currentY);
    const genLabel = getGenLabel(genNum);
    const genPersons = allPersons
      .filter(p => p.generation === genNum)
      .sort((a, b) => (xMap.get(a.id) || 0) - (xMap.get(b.id) || 0));

    const positions: NodePosition[] = [];
    for (const person of genPersons) {
      const x = xMap.get(person.id) || 0;
      const isPhantom = person.id.startsWith('phantom_');
      const isSpouseOf = spouseMap.get(person.id);
      const pos: NodePosition = {
        id: person.id,
        x,
        y: currentY,
        generation: genNum,
        ...(isPhantom ? { isPhantom: true } : {}),
        ...(isSpouseOf ? { isSpouseOf } : {}),
      };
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

  // 9. 连线组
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

  // 10. 配偶横线
  const spouseLinks: SpouseLink[] = [];
  for (const [spouseId, partnerId] of spouseMap.entries()) {
    const sp = nodes.get(spouseId);
    const pp = nodes.get(partnerId);
    if (sp && pp) {
      spouseLinks.push({
        personX: pp.x + CARD_W / 2,
        spouseX: sp.x - CARD_W / 2,
        y: pp.y,
      });
    }
  }

  // 11. 总尺寸
  const allX = Array.from(nodes.values()).map(n => n.x);
  const maxX = Math.max(...allX, 0);
  const totalWidth = maxX + SLOT_W + PADDING_X + 40;
  const lastGen = generations[generations.length - 1];
  const totalHeight = (lastGen?.y ?? 0) + CARD_H + 80;

  return { nodes, connections, connectionGroups, spouseLinks, totalWidth, totalHeight, generations };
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
