# 望月李氏家谱 · Genealogy App

> 《接引法》设定下望月李氏七世至十七世家族树形可视化 Web 应用。仙侠古风交互式族谱。

---

## 一、项目概览

| 项目 | 内容 |
|------|------|
| 技术栈 | React 19.2 + TypeScript 6.0 + Vite 8.0（纯前端静态页面） |
| UI 方案 | 无第三方组件库，全部手写 CSS 组件 |
| 数据规模 | 74 人 / 11 代（七世 ~ 十七世） / 四脉（伯仲叔季） |
| 代码量 | 约 3,620 行（TSX/TS/CSS 合计） |
| 当前版本 | v2.4.1（折叠紧凑布局） |
| 分支策略 | main（稳定版） / v2（开发分支，竖向传统世系表） |

### 功能清单

- 竖向传统世系表布局，绝对定位节点 + SVG 连线层
- T 形父子连线组（多子共享横杠）
- 虚拟父节点自动注入（无 fatherId 的孤儿接入主树）
- 过继关系统一紫色虚线（父子过继 / 跨代过继 / 生父灰色虚线）
- 赘婿配偶并排显示 + 配偶横线
- 缩起/全展开双模式（默认缩起到十世）
- 脉系、性别、境界、存亡四维筛选
- 人物名/称号/字辈搜索
- hover 血脉路径高亮（祖先+子孙对齐重排）
- 点击弹出详情面板（修行档案、血缘关系、结局备注）
- 字辈诗诀横幅（可展开对照表）

---

## 二、项目结构

```
genealogy-app/
├── index.html                      # 入口 HTML（中文 lang=zh-CN）
├── package.json                    # 依赖与脚本
├── tsconfig.json                   # TypeScript 编译配置
├── vite.config.ts                  # Vite 构建配置
│
├── src/
│   ├── main.tsx                    # [9 行] React 入口（StrictMode）
│   ├── App.tsx                     # [557 行] ★ 主应用组件（状态管理、渲染编排、交互逻辑）
│   ├── index.css                   # [111 行] 全局基础样式
│   │
│   ├── data/
│   │   └── types.ts               # [164 行] ★ 类型系统（Person/GenealogyData/Realm/Branch/FilterState 等）
│   │   └── genealogy.json         # 家谱原始数据（74 人完整 JSON）
│   │
│   ├── utils/
│   │   └── layoutEngine.ts        # [664 行] ★★★ 布局引擎核心（坐标计算、虚拟节点注入、连线生成）
│   │
│   ├── components/
│   │   ├── PersonCard.tsx          # [112 行] 人物卡片组件（脉系色条 + 境界徽章 + 折叠标记）
│   │   ├── ConnectionLines.tsx     # [282 行] SVG 连线层（T 形组 / 过继虚线 / 生父线 / 配偶线）
│   │   ├── DetailPanel.tsx         # [258 行] 详情面板（点击弹窗：档案 / 血缘 / 结局 / 导航）
│   │   ├── Toolbar.tsx             # [106 行] 工具栏（脉系 Tab + 筛选下拉 + 搜索框 + 模式切换 + 统计）
│   │   ├── PoemBanner.tsx          # [69 行]  字辈诗诀横幅（点击展开对照表）
│   │   ├── FamilyTreeNode.tsx      # [83 行]  ⚠️ 遗留组件（v1 递归树，当前未使用）
│   │   └── GenerationRow.tsx       # [85 行]  ⚠️ 遗留组件（v1 世代行容器，当前未使用）
│   │
│   ├── styles/
│   │   ├── theme.css              # [140 行] 设计系统（CSS 变量 / 全局重置 / 宣纸背景 / 滚动条 / 字体引入）
│   │   ├── tree.css               # [85 行]  树形画布容器 / 节点定位 / 世代标签
│   │   ├── card.css               # [241 行] 人物卡片样式（脉系色条 / 性别差异 / 金边紫光 / 已故 / 虚拟节点）
│   │   ├── panel.css              # [346 行] 详情面板样式（遮罩层 / 分区布局 / 关系网格 / 修行表格）
│   │   ├── toolbar.css            # [180 行] 工具栏样式（Tab 切换 / 下拉选择 / 搜索框 / 徽章 / 按钮）
│   │   └── poem.css              # [127 行] 诗诀横幅样式（字符动画 / 对照表 / 展开/收起过渡）
│   │
│   ├── hooks/                     # （空目录，预留自定义 hooks 位置）
│   └── assets/                    # 静态资源（如有）
```

