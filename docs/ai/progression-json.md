# 成长与解锁 JSON

进入「成长与解锁」，选「导入」查看预览。第一次尝试可用[最小科技树](examples/minimal.progression.json)。要试增量，先导入[沉船打捞](examples/full.progression.json)，再导入[把制造成本由 10 改为 12](examples/delta.progression.json)。预览中核对成长项、已有胶囊、待解析引用与位置，确认后整次导入可撤销。

## 给 AI 的任务

在「AI 规范」中复制生成要求。要引用当前胶囊时，勾选工程上下文，检查即将复制的标识和名称。文件由你转交，工作台不调用外部模型。以下任务可直接配合规范使用。

> 用现有的切割器、废金属胶囊画一张科技树。先研究基础工程学，再解锁图纸。制造切割器消耗 10 块废金属并取得装备。以获得装备为前置，开放深层货舱的探索资格。沿用我提供的来源和标识，保留手工布局。只输出工作区 JSON，缺少货舱时留下待解析的区域引用。

## 文件和身份

沿用[工作区 JSON v1](workspace-json.md)，`type` 为 `kapsule-workspace`，`version` 为数字 1，`workspace` 为 `progression`。新设计选稳定的 `source`。完整内容用 `mode: "full"`，按 `scope` 交换全部 `all`、指定成长图 `growthGraphs`、成长项 `growthItems` 或选区 `selection`。对象在各自集合内按 `id` 唯一识别。跨图引用指向原成长项。两项即使用同一枚切割器胶囊也各有自己的 `id`。

| 集合 | 身份与内容 |
| --- | --- |
| `growthGraphs` | `id`、`name`。可附 `description`、`tags`、`folder`、`favorite` 和设计状态 `status`，取 `draft`、`review` 或 `ready` |
| `growthItems` | `id`、`name`、`graphId`，只有一张图时可省略所属图。`capsuleId` 可选。`x`、`y` 一同省略时自动放置。`locked` 锁定布局 |
| `growthPaths` | `id`、`itemId`、`name`。`mode` 可选 `manual` 主动取得、`auto` 自动取得、`external` 外部授予。完整文件中某项没有途径时，生成一条与该项同标识的主动途径 |
| `growthConditions` | `id`、`pathId`。`kind: "item"` 用 `targetId` 指向前置成长项。`holding` 用 `capsuleId` 和正数 `amount` 指定持有要求。普通前置默认全部满足 |
| `growthCosts` | `id`、`pathId`、`capsuleId`、正数 `amount`。只在对应途径取得时支付，与持有要求分开 |
| `growthEffects` | `id`、`itemId`、`kind`。`grant`、`ability`、`resource`、`access` 用 `capsuleId` 取得装备、能力、资源或区域胶囊的探索资格。`level`、`area` 用 `targetId` 指向关卡、区域。数量默认 1 |
| `growthRefs` | 外部对象给出 `kind`、`id`、`name`，已知原来源时加 `source`。例如 `objects` 中的货舱是区域，`levels` 中的沉船是关卡 |

## 复用与保护

- 在相同来源下，引用已有胶囊只写 `capsuleId`。创建新胶囊时才随文件带上 `items`、`groups` 和所需依赖。胶囊原有属性保留在 `items[].attrs`，成长项的名称、说明和规则独立。成长文件不能删除共享胶囊或分组。
- 已建立的来源对应优先。找不到外部目标时保留 `pending` 的 `source`、`key`、`name`，到对应规则选择实际目标。仅有同名区域时仍需确认。授予资格不会改变关卡里的障碍或通路。
- 局部修改用 `mode: "delta"`，保留导出的 `source`、`id` 和 `baseline`。只写改变的字段，删项显式列在 `delete`。若本地也改了同一字段，在预览里处理冲突。新建成长项时在增量中显式附上取得途径。
- 完整工程、历史快照、素材与所有工作区一同备份请用 `.kapsule`。工作区 JSON 的结构见 [Schema](workspace.schema.json)。

## 取得途径、条件组合与选择限制

可直接导入[维修和勘探两项专精](examples/minimal.paths.progression.json)，再试[同时调整前置下限与专精上限](examples/delta.paths.progression.json)。[沉船打捞完整版](examples/full.progression.json)另有三条切割器取得途径、跨图前置和协会声望变化。

- 一个成长项可有多条 `growthPaths`。各自独立判断条件和资源成本，任一完成即可取得该项。自动途径含支付时仍需主动确认。`purpose: "active"` 的一条专门维护持续生效条件，不能代替取得途径或收取成本。
- 一条途径最外层的条件默认全部满足。用 `kind: "group"` 增加条件组。`operator` 选 `all`、`any`、`not` 或 `atLeast`，分别表示全部、任一、对全部结果取反或至少满足 `amount` 项。子项的 `parentId` 指向同一途径中的组，可以继续嵌套。未配置的组标为待确认。
- `item`、`holding`、`balance` 分别检查成长项等级、持有量、余额，比较值写 `amount`。`playerLevel` 和 `experience` 用 `value`。`attribute`、`counter`、`number`、`quest`、`exploration`、`flag`、`enum` 分别检查属性、累计次数、数值变量、任务、探索、布尔变量、枚举，名称写 `key`，要求写 `value`。`manual` 的 `key` 是交由策划判断的问题。
- 数值 `compare` 选 `eq`、`ne`、`gt`、`gte`、`lt`、`lte` 或 `between`，区间包含两端，上限写 `high`。布尔和枚举仅用 `eq` 或 `ne`。任一条件已满足时，同组内尚未确认的其他分支不会阻止判断。
- `growthEffects` 的 `raise` 用 `targetId` 指向要升级的成长项，`amount` 为等级增量。`stat` 和 `state` 用 `key`、`value` 修改属性或设置状态。`duration` 为 `once` 表示取得时发放，`while` 表示持有并生效时持续提供。
- `growthLimits` 的 `max` 是实际取得的项数上限。`growthItems[].limitIds` 指向本图内的组。`growthZones` 的 `color` 和 `collapsed` 只管显示，成长项的 `zoneId` 用于归入分区。`growthBookmarks` 用 `pose` 记录视口的 `x`、`y`、`z`，同时保留 `filter`、`density` 与可选的 `capsuleId`。以上对象均有 `id`、`name` 和 `graphId`。
- 让某条条件回到最外层，可在增量里写 `"unset": ["parentId"]`。只允许移除可选字段。同一行不得同时赋值和移除同一字段。删掉整组前须先移出或明确移除子条件。

