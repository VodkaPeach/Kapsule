# 成长与解锁 JSON

进入「成长与解锁」，选「导入」查看预览。第一次尝试可用[最小科技树](examples/minimal.progression.json)。要试增量，先导入[沉船打捞](examples/full.progression.json)，再导入[把制造成本由 10 改为 12](examples/delta.progression.json)。预览中核对成长项、已有胶囊、待解析引用与位置，确认后整次导入可撤销。

## 给 AI 的任务

需要限制改动时，在「AI 任务」里选操作、对象、字段与允许新增的集合，填写具体要求，复制文本或下载。需要通用规范时，在「AI 规范」中复制生成要求。要引用当前胶囊时，勾选工程上下文，检查即将复制的标识和名称。文件由你转交，工作台不调用外部模型。以下任务可直接配合规范使用。

> 用现有的切割器、废金属胶囊画一张科技树。先研究基础工程学，再解锁图纸。制造切割器消耗 10 块废金属并取得装备。以获得装备为前置，开放深层货舱的探索资格。沿用我提供的来源和标识，保留手工布局。只输出工作区 JSON，缺少货舱时留下待解析的区域引用。

## 文件和身份

沿用[工作区 JSON v1](workspace-json.md)，`type` 为 `kapsule-workspace`，`version` 为数字 1，`workspace` 为 `progression`。新设计选稳定的 `source`。完整内容用 `mode: "full"`，按 `scope` 交换全部 `all`、指定成长图 `growthGraphs`、成长项 `growthItems`、选区 `selection` 或[其他局部范围](#按等级交换与审阅)。对象在各自集合内按 `id` 唯一识别。跨图引用指向原成长项。两项即使用同一枚切割器胶囊也各有自己的 `id`。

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

## 走查起点、方案与连续多局

从[最小走查方案](examples/minimal.walk.progression.json)开始，可用已掌握的工程学研究图纸。[沉船打捞](examples/full.progression.json)包含制造、专精改选、出发和撤离三套方案。[走查增量](examples/delta.walk.progression.json)针对这份沉船文件，将起点废金属从 8 调到 10、死亡时新增经验保留比例从 25% 调到 40%。导入预览中的其他修改需要另行核对。

| 集合 | 生成要求 |
| --- | --- |
| `growthSubjects` | 用 `id`、`name` 指定模拟对象，`kind` 为 `actor` 或 `object`。可选 `capsuleId` 复用胶囊。两个氧气瓶可用同一胶囊，升级按模拟对象分开记录 |
| `growthProfiles` | 每个起点有 `id`、`name`。`actorId`、`objectId` 指向当前角色和装备。`members` 指定出发成员，空列表表示全部。`startRun` 为真时先建立局外进度，再进入局内 |
| `growthSeeds` | 以 `profileId` 归属起点。`scope` 选局外起点 `base`、出发带入 `carry` 或进入局内后的配置 `run`。`carry` 只列资源、持有和能力，数量不能超过局外已有数量。未列任何带入配置时全部带入。`subjectId` 可指定已取得进度的归属 |
| `growthPlans` | `id`、`name` 和可选的 `profileId`。未指定起点时从零开始 |
| `growthSteps` | 每行有稳定的 `id`、`planId` 和 `kind`。同方案内按列表顺序执行。使用确切的取得途径，遇到不满足的步骤停下 |
| `growthRuns` | 由走查保存，含 `name`、`created`、`bindings`、`initial`、`log`、`state` 和逐步 `snapshots`。历史按当时的结果展示，继续走查时用身份映射找到当前设计。原设计已删除时可查看历史。生成设计时省略这些记录 |

起点的 `kind` 及步骤中的手动干预使用以下约定。

- `balance`、`holding`、`ability` 以 `capsuleId` 指向资源、装备或能力。能力用布尔 `value`。`grantItem` 指向成长项，`xp` 和 `rank` 分别设置体系的累计经验和等级，`discount` 设置成长项的实付百分比。后四类用 `targetId`，50 表示半价。
- `attribute`、`counter`、`number` 用 `key` 和 `amount`。`quest`、`exploration`、`manual`、`flag` 用 `key` 和布尔 `value`，`enum` 用 `key` 和文字 `value`。`playerLevel` 和 `experience` 可直接提供未绑定体系的数值。
- 数量、等级、经验均用 `amount`。可选 `operation` 为 `set`、`add` 或 `sub`。设置已有起点不补发历史奖励。走查中直接授予或移除进度、指定事件、改余额与状态会留下手动干预记录。

方案还可使用下列操作。

| `kind` | 目标和参数 |
| --- | --- |
| `take` | `targetId` 指向 `growthPaths` 的某条取得途径。资格、成本与互斥分别判断。外部授予仍按该途径检查 |
| `gainXp`、`advance` | `targetId` 指向等级体系，`amount` 为新增经验或直接提升的等级数 |
| `switch`、`remove`、`event` | 分别以 `targetId` 切换模拟对象、以 `targetId` 移除成长项、以 `key` 标记一次局内事件 |
| `start`、`end` | 开始新局可用 `profileId` 指定出发配置。结束本局用 `outcome` 指向结局 |
| `respec`、`swap` | `ruleId` 选择洗点规则。洗点用 `scope` 和 `targetId` 指定范围。改选用 `targetId` 指向要退出的成长项、`pathId` 指向新途径 |
| `reset` | `targetId` 指向 `growthResets` 中的一条规则 |

## 结算、退款和重置

- `growthGraphs`、`growthItems`、`growthTracks`、`growthEffects` 可指定 `retention`。`run` 局内临时，`permanent` 立即保留，`settle` 结算后保留，`outcome` 按结局决定。`growthRetentions` 以 `kind` 和 `capsuleId` 为资源余额、持有和能力设定保留方式。
- `growthOutcomes` 增加自定义 `id` 和 `name`。内置结局为 `success`、`death`、`abandon`。`growthSettlements` 每行以 `outcome`、`source`、`target` 和目标组成唯一范围。`source` 可选 `brought`、`earned`、`spent`，分别对带入剩余、局内新增、已消耗数量结算。先消耗带入数量再消耗新增，未带入部分留在局外。
- `target` 为 `balance`、`holding`、`ability` 时用 `capsuleId`，为 `graph`、`item`、`track`、`effect` 时用 `targetId`，`all` 用作通用规则。具体效果、具体目标、所属图依次优先。没有覆盖时按继承规则和通用结局处理。默认带入剩余保留，消耗不返还，新增只在成功时带回。
- `mode` 取 `keep`、`drop`、`ratio`、`fixed`、`convert`、`effect`。比例按 `amount` 的百分比计算，等级取整。固定量以实际数量为限。转换时 `effectId` 指向资源奖励，`amount` 表示每单位转换数量。执行一次效果时 `effectId` 指向对应成长效果。结算按最终保留的经验重算升级奖励。
- `growthRespecs` 使用 `gate` 设定 `free`、`deny`、`fee` 或 `require`。费用以 `capsuleId` 和 `fee` 指定。条件引用 `requirePathId` 的前置部分。`depend` 选 `block`、`cascade` 或 `keep`，分别阻止、连带退回或保留下游。`refund` 选 `full`、`ratio`、`fixed` 或 `none`，比例和固定量用 `amount`。`growthRefunds` 用 `respecId` 和 `capsuleId` 单独覆盖。每笔退款以当时实付数量为上限，费用单列。
- `growthEffects` 中即时发放的 `policy` 选 `first`、`each`、`run` 或 `condition`。最后一种以 `requirePathId` 指定再次领取的前置，缺失时保留 `pendingGate`。持续效果根据当前生效条件计算，不会再次记账。
- `growthResets` 以 `id`、`name` 和 `scope` 定义周期重置。`level`、`item`、`branch` 的 `targetId` 指向成长项，`graph` 指向成长图，`actor`、`object` 指向指定模拟对象，`all` 覆盖全部。`keepIds` 列出保留项。`requirePathId` 指定触发条件，`effectId` 指定额外奖励，`convertId` 指定转换目标资源所用的奖励，`amount` 为每级转换数量。

## 成长验证

[最小用例](examples/minimal.case.progression.json)按方案取得图纸并检查最终状态。[沉船打捞](examples/full.progression.json)附带四份用例。[验证增量](examples/delta.case.progression.json)将取得切割器标为必须可达，并调整制造后的余额预期。切割器被其他图和用例引用，先核对共享影响，再确认是否更新所有使用方。

- `growthItems.required` 可标记必须可达的目标。多目标要求最终同时持有。整张图的各项从相同起点独立检查。`growthSteps.kind` 也接受 `sync`，用于原样重放检查自动取得的操作。
- `growthCases` 用 `id` 和 `name` 标识验证用例。`graphId`、`category` 指定归属与分类。`planId` 引用原操作方案，不填则只检查初始条件。`profileIds` 中的每个起点单独执行一次。留空时沿用方案起点。`runId` 可指定一份记录的原始起点，这时不要同时指定 `profileIds`。
- `growthChecks` 以 `caseId` 归属用例。`step` 为 0 表示起点检查自动取得后，正整数表示方案中第几步之后，默认 −1 表示最终。`compare` 支持 `eq`、`ne`、`gt`、`gte`、`lt`、`lte` 和 `between`，区间上限为 `high`。布尔值只接受 `eq`、`ne`。缺失的检查目标保留为 `pending`，缺失的必经途径保留为 `pendingPath`。未解析的预期不能通过。

| 预期 `kind` | 目标 | 预期结果 |
| --- | --- | --- |
| `obtained`、`level`、`blocked` | `targetId` 指向成长项 | 是否取得、当前等级、是否因组内名额被锁定 |
| `balance`、`holding`、`ability` | `capsuleId` 指向胶囊 | 余额、持有数量、是否拥有能力 |
| `rank`、`xp`、`trackRewards` | `targetId` 指向等级体系 | 体系等级、累计经验、升级奖励发放次数 |
| `attribute`、`runs` | 属性使用 `key`，局数不需要目标 | 计算后的属性值、局数 |
| `limit`、`rewards`、`path` | `targetId` 分别指向互斥组、成长效果、取得途径 | 已选数量、效果发放次数、通过该途径取得的次数 |
| `route` | `targetId` 指向成长项。`level` 默认 1，`pathId` 可约束必经途径 | 此步的状态下是否存在指定路线。该搜索不改变用例后续步骤 |
| `outcome` | `outcome` 为内置结局或自定义结局标识 | 最近完成的结局 |

记录中的 `snapshotKeys` 表示同时保存了各步结果的身份对应关系。`growthReviews` 仅保存策划的处理选择，`stamp` 记录当时的检查依据，`status` 为 `confirmed` 或 `ignored`，`notes` 可写说明。恢复待处理时移除对应记录。生成设计增量时保留记录和处理决定，不凭空补写。

搜索按起点、实际折扣和取得途径进行。默认不洗点、不假定收入。可以显式加入洗点规则以及一套从开局至结算的每局方案，中途只允许按规则取得、切换模拟对象、获得经验或升级。估算备款局数使用指定资源的启动资金除以每局收入并向上取整，每局收入不会记入余额。各资源分开计算，只有明确给出每种资源的换算权重才汇总消耗。最低启动资金按已验证的操作顺序衡量，逐种资源保持其他投入不变，计入余额前置、实付顺序与返还。

## 按等级交换与审阅

### 选定范围

点「JSON」选择完整内容或比较基准。增量可以相对工程快照或上次同步的来源生成。默认后缀为 `.progression.json`。清单会列出所选对象、随附依赖和仅保留的引用。

| `scope` | 选择方式 |
| --- | --- |
| `all` | 当前工程的成长工作区，包括工程模板、成长图快照和已保存的走查记录。个人模板和本机任务记录不随文件输出 |
| `growthGraphs`、`growthBranches`、`growthZones` | 一张或多张成长图、从指定起点向下展开的分支、视觉分区 |
| `selection`、`growthItems`、`growthLimits` | 当前选区、指定成长项、互斥组与成员 |
| `growthRange` | 选择成长项、等级体系或曲线中的一种，起止等级都包含在内 |
| `growthTracks`、`growthCurves`、`growthShared`、`growthStats` | 等级体系、曲线、共享规则、属性叠加规则 |
| `growthRetentions`、`growthSettlements`、`growthRespecs`、`growthResets` | 保留、结算、洗点、重置规则 |
| `growthProfiles`、`growthPlans`、`growthCases`、`growthRuns` | 走查起点、操作方案、验证用例、走查记录 |
| `growthTemplates`、`growthVersions` | 成长模板和单张成长图的快照 |
| `growthPresets` | [成长交付设置](#交付成长设计)和所选对象。整工作区设置只记录选择方式，使用时读取目标工程 |

- `growthScope.focus` 以集合名为键，值是选中对象的标识数组。分支范围列出展开后的成长项，分区和互斥组同时列出成员。`growthRange` 只选择 `growthItems`、`growthTracks`、`growthCurves` 中的一种，另填整数 `from` 和 `to`。完整文件保留所属图、基础规则和计算所需的定义。导回已有对象时只默认接收区间内的改动。
- `growthScope.dependencies` 默认 `necessary`，追溯必要的前置和计算依赖。`references` 尽量只带目标标识与名称，所属对象和运算必需的结构仍会随附。`extended` 带上前置所在的整张图。也可以手动添加其他图、成长项或共享定义。没有本地对应的外部目标保留原条件和待解析信息。
- 已匹配的范围外依赖默认只读。完整工作区或指定的完整成长图可以选择替换，随附的前置图保留其他内容。增量只能合并。默认保留已有位置，把新增项放在空白处，也可采用文件排布或重新整理选中范围。删除须另行确认。

### 一次只改一个等级

先导入[沉船打捞](examples/full.progression.json)，再导入[逐级增量](examples/delta.edits.progression.json)。示例把氧气瓶第 4 级成本改为 9，潜水员第 25 级经验改为 910，在共享成本曲线第 5 级增加标记。每行有一个独立的修改位置。

```json
{
  "type": "kapsule-workspace",
  "version": 1,
  "workspace": "progression",
  "mode": "delta",
  "source": "kapsule-wreck-growth",
  "growthEdits": [
    { "kind": "growthCosts", "id": "bottle", "field": "overrides", "level": 4, "value": 9 }
  ]
}
```

- `growthEdits` 只用于增量。以 `kind`、`id`、`field`、`level` 定位，`level` 是实际等级。`growthCosts`、`growthEffects`、`growthTracks`、`growthRewards`、`growthCurves` 可修改 `overrides`。修改曲线本身还可以填写 `points` 的关键点数值、`values` 的表格值和 `markers` 的标记文字。
- 移除单级覆盖、关键点或标记时写 `"clear": true` 并省略 `value`。表格必须保持连续，`values` 只能改已有等级。调整表格起点或长度时提供完整表格。同一列不能同时整列和逐级提交，同一格不能重复出现。
- 其他单项用原集合和稳定的 `id` 修改。取得途径、条件、效果、结算规则、验证用例和单步预期均可独立提交。省略的对象和字段保持原样。局部数值覆盖写在使用方，改共享曲线前先核对全部使用方和已有覆盖。
- 同步基准按字段和等级比较。本地改第 3 级、外部改第 5 级可合并。双方改同一格且值不同，或不能可靠判断原值，预览会要求确认。保留工作台生成的基准，不自行编造。

### 本机任务

1. 在沉船示例中选「AI 任务 → 调整逐级经验」，选择「潜水员等级」和 20–50 级。任务文本含要求、允许修改的字段、当前设计与返回结构。分析路线只接收文字报告。
2. 自行把文本交给 AI。修改任务只返回一个 `mode: "delta"` 的工作区对象，原样保留 `source` 和 `growthTaskId`，沿用原标识。只调整经验时，逐级填写 `growthTracks` 的 `overrides`，数值必须为正。省略 `baseline`、`growthScope` 和未改字段。
3. 回到生成任务的工程和浏览器，选原任务的「审阅回传」，粘贴或选择文件。工作台按本机保存的原范围和基准核对。普通导入遇到任务标识也会查找原记录。删除任务记录或清除该浏览器数据后，无法再核对该任务。
4. 第 15 级、30 级奖励和共享曲线等越界改动单列并默认排除。可按级别、分支、改动类型和字段筛选，批量选择仅接收范围内的内容。扩大范围须逐项选择并确认。共享定义和删除另行核对。漏选新途径所需的前置、成本或所属对象时不能写入。
5. 对照图、数值差额和曲线。先处理冲突并核对使用方，点「写入前验证」。可对照新增和解决的问题、路线、关键成本和原步骤用例，也可以在候选设计中走查。取消保留原工程，确认导入前自动保存工程快照，整次导入可一次撤销。

### 模板与快照

导入[研究图纸模板](examples/minimal.library.progression.json)，或先导入[完整示例](examples/full.library.progression.json)再试[更新模板说明与快照名](examples/delta.library.progression.json)。

- `growthTemplates` 和 `growthVersions` 都使用 `id`、`name`、`description`、`created`、`file`、`bindings`。时间以毫秒记录。`file` 是工作台生成的无嵌套历史的完整范围文件，快照只保存一张完整图。每条身份对应的 `kind`、`key` 指向归档内的对象，`id` 对应当前工程，失去对应时可为空。只修改名称或说明时，省略保存的文件和对应关系。
- 工程模板复用当前胶囊。个人模板只保存在当前浏览器，跨工程使用时须选择新建或明确对应。共享曲线、体系和规则可以沿用或复制。恢复成长图前自动保存本图备份，默认保留当前胶囊的属性。共享曲线等已变动时，恢复设计采用快照副本，避免覆盖其他图正在使用的定义。

## 交付成长设计

点「交付」，窄屏从「更多」进入。默认选中当前成长图。下载只读取当前工程，点「保存设置」才会保存本次选择，可更新、另存、删除或撤销。想把一版设计固定下来，另存成长图快照。

| 交给谁 | 文件和范围 |
| --- | --- |
| 继续编辑的策划 | 选「可编辑成长设计」，得到 `.progression.json`。按选定范围附上必要依赖，保留原始备注。整个工作区还包含工程模板、快照、已保存的走查和交付设置。需要增量时从「JSON」导出 |
| 断网评审的同事 | 选 HTML，展开等级，沿前置和后续成长项跳转，拖动滑杆查曲线。文件带有交付范围内能完整使用的走查起点和方案，可向前、回退、尝试另一途径与结算。刷新后清空本页操作。未附整个工程或编辑器 |
| 看图或核对数据的同事 | PNG 多页打成 ZIP，SVG 纵向排版，PDF 按页打印。Markdown 按章节列明细。CSV 和 XLSX 按成长项、途径和等级列行，详细版加对象与途径标识 |
| 读取规则的程序 | 选「引擎数据」，得到 `.progression.engine.json`。交接前核对 `warnings`。结构见下方「引擎数据」 |

只将第一类文件用于导入、合并和 AI 回传。只读资料的备注与说明、检查结果、走查报告默认关闭。检查结果是所选设计的静态检查。走查报告按交付时的设计重跑方案，选择整个工作区时另附已保存走查的摘要。局部范围不截断方案中的步骤。范围内的结算若需要未选中的成长效果，文件会标明缺口，补选对应成长图后可重新生成完整走查。仅交付曲线、选定等级区间或隐藏成本、效果时，不附走查和检查结果。折叠分区、隐藏部分等级只影响阅读方式，收件人仍可在交互稿中展开。分享前核对文件中的名称、条件、资源和起点。

### 生成成长交付设置

[最小示例](examples/minimal.delivery.progression.json)只保存「全图阅读」。[完整示例](examples/full.delivery.progression.json)包含装备评审与潜水员等级需求两份设置。导入后预览[增量](examples/delta.delivery.progression.json)，可以逐项核对信息密度、等级显示和截止等级。若本地也改了同一字段，先处理冲突。

在 `workspace: "progression"` 的工作区文件中用 `growthPresets` 数组。每项有稳定的 `id`，新增时填写 `name`。导出设置本身时选 `scope: "growthPresets"`，设置内的 `scope` 描述下次交付的范围。生成增量时沿用原 `source`，只写标识与要改的字段。

| 字段 | 允许值与作用 |
| --- | --- |
| `format` | `html`、`png`、`svg`、`pdf`、`md`、`csv`、`xlsx`、`json` 或 `engine`。缺省为 `html` |
| `scope`、`ids` | 缺省 `all`，此时 `ids` 为空。其他范围选 `growthGraphs`、`growthBranches`、`growthZones`、`growthItems`、`growthTracks`、`growthCurves` 或 `growthRange`。填写相应对象标识，分支填写起点成长项。标识不可重复。选中对象已删除时需要重新选择 |
| `rangeKind`、`from`、`to` | 等级区间的对象选 `growthItems`、`growthTracks` 或 `growthCurves`。起止均为非负整数，包含两端。非区间交付用 `to` 限制无限等级的展开，默认到 100 级 |
| `density`、`levels` | 密度选 `compact`、`standard` 或 `detail`。等级选 `all`、`marks` 或 `first`，分别显示全部、首尾与关键等级或首级。紧凑图纸精简成长项的途径明细，需要逐条核对时选标准或详细 |
| `fold`、`foldedIds` | `open` 全部展开，`closed` 全部折叠，`saved` 按记录的分区标识折叠。用于图纸和 HTML |
| `legend`、`costs`、`effects`、`includeNotes`、`checks`、`report` | 布尔开关。前三项默认开启，后三项默认关闭。只控制阅读资料，两种 JSON 各用自己的字段范围 |
| `values` | 引擎文件默认 `formula`，或选 `levels` 展开逐级值 |

### 引擎数据

顶层类型为 `kapsule-progression-engine`，`version` 为 1。`scope.kind` 标明范围，局部文件的 `scope.focus` 指出所选对象，等级区间另有 `from`、`to`。局部文件需要与相同工程标识的定义配合使用，不能据此推断范围外规则或删除未出现的对象。

- 按 `id`、`graphId`、`itemId`、`pathId` 等标识连接成长图、成长项、取得途径、条件、互斥组、成本和效果。保留等级体系、共享规则、属性叠加、结算、洗点与重置。通过 `items` 读取被引用胶囊的标识、名称、必要的 `attrs` 数值或单位，以及已有 `engineRefs` 对应。`areaRefs` 与 `levelRefs` 只指向关卡的区域和关卡本身。`pending`、`pendingGate` 和 `warnings` 提示待解析目标与局部限制。
- `formula` 保留曲线形式、公式、参数、关键点或表格及单级覆盖。区间导出仍可能带有计算必需的完整定义。`levels` 将曲线转为 `kind: "table"`，从 `start` 起依次读取 `values`。成本、效果、经验与升级奖励使用曲线或覆盖时，读取该使用方以实际等级为键的 `levelValues`。其中已计入独立参数、单级覆盖及整条途径替换。某级被替换时，按该级生效的途径或效果读取，不能回退到已被替换的默认费用。固定数值继续读 `amount` 或 `value`。
- 例如潜水员 20–50 级的逐级文件有 31 个经验值。第 20 级使用 `growthTracks[0].levelValues["20"]`，不以第 20 个数组元素代替。公式缺变量、越界或单位不一致时，先修正对应定义再展开。
- 生成时排除布局、私有备注、交付设置、模板、快照、走查起点、方案和历史。重置规则引用的角色或装备保留对应标识。文件用于读取规则，当前不包含引擎插件、运行时或游戏工程。

展开单个对象限 10,000 级，阅读资料累计限 150,000 个等级，引擎展开预算为 500,000 个数值。图纸最多 500 页。单元格超过 32,767 个字符时改用 CSV。大范围可分图或分段导出，公式形式无需预先展开数值。
