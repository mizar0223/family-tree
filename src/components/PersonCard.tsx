// ============================================================
// 望月李氏家谱 · 人物节点卡片（v2 — 血脉高亮）
// ============================================================

import { memo } from 'react';
import type { Person } from '../data/types';
import { Realm, BRANCH_COLORS } from '../data/types';

interface PersonCardProps {
  person: Person;
  isSelected: boolean;
  isDimmed: boolean;
  isBloodlineHighlight?: boolean;
  isBloodlineFaded?: boolean;
  isHovered?: boolean;
  isPhantom?: boolean;
  isSpouseCard?: boolean;  // 配偶卡片模式（正妻/妾室）
  spouseRole?: 'wife' | 'husband' | 'concubine'; // 配偶角色（用于显示徽章）
  // [折叠功能已暂时注释] hasCollapsedChildren?: boolean;
  // [折叠功能已暂时注释] collapsedDescendantCount?: number;
  // [折叠功能已暂时注释] isCollapsed?: boolean;
  onClick: (id: string) => void;
  // [折叠功能已暂时注释] onToggleCollapse?: () => void;
}

const RealmBadge = ({ realm }: { realm: Realm }) => {
  const colorMap: Record<Realm, string> = {
    [Realm.MORTAL]: '#8a8075',
    [Realm.TAI_XI]: '#6a9a4a',
    [Realm.LIAN_QI]: '#4a7aba',
    [Realm.ZHU_JI]: '#9a6a3a',
    [Realm.ZI_FU]: '#8a4a9a',
  };
  return (
    <span className="realm-badge" style={{ backgroundColor: colorMap[realm] }}>
      {realm}
    </span>
  );
};

export const PersonCard = memo(function PersonCard({
  person,
  isSelected,
  isDimmed,
  isBloodlineHighlight = false,
  isBloodlineFaded = false,
  isHovered = false,
  isPhantom = false,
  isSpouseCard = false,
  spouseRole,
  // [折叠功能已暂时注释] hasCollapsedChildren = false,
  // [折叠功能已暂时注释] collapsedDescendantCount = 0,
  // [折叠功能已暂时注释] isCollapsed = false,
  onClick,
  // [折叠功能已暂时注释] onToggleCollapse,
}: PersonCardProps) {
  const isFemale = person.gender === 'female';
  const isDeceased = person.status === 'deceased';
  const isPurple = person.cultivation?.realm === Realm.ZI_FU;
  const isGold = person.isCore && !isPurple;

  const branchColor = BRANCH_COLORS[person.branch] || '#888';

  const classNames = [
    'person-card',
    isFemale ? 'female' : 'male',
    isSelected && 'selected',
    isDimmed && 'dimmed',
    isDeceased && 'deceased',
    isPurple && 'purple',
    isGold && 'gold',
    isBloodlineHighlight && 'bloodline-hl',
    isBloodlineFaded && 'bloodline-faded',
    isHovered && 'hovered-origin',
    isPhantom && 'phantom',
    isSpouseCard && 'spouse-card',
    isSpouseCard && spouseRole === 'concubine' && 'spouse-concubine',
  ].filter(Boolean).join(' ');

  // 配偶角色徽章文字
  const spouseBadge = isSpouseCard
    ? (spouseRole === 'concubine' ? '妾' : spouseRole === 'husband' ? '赘婿' : '正妻')
    : null;

  return (
    <div className="tree-node-wrapper">
      <div
        className={classNames}
        onClick={() => !isDimmed && onClick(person.id)}
        style={{ ['--branch-color' as string]: branchColor }}
        title={person.title?.join(' / ') || person.name}
      >
        {/* 脉系标识条 */}
        <div className="card-branch-bar" style={{ backgroundColor: branchColor }} />

        {/* 主内容 */}
        <div className="card-body">
          <div className="card-name" title={person.name}>
            {person.name}
            {(person.specialTag || (person.aliases && person.aliases.length > 0)) && (
              <span className="card-tag">{person.specialTag || person.aliases![0]}</span>
            )}
          </div>

          {/* 底部信息行 */}
          <div className="card-meta">
            {person.cultivation && person.cultivation.realm !== Realm.MORTAL && (
              <RealmBadge realm={person.cultivation.realm} />
            )}
            {person.daoName && <span className="card-daoname">{person.daoName}</span>}
            {/* 配偶角色徽章 */}
            {spouseBadge && <span className="spouse-role-badge">{spouseBadge}</span>}
          </div>
        </div>
      </div>

      {/* [折叠功能已暂时注释] 折叠/展开按钮 — 独立于卡片下方，更醒目更容易点击 */}
      {/* {hasCollapsedChildren && !isCollapsed && (
        <button
          className="expand-btn"
          onClick={(e) => { e.stopPropagation(); onToggleCollapse?.(); }}
          title={`展开 ${collapsedDescendantCount} 个后代`}
        >
          <span className="expand-btn-icon">▾</span>
          <span className="expand-btn-text">+{collapsedDescendantCount}</span>
        </button>
      )}
      {isCollapsed && (
        <button
          className="expand-btn expand-btn-collapse"
          onClick={(e) => { e.stopPropagation(); onToggleCollapse?.(); }}
          title="收起后代"
        >
          <span className="expand-btn-icon">▴</span>
          <span className="expand-btn-text">收起</span>
        </button>
      )} */}
    </div>
  );
});
