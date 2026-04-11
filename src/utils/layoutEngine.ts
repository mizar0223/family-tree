// ============================================================
// 望月李氏家谱 · 树形布局引擎（传统世系表风格 v6）
// ============================================================
// v6: 过继关系统一紫色虚线（父子过继=短虚线，跨代过继=长虚线）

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
  isAdopted?: boolean;      // 过继关系（紫色虚线）
  isCrossGen?: boolean;     // 跨代过继（紫色长短交替虚线）
  isBirthParent?: boolean;  // 生父→过继子（灰色虚线）
}

/** 一个父节点到其所有子节点的连接组（用于画 T 形连线） */
export interface ConnectionGroup {
  groupKey: string;          // 唯一标识（用于 React key）
  parentId: string;          // 实际父节点 ID（用于可见性检查和偏移）
  parentX: number;
  parentBottomY: number;
  childrenX: number[];
  childrenTopY: number;
  childIds: string[];
  midY: number;
  isAdopted?: boolean;      // 整组是过继
  isCrossGen?: boolean;     // 跨代过继
}

/** 配偶连接（水平短线） */
export interface SpouseLink {
  personX: number;
  spouseX: number;
  y: number;    // 中心 Y
  spouseId?: string;   // 配偶节点 ID（有 personId 的配偶）
  spouseRole?: 'wife' | 'husband' | 'concubine'; // 配偶角色
}

