#!/usr/bin/env python3
"""从 Markdown 家谱源文件重新生成干净的 genealogy.json
输出结构严格匹配 TypeScript 类型定义 (types.ts)"""
import json, os, re

persons = {}

def parse_realm(realm_str):
    """将中文境界字符串规范化为 Realm enum 值"""
    if not realm_str or realm_str == "未知":
        return None
    s = realm_str
    if "紫府" in s: return "紫府"
    if "筑基" in s: return "筑基"
    if "练气" in s: return "练气"
    if "胎息" in s: return "胎息"
    if "凡人" in s: return "凡人"
    if "无法修行" in s: return "凡人"
    return None

def parse_sublevel(realm_str):
    """提取境界子等级"""
    if not realm_str: return None
    for kw in ["巅峰", "后期", "中期", "前期", "初期"]:
        if kw in realm_str:
            return kw
    # 练气X层
    m = re.search(r"(\d+层)", realm_str)
    if m: return m.group(1)
    return None

def parse_spouses(spouse_str):
    """解析配偶字符串为 Spouse[] 结构"""
    if not spouse_str: return []
    spouses = []
    # 分割多个配偶（用顿号或逗号）
    parts = re.split(r"[、,，]", spouse_str)
    for part in parts:
        part = part.strip()
        if not part: continue
        name = re.sub(r"[（(].*?[）)]", "", part).strip()
        note = ""
        m = re.search(r"[（(](.*?)[）)]", part)
        if m: note = m.group(1)
        role = "wife"
        if "赘婿" in part or "夫婿" in part:
            role = "husband"
        elif "妾" in part or "妾室" in part:
            role = "concubine"
        entry = {"name": name, "role": role}
        if note: entry["note"] = note
        spouses.append(entry)
    return spouses

def parse_children(children_ids):
    """将 children ID list 转为 ChildRef[] 结构"""
    if not children_ids: return []
    return [{"id": cid} for cid in children_ids]

def p(id, name, gen, gender, branch, char="", realm="", sublevel=None,
      xian_ji="", ming_shen_tong="", lu_qi="", hui_lu="", fa_qi="",
      jian_yi="", jian_yuan="", title=None, dao_hao="",
      status="alive", spouse="", children=None, guo_ji="", notes="",
      ending="", father="", mother="", is_core=False,
      special_tag="", aliases=None, is_adopted_into="", is_external=False):
    """创建匹配 TypeScript Person 接口的数据条目"""

    realm_enum = parse_realm(realm)
    sub = sublevel or parse_sublevel(realm)

    # 构建 cultivation 对象（仅当有修行信息时）
    cultivation = None
    if realm_enum:
        cultivation = {"realm": realm_enum}
        if sub: cultivation["subLevel"] = sub
        if xian_ji: cultivation["fairyBase"] = xian_ji
        if ming_shen_tong: cultivation["divineAbility"] = ming_shen_tong
        if lu_qi: cultivation["baiLu"] = lu_qi
        if hui_lu: cultivation["huiLu"] = hui_lu
        if fa_qi: cultivation["artifact"] = fa_qi
        if jian_yi: cultivation["swordIntent"] = jian_yi
        if jian_yuan: cultivation["swordElement"] = jian_yuan

    entry = {
        "id": id,
        "name": name,
        "gender": gender,
        "generation": gen,
        "branch": branch,
        "status": status,
    }

    if char: entry["char"] = char
    if father: entry["fatherId"] = father
    if mother: entry["motherName"] = mother

    spouse_list = parse_spouses(spouse)
    if spouse_list: entry["spouses"] = spouse_list

    child_refs = parse_children(children)
    if child_refs: entry["childIds"] = child_refs

    if cultivation: entry["cultivation"] = cultivation
    if title: entry["title"] = title
    if dao_hao: entry["daoName"] = dao_hao
    if aliases: entry["aliases"] = aliases
    if ending: entry["ending"] = ending
    if notes: entry["notes"] = notes
    if is_core: entry["isCore"] = True
    if special_tag: entry["specialTag"] = special_tag
    if is_adopted_into: entry["isAdoptedInto"] = is_adopted_into
    if is_external: entry["isExternal"] = True

    persons[id] = entry

# =====================================================================
# 七世
# =====================================================================
p("gen07_ligenshui", "李根水", 7, "male", "main",
  title=["李木田之父"], children=["gen08_limutian"],
  notes="Fandom Wiki记录的李家更早一代先祖")

