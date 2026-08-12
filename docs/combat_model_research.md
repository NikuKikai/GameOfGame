# 游戏战斗数值模型汇编

更新时间：2026-07-15  
当前范围：战斗流程、角色成长、装备/强化  
整理原则：只写能核对到公式、参数、结算顺序的规则；变量名统一后再列各案例原式

## 0. 统一变量约定

本文先统一变量名，再把不同游戏的原始公式映射到同一套名字上。

| 统一变量 | 含义 |
|---|---|
| `level` | 等级 |
| `atk_stat` | 参与本次伤害结算的攻击侧主属性 |
| `def_stat` | 参与本次伤害结算的防御侧主属性 |
| `skill_power` | 招式/动作/武器动作系数/技能威力 |
| `hit_rate` | 攻击命中率 |
| `avoid_rate` | 防守回避率 |
| `crit_rate` | 暴击率 |
| `crit_mult` | 暴击倍率 |
| `armor` | 护甲 |
| `resist` | 抗性 |
| `damage_raw` | 防御前原始伤害 |
| `damage_post_def` | 防御/减伤后的伤害 |
| `damage_final` | 最终扣除资源的伤害 |
| `hp_cur` | 当前生命 |
| `hp_max` | 最大生命 |
| `exp_gain` | 本次获得经验 |
| `growth_rate` | 升级成长率 |
| `stat_cap` | 属性上限 |

---

## 1. 战斗流程

这一节不是只列伤害式，而是把“命中 -> 暴击 -> 防御 -> 扣资源 -> 死亡/击倒后处理”写全。

### 1.1 通用结算骨架

```python
def resolve_attack(attacker, defender, action):
    if not check_can_act(attacker, action):
        return

    if not check_hit(attacker, defender, action):
        on_miss(attacker, defender, action)
        return

    damage_raw = build_raw_damage(attacker, defender, action)
    damage_post_def = apply_defense_layers(attacker, defender, action, damage_raw)

    if check_critical(attacker, defender, action):
        damage_post_def = apply_critical(damage_post_def, attacker, defender, action)

    damage_final = apply_post_damage_multipliers(attacker, defender, action, damage_post_def)
    lose_resources(defender, damage_final)

    if defender.hp_cur <= 0:
        on_defeated(attacker, defender)
```

### 1.2 Pokemon 主系列

#### 1.2.1 伤害构造

Bulbapedia `Damage` 页可核对到 Gen I 核心式：

```python
damage_raw = (
    (
        ((2 * level * critical_flag / 5 + 2) * skill_power * atk_stat / def_stat) / 50
    ) + 2
)

damage_final = (
    damage_raw
    * stab_mult
    * type_mult_1
    * type_mult_2
    * random_mult
)
```

Gen I 可直接核对到的参数：

| 参数 | 数值 / 说明 |
|---|---|
| `critical_flag` | 非暴击 `1`，暴击 `2` |
| `stab_mult` | `1.5` |
| `random_mult` | `217..255 / 255` |

#### 1.2.2 资源扣除与战后处理

```python
def resolve_pokemon_hit(attacker, defender, move):
    damage_final = calc_pokemon_damage(attacker, defender, move)
    defender.hp_cur -= floor(damage_final)

    if defender.hp_cur <= 0:
        defender.hp_cur = 0
        defender.state = "fainted"
        attacker.exp_gain = calc_pokemon_exp(attacker, defender)
```

Bulbapedia `Experience` 页可核对到经验修正项存在明确乘区，例如：

| 参数 | 数值 / 说明 |
|---|---|
| `a` | 训练师战 `1.5` |
| `e` | Lucky Egg `1.5` |
| `f` | 高亲密修正 `4915 / 4096 ≈ 1.2` |

#### 1.2.3 模型特征

```python
damage_final = base_formula * situational_multipliers
```

Pokemon 的核心不是“攻击减防御”，而是：

- 先算等级参与的基式
- 再串接多个条件乘区
- 最终直接从 `hp_cur` 扣除
- 击倒后再进入 `exp_gain` 结算

### 1.3 Fire Emblem Awakening

#### 1.3.1 面板构造

Serenes Forest `Calculations` 页可核对到：

```python
attack_power = atk_stat + weapon_might + weapon_rank_bonus
hit_rate = weapon_hit + (3 * skill_stat + luck_stat) / 2 + weapon_rank_bonus
crit_rate = weapon_crit + skill_stat / 2
avoid_rate = (3 * speed_stat + luck_stat) / 2
```