## 等级、曲线和效果

先导入[潜水员训练](examples/minimal.levels.progression.json)，再导入[经验与奖励增量](examples/delta.levels.progression.json)。预览会列出复用「潜水员等级」的条件，请核对后决定是否更新。完整的氧气瓶、深潜装备和两套等级体系见[沉船打捞](examples/full.progression.json)。

| 集合 | 生成要求 |
| --- | --- |
| `growthShared` | 用 `id`、`name` 定义共享升级规则。`upgrade` 选 `once`、`finite`、`unlimited` 或 `repeat`。有限等级用正整数 `maxLevel`。`owner` 选 `global`、`actor` 或 `object`。`stack` 为 `replace` 或 `accumulate` |
| `growthItems` | `ruleId` 引用共享规则。同名字段覆盖该项的默认值。解除共享时可复制当前字段，再移除 `ruleId` |
| `growthTiers` | `itemId` 和正整数 `level` 对应一个等级。`breakpoint` 标记突破点。`custom` 是独立设置的类别，取 `conditions`、`costs`、`effects` 或 `paths`。独立途径包括其条件与成本。没有覆盖的类别继续继承 |
| `growthPaths`、`growthConditions`、`growthCosts`、`growthEffects` | 默认记录省略 `at`。单级记录以 `at` 指定所覆盖等级。只覆盖本级成本时，仍引用默认的 `pathId`。覆盖本级途径时，途径与其条件、成本必须使用相同的 `at`。持续生效条件单独设置 |
| `growthTracks` | 以 `name`、`owner`、`start` 和 `max` 定义体系，`max` 为 0 表示不限。`mode` 可选 `experience` 或 `direct`。`xpName` 是经验类型，`amount` 是每级固定需求，也可引用曲线。`continuous` 允许连续升级。满级 `overflow` 选 `stop`、`store` 或 `convert`，转换时以 `overflowId` 引用奖励胶囊，`rate` 为每点可换数量 |
| `growthRewards` | `trackId` 指向体系，`capsuleId` 指向奖励。数量用 `amount` 或曲线，`at` 为 0 表示每级发放，也可指定一个到达等级 |
| `growthCurves` | 提供 `name`、`kind`、`start` 和 `count`。等级表示到达的目标级。`start: 2` 的第一行就是 1 升 2。`count` 指预览范围，每次最多 10000 级。`markers` 按等级记录关键解锁名称 |
| `growthStats` | `name` 对应属性条件或效果的 `key`。基础值用 `base`，或以 `capsuleId`、`attrKey` 读取原胶囊的数值属性。`order` 用 `normal`、`bonusFirst` 或 `fixedLast`。直接设值在其他计算前生效，上下限最后应用 |

- 等级前置用 `kind: "rank"`、`targetId` 和 `amount`。发放经验或直接升级用效果 `experience` 或 `advance`，`targetId` 指向体系。技能点与科技点都引用原资源胶囊。
- `stat` 效果的 `statOp` 取 `set`、`add`、`percent`、`multiply`、`lower` 或 `upper`。百分比填 10 表示 10%，独立乘算填 1.1 表示乘以 1.1。`set` 取最大整数 `priority`，同优先级不同值需处理冲突。持续效果写 `duration: "while"`，可按效果指定 `stack`。恢复生效不会重新发放一次性奖励。
- 曲线和属性均可定义 `unit`、`precision`、`display`、`min`、`max` 及 `round`。计算精度和显示小数位为 0 至 12，取整方式选 `nearest`、`ceil` 或 `floor`。例如 12.3 块废金属在计算精度 0、向上取整时收 13 块。
- 成本、数值效果、升级经验和升级奖励可用 `curveId`。`parameters` 只覆盖本引用的 `base`、`step`、`rate`、`exponent` 或 `params`。`overrides` 是等级到数值的映射。优先级从高到低为本引用的单级值、曲线的单级值、带本地参数的公式。恢复某个字段用增量 `unset`。当前按完整映射修改 `overrides` 时，保留没有改动的其他等级。
- `kind` 支持 `linear`、`geometric`、`power`、`exponential`、`logarithm`、`sigmoid` 和 `formula`。公式用 `level` 或「等级」、从 0 开始的 `i`、四个参数和 `params` 中的变量。只计算加减乘除、括号和 `min`、`max`、`pow`、`sqrt`、`log`、`exp`、`abs`、`ceil`、`floor`、`round`。缺变量、除零和无效值会报告所在等级。
- `table` 的 `values` 依次列出各级数值。`keys` 的 `points` 按 `level` 升序提供 `value`，`interpolation` 可为 `linear`、`smooth` 或 `step`。`segments` 的同名字段按 `from`、`to` 给出闭区间，每段选上述公式类型并从 `i = 0` 重新计算。各段不能重叠。
- 逐级对照中，累计为从起始级算起的总和，边际收益为相邻两级的收益差。每局收入固定时，预计局数等于累计需求除以每局收入后向上取整。未模拟随机产出、交易或长期供需。