# =====================================================================
# 八世
# =====================================================================
p("gen08_limutian", "李木田", 8, "male", "main", char="木", realm="凡人",
  title=["李氏始祖"], spouse="柳氏", father="gen07_ligenshui",
  children=["gen09_lichanghu", "gen09_litongya", "gen09_lixiangping", "gen09_lichijing"],
  is_core=True,
  notes="大黎山北麓黎泾村农户，定字辈排行玄景渊清")

# =====================================================================
# 九世 · 四兄弟
# =====================================================================
p("gen09_lichanghu", "李长湖", 9, "male", "bo", realm="凡人",
  title=["伯脉始祖", "温顺可怜如良鹿"], spouse="任氏",
  father="gen08_limutian", children=["gen10_lixuanxuan"], status="deceased",
  is_core=True, ending="21岁被元家余孽刺杀于村口",
  notes="白毫三寸无法修行")

p("gen09_litongya", "李通崖", 9, "male", "zhong", realm="筑基前期",
  xian_ji="浩瀚海（古称泾龙王）", lu_qi="重海长鲸",
  title=["仲脉始祖", "月阙剑", "宛若角落的乌梢蛇"],
  spouse="柳柔绚", father="gen08_limutian",
  children=["gen10_lixuanling"], status="deceased", is_core=True,
  ending="七十余岁吞华觞果退敌后含笑坐化，身化灵材")

p("gen09_lixiangping", "李项平", 9, "male", "shu", realm="胎息巅峰",
  title=["叔脉始祖", "奸毒狠厉同饿狼", "暗金赭狼"],
  spouse="田芸", father="gen08_limutian",
  children=["gen10_lixuanfeng", "gen10_lijingtian"], status="deceased",
  is_core=True, ending="39岁被山越紫府大巫咒杀")

p("gen09_lichijing", "李尺泾", 9, "male", "ji", realm="筑基前期",
  xian_ji="湖月秋", fa_qi="青尺剑",
  title=["季脉始祖", "青穗剑仙", "聪慧俊秀是白狐"],
  father="gen08_limutian", status="deceased", is_core=True,
  ending="三十余岁被青池宗迟家交予大蛟参渌馥活活炼成人丹")

# =====================================================================
# 十世 · 玄/景字辈
# =====================================================================
p("gen10_lixuanxuan", "李玄宣", 10, "male", "bo", char="玄", realm="练气九层",
  hui_lu="持盈保泰", title=["谨慎家主"],
  spouse="窦氏（正妻）、木芽鹿（七夫人）",
  father="gen09_lichanghu", mother="任氏",
  children=["gen11_liyuanxiu", "gen11_liyuanping", "gen11_liyuanjiao", "gen11_liyuanwan"],
  status="deceased", is_core=True,
  ending="一百多岁于雷雨冬夜宗祠中含笑长辞",
  notes="李长湖遗腹子")

p("gen10_lixuanling", "李玄岭", 10, "male", "zhong", char="玄", realm="练气三层",
  title=["温厚继嗣", "稳如江河"],
  spouse="卢婉容（迢云卢家嫡女）",
  father="gen09_litongya", mother="柳柔绚",
  children=["gen11_liqinghong", "gen11_liyuanyun"], status="deceased",
  ending="被忿怒摩诃转世法慧和尚于边燕山打死")

p("gen10_lixuanfeng", "李玄锋", 10, "male", "shu", char="玄", realm="筑基巅峰",
  xian_ji="镂金石、天金冑（双仙基）", hui_lu="力贯千钧",
  title=["金庚罡弦", "边燕仙弓", "金甲战神"],
  spouse="宁和棉", father="gen09_lixiangping", mother="田芸",
  children=["gen11_liyuanqin", "gen11_liyuanyu"], status="deceased",
  is_core=True, ending="江北孤拒魔释力战后含笑坐化")

p("gen10_lijingtian", "李景恬", 10, "female", "shu", char="景", realm="凡人",
  title=["温婉聪慧", "主笔族谱"],
  spouse="陈冬河（赘婿）", father="gen09_lixiangping", mother="田芸",
  children=["gen11_liqingxiao"],
  notes="李玄锋双胞胎姐妹")