其中：

- 物理攻击时 `atk_stat = strength`
- 魔法攻击时 `atk_stat = magic`

#### 1.3.2 实战结算

同页可核对到最终式：

```python
damage_raw = attack_power + weapon_triangle_bonus - (def_stat + terrain_def_bonus)
hit_final = hit_rate + triangle_hit_bonus + support_hit_bonus - (
    avoid_rate + terrain_avoid_bonus + support_avoid_bonus
)
crit_final = crit_rate + support_crit_bonus - (luck_stat + support_crit_avoid_bonus)
```

暴击规则：

```python
if random_roll() <= hit_final:
    damage_final = max(0, damage_raw)
    if random_roll() <= crit_final:
        damage_final *= 3
    defender.hp_cur -= damage_final
```

#### 1.3.3 战后状态

```python
if defender.hp_cur <= 0:
    defender.hp_cur = 0
    defender.state = "defeated"
```

这一类 SRPG 模型的特点是：

- 命中、暴击、伤害完全分离
- 每一层都可被支援、地形、相克单独修正
- 结果仍然是直接扣 `hp_cur`

#### 1.3.4 明确参数

Serenes Forest 页面可直接核对到：

| 项目 | 参数 |
|---|---|
| 暴击倍率 | `3x` |
| 支援命中类档位 | `20 / 30 / 40 / 50 / 60` |
| 支援防御类档位 | `0 / 2 / 5 / 7 / 10` |
| 武器三角示例 | `Hit +10, Attack +1` |

### 1.4 Dota 2

#### 1.4.1 物理伤害与护甲

Liquipedia `Armor` 页可核对到物理伤害系数：

```python
damage_factor_physical = 1 - (0.06 * armor) / (1 + 0.06 * abs(armor))
damage_post_def = damage_raw * damage_factor_physical
```

页面同时列出：

| 参数 | 数值 |
|---|---:|
| `b` | `1` |
| `f` | `0.06` |

#### 1.4.2 Dota 的资源扣除链

Liquipedia `Damage` 页可核对到：

- 大多数普攻造成 `physical damage`
- 物理伤害受 `armor` 与 `damage block` 影响
- 魔法伤害受 `magic resistance` 影响
- 纯粹伤害不吃 `armor` 与 `magic resistance`

因此可统一写成：

```python
def resolve_dota_damage(defender, damage_raw, damage_type):
    if damage_type == "physical":
        damage_mid = damage_raw * (1 - (0.06 * defender.armor) / (1 + 0.06 * abs(defender.armor)))
        damage_final = apply_damage_block(defender, damage_mid)
    elif damage_type == "magical":
        damage_final = damage_raw * (1 - defender.magic_resist)
    elif damage_type == "pure":
        damage_final = damage_raw

    defender.hp_cur -= damage_final
```

#### 1.4.3 属性到战斗表现的直接计算式

Liquipedia `Attributes` 页可核对到：

```python
hp_max = hp_base + 22 * strength
mana_max = mana_base + 12 * intelligence
base_armor = armor_other + 0.167 * agility
main_attack_damage = attack_base + primary_attribute
```

这就是 Dota 的关键点：升级和装备先加属性，再由属性映射为派生战斗值。

### 1.5 Path of Exile

#### 1.5.1 命中 -> 伤害 -> 资源损失

PoE Wiki `Receiving damage` 页明确写出：接收伤害要依次判断是否命中、伤害多少、减伤多少、最终损失哪些资源。

PoE Wiki `Accuracy` 页给出命中率公式：

```python
hit_rate_uncapped = 1.25 * accuracy / (accuracy + (evasion * (1 / 5)) ** 0.9)
```

PoE Wiki `Damage` 页给出概括式：

```python
damage_raw = (
    (base_damage + added_damage)
    * increased_mult
    * more_mult
    * hit_rate_term
    * (crit_damage_mult * crit_rate_term)
)
```

#### 1.5.2 护甲与抗性

PoE Wiki `Armour` 页保留的旧版显式式：

```python
physical_reduction = armour / (armour + 25 * hit_physical_damage)
```

PoE Wiki `Resistance` 页可核对到：

```python
damage_after_resist = damage_raw * (1 - resist)
```

边界值：

| 项目 | 数值 |
|---|---:|
| 默认最大抗性 | `75%` |
| 最大抗性硬上限 | `90%` |
| 最低抗性硬下限 | `-200%` |

