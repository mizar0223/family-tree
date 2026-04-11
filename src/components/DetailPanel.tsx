// ============================================================
// 望月李氏家谱 · 详情面板（点击人物弹出）
// ============================================================

import { memo, useEffect } from 'react';
import type { Person } from '../data/types';
import { Realm, BRANCH_LABELS, REALM_ORDER } from '../data/types';
import { inferLegitimacy, getSpousePartner, getChildrenByMother } from '../utils/spouseUtils';

interface DetailPanelProps {
  person: Person | null;
  allPersons: Record<string, Person>;  // 包含虚拟节点的完整人物表
  onClose: () => void;
  onNavigate: (id: string) => void;
}

export const DetailPanel = memo(function DetailPanel({ person, allPersons, onClose, onNavigate }: DetailPanelProps) {
  // ESC 关闭
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  if (!person) return null;

  const isDeceased = person.status === 'deceased';
  const isFemale = person.gender === 'female';
  const cul = person.cultivation;
  const realmLevel = cul ? REALM_ORDER[cul.realm] : 0;
  const isPurple = cul?.realm === Realm.ZI_FU;

  return (
    <div className="panel-overlay" onClick={onClose}>
      <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
        {/* 头部 */}
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              {person.name}
              {isDeceased && <span className="panel-deceased-tag">已故</span>}
              {person.specialTag && <span className="panel-special">{person.specialTag}</span>}
              {person.aliases?.length && (
                <span className="panel-alias">别称：{person.aliases.join(' / ')}</span>
              )}
            </h2>
            <div className="panel-subtitle">
              第{getChineseNum(person.generation)}世 · {BRANCH_LABELS[person.branch]}
              {person.char && <span> · 「{person.char}」字辈</span>}
              {isFemale && <span className="gender-fem"> · 女</span>}
            </div>
          </div>
          <button className="panel-close" onClick={onClose}>✕</button>
        </div>

        {/* 内容区 */}
        <div className="panel-body">
          {/* 称号 */}
          {(person.title?.length || person.daoName) && (
            <section className="panel-section">
              <h3 className="section-label">称号</h3>
              <div className="section-content">
                {person.daoName && <span className="daoname-badge">道号：{person.daoName}</span>}
                {person.title?.map((t, i) => (
                  <span key={i} className="title-chip">{t}</span>
                ))}
              </div>
            </section>
          )}

          {/* 修行档案 */}
          {cul && cul.realm !== Realm.MORTAL && (
            <section className="panel-section">
              <h3 className="section-label">⚡ 修行档案</h3>
              <div className="cultivation-grid">
                <div className="cult-row">
                  <span className="cult-label">境界</span>
                  <span className={`cult-value realm-${cul.realm}`}>
                    {cul.subLevel || ''}{cul.realm}
                  </span>
                </div>
                {cul.fairyBase && (
                  <div className="cult-row">
                    <span className="cult-label">仙基</span><span className="cult-value">{cul.fairyBase}</span>
                  </div>
                )}
                {cul.divineAbility && (
                  <div className="cult-row">
                    <span className="cult-label">命神通</span><span className="cult-value divine">{cul.divineAbility}</span>
                  </div>
                )}
                {cul.baiLu && (
                  <div className="cult-row">
                    <span className="cult-label">白箓</span><span className="cult-value bai-lu">{cul.baiLu}</span>
                  </div>
                )}
                {cul.huiLu && (
                  <div className="cult-row">
                    <span className="cult-label">灰箓</span><span className="cult-value hui-lu">{cul.huiLu}</span>
                  </div>
                )}
                {cul.artifact && (
                  <div className="cult-row">
                    <span className="cult-label">法器</span><span className="cult-value artifact">{cul.artifact}</span>
                  </div>
                )}
                {cul.swordIntent && (
                  <div className="cult-row">
                    <span className="cult-label">剑意</span><span className="cult-value sword">{cul.swordIntent}</span>
                  </div>
                )}
                {cul.swordElement && (
                  <div className="cult-row">
                    <span className="cult-label">剑元</span><span className="cult-value sword-ele">{cul.swordElement}</span>
                  </div>
                )}
                {cul.technique?.length && (
                  <div className="cult-row cult-full">
                    <span className="cult-label">功法</span>
                    <span className="cult-value technique">{cul.technique.join('、')}</span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 血缘关系 */}
          <section className="panel-section">
            <h3 className="section-label">🏛 血缘关系</h3>
            <div className="relation-grid">
              {person.fatherId && (
                <RelationItem label="父亲" id={person.fatherId} allPersons={allPersons} onNav={onNavigate} />
              )}
              {person.motherName && (
                <div className="relation-item"><span className="rel-label">母亲</span>{person.motherName}</div>
              )}
              {person.adoptedFatherId && (
                <RelationItem label="嗣父（过继）" id={person.adoptedFatherId} allPersons={allPersons} onNav={onNavigate} />
              )}

              {/* 嫡庶出身（子女自身面板中显示） */}
              {person.fatherId && person.motherName && (() => {
                const father = allPersons[person.fatherId];
                if (!father) return null;
                const legitimacy = inferLegitimacy(person, father);
                if (!legitimacy) return null;
                return (
                  <div className="relation-item">
                    <span className="rel-label">出身</span>
                    <span className={`legitimacy-badge ${legitimacy}`}>
                      {legitimacy === 'legitimate' ? '嫡出' : '庶出'}
                    </span>
                  </div>
                );
              })()}

              {/* 配偶 */}
              {person.spouses?.length > 0 && (
                <div className="relation-group">
                  <span className="rel-label">配偶</span>
                  <div className="rel-list">
                    {person.spouses.map((s, i) => (
                      s.personId && allPersons[s.personId] ? (
                        <span
                          key={i}
                          className={`spouse-tag ${s.role} clickable-spouse`}
                          onClick={() => onNavigate(s.personId!)}
                          title="点击查看配偶详情"
                        >
                          {s.name}{s.role === 'concubine' ? '（妾）' : s.role === 'husband' ? '（赘婿）' : ''}
                          {s.note && <small className="note">{s.note}</small>}
                        </span>
                      ) : (
                        <span key={i} className={`spouse-tag ${s.role}`}>
                          {s.name}{s.role === 'concubine' ? '（妾）' : s.role === 'husband' ? '（赘婿）' : ''}
                          {s.note && <small className="note">{s.note}</small>}
                        </span>
                      )
                    ))}
                  </div>
                </div>
              )}

              {/* 配偶节点：显示其配偶关系 */}
              {person.isSpouseNode && person.spouseOfId && (() => {
                const partner = allPersons[person.spouseOfId];
                if (!partner) return null;
                const roleLabel = person.spouseRole === 'concubine' ? '妾室' : person.spouseRole === 'husband' ? '赘婿' : '正妻';
                return (
                  <>
                    <div className="relation-item clickable" onClick={() => onNavigate(person.spouseOfId!)}>
                      <span className="rel-label">配偶</span>
                      <span className="rel-name link-name" title="点击跳转查看">{partner.name}</span>
                      <span className="spouse-role-inline">{roleLabel}</span>
                    </div>
                  </>
                );
              })()}

              {/* 子女 */}
              {person.childIds?.length > 0 && (
                <div className="relation-group">
                  <span className="rel-label">子女</span>
                  <div className="rel-list children-list">
                    {person.childIds.map((c, i) => {
                      const child = allPersons[c.id];
                      const legitimacy = child ? inferLegitimacy(child, person) : null;
                      return (
                        <RelationItem
                          key={c.id}
                          id={c.id}
                          allPersons={allPersons}
                          onNav={onNavigate}
                          suffix={
                            <>
                              {legitimacy && (
                                <span className={`legitimacy-badge ${legitimacy}`}>
                                  {legitimacy === 'legitimate' ? '嫡' : '庶'}
                                </span>
                              )}
                              {c.birthOrder && `#${c.birthOrder}`}
                              {c.isAdopted && <span className="adopt-mark">过继出</span>}
                            </>
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 配偶节点：显示所生子女 */}
              {person.isSpouseNode && (() => {
                const children = getChildrenByMother(person, allPersons);
                if (children.length === 0) return null;
                return (
                  <div className="relation-group">
                    <span className="rel-label">所生子女</span>
                    <div className="rel-list children-list">
                      {children.map(child => (
                        <RelationItem
                          key={child.id}
                          id={child.id}
                          allPersons={allPersons}
                          onNav={onNavigate}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>

          {/* 结局 */}
          {person.ending && (
            <section className="panel-section">
              <h3 className="section-label ending-label">📖 结局</h3>
              <p className="ending-text">{person.ending}</p>
            </section>
          )}

          {/* 备注 */}
          {person.notes && (
            <section className="panel-section">
              <h3 className="section-label notes-label">📝 备注</h3>
              <p className="notes-text">{person.notes}</p>
            </section>
          )}

          {/* 相关人物快捷导航 */}
          <RelatedPersons person={person} allPersons={allPersons} onNavigate={onNavigate} />
        </div>

        {/* 底部操作栏 */}
        <div className="panel-footer">
          <span className="footer-hint">按 ESC 或点击外部关闭</span>
        </div>
      </div>
    </div>
  );
});

// ---------- 子组件 ----------

function RelationItem({ label, id, suffix, allPersons, onNav }: {
  label?: string; id: string; suffix?: React.ReactNode;
  allPersons: Record<string, Person>; onNav: (id: string) => void;
}) {
  const personName = allPersons[id]?.name ?? id;
  return (
    <div className="relation-item clickable" onClick={() => onNav(id)}>
      {label && <span className="rel-label">{label}</span>}
      <span className="rel-name link-name" title="点击跳转查看">{personName}</span>
      {suffix}
    </div>
  );
}

function RelatedPersons({ person, allPersons, onNavigate }: {
  person: Person; allPersons: Record<string, Person>; onNavigate: (id: string) => void;
}) {
  const related: string[] = [];

  if (person.fatherId) related.push(person.fatherId);
  if (person.childIds) person.childIds.forEach(c => related.push(c.id));

  if (related.length <= 2) return null;

  return (
    <section className="panel-section">
      <h3 className="section-label">🔗 相关人物</h3>
      <div className="related-grid">
        {[...new Set(related)].map(id => (
          <button key={id} className="related-btn" onClick={() => onNavigate(id)}>
            {allPersons[id]?.name ?? id}
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- 工具函数 ----------

const CN_NUMS: Record<number, string> = {
  7: '七', 8: '八', 9: '九', 10: '十',
  11: '十一', 12: '十二', 13: '十三', 14: '十四',
  15: '十五', 16: '十六', 17: '十七',
};
function getChineseNum(n: number): string {
  return CN_NUMS[n] || String(n);
}