p("gen10_chendonghe", "陈冬河", 10, "male", "shu", realm="练气九层",
  title=["外姓赘婿"], spouse="李景恬",
  children=["gen11_liqingxiao"], is_external=True,
  notes="忠心耿耿，入赘李家")

# =====================================================================
# 十一世 · 渊/清字辈
# =====================================================================
p("gen11_liyuanxiu", "李渊修", 11, "male", "bo", char="渊", realm="胎息二层",
  title=["足智多谋"], father="gen10_lixuanxuan", mother="窦氏",
  status="deceased", ending="被郁家郁慕高派死士暗杀粉身碎骨")

p("gen11_liyuanping", "李渊平", 11, "male", "bo", char="渊", realm="胎息五层",
  title=["铁腕家主"], spouse="任氏女",
  father="gen10_lixuanxuan", mother="窦氏",
  children=["gen12_liximing"], status="deceased",
  ending="先天不足油尽灯枯寿终")

p("gen11_liyuanjiao", "李渊蛟", 11, "male", "ji", char="渊", realm="筑基中期",
  xian_ji="浩瀚海（古称泾龙王）", lu_qi="行气吞灵",
  title=["泾龙王"], spouse="萧归鸾",
  father="gen10_lixuanxuan", mother="木芽鹿",
  children=["gen12_lixizhi", "gen12_liyuexiang"],
  status="deceased", is_core=True, is_adopted_into="ji",
  ending="持青尺剑入蜃镜天斩杀郁慕仙，法身化为青雨而亡",
  notes="伯脉庶出过继季脉继嗣，妻萧归鸾殉情兵解")

p("gen11_liyuanwan", "李渊完", 11, "male", "bo", char="渊", realm="凡人",
  title=["东邸支脉始祖"], father="gen10_lixuanxuan",
  children=["gen12_lixixuan_fan"],
  notes="伯脉庶出子，人丁不少但修士不多")

p("gen11_liqinghong", "李清虹", 11, "female", "zhong", char="清", realm="紫府",
  xian_ji="玄雷泊", hui_lu="长空危雀",
  title=["雷修", "天地雷霆所钟爱的天女"],
  father="gen10_lixuanling", mother="卢婉容", is_core=True,
  notes="登临紫府化为雷身，镇守列海玄霄雷池，终生未嫁")

p("gen11_liyuanyun", "李渊云", 11, "male", "zhong", char="渊", realm="凡人",
  father="gen10_lixuanling", mother="卢婉容",
  children=["gen12_lixicheng", "gen12_lixijun"], status="deceased",
  ending="被魔修裘籍杀害",
  notes="虽无灵窍但子嗣众多")

p("gen11_liyuanqin", "李渊钦", 11, "male", "shu", char="渊",
  father="gen10_lixuanfeng", mother="宁和棉",
  children=["gen17_liqinggong", "gen17_liqingduo"],
  notes="在青池宗成长，表象轻佻纨绔实则隐忍自保")

p("gen11_liyuanyu", "李渊渔", 11, "male", "shu", char="渊", realm="筑基后期",
  title=["巫箓道修士"], father="gen10_lixuanfeng", mother="江渔女",
  aliases=["江雁", "角中梓"], special_tag="存活未归",
  notes="化名江雁后改角中梓，拜入端木奎门下修习巫箓道，暗助李周巍夺得华阳王钺，至今孤身存活未归族")

p("gen11_liqingxiao", "李清晓", 11, "female", "shu", char="清", realm="练气后期",
  father="gen10_chendonghe", mother="李景恬",
  title=["余山一脉掌舵人"],
  notes="远嫁萧氏余山一脉，夫萧宪被魔修杀害后逃回望月湖，终成余山一脉掌舵人")

# =====================================================================
# 十二世 · 曦/月字辈
# =====================================================================
p("gen12_liximing", "李曦明", 12, "male", "bo", char="曦", realm="紫府",
  title=["昭景真人"], dao_hao="昭景",
  spouse="安氏（正妻）、孟灼云（妾室）",
  father="gen11_liyuanping", mother="任氏女",
  children=["gen13_lichengzhi", "gen13_lichenghui"], is_core=True,
  notes="术神通成就紫府，李家唯一紫府修士，斩杀大蛟参渌馥清算九世血仇，从日部")