> 注：`FamilyTreeNode.tsx` 和 `GenerationRow.tsx` 是 v1 迭代遗留的递归渲染方案，已被 App.tsx 内的扁平渲染替代，但文件保留在项目中。

---

## 三、架构详解

### 3.1 数据流总览

```
genealogy.json (原始数据)
    ↓ import
App.tsx (主组件)
    ├─→ computeLayout() → LayoutResult (布局引擎一次性计算)
    │       ├─ nodes: Map<id, NodePosition>        // 全部节点的 x,y 坐标
    │       ├─ connections: ConnectionLine[]         // 单条连线数据
    │       ├─ connectionGroups: ConnectionGroup[]   // T 形连线组（一父→多子）
    │       ├─ spouseLinks: SpouseLink[]            // 配偶横线
    │       ├─ allPersons: Record<string, Person>    // 含虚拟节点的完整人物表
    │       ├─ totalWidth / totalHeight              // 画布尺寸
    │       └─ generations: []                       // 世代标签信息
    │
    ├─ hiddenInCompactMode (useMemo) → Set<id>       // 折叠模式下应隐藏的节点
    ├─ visibleIds (useMemo) → Set<id>                 // 最终可见节点（筛选 × 折叠 × 搜索）
    ├─ bloodlinePath (useMemo) → Set<id>             // hover 时血脉高亮路径
    ├─ hoverOffsets (useMemo) → Map<id, {dx,dy}>    // hover 时局部树对齐偏移
    └─ compactLayout (useMemo) → {newXMap, width}    // 折叠模式紧凑坐标
```

### 3.2 核心模块说明

#### A. 布局引擎 `layoutEngine.ts`（664 行）

**职责**：接收原始人物数据，输出所有节点的像素坐标和连线数据。

**算法流程（11 步）**：

1. 找最小世代（入口参数）
2. **注入虚拟父节点** `injectPhantomNodes()` — 为孤儿（无 fatherId 的非始祖人物）自动创建虚拟父链接入主树
3. **赘婿映射** `findSpouseMapping()` — 识别 isExternal 人物的配偶关系
4. **构建父→子映射** — 区分正常子女 / 过继子女 / 跨代过继；从生父 childrenMap 中移除已过继到嗣父的子节点
5. **找根节点** — 不被任何人引用且非赘婿的人物
6. **赘婿反向映射** — 配偶 ID → 赘婿 ID
7. **递归构建子树** `buildSubTree()` — 自底向上计算每个子树的宽度和相对 X 中心
8. **分配全局 X 坐标** `assignGlobalX()` — 从左到右排列各子树，分配最终 x
9. **赘婿 X 坐标** = 配偶 X + CARD_W + SPOUSE_GAP
10. **按世代分配 Y 坐标** — 每代统一 y 值（HEADER_H + gen_index * (CARD_H + GAP_Y)）
11. **连线计算** — T 形连线组 / 跨代过继独立虚线 / 生父灰色虚线 / 配偶横线

**关键常量**：

