// ============================================================
// 望月李氏家谱 · 配偶/嫡庶工具函数
// ============================================================

import type { Person } from '../data/types';

/**
 * 推断子女的嫡庶身份
 * 逻辑：用 child.motherName 与 father.spouses 中各配偶的 name 做字符串匹配
 * - 匹配到 role: 'wife'      → 'legitimate'（嫡出）
 * - 匹配到 role: 'concubine' → 'illegitimate'（庶出）
 * - 无匹配                   → null（无法推断）
 */
export function inferLegitimacy(
  child: Person,
  father: Person
): 'legitimate' | 'illegitimate' | null {
  if (!child.motherName || !father.spouses || father.spouses.length === 0) {
    return null;
  }

  const matched = father.spouses.find(s => s.name === child.motherName);
  if (!matched) return null;

  if (matched.role === 'wife') return 'legitimate';
  if (matched.role === 'concubine') return 'illegitimate';
  return null;
}

/**
 * 获取配偶节点对应的李氏成员（通过 spouseOfId 或 isExternal 反查）
 * 返回李氏成员的 Person，或 null
 */
export function getSpousePartner(
  spousePerson: Person,
  allPersons: Record<string, Person>
): Person | null {
  // isSpouseNode：直接通过 spouseOfId 查找
  if (spousePerson.isSpouseNode && spousePerson.spouseOfId) {
    return allPersons[spousePerson.spouseOfId] ?? null;
  }
  // isExternal（赘婿）：通过 spouses[0].name 反查
  if (spousePerson.isExternal && spousePerson.spouses && spousePerson.spouses.length > 0) {
    const partnerName = spousePerson.spouses[0].name;
    return Object.values(allPersons).find(p => p.name === partnerName) ?? null;
  }
  return null;
}

/**
 * 获取配偶节点所生的子女列表（通过 motherName 匹配）
 * 仅在配偶为 isSpouseNode 时有效
 */
export function getChildrenByMother(
  motherPerson: Person,
  allPersons: Record<string, Person>
): Person[] {
  if (!motherPerson.isSpouseNode || !motherPerson.spouseOfId) return [];

  const father = allPersons[motherPerson.spouseOfId];
  if (!father || !father.childIds) return [];

  return father.childIds
    .map(c => allPersons[c.id])
    .filter((c): c is Person => !!c && c.motherName === motherPerson.name);
}