p("gen12_lixizhi", "李曦治", 12, "male", "ji", char="曦",
  lu_qi="彩彻云衢", title=["天阁霞", "究天阁主"],
  spouse="杨宵儿", father="gen11_liyuanjiao", mother="萧归鸾",
  children=["gen13_lichenghuai"], is_core=True,
  notes="城府极深政治型角色，从氵部")

p("gen12_lixicheng", "李曦峸", 12, "male", "zhong", char="曦",
  title=["家主十七年"], spouse="田氏",
  father="gen11_liyuanyun",
  children=["gen13_lichengliao"],
  notes="木讷沉稳勤俭刻苦，从山部")

p("gen12_lixijun", "李曦峻", 12, "male", "zhong", char="曦", realm="筑基",
  xian_ji="明霜松岭", title=["执掌青杜"],
  father="gen11_liyuanyun", status="deceased",
  ending="冷静内敛为护持家族英年早逝",
  notes="肉身湮灭后屠龙蹇以牡金白火为代价请濮羽真人重塑法躯，从山部")

p("gen12_liyuexiang", "李月湘", 12, "female", "ji", char="月", realm="练气",
  title=["唯一女性烈士"],
  father="gen11_liyuanjiao", mother="萧归鸾",
  status="deceased", ending="力战至粉身碎骨",
  notes="终身未婚无子女，干练果敢")

p("gen12_lixixuan_fan", "李曦晅", 12, "male", "bo", char="曦", realm="凡人",
  title=["东邸族老"], father="gen11_liyuanwan",
  children=["gen13_lichengzai", "gen13_lichengwu", "gen13_liminggong"],
  notes="凡人排行十一，伯脉东邸支脉")

p("gen12_lixie", "李曦遏", 12, "male", "zhong", char="曦", realm="凡人",
  title=["族老", "渊笃西邸"],
  children=["gen13_lichengwai"],
  notes="爱惜羽毛偏袒血脉，为李承㞧之父辈")

# =====================================================================
# 十三世 · 承/明字辈
# =====================================================================
p("gen13_lichengliao", "李承辽", 13, "male", "zhong", char="承", realm="练气巅峰",
  title=["前任家主"], spouse="胡氏",
  father="gen12_lixicheng", mother="田氏",
  children=["gen14_lizhouwei"], status="deceased",
  ending="服遂元丹被暗中动手脚突破失败当场身死")

p("gen13_lichenghuai", "李承淮", 13, "male", "ji", char="承", realm="筑基中期",
  xian_ji="勿查我", title=["手腕清白严苛"],
  father="gen12_lixizhi", mother="杨宵儿",
  children=["gen14_lizhouluo"],
  notes="借东海水降雷升突破筑基")

p("gen13_lichengwai", "李承㞧", 13, "male", "zhong", char="承", realm="筑基中期",
  xian_ji="玄雷泊", fa_qi="六雷玄罚令",
  title=["雷修"], father="gen12_lixie",
  children=["gen14_lixingsai"], status="deceased",
  ending="江北血战中力竭战死",
  notes="性格古板刚烈护短，未正式婚配")

p("gen13_lichengpan", "李承盘", 13, "male", "bo", char="承", realm="练气六层",
  title=["忠厚良将"], status="deceased",
  ending="随承㞧血战江北被释修一棒击中壮烈殉族",
  notes="自小被李承㞧抚养")

p("gen13_lichengzhi", "李承晊", 13, "male", "bo", char="承", realm="凡人",
  father="gen12_liximing",
  children=["gen14_lizhouming"], status="deceased",
  ending="晚年老死病榻",
  notes="紫府真人长子却无灵窍，下放凡人教书匠")

p("gen13_lichengzai", "李承宰", 13, "male", "bo", char="承", realm="凡人",
  father="gen12_lixixuan_fan", title=["东邸渊完支"],
  notes="目光短浅爱慕虚荣，导致东邸支脉四分五裂")

p("gen13_lichengwu", "李承暏", 13, "male", "bo", char="承", realm="凡人",
  father="gen12_lixixuan_fan", title=["东邸渊完支"],
  children=["gen14_lizhouhuan"],
  notes="李明宫二哥")

p("gen13_lichenghui", "李承晦", 13, "male", "bo", char="承",
  title=["前世线虚影"], father="gen12_liximing",
  special_tag="前世线",
  notes="此人并未在当前时间线诞生，存在于远变真人刘长迭的前世记忆中")