| 常量 | 值 | 说明 |
|------|-----|------|
| `CARD_W` | 120px | 卡片宽度（必须与 theme.css --card-width 同步） |
| `CARD_H` | 36px | 卡片高度 |
| `GAP_X` | 28px | 兄弟节点水平间距 |
| `GAP_Y` | 56px | 世代间垂直间距 |
| `SIBLING_GAP` | 16px | 同父兄弟子树额外间隔 |
| `SPOUSE_GAP` | 28px | 配偶间距 |
| `PADDING_X` | 30px | 左边距（给世代标签留空） |
| `GEN_LABEL_W` | 72px | 世代标签宽度 |
| `HEADER_H` | 180px | 头部区域高度 |

**虚拟节点规则**：
- 孤儿（无 fatherId、非始祖、非赘婿、无 adoptedFatherId）触发虚拟链条生成
- 虚拟节点 ID 格式：`phantom_{branch}_gen{generation}`
- 虚拟链条在同脉内部递归向上构建，gen ≤ 9 接入脉系始祖，gen === 10 复用真实十世人物
- 虚拟节点名字格式：`李{字辈}某`（如 `李渊某`），specialTag 为 `"身份未详"`

#### B. 主应用 `App.tsx`（557 行）

**职责**：状态管理、视图模式切换、筛选逻辑、hover 交互、节点渲染编排。

**状态变量**：

| 状态 | 类型 | 默认值 | 用途 |
|------|------|--------|------|
| `selectedId` | string \| null | null | 当前选中人物 ID（打开详情面板） |
| `hoveredId` | string \| null | null | hover 目标（触发血脉高亮） |
| `filters` | FilterState | DEFAULT_FILTERS | 四维筛选条件 |
| `viewMode` | 'full' \| 'compact' | 'compact' | 展开模式 |
| `expandedBranches` | Set\<string\> | ∅ | 折叠模式下显式展开的分支 ID |

**关键 useMemo/callBack**：

- `descendantCountMap` — 每个节点的后代总数（用于折叠计数显示）
- `hiddenInCompactMode` — 折叠模式下应隐藏的节点集合（gen > 10 且不在 expandedBranches 中）
- `visibleIds` — 最终可见节点集合（折叠隐藏 × 脉系筛选 × 性别 × 境界 × 搜索）
- `bloodlinePath` — 从 hoveredId 向上追溯所有父亲 + 向下递归所有子孙
- `hoverOffsets` — hover 时局部树对齐偏移量（子孙以 hover 节点为中心重新排列；祖先垂直对齐；过继双父分叉）
- `compactLayout` — 按代分组可见节点，每代从左紧密排列新 x 坐标（消除隐藏节点空位）
- `getNodeX(id)` — 双模式取 x 坐标（compact 用 newXMap，full 用原始 layout）

**折叠模式逻辑**：
- 默认 `COMPACT_MAX_GEN = 10`（十世及以前始终可见）
- gen > 10 的节点默认隐藏，除非其祖先 ID 在 `expandedBranches` 中
- `isExplicitlyExpanded(id)` 只检查 `expandedBranches` 显式集合（不再混淆"自身可见"和"后代展开"两个维度）
- 卡片上显示 `▾ +N` 折叠徽章，点击 toggle 展开该分支

#### C. 连线层 `ConnectionLines.tsx`（282 行）

**职责**：SVG 渲染所有连接线，支持 hover 偏移、紧凑坐标、血脉高亮。

**连线类型及视觉规范**：

| 类型 | 颜色 | 线型 | 触发条件 |
|------|------|------|----------|
| 正常父子 T 形线 | #888 灰色 | 实线 1px | 非过继的标准父子关系 |
| 过继父子（同代） | #9a6fbf 紫色 | 虚线 `6 4` | childIds 中 isAdopted=true |
| 跨代过继 | #9a6fbf 紫色 | 虚线 `8 4 2 4` | 世代差 > 1，不参与 T 形横线 |
| 生父 → 过继子 | #aaa 浅灰 | 虚线 `3 3` | 默认隐藏，hover 或血脉高亮时显示 |
| 配偶横线 | #b8963a 金色 | 虚线 `4 3` | 赘婿与其配偶之间 |