#### 1.5.3 资源扣除顺序

PoE Wiki `Receiving damage` 页可核对到：

- Energy Shield 先于其保护的资源结算
- 默认先保护 `Life`
- 若所有 `Life` 被移除，则死亡

统一写法：

```python
def lose_resources_poe(defender, damage_final):
    remaining = damage_final

    if defender.energy_shield > 0:
        taken = min(defender.energy_shield, remaining)
        defender.energy_shield -= taken
        remaining -= taken

    if remaining > 0:
        defender.hp_cur -= remaining

    if defender.hp_cur <= 0:
        defender.hp_cur = 0
        defender.state = "dead"
```

### 1.6 Dark Souls

#### 1.6.1 总流程

Dark Souls Wiki（Wikidot）`Damage Calculation` 页可核对到：

1. 先把各类伤害因子相乘
2. 用目标对应防御做防御函数
3. 再乘后续适用因子
4. 若攻击有多种伤害类型，则每种类型重复一次并求和

统一写法：

```python
def resolve_dark_souls_attack(attack_components, defender):
    total_damage = 0
    for component in attack_components:
        damage_raw = component.attack_rating * component.motion_value * component.other_multipliers
        damage_post_def = dark_souls_defense_function(damage_raw, component.defense_against_this_type)
        damage_final = damage_post_def * component.post_def_multipliers
        total_damage += damage_final

    defender.hp_cur -= total_damage
```

#### 1.6.2 Motion Value

同页可核对到：

| 动作 | `motion_value` |
|---|---:|
| 单手轻击常见值 | `100` |
| 双手轻击常见值 | `120` |
| 双手跳劈示例 | `155` |

可统一为：

```python
damage_raw = attack_rating * (motion_value / 100) * other_multipliers
```

#### 1.6.3 防御函数

Wikidot 页给出分段式：

```python
def dark_souls_defense_function(atk, defense):
    ratio = atk / defense

    if atk <= (1 / 8) * defense:
        return atk * 0.1
    if atk <= 1 * defense:
        return atk * ((19.2 / 49) * (ratio - 0.125) ** 2 + 0.1)
    if atk <= 2.5 * defense:
        return atk * ((-0.4 / 3) * (ratio - 2.5) ** 2 + 0.7)
    if atk <= 8 * defense:
        return atk * ((-0.8 / 121) * (ratio - 8) ** 2 + 0.9)
    return atk * 0.9
```

这个模型的意义很直接：

- 不是线性 `attack - defense`
- 同一个动作倍率在不同攻防比下放大效果不同
- 多属性伤害是分类型结算后求和

---

## 2. 角色成长

### 2.1 Pokemon 主系列

Bulbapedia `Statistic` 页可核对到现代主系列属性式：

```python
hp_max = floor(((2 * base_stat + iv + floor(ev / 4)) * level) / 100) + level + 10

other_stat = floor(
    (floor(((2 * base_stat + iv + floor(ev / 4)) * level) / 100) + 5) * nature_mult
)
```

这可以拆成三层：

```python
final_stat = template_layer + individual_layer + training_layer + level_layer
```

参数层级：

| 层级 | 参数 |
|---|---|
| 模板层 | `base_stat` |
| 个体层 | `iv` |
| 培养层 | `ev` |
| 等级层 | `level` |
| 性格修正层 | `nature_mult` |

### 2.2 Fire Emblem Awakening

Serenes Forest `Growth Rates / Full` 页可核对到成长率是逐项百分比。

统一写法：

```python
def level_up_fe(unit):
    for stat_name in unit.stats:
        if random_percent() <= unit.growth_rate[stat_name]:
            unit.stats[stat_name] += 1
            unit.stats[stat_name] = min(unit.stats[stat_name], unit.stat_cap[stat_name])
```

默认可核对样本：

| 角色 | HP | Str | Mag | Skl | Spd | Lck | Def | Res |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Avatar` | 80 | 55 | 50 | 50 | 50 | 55 | 40 | 30 |
| `Chrom` | 85 | 60 | 10 | 60 | 60 | 70 | 45 | 25 |
| `Lissa` | 70 | 30 | 50 | 45 | 45 | 60 | 25 | 35 |

Serenes Forest `Maximum Stats / Complete` 页可核对到终值受上限约束，例如：

| 角色 / 职业 | HP | Str | Mag | Skl | Spd | Lck | Def | Res |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Avatar / Tactician` | 60 | 25 | 25 | 25 | 25 | 30 | 25 | 25 |
| `Chrom / Lord` | 60 | 26 | 20 | 27 | 29 | 31 | 24 | 24 |
| `Lissa / Priest/Cleric` | 60 | 20 | 27 | 23 | 25 | 30 | 22 | 28 |

