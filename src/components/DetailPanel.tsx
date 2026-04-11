// ============================================================
// 望月李氏家谱 · 详情面板（点击人物弹出）
// ============================================================

import { memo, useEffect } from 'react';
import type { Person } from '../data/types';
import { Realm, BRANCH_LABELS, REALM_ORDER } from '../data/types';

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

              {/* 配偶 */}
              {person.spouses?.length > 0 && (
                <div className="relation-group">
                  <span className="rel-label">配偶</span>
                  <div className="rel-list">
                    {person.spouses.map((s, i) => (
                      <span key={i} className={`spouse-tag ${s.role}`}>
                        {s.name}{s.role === 'concubine' ? '（妾）' : s.role === 'husband' ? '（赘婿）' : ''}
                        {s.note && <small className="note">{s.note}</small>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* 子女 */}
              {person.childIds?.length > 0 && (
                <div className="relation-group">
                  <span className="rel-label">子女</span>
                  <div className="rel-list children-list">
                    {person.childIds.map((c, i) => (
                      <RelationItem
                        key={c.id}
                        id={c.id}
                        allPersons={allPersons}
                        onNav={onNavigate}
                        suffix={
                          <>
                            {c.birthOrder && `#${c.birthOrder}`}
                            {c.isAdopted && <span className="adopt-mark">过继出</span>}
                          </>
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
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