**坐标变换管线**：
```
layout 原始坐标 → getX() 检查 compactNodeXMap → 如有则用紧凑坐标替换
                → offsetX() 检查 nodeOffsets → 加上 hover 对齐偏移
                → 最终 SVG path 坐标
```

#### D. 其他组件

| 组件 | 行数 | 职要 | Props 要点 |
|------|------|------|------------|
| `PersonCard` | 112 | 人物卡片 UI | person / isSelected / isDimmed / isBloodlineHighlight / isPhantom / hasCollapsedChildren / collapsedDescendantCount |
| `DetailPanel` | 258 | 点击弹出的详情面板 | person(可null) / allPersons / onClose / onNavigate；内含 RelationItem / RelatedPersons 子组件 |
| `Toolbar` | 106 | 筛选+搜索+统计+模式切换 | filters / onFiltersChange / totalPersons / visibleCount / viewMode / onViewModeChange |
| `PoemBanner` | 69 | 字辈诗诀展示横幅 | poem?（可选）；内置 PAIRS 对照表 |

### 3.3 类型系统 `types.ts`（164 行）

**核心类型层次**：

```
GenealogyData           ← 顶层结构
  ├─ meta: GenealogyMeta     (title/poem/generations/totalPersons)
  ├─ persons: Record<string, Person>
  └─ generations: GenerationData[]

Person                   ← 人物实体（最复杂类型）
  ├─ id / name / gender / generation / char / branch
  ├─ 血缘: fatherId / motherName / adoptedFatherId / spouses / childIds
  ├─ 设定: cultivation(CultivationProfile) / title / daoName / aliases
  ├─ 叙事: status / ending / notes / isCore
  └─ 特殊: isAdoptedInto / isExternal / specialTag

CultivationProfile       ← 修行档案
  └─ realm / subLevel / technique / fairyBase / divineAbility / baiLu / huiLu / artifact / swordIntent / swordElement

FilterState              ← 筛选状态
  └─ branch / gender / realm / status / searchQuery
```

**枚举与常量**：
- `Realm`: MORTAL / TAI_XI / LIAN_QI / ZHU_JI / ZI_FU（凡人 → 紫府五阶）
- `Branch`: bo(伯) / zhong(仲) / shu(叔) / ji(季)
- `BRANCH_COLORS`: 各脉系主题色
- `REALM_ORDER`: 境界数值排序
- `DEFAULT_FILTERS`: 全部选中初始状态

### 3.4 样式体系

**设计风格**：仙侠古风 + 宣纸底色，传统简洁。