### 2.3 Dota 2

Dota 2 的成长不是“升级直接给最终攻击防御”，而是先增长属性，再映射。

```python
strength_total = strength_base + strength_gain_from_level + strength_gain_from_items
agility_total = agility_base + agility_gain_from_level + agility_gain_from_items
intelligence_total = intelligence_base + intelligence_gain_from_level + intelligence_gain_from_items

hp_max = hp_base + 22 * strength_total
mana_max = mana_base + 12 * intelligence_total
base_armor = armor_other + 0.167 * agility_total
main_attack_damage = attack_base + primary_attribute_total
```

这类模型的设计意义：

- “成长值”与“战斗值”分离
- 装备、等级、天赋都可以加到同一属性池
- 再统一映射成战斗表现

### 2.4 Path of Exile

PoE Wiki `Character class` 页可核对到职业起始属性：

```python
if class_type == "pure":
    primary_attr = 32
    other_attr_1 = 14
    other_attr_2 = 14
elif class_type == "hybrid":
    primary_attr_1 = 23
    primary_attr_2 = 23
    other_attr = 14
elif class_type == "scion":
    str_stat = dex_stat = int_stat = 20
```

PoE 的成长主轴不是传统随机成长，而是：

```python
final_power = class_start + passive_tree + equipment + skill_gems + ascendancy
```

---

## 3. 装备 / 强化

### 3.1 Pokemon 主系列

Bulbapedia `Damage` 页可核对到 Gen II 的类型增强持有物：

```python
damage_final = damage_before_item * 1.1
```

这一类设计的特点是：

- 没有传统装备栏
- 但持有物实质上是局部乘区装备
- 改的是某一类动作收益，不是全属性白值

### 3.2 Fire Emblem Awakening

Serenes Forest `Forging` 页可核对到：

| 项目 | 规则 |
|---|---|
| 可强化属性 | `Might` / `Hit` / `Critical` |
| 单属性最多强化 | `5` 档 |
| 单把武器总强化上限 | `8` 档 |
| `Critical` 上限 | `50` |

成本表可统一写为：

```python
forge_cost += 0.5 * weapon_worth   # +1 Might
forge_cost += 0.5 * weapon_worth   # +5 Hit
forge_cost += 0.5 * weapon_worth   # +3 Crit
```

示例页给出：

```python
steel_sword_worth = 840
forge_plan = {
    "might": 2,
    "hit": 15,
    "crit": 3,
}
total_cost = (1.5 + 3.0 + 0.5) * 840   # 4200G
```

### 3.3 Dota 2

Liquipedia `Attributes` 页可核对到基础属性装：

```python
gauntlets_of_strength = {"strength": 3}
belt_of_strength = {"strength": 6}
slippers_of_agility = {"agility": 3}
mantle_of_intelligence = {"intelligence": 3}
```

放进统一映射后就是：

```python
equip_strength = 3
hp_gain_from_item = 22 * equip_strength   # 66 HP

equip_agility = 6
armor_gain_from_item = 0.167 * equip_agility   # about 1.002 armor
```

Liquipedia `Items` 页可核对到背包结构：

| 区域 | 格数 |
|---|---:|
| 主背包 | `6` |
| 背包 | `3` |
| Stash | `6` |

Dota 装备模型的本质：

```python
item_effect = attribute_gain + direct_combat_effect + active_skill_effect
```

### 3.4 Path of Exile

PoE Wiki `Modifiers` 页明确区分：

```python
if modifier_scope == "local":
    item_base = modify_item_base(item_base, modifier)
elif modifier_scope == "global":
    character_final = modify_character_final(character_final, modifier)
```

页面可核对到的典型局部词缀：

```python
weapon_local_mods = [
    "% increased Physical Damage",
    "Adds # to # Damage",
    "% increased Attack Speed",
    "% increased Critical Strike Chance",
]

armor_local_mods = [
    "+# to Armour/Evasion/ES",
    "% increased Armour/Evasion/ES",
]
```

PoE 装备系统真正重要的不是“有没有词缀”，而是词缀落在哪一层：

```python
damage_final = (
    modified_weapon_base
    + added_damage_from_other_sources
) * increased_pool * more_pool
```