/** 布局引擎返回值 */
export interface LayoutResult {
  nodes: Map<string, NodePosition>;
  connections: ConnectionLine[];
  connectionGroups: ConnectionGroup[];
  spouseLinks: SpouseLink[];
  allPersons: Record<string, Person>;  // 包含虚拟节点的完整人物表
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

const CARD_W = 120;   // 卡片宽度（必须与 theme.css --card-width 一致）
const CARD_H = 36;
const GAP_X = 28;
const GAP_Y = 56;
const HEADER_H = 180;
const GEN_LABEL_W = 72;
const PADDING_X = 30;
const TOP_PAD = 20;
const SLOT_W = CARD_W + GAP_X;
const SPOUSE_GAP = 28;  // 配偶卡片间距（与 GAP_X 一致）
const SIBLING_GAP = 16; // 同父兄弟子树之间的间隔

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
 * 
 * 核心算法（统一递归，无冲突）：
 *   1. 找脉系始祖（九世四脉各一人，有 fatherId 的）
 *   2. 找所有孤儿（无 fatherId、非始祖、非赘婿）
 *   3. 用 getOrCreatePhantom(branch, gen) 递归函数：
 *      - 该函数返回 branch+gen 这一代的虚拟节点 ID
 *      - 如果已存在则复用，否则新建
 *      - 新建时递归调用自身获取上一代虚拟节点作为 fatherId
 *      - 递归终止：到达九世时挂到脉系始祖下（成为始祖的子节点）
 *   4. 每个孤儿直接 fatherId = getOrCreatePhantom(branch, orphan.generation - 1)
 */
function injectPhantomNodes(
  persons: Record<string, Person>,
  minGen: number
): Record<string, Person> {
  const result = { ...persons };

  // 找赘婿 ID
  const externalIds = new Set(
    Object.keys(result).filter(id => result[id].isExternal)
  );

  // 找孤儿（无 fatherId、非始祖世代、非赘婿、非过继人物、非配偶节点）
  // 过继人物已有 fatherId 或 adoptedFatherId，不需要虚拟链条
  const orphans: Person[] = [];
  for (const [id, p] of Object.entries(result)) {
    if (!p.fatherId && p.generation > minGen && !externalIds.has(id) && !p.adoptedFatherId && !p.isSpouseNode) {
      orphans.push(p);
    }
  }

  if (orphans.length === 0) return result;

  // 找脉系始祖（九世四脉，有 fatherId 的）
  const branchRoots: Record<string, string> = {};
  for (const [id, p] of Object.entries(result)) {
    if (p.generation === 9 && p.fatherId) {
      branchRoots[p.branch] = id;
    }
  }

  // 辅助：添加 childId 到 parent 的 childIds
  function addChild(parentId: string, childId: string): void {
    const parent = result[parentId];
    if (!parent) return;
    const existing = parent.childIds || [];
    if (!existing.some(c => c.id === childId)) {
      result[parentId] = {
        ...parent,
        childIds: [...existing, { id: childId }],
      };
    }
  }

  // 十世单传：找各脉系在十世的主要男丁（gender=male 优先，避免把李景恬当叔脉单传）
  const branchTenthGen: Record<string, string> = {};
  for (const [id, p] of Object.entries(result)) {
    if (p.generation === 10 && p.fatherId && p.gender === 'male' && !id.startsWith('phantom_')) {
      const fatherBranch = result[p.fatherId]?.branch;
      if (fatherBranch && branchRoots[fatherBranch] && !branchTenthGen[fatherBranch]) {
        branchTenthGen[fatherBranch] = id;  // 优先取第一个男丁
      }
    }
  }

  /**
   * 获取或创建 branch 脉 gen 世的虚拟节点 ID。
   * 
   * 策略（修正版）：
   *   1. gen <= 9  → 返回脉系始祖
   *   2. gen == 10 → 返回十世真实人物（各脉单传）
   *   3. 该代已有同脉虚拟节点且已接入 → 直接复用
   *   4. 否则递归向上创建虚拟节点
   * 
   * 关键原则：虚拟节点永远只接入同脉的虚拟链条或十世/九世的真实人物，
   * 不会"共享"其他真实人物的父亲（因为我们不知道孤儿的真实血缘关系）。
   */
  function getOrCreatePhantom(branch: string, gen: number): string | null {
    // 到达九世 → 返回脉系始祖
    if (gen <= 9) {
      return branchRoots[branch] || null;
    }

    // 十世 → 各脉单传，直接返回真实的十世人物
    if (gen === 10) {
      return branchTenthGen[branch] || branchRoots[branch] || null;
    }

    // 检查是否已有同脉虚拟节点
    const phantomId = `phantom_${branch}_gen${gen}`;
    if (result[phantomId] && result[phantomId].fatherId) {
      return phantomId;
    }

    // 递归向上创建/获取上一代虚拟节点
    const fatherId = getOrCreatePhantom(branch, gen - 1);
    if (!fatherId) return null;

    // 如果虚拟节点已存在但没接入，补上 fatherId
    if (result[phantomId]) {
      result[phantomId] = { ...result[phantomId], fatherId };
      addChild(fatherId, phantomId);
      return phantomId;
    }

    // 创建新虚拟节点
    const charInfo = GEN_CHARS[gen];
    const phantomName = charInfo ? `李${charInfo.male}某` : `李某（${gen}世）`;

    result[phantomId] = {
      id: phantomId,
      name: phantomName,
      gender: 'male',
      generation: gen,
      branch: branch as Branch,
      status: 'unknown',
      isCore: false,
      specialTag: '身份未详',
      fatherId,
      childIds: [],
    };

    addChild(fatherId, phantomId);
    return phantomId;
  }

  // 为每个孤儿生成虚拟父节点链
  for (const orphan of orphans) {
    const parentGen = orphan.generation - 1;
    const phantomParentId = getOrCreatePhantom(orphan.branch, parentGen);
    if (!phantomParentId) continue;

    // 孤儿挂到虚拟父节点
    result[orphan.id] = { ...result[orphan.id], fatherId: phantomParentId };
    addChild(phantomParentId, orphan.id);
  }

  return result;
}

// ---------- 赘婿/配偶节点处理 ----------

/**
 * 找出所有配偶节点（赘婿 isExternal + 独立档案配偶 isSpouseNode），
 * 返回 spouseNodeId → 李氏成员Id 的映射
 */
function findSpouseMapping(persons: Record<string, Person>): Map<string, string> {
  const map = new Map<string, string>();

  for (const [id, p] of Object.entries(persons)) {
    // 旧逻辑：赘婿（isExternal）通过 spouses[0].name 反查
    if (p.isExternal && p.spouses && p.spouses.length > 0) {
      const spouseName = p.spouses[0].name;
      const spouseEntry = Object.entries(persons).find(
        ([, sp]) => sp.name === spouseName
      );
      if (spouseEntry) {
        map.set(id, spouseEntry[0]);
      }
    }
    // 新逻辑：独立档案配偶节点（isSpouseNode）通过 spouseOfId 直接关联
    if (p.isSpouseNode && p.spouseOfId && persons[p.spouseOfId]) {
      map.set(id, p.spouseOfId);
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
  //    对于过继人物：使用 adoptedFatherId 作为树形关系（而非生父 fatherId）
  //    所有子节点（含过继）都参与布局计算
  const childrenMap = new Map<string, string[]>();
  const adoptedChildIds = new Set<string>(); // 过继的子节点 ID
  const crossGenAdoptions = new Set<string>(); // 跨代过继的子节点 ID

  for (const [id, person] of Object.entries(persons)) {
    if (externalIds.has(id)) continue; // 赘婿不参与父子树
    if (person.childIds && person.childIds.length > 0) {
      const kids = person.childIds
        .map(c => c.id)
        .filter(cid => persons[cid] && !externalIds.has(cid));
      if (kids.length > 0) {
        // 检测每个子节点是否为过继
        for (const kid of kids) {
          const childPerson = persons[kid];
          const isAdopted = person.childIds.find(c => c.id === kid)?.isAdopted;
          if (isAdopted || childPerson?.adoptedFatherId === id) {
            adoptedChildIds.add(kid);
            // 跨代：世代差 > 1
            if (childPerson && Math.abs(childPerson.generation - person.generation) > 1) {
              crossGenAdoptions.add(kid);
            }
          }
        }
        childrenMap.set(id, kids);
      }
    }
  }

  // 对于有 adoptedFatherId 但还没被 childrenMap 包含的人物（如李渊蛟在李尺泾下）
  // 确保 adoptedFatherId 的 childrenMap 包含此人
  for (const [id, person] of Object.entries(persons)) {
    if (person.adoptedFatherId && persons[person.adoptedFatherId]) {
      const afId = person.adoptedFatherId;
      adoptedChildIds.add(id);
      if (Math.abs(person.generation - persons[afId].generation) > 1) {
        crossGenAdoptions.add(id);
      }
      // 确保 adoptedFather 的 childrenMap 包含此 id
      const existing = childrenMap.get(afId) || [];
      if (!existing.includes(id)) {
        childrenMap.set(afId, [...existing, id]);
      }
      // 如果此人也在生父的 childrenMap 里，且生父≠嗣父，从生父映射中移除
      // 以免在树形结构中出现两次
      if (person.fatherId && person.fatherId !== afId) {
        const bioKids = childrenMap.get(person.fatherId);
        if (bioKids) {
          const filtered = bioKids.filter(k => k !== id);
          if (filtered.length > 0) {
            childrenMap.set(person.fatherId, filtered);
          } else {
            childrenMap.delete(person.fatherId);
          }
        }
      }
    }
  }

  // 4. 找根节点
  // 4a. 先把跨代过继子节点移到 childrenMap 末尾（视觉上排最右，避免连线穿越）
  for (const [parentId, kids] of childrenMap.entries()) {
    const crossKids = kids.filter(k => crossGenAdoptions.has(k));
    if (crossKids.length > 0 && crossKids.length < kids.length) {
      const normalKids = kids.filter(k => !crossGenAdoptions.has(k));
      childrenMap.set(parentId, [...normalKids, ...crossKids]);
    }
  }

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

  // 5. 构建赘婿的反向映射：被配偶的ID → [配偶节点ID列表]（支持多配偶）
  // 排列顺序：正妻(wife)优先，妾室(concubine)依次向外，赘婿(husband)最后
  const hasSpouseMap = new Map<string, string[]>();
  for (const [spouseId, partnerId] of spouseMap.entries()) {
    const existing = hasSpouseMap.get(partnerId) || [];
    existing.push(spouseId);
    hasSpouseMap.set(partnerId, existing);
  }
  // 对每个李氏成员的配偶列表按角色排序：wife → concubine → husband
  const roleOrder = (id: string): number => {
    const p = persons[id];
    if (!p) return 99;
    if (p.isExternal) return 2; // 赘婿
    const role = p.spouseRole;
    if (role === 'wife') return 0;
    if (role === 'concubine') return 1;
    return 2;
  };
  for (const [partnerId, spouseIds] of hasSpouseMap.entries()) {
    spouseIds.sort((a, b) => roleOrder(a) - roleOrder(b));
    hasSpouseMap.set(partnerId, spouseIds);
  }

  // 计算节点自身占用宽度（含所有配偶卡片）
  // 仅用于叶子节点或子树宽度的初始估算；
  // 当节点有子节点时，buildSubTree 末尾会用真实 relX 重新修正 treeWidth。
  function selfWidth(id: string): number {
    const spouseCount = hasSpouseMap.get(id)?.length ?? 0;
    const extraForSpouses = spouseCount > 0 ? spouseCount * (CARD_W + SPOUSE_GAP) : 0;
    return SLOT_W + extraForSpouses;
  }

  // 6. 递归构建子树
  const visited = new Set<string>();

  function buildSubTree(id: string): SubTree {
    const myWidth = selfWidth(id);
    const myRelX = SLOT_W / 2; // 自身中心（不含配偶偏移）

    if (visited.has(id)) {
      return { id, person: persons[id], children: [], width: myWidth, relX: myRelX };
    }
    visited.add(id);

    const kids = childrenMap.get(id) || [];
    if (kids.length === 0) {
      return { id, person: persons[id], children: [], width: myWidth, relX: myRelX };
    }

    const childTrees = kids.map(kid => buildSubTree(kid));
    const gaps = childTrees.length > 1 ? (childTrees.length - 1) * SIBLING_GAP : 0;
    const totalChildrenWidth = childTrees.reduce((sum, c) => sum + c.width, 0) + gaps;
    let treeWidth = Math.max(myWidth, totalChildrenWidth);

    const childGroupLeft = (treeWidth - totalChildrenWidth) / 2;
    let acc = childGroupLeft;
    const childCenters: number[] = [];
    for (let i = 0; i < childTrees.length; i++) {
      childCenters.push(acc + childTrees[i].relX);
      acc += childTrees[i].width;
      if (i < childTrees.length - 1) acc += SIBLING_GAP;
    }

    const firstCenter = childCenters[0];
    const lastCenter = childCenters[childCenters.length - 1];
    const parentRelX = (firstCenter + lastCenter) / 2;

    // 修正 treeWidth：当节点有配偶时，配偶卡片排在 parentRelX 右侧，
    // 实际右边缘可能超出按子节点宽度算出的 treeWidth，需要扩展。
    const spouseCount = hasSpouseMap.get(id)?.length ?? 0;
    if (spouseCount > 0) {
      // 最后一个配偶卡片右边缘（相对子树左边缘）+ SPOUSE_GAP 作为右侧留白
      const spouseRightEdge = parentRelX
        + CARD_W / 2                              // 李氏成员右边缘
        + SPOUSE_GAP                              // 李氏成员与第1个配偶之间的间距
        + (spouseCount - 1) * (CARD_W + SPOUSE_GAP) // 中间配偶占用
        + CARD_W                                  // 最后一个配偶卡片宽度
        + SPOUSE_GAP;                             // 最后一个配偶卡片右侧留白
      if (spouseRightEdge > treeWidth) {
        treeWidth = spouseRightEdge;
      }
    }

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
      const gaps = node.children.length > 1 ? (node.children.length - 1) * SIBLING_GAP : 0;
      const totalChildrenWidth = node.children.reduce((s, c) => s + c.width, 0) + gaps;
      const childGroupLeft = (node.width - totalChildrenWidth) / 2;

      let childCursor = treeLeft + childGroupLeft;
      for (let i = 0; i < node.children.length; i++) {
        assignGlobalX(node.children[i], childCursor);
        childCursor += node.children[i].width;
        if (i < node.children.length - 1) childCursor += SIBLING_GAP;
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

  // 7. 配偶节点 X 坐标 = 李氏成员 X + CARD_W/2 + SPOUSE_GAP + 依次偏移
  //    多配偶按排序后的顺序从左到右（紧靠李氏成员右侧起）
  for (const [partnerId, spouseIds] of hasSpouseMap.entries()) {
    const partnerX = xMap.get(partnerId);
    if (partnerX !== undefined) {
      for (let i = 0; i < spouseIds.length; i++) {
        // 第 i 个配偶的中心 X = 李氏成员中心 + CARD_W/2 + SPOUSE_GAP + i*(CARD_W+SPOUSE_GAP) + CARD_W/2
        const spouseX = partnerX + CARD_W / 2 + SPOUSE_GAP + i * (CARD_W + SPOUSE_GAP) + CARD_W / 2;
        xMap.set(spouseIds[i], spouseX);
      }
    } else {
      for (const sid of spouseIds) {
        xMap.set(sid, cursor + SLOT_W / 2);
        cursor += SLOT_W;
      }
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
      const isSpouseOf = spouseMap.get(person.id); // 赘婿或配偶节点 → 所属李氏成员 ID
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
  //    核心逻辑：
  //    - 所有子节点（含过继）都参与布局（childrenMap）
  //    - 过继子节点（adoptedChildIds）用紫色虚线
  //    - 跨代过继子节点（crossGenAdoptions）不参与 T 形横线组，走独立直连虚线
  //    - 父子过继（如李赴潮 gen12→gen11）参与 T 形横线组，但标记 isAdopted
  //    - 非过继子节点正常 T 形实线
  const connectionGroups: ConnectionGroup[] = [];
  const connections: ConnectionLine[] = [];

  for (const [parentId, kidIds] of childrenMap.entries()) {
    const parentPos = nodes.get(parentId);
    if (!parentPos) continue;

    const validKids = kidIds.filter(kid => nodes.has(kid));
    if (validKids.length === 0) continue;

    const parentBottomY = parentPos.y + CARD_H / 2;

    // 分离：T 形连线组（非过继 + 父子过继）vs 跨代过继（独立虚线直连）
    const tGroupKids: string[] = [];
    const crossGenKids: string[] = [];

    for (const kid of validKids) {
      if (crossGenAdoptions.has(kid)) {
        crossGenKids.push(kid);
      } else {
        tGroupKids.push(kid);
      }
    }

    // T 形连线组：同世代共享 T 形横线
    // 过继子节点（非跨代，如李赴潮）也参与，但整组标记 isAdopted
    if (tGroupKids.length > 0) {
      const genGroups = new Map<number, string[]>();
      for (const kid of tGroupKids) {
        const kidGen = nodes.get(kid)!.generation;
        if (!genGroups.has(kidGen)) genGroups.set(kidGen, []);
        genGroups.get(kidGen)!.push(kid);
      }

      for (const [, genKids] of genGroups.entries()) {
        const childPositions = genKids.map(kid => nodes.get(kid)!);
        const childrenTopY = Math.min(...childPositions.map(cp => cp.y - CARD_H / 2));
        const midY = (parentBottomY + childrenTopY) / 2;

        // 检测这组连线是否包含过继
        const allAdopted = genKids.every(k => adoptedChildIds.has(k));

        connectionGroups.push({
          groupKey: `${parentId}_gen${genKids[0]}`,
          parentId,
          parentX: parentPos.x,
          parentBottomY,
          childrenX: childPositions.map(cp => cp.x),
          childrenTopY,
          childIds: genKids,
          midY,
          ...(allAdopted ? { isAdopted: true } : {}),
        });

        for (const kid of genKids) {
          const childPos = nodes.get(kid)!;
          const isAdopted = adoptedChildIds.has(kid);
          connections.push({
            id: `${parentId}_${kid}`,
            parentId,
            childId: kid,
            x1: parentPos.x,
            y1: parentBottomY,
            x2: childPos.x,
            y2: childPos.y - CARD_H / 2,
            ...(isAdopted ? { isAdopted: true } : {}),
          });
        }
      }
    }

    // 跨代过继：独立虚线直连（不参与 T 形横线）
    for (const kid of crossGenKids) {
      const childPos = nodes.get(kid)!;
      connections.push({
        id: `${parentId}_${kid}`,
        parentId,
        childId: kid,
        x1: parentPos.x,
        y1: parentBottomY,
        x2: childPos.x,
        y2: childPos.y - CARD_H / 2,
        isAdopted: true,
        isCrossGen: true,
      });
    }
  }

  // 9b. 生父→过继子的灰色虚线（用于显示双重关系）
  for (const [id, person] of Object.entries(persons)) {
    if (person.adoptedFatherId && person.fatherId && person.fatherId !== person.adoptedFatherId) {
      const bioParentPos = nodes.get(person.fatherId);
      const childPos = nodes.get(id);
      if (bioParentPos && childPos) {
        connections.push({
          id: `bio_${person.fatherId}_${id}`,
          parentId: person.fatherId,
          childId: id,
          x1: bioParentPos.x,
          y1: bioParentPos.y + CARD_H / 2,
          x2: childPos.x,
          y2: childPos.y - CARD_H / 2,
          isBirthParent: true,
        });
      }
    }
  }

  // 10. 配偶横线（婚姻线）
  //     赘婿：李氏女右边缘 → 赘婿左边缘
  //     正妻/妾室：李氏男右边缘 → 配偶左边缘（多配偶依次串联）
  const spouseLinks: SpouseLink[] = [];
  for (const [partnerId, spouseIds] of hasSpouseMap.entries()) {
    const pp = nodes.get(partnerId);
    if (!pp) continue;
    for (let i = 0; i < spouseIds.length; i++) {
      const sid = spouseIds[i];
      const sp = nodes.get(sid);
      if (!sp) continue;
      const spPerson = persons[sid];
      // 连线起点：前一个卡片右边缘（第一个是李氏成员，后续是前一个配偶）
      const fromX = i === 0
        ? pp.x + CARD_W / 2
        : (nodes.get(spouseIds[i - 1])?.x ?? pp.x) + CARD_W / 2;
      spouseLinks.push({
        personX: fromX,
        spouseX: sp.x - CARD_W / 2,
        y: pp.y,
        spouseId: sid,
        spouseRole: spPerson?.isExternal ? 'husband' : (spPerson?.spouseRole ?? 'wife'),
      });
    }
  }

  // 11. 总尺寸
  const allX = Array.from(nodes.values()).map(n => n.x);
  const maxX = Math.max(...allX, 0);
  const totalWidth = maxX + SLOT_W + PADDING_X + 40;
  const lastGen = generations[generations.length - 1];
  const totalHeight = (lastGen?.y ?? 0) + CARD_H + 80;

  return { nodes, connections, connectionGroups, spouseLinks, allPersons: persons, totalWidth, totalHeight, generations };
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