p("gen13_liminggong", "李明宫", 13, "female", "bo", char="明", realm="筑基后期",
  xian_ji="雉离行", title=["姑奶奶", "承明辈顶梁柱"],
  father="gen12_lixixuan_fan", is_core=True,
  notes="终生未婚嫁无子嗣，燕山关只逃回李明宫，深受全族敬爱")

# =====================================================================
# 十四世 · 周/行字辈
# =====================================================================
p("gen14_lizhouwei", "李周巍", 14, "male", "bo", char="周", realm="紫府后期",
  xian_ji="煌元关", ming_shen_tong="谒天门",
  fa_qi="长戟大昇、华阳王钺",
  title=["魏王", "白麒麟", "明煌"],
  spouse="许佩玉（妾室）、安氏（妾室）、田氏（妾室）、陈氏（妾室）",
  father="gen13_lichengliao", mother="胡氏",
  children=["gen15_lijiangao", "gen15_lijiangqian", "gen15_lijianglong",
            "gen15_lijiangxia", "gen15_lijiangliang", "gen15_lijiangnian"],
  is_core=True,
  notes="天生金眸降生时伴白麟异象，平定江淮受封大宋魏王，修五品明华煌元经，无正妻")

p("gen14_lizhouming", "李周暝", 14, "male", "bo", char="周", realm="筑基前期",
  title=["执掌奉炉司"], spouse="夏绶鱼",
  father="gen13_lichengzhi",
  notes="生性风流纨绔但极孝顺，敢当庭怒斥虚伪长辈")

p("gen14_lizhouluo", "李周洛", 14, "male", "ji", char="周", realm="筑基前期",
  title=["安阳侯"], spouse="庞云轻",
  father="gen13_lichenghuai",
  children=["gen15_lijiangchun"], is_core=True,
  notes="练气修为接任家主苦撑族务，受封安阳侯")

p("gen14_lizhouda", "李周达", 14, "male", "zhong", char="周", realm="筑基中期",
  xian_ji="玄雷泊", fa_qi="六雷玄罚令",
  title=["渊笃西邸"],
  notes="李承㞧亲侄子，性格暴烈直率，继承雷法道统")

p("gen14_lizhoufang", "李周昉", 14, "male", "zhong", char="周", realm="练气七层",
  title=["周行大兄"],
  children=["gen15_lijiangzong", "gen15_liquyi"],
  notes="性格老实木讷")

p("gen14_lizhouyang", "李周旸", 14, "male", "zhong", char="周", realm="练气后期",
  notes="与李周昉一母同胞亲兄弟")

p("gen14_lizhouhuan", "李周宦", 14, "male", "bo", char="周", realm="凡人",
  title=["东邸渊完支"], father="gen13_lichengwu",
  children=["gen15_lijiangwu"],
  notes="天素子李遂宁的大父")

p("gen14_lizhouken", "李周垦", 14, "male", "zhong", char="周", realm="练气初期",
  status="deceased", ending="在荒野与魔修斗法中战死")

p("gen14_lizhoutui", "李周退", 14, "male", "zhong", char="周", realm="练气初期",
  notes="被周达夺去道统继承权")

p("gen14_lizhouxun", "李周逊", 14, "male", "zhong", char="周", realm="练气初期",
  notes="极有自知之明主动放弃争夺")

p("gen14_lixinghan", "李行寒", 14, "female", "bo", char="行", realm="筑基",
  xian_ji="道合真", fa_qi="法剑寒廪",
  title=["前线剑修"],
  notes="从小习剑见血杀人极为利索，与庄平野有情愫")

p("gen14_lixingsai", "李行赛", 14, "female", "zhong", char="行", realm="胎息巅峰",
  father="gen13_lichengwai", status="deceased",
  ending="在荒野与魔修斗法中陨落",
  notes="李承㞧独女")

# =====================================================================
# 十五世 · 绛/阙字辈
# =====================================================================
p("gen15_lijiangao", "李绛遨", 15, "male", "bo", char="绛", realm="凡人",
  title=["秘密囚禁"], father="gen14_lizhouwei", mother="许佩玉",
  special_tag="秘密囚禁",
  notes="受明阳命数影响化为妖邪，许佩玉当场惨死，李家至暗秘密")