底材示例与唯一装备示例也能直接核对：

| 物品 | 参数 |
|---|---|
| `Broad Sword` | `15-21` 物理伤害，`5.00%` 暴击，`1.45 APS` |
| `The Whispering Ice` | `7.50%` 暴击，`1.30 APS`，`(14-18)% increased Intelligence` |

---

## 4. 已补充与待补充案例

### 4.1 本版新增

- `Dark Souls`：已补入完整防御分段函数与动作倍率 `motion_value`

### 4.2 暂未并入正式条目

下面这些你点名的案例，我这轮没有硬塞进正文，因为抓到的来源不够干净：

- `Arknights`
- `Warframe`
- `Hades`

原因不是“不知道大概机制”，而是当前能直接抓到的公开页里：

- `PRTS` 上 `伤害计算` 词条当前返回的是空页提示
- `Warframe Wiki` 与 `Fandom` 页面对本次抓取触发了反爬/验证页
- `Hades Fandom` 同样触发了验证页

下一轮如果你要继续补，我建议改成：

1. 先锁定你接受的来源范围  
2. 再逐个游戏补成和本文同格式的正式条目  

---

## 5. 资料来源

### Pokemon

- Bulbapedia, `Damage`  
  [https://bulbapedia.bulbagarden.net/wiki/Damage](https://bulbapedia.bulbagarden.net/wiki/Damage)
- Bulbapedia, `Statistic`  
  [https://bulbapedia.bulbagarden.net/wiki/Statistic](https://bulbapedia.bulbagarden.net/wiki/Statistic)
- Bulbapedia, `Experience`  
  [https://bulbapedia.bulbagarden.net/wiki/Experience](https://bulbapedia.bulbagarden.net/wiki/Experience)

### Fire Emblem Awakening

- Serenes Forest, `Calculations`  
  [https://serenesforest.net/awakening/miscellaneous/calculations/](https://serenesforest.net/awakening/miscellaneous/calculations/)
- Serenes Forest, `Growth Rates / Full`  
  [https://serenesforest.net/awakening/characters/growth-rates/full/](https://serenesforest.net/awakening/characters/growth-rates/full/)
- Serenes Forest, `Maximum Stats / Complete`  
  [https://serenesforest.net/awakening/characters/maximum-stats/complete/](https://serenesforest.net/awakening/characters/maximum-stats/complete/)
- Serenes Forest, `Forging`  
  [https://serenesforest.net/awakening/miscellaneous/forging/](https://serenesforest.net/awakening/miscellaneous/forging/)

### Dota 2

- Liquipedia, `Armor`  
  [https://liquipedia.net/dota2/Armor](https://liquipedia.net/dota2/Armor)
- Liquipedia, `Attributes`  
  [https://liquipedia.net/dota2/Attributes](https://liquipedia.net/dota2/Attributes)
- Liquipedia, `Damage`  
  [https://liquipedia.net/dota2/Damage](https://liquipedia.net/dota2/Damage)
- Liquipedia, `Items`  
  [https://liquipedia.net/dota2/Items](https://liquipedia.net/dota2/Items)

### Path of Exile

- PoE Wiki, `Damage`  
  [https://www.poewiki.net/wiki/Damage](https://www.poewiki.net/wiki/Damage)
- PoE Wiki, `Receiving damage`  
  [https://www.poewiki.net/wiki/Receiving_damage](https://www.poewiki.net/wiki/Receiving_damage)
- PoE Wiki, `Accuracy`  
  [https://www.poewiki.net/wiki/Accuracy](https://www.poewiki.net/wiki/Accuracy)
- PoE Wiki, `Armour`  
  [https://www.poewiki.net/wiki/Armour](https://www.poewiki.net/wiki/Armour)
- PoE Wiki, `Resistance`  
  [https://www.poewiki.net/wiki/Resistance](https://www.poewiki.net/wiki/Resistance)
- PoE Wiki, `Character class`  
  [https://www.poewiki.net/wiki/Character_class](https://www.poewiki.net/wiki/Character_class)
- PoE Wiki, `Modifiers`  
  [https://www.poewiki.net/wiki/Modifiers](https://www.poewiki.net/wiki/Modifiers)

### Dark Souls

- Dark Souls Wiki (Wikidot), `Damage Calculation`  
  [http://darksouls.wikidot.com/damage-calculation](http://darksouls.wikidot.com/damage-calculation)

