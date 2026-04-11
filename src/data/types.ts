// ============================================================
// 望月李氏家谱 · 类型定义系统
// ============================================================

/** 修为境界枚举（从低到高） */
export enum Realm {
  MORTAL = '凡人',
  TAI_XI = '胎息',
  LIAN_QI = '练气',
  ZHU_JI = '筑基',
  ZI_FU = '紫府', // 紫府真人
}

/** 境界等级数值（用于排序/筛选） */
export const REALM_ORDER: Record<Realm, number> = {
  [Realm.MORTAL]: 0,
  [Realm.TAI_XI]: 1,
  [Realm.LIAN_QI]: 2,
  [Realm.ZHU_JI]: 3,
  [Realm.ZI_FU]: 4,
};

/** 性别 */
export type Gender = 'male' | 'female';

/** 脉系（四脉） */
export type Branch = 'bo' | 'zhong' | 'shu' | 'ji';

/** 脉系中文显示名 */
export const BRANCH_LABELS: Record<Branch, string> = {
  bo: '伯脉',
  zhong: '仲脉',
  shu: '叔脉',
  ji: '季脉',
};

/** 脉系颜色 token */
export const BRANCH_COLORS: Record<Branch, string> = {
  bo: '#4a6fa5',   // 伯脉·青蓝
  zhong: '#5a7a6a', // 仲脉·翠绿
  shu: '#8b3a3a',   // 叔脉·烈焰赤金
  ji: '#3a4a6a',    // 季脉·暗靛青
};

/** 人物状态 */
export type PersonStatus = 'alive' | 'deceased' | 'unknown';

/** 字辈信息 */
export interface GenerationChar {
  generation: number;    // 世代数（7-17）
  male: string;          // 男丁字辈字
  female: string;        // 女丁字辈字
  label: string;         // 显示标签，如"十世·玄景"
}

/** 配偶信息 */
export interface Spouse {
  name: string;
  role: 'wife' | 'husband' | 'concubine'; // 正妻 / 赘婿 / 妾室
  note?: string;
  personId?: string;  // 关联独立配偶档案的 Person ID（有值则在树上渲染卡片）
}

/** 子嗣引用 */
export interface ChildRef {
  id: string;
  birthOrder?: number;  // 排行（嫡长=1, 嫡次=2...）
  isAdopted?: boolean;   // 是否过继入此支
}

/** 修行档案 */
export interface CultivationProfile {
  realm: Realm;           // 当前境界
  subLevel?: string;      // 细分层级，如"前期"/"中期"/"后期"/"巅峰"
  technique?: string[];   // 主修功法
  fairyBase?: string;     // 仙基
  divineAbility?: string; // 命神通
  baiLu?: string;         // 白箓
  huiLu?: string;         // 灰箓
  artifact?: string;      // 法器/法宝
  swordIntent?: string;   // 剑意
  swordElement?: string;  // 剑元
}

/** 人物核心数据 */
export interface Person {
  id: string;             // 唯一标识，如 "gen9_lityanghu"
  name: string;           // 姓名
  gender: Gender;
  generation: number;     // 世代（7-17）
  char?: string;          // 字辈字（玄/景/渊/清 等）
  branch: Branch;         // 所属脉系

  // 血缘关系
  fatherId?: string;      // 生父 ID
  motherName?: string;    // 母亲姓名
  adoptedFatherId?: string; // 过继后的嗣父 ID
  spouses?: Spouse[];
  childIds?: ChildRef[];

  // 设定
  cultivation?: CultivationProfile;
  title?: string[];       // 称号/别名（可多个）
  daoName?: string;       // 道号
  aliases?: string[];     // 化名/曾用名

  // 叙事
  status: PersonStatus;   // 存亡状态
  ending?: string;        // 结局描述
  notes?: string;         // 备注/关键事迹（支持多段落）
  isCore?: boolean;       // 是否核心人物（有完整传记）

  // 特殊标记
  isAdoptedInto?: Branch; // 从其他脉过继到当前脉
  isExternal?: boolean;   // 外姓人物（赘婿等）
  isSpouseNode?: boolean; // 配偶节点（非李氏家族成员，通过 personId 关联）
  spouseRole?: 'wife' | 'husband' | 'concubine'; // 配偶节点的角色（正妻/赘婿/妾室）
  spouseOfId?: string;    // 配偶节点所属的李氏成员 ID
  specialTag?: string;    // 特殊标签（如"身份未详"）
}

/** 世代数据（该代所有人物的有序列表） */
export interface GenerationData {
  generation: number;
  label: string;           // 如 "七世"
  charInfo?: GenerationChar;
  persons: Person[];
}

/** 家谱元信息 */
export interface GenealogyMeta {
  title: string;
  source: string;
  poem: string;            // 完整字辈诗诀
  generations: GenerationChar[];
  branches: Branch[];
  totalPersons: number;
}

/** 完整家谱数据 */
export interface GenealogyData {
  meta: GenealogyMeta;
  persons: Record<string, Person>;  // 以 ID 为 key 的扁平字典
  generations: GenerationData[];
}

// ============================================================
// 筛选状态类型
// ============================================================
export interface FilterState {
  branch: Branch | 'all';
  gender: 'all' | 'male' | 'female';
  realm: Realm | 'all';
  status: 'all' | 'alive' | 'deceased';
  searchQuery: string;
}

/** 默认筛选状态 */
export const DEFAULT_FILTERS: FilterState = {
  branch: 'all',
  gender: 'all',
  realm: 'all',
  status: 'all',
  searchQuery: '',
};

// re-export 布局类型（供组件统一从 types 导入）
export type { NodePosition, ConnectionLine, ConnectionGroup, SpouseLink } from '../utils/layoutEngine';