**CSS 变量体系（theme.css）**：
- 背景层级：`--bg-primary`(#f8f3ea 宣纸白) / `--bg-secondary` / `--bg-card` / `--bg-panel`
- 文字层级：`--text-primary`(#2a2520) / `--secondary` / `--muted`
- 性别配色：男青蓝(#3a5a7a) / 女绛红(#a04a4a)
- 脉系强调色：伯#4a6fa5 / 仲#5a7a6a / 叔#8b3a3a / 季#3a4a6a
- 特殊状态：紫府紫#6a4a9a / 核心金#b8923a / 已故透明
- 阴影系统：sm / md / lg / gold-glow / purple-glow
- 动画曲线：`--ease-out`(cubic-bezier 0.16,1,0.3,1) / `--ease-spring` / 三档 duration
- 字体：标题用 Ma Shan Zheng（手写楷体），正文用 Noto Serif SC（宋体）

**字体加载**：通过 Google Fonts 引入 Ma Shan Zheng 和 Noto Serif SC。

---

## 四、已知问题与技术债务

### 4.1 遗留组件（可清理）
- `src/components/FamilyTreeNode.tsx`（83行）— v1 递归树方案，已被扁平渲染替代
- `src/components/GenerationRow.tsx`（85行）— v1 世代行容器，同样未被引用

### 4.2 尺寸同步风险点
`CARD_W` 和 `CARD_H` 在三处独立定义，必须保持一致：
- `src/utils/layoutEngine.ts` L72-73（布局计算）
- `src/App.tsx` L25-26（渲染定位）
- `src/styles/theme.css` L69-70（CSS 卡片尺寸）

修改任何一处时必须同步其余两处。

### 4.3 历史Bug记录（2026-04-11）
| 编号 | 问题 | 根因 | 教训 |
|------|------|------|------|
| ERR-001 | TDZ 白屏 | useCallback 引用了 const 声明在其后的变量 | JS 暂时性死区(TDZ)：const/let 声明前访问抛 ReferenceError |
| ERR-002 | 折叠不生效 | `isExpanded()` 把 gen≤10 当"已展开"，导致 shouldHide 误判 | "节点自身可见" ≠ "节点的后代应展开" |
| ERR-003 | 紧凑布局白屏 | `let x` 在 for-of 循环内声明，return 在循环外引用 | 块级作用域变量不可跨块访问 |
| ERR-004 | 再次白屏 | `compactLayout` 内引用了未定义的 `GAP_X` 和局部 `SLOT_W` | 外部变量引用必须确认在当前作用域存在 |

### 4.4 可优化项
- **性能**：74 人规模目前流畅，但若扩展到数百人需考虑虚拟滚动或 Canvas 渲染
- **响应式**：当前针对桌面端设计，移动端体验待优化
- **测试**：无单元测试 / E2E 测试覆盖
- **i18n**：文案硬写在组件内，如需多语需提取

---

## 五、开发指南

### 5.1 快速启动
```bash
cd characters/genealogy-app
npm install        # 首次安装依赖
npm run dev        # 启动开发服务器（Vite HMR）
npm run build      # 生产构建（tsc + vite build）
npm run preview    # 预览生产构建结果
```

### 5.2 新增人物的步骤
1. 编辑 `src/data/genealogy.json`，在 persons 对象中添加新条目
2. 确保 generation / branch / fatherId(or adoptedFatherId) 正确填写
3. 更新 meta.totalPersons 计数
4. 如新增了脉系，检查 types.ts 的 Branch 类型和 BRANCH_LABELS / BRANCH_COLORS
5. 如跨越新的世代范围，更新 layoutEngine.ts 的 GEN_CHARS 映射和 getGenLabel 函数

### 5.3 Git 工作流
```bash
# 项目路径
cd characters/genealogy-app

# 仓库地址（HTTPS + Token）
git remote origin https://L4Pfs1tawR2oATJm14Ua@git.woa.com/leoshixie/family-tree.git

# 用户配置
git config user.name "leoshixie"
git config user.email "leoshixie@tencent.com"

# 一键推送（main 分支）
git add -A && git commit -m "update" && git push origin main

# 同步到 v2 分支
git checkout v2 && git merge main --no-edit && git push origin v2 && git checkout main
```

### 5.4 编译验证流程
每次修改后必须执行：
```bash
npx tsc --noEmit          # TypeScript 类型检查（必须通过）
# 然后 Vite HMR 自动生效
# 最后浏览器逐场景验证功能
```

---

## 六、数据参考

### 6.1 世代分布（74 人总计）

| 世代 | 人数 | 备注 |
|------|------|------|
| 七世 | 1 人 | 家族源头 |
| 八世 | 1 人 | |
| 九世 | 4 人 | 四脉始祖各一人 |
| 十世 | 5 人 | 含各脉单传 |
| 十一世 | 9 人 | |
| 十二世 | 8 人 | |
| 十三世 | 10 人 | |
| 十四世 | 13 人 | 人数峰值 |
| 十五世 | 13 人 | |
| 十六世 | 8 人 | |
| 十七世 | 2 人 | 最末代 |

### 6.2 字辈诗诀

> **玄景渊清，曦月承明。周行绛阙，遂语青元。玉京映象，唯见灵初。**

对应十世至十七世的男女字辈（见 PoemBanner 组件内的 PAIRS 常量）。