p("gen15_lijiangqian", "李绛迁", 15, "male", "bo", char="绛", realm="紫府前期",
  xian_ji="大离书", title=["昶离真人", "公开长子"],
  dao_hao="昶离", father="gen14_lizhouwei", mother="安氏", is_core=True,
  notes="天生金眸天资卓绝，修六品天离日昃经，李氏双紫府之一")

p("gen15_lijianglong", "李绛垄", 15, "male", "bo", char="绛", realm="筑基中期",
  xian_ji="谒天门", title=["弘润通长"],
  father="gen14_lizhouwei", mother="陈氏",
  children=["gen16_lisuihuan"],
  notes="容貌端正宽厚，曾代为镇守浮南地界")

p("gen15_lijiangxia", "李绛夏", 15, "male", "bo", char="绛", realm="筑基巅峰",
  xian_ji="谒天门", title=["征南将军"],
  father="gen14_lizhouwei", mother="安氏",
  children=["gen16_lisuichu", "gen16_lizhier"],
  notes="身材高大长眉金目，深得宋帝喜爱")

p("gen15_lijiangliang", "李绛梁", 15, "male", "bo", char="绛", realm="筑基巅峰",
  xian_ji="大离书", ming_shen_tong="天武神通",
  title=["黎州开国公"], spouse="杨阗幽",
  father="gen14_lizhouwei",
  notes="代表李家入朝联姻，与杨阗幽一生一世一双人")

p("gen15_lijiangnian", "李绛年", 15, "male", "bo", char="绛", realm="筑基前期",
  xian_ji="玉庭将", father="gen14_lizhouwei",
  notes="容貌丑陋性格畏缩，被远送海外群夷岛屿")

p("gen15_lijiangchun", "李绛淳", 15, "male", "ji", char="绛", realm="筑基巅峰",
  xian_ji="香俱沉", jian_yi="青乡",
  jian_yuan="弦月",
  fa_qi="青尺剑、太阴仙剑薜荔",
  title=["剑仙"], father="gen14_lizhouluo", mother="庞云轻",
  is_core=True,
  notes="清朗出尘纯粹钟情于剑，十年杀出滁仪天跻身紫府真人，常年一身白衣")

p("gen15_lijiangwu", "李绛晤", 15, "male", "bo", char="绛", realm="练气",
  title=["东邸渊完支"], father="gen14_lizhouhuan",
  children=["gen16_lisuikuan", "gen16_lisuining"],
  status="deceased", ending="在荒野动乱中早逝")

p("gen15_lijiangzong", "李绛宗", 15, "male", "bo", char="绛", realm="筑基前期",
  xian_ji="雉离行", title=["宽厚恭谨"],
  father="gen14_lizhoufang",
  children=["gen16_lisuiqing"],
  notes="伯脉最出色男丁，代行家主之权")

p("gen15_liquewan", "李阙宛", 15, "female", "bo", char="阙", realm="紫府前期",
  xian_ji="候神殊", title=["素韫真人"], dao_hao="素韫",
  is_core=True, aliases=["李殊宛"],
  notes="六岁被李清虹接入大宗，全丹一道，李氏核心紫府之一")

p("gen15_liquyi", "李阙宜", 15, "female", "bo", char="阙", realm="筑基前期",
  spouse="司勋会", father="gen14_lizhoufang",
  notes="修玉真之道，在海外群礁安稳修行")

p("gen15_liquexi", "李阙惜", 15, "female", "bo", char="阙", realm="筑基",
  title=["紫烟门高修"],
  notes="偏远凡人家出身，性格清高自矜")

# =====================================================================
# 十六世 · 遂/语字辈
# =====================================================================
p("gen16_lisuining", "李遂宁", 16, "male", "bo", char="遂", realm="紫府初期",
  xian_ji="神布序", title=["天素子", "阵道奇才"],
  father="gen15_lijiangwu", is_core=True,
  special_tag="三世轮回",
  notes="三世轮回，身合秘境玄韬化为鬼神，寿命八百年以上")

p("gen16_lisuikuan", "李遂宽", 16, "male", "bo", char="遂", realm="练气",
  father="gen15_lijiangwu",
  notes="与李遂宁同族亲兄弟，性格早熟聪明心志坚定")

p("gen16_lisuihuan", "李遂还", 16, "male", "bo", char="遂", realm="筑基巅峰",
  title=["完美继承人"], father="gen15_lijianglong", spouse="丁予菁",
  notes="魏王嫡长孙，修五品重光火明经")

p("gen16_lisuichu", "李遂处", 16, "male", "bo", char="遂", realm="练气",
  father="gen15_lijiangxia",
  notes="生于帝都四闵郡，李雉儿胞兄")

p("gen16_lisuiqing", "李遂晴", 16, "male", "bo", char="遂", realm="练气",
  father="gen15_lijiangzong",
  notes="贪墨劣族，被罚雷鞭三百并软禁青杜山十年")

p("gen16_liyuyao", "李语遥", 16, "female", "zhong", char="语",
  title=["盈儿"], aliases=["盈儿"],
  notes="仲脉承㞧支，大父李周达")

p("gen16_liyujia", "李语迦", 16, "female", "zhong", char="语",
  title=["裘儿"], aliases=["裘儿"],
  notes="仲脉承㞧支，大父李周达")

p("gen16_lizhier", "李雉儿", 16, "female", "bo", char="语", realm="练气",
  title=["李语岁"], father="gen15_lijiangxia",
  aliases=["李语岁"],
  notes="本名李语岁，出生于江淮除夕，修望商锋，与大鸺葵观林裁姻成婚")

# =====================================================================
# 十七世 · 青/元字辈
# =====================================================================
p("gen17_liqinggong", "李青功", 17, "male", "shu", char="青", realm="练气",
  title=["叔脉（过继）"], is_adopted_into="shu",
  notes="过继给李渊钦为子承继叔脉香火，修赤殿玄虎经")

p("gen17_liqingduo", "李青铎", 17, "male", "shu", char="青",
  title=["叔脉（过继）"], is_adopted_into="shu",
  notes="与李青功一同过继给李渊钦为子，被带往南疆倚山城抚养")


# =====================================================================
# 组装完整数据
# =====================================================================
genealogy = {
    "meta": {
        "title": "望月李氏家谱",
        "source": "characters/望月李氏家谱.md",
        "poem": "玄景渊清，曦月承明。周行绛阙，遂语青元。玉京映象，唯见灵初。",
        "totalPersons": len(persons),
        "generations": [
            {"generation": 10, "male": "玄", "female": "景", "label": "十世 - 玄景"},
            {"generation": 11, "male": "渊", "female": "清", "label": "十一世 - 渊清"},
            {"generation": 12, "male": "曦", "female": "月", "label": "十二世 - 曦月"},
            {"generation": 13, "male": "承", "female": "明", "label": "十三世 - 承明"},
            {"generation": 14, "male": "周", "female": "行", "label": "十四世 - 周行"},
            {"generation": 15, "male": "绛", "female": "阙", "label": "十五世 - 绛阙"},
            {"generation": 16, "male": "遂", "female": "语", "label": "十六世 - 遂语"},
            {"generation": 17, "male": "青", "female": "元", "label": "十七世 - 青元"},
        ],
        "branches": ["bo", "zhong", "shu", "ji"]
    },
    "persons": persons
}

# 输出路径
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "data", "genealogy.json")
out_path = os.path.abspath(out_path)

json_str = json.dumps(genealogy, ensure_ascii=False, indent=2)

with open(out_path, "w", encoding="utf-8") as f:
    f.write(json_str)

# 验证
with open(out_path, "r", encoding="utf-8") as f:
    verify = json.load(f)

pc = len(verify["persons"])
gen_counts = {}
branch_counts = {}
for pid, per in verify["persons"].items():
    g = per["generation"]
    b = per["branch"]
    gen_counts[g] = gen_counts.get(g, 0) + 1
    branch_counts[b] = branch_counts.get(b, 0) + 1

print(f"JSON OK! {pc} persons -> {out_path}")
for g in sorted(gen_counts):
    print(f"  Gen {g}: {gen_counts[g]}")
print()
for b, c in sorted(branch_counts.items(), key=lambda x: -x[1]):
    print(f"  {b}: {c}")

# 数据质量检查
core_count = sum(1 for p in verify["persons"].values() if p.get("isCore"))
with_cultivation = sum(1 for p in verify["persons"].values() if p.get("cultivation"))
with_ending = sum(1 for p in verify["persons"].values() if p.get("ending"))
with_father = sum(1 for p in verify["persons"].values() if p.get("fatherId"))
print(f"\nQuality: {core_count} core, {with_cultivation} with cultivation, {with_ending} with ending, {with_father} with fatherId")
