# 状态与行为 JSON v1

用 `.behavior.json` 交换行为方案、状态图、行为树、条件规则表和设计时序。要连同实际关卡、素材、其他工作区和工程快照一起带走，用完整工程包。行为文件保留指向具体关卡实例的身份，导入时不会自动创建一份关卡或在关系画布上放置胶囊。

## 用巡游鱼试一次

1. 在「JSON」里导入[最小示例](examples/minimal.behavior.json)。打开推演，点「听见异响」，确认从巡逻进入调查。示例没有位置，首次导入会整理布局。
2. 在新工程导入[完整示例](examples/full.behavior.json)。声源距离为 6 米，听觉范围为 10 米，听见异响后进入调查。5 秒内发现玩家就转入追踪，原调查计时随之取消。失去目标进入搜索，等待 4 秒后返回，到达路线后继续巡逻。
3. 预览[增量示例](examples/delta.behavior.json)。它应只修改调查超时和听觉范围。接收后，6 米处发出的异响超出 4 米范围，巡游鱼留在巡逻。临时把声源距离设为 3 米，再触发异响。等待 2 秒，巡游鱼应从调查转入返回。
4. 在空白工程导入[沉船行为组合示例](examples/combination.behavior.json)。打开「搜索附近」单步，核对调用「是否调查」后返回「成功搜索」。在「水密门通行」中试算已供电、未解锁，应得到「保持锁定」。在状态图注入「警报」，推进 3 秒再注入「关门」，打开「警报与关门」对照。与设计的 2 秒相比，实际延迟了 1 秒。
5. 重复导入相同文件不会再建一套方案。可在「导入记录」恢复导入前的版本。测试临时参数不会改写方案默认值。

## 文件与范围

文件头使用 `"type": "kapsule-workspace"`、`"version": 1` 和 `"workspace": "behavior"`。工程格式 v8、归档容器格式 1 与此文件版本分开管理。保留导出时的 `source`、对象 `id` 和 `baseline`。引用应使用同一来源的稳定标识，可以是中英文。不要按名称重新编号。

| scope | 包含内容 | 可替换 |
| --- | --- | --- |
| `all` | 整个行为工作区及使用的胶囊 | 整个行为工作区 |
| `behaviorPlans` | 选定的完整方案、图、步骤、输入、关联、覆盖、标记和检查处理记录 | 对应完整方案 |
| `machines` | 所选图及必要输入、标记和处理记录 | 否 |
| `selection` | 选中的状态和内部转换、树分支、规则行或时序内容，连同所属步骤、必要输入、调用目标和参与者 | 否 |
| `behaviorInputs` | 选定的事件或参数及其所属方案 | 否 |

默认 `mode` 为 `full`，可合并或新建工程。只有完整内容中上表允许的范围可替换。替换会移除范围内未列出的对象，应用前要核对删除清单。局部合并保留省略内容。

默认随附直接引用的胶囊以及属性依赖。在「随附胶囊」里可取消勾选，留下 `capsuleRef`。若仍有随附胶囊的属性指向它，文件会保留该依赖。选区之外的主要入口、初始状态和子图链接用 `chartRef`。两种待解析引用都含 `source`、`key`、`name`，对应本地标识留空。导入时先按来源和标识尝试解析。可在「引用位置」指定本地对应对象，或稍后合并完整文件。不按同名自动改接待解析引用。

## 对象与字段

[完整 Schema](workspace.schema.json) 声明字段、枚举、类型和完整文件的必填项。工作台还会核对引用、所属方案、值类型、任务权限及本机的并发修改。每个集合内的标识必须唯一。所有会被引用或更新的对象都应显式给出 `id`。坐标以状态图左上方向为原点，向右和向下为正，时间单位为秒。

| 集合 | 含义与约束 |
| --- | --- |
| `groups`、`items` | 沿用工程胶囊及分组。名称用 `title`，属性用原有的 `attrs`。关卡的实例属性覆盖仍在关卡里 |
| `behaviorPlans` | 行为方案需要 `name`。可用 `mainId` 选本方案的主图 |
| `machines` | 图表用 `kind` 指定状态图 `state`（默认）、行为树 `tree`、规则表 `rules` 或时序图 `sequence`。需要 `name` 和 `planId`。可设同图 `initialId`、目录 `folder`、排序 `order`、收藏和备注 |
| `behaviorInputs` | 需要 `planId`、`name`、`kind`。事件 `event` 没有默认值。布尔 `flag`、数值 `number` 必须带对应类型的 `value` |
| `states` | 需要 `machineId` 和 `name`。位置用 `x`、`y`。可设置 `final`、`draft`、`description`、`notes`、`locked`、`expanded`、同方案子图 `linkId` 和关联胶囊 `capsuleId`。仅有子图链接时用于编辑导航。同时设置 `child: true` 后作为子状态机执行 |
| `transitions` | 需要 `machineId`、同图的 `from` 和 `to`。可以连回自身。触发、条件、优先级和顺序决定行为。折点 `bends` 和曲线偏移 `curve` 只影响连线外观 |
| `behaviorSteps` | 进入、持续、离开用 `stateId` 和 `when` 的 `enter`、`during`、`exit`。转换步骤用 `transitionId` 和 `effect`。同一位置用 `order` 升序排列 |
| `behaviorBindings` | `capsuleId` 和 `planId` 关联主体和方案。相同组合只能出现一次。每枚胶囊最多一个 `primary: true`。首个关联默认生效 |
| `behaviorOverrides` | 以 `objectId` 和 `capsuleId` 标明关卡实例及来源。可选 `planId` 指向该主体已关联的方案，`initialId` 指向生效主图内的状态。参数覆盖用 `values` 数组，每项仅含 `inputId` 和对应类型的 `value`。一个实例一份覆盖，一个参数最多一项。未解析的关卡对象保留 `objectSource` |
| `behaviorMarks` | `machineId`、`name` 和 `kind`。注释 `note`、分区 `zone`、书签 `bookmark`。可附尺寸、颜色、分区状态成员 `members`、折叠标记或缩放值 |
| `behaviorReviews` | `machineId`、检查规则 `rule`、依据摘要 `stamp`、处理方式 `status`。确认用 `confirm`，忽略用 `ignore`。可附状态、转换和理由。沿用工作台导出的记录，依据变化后重新检查 |

## 四种表达如何配合

以下内容按 `machineId` 归入同一方案的图表。引用用标识，显示名称可修改。新图和新节点使用新的标识，复制时一并重映射内部关系。图表间共享的胶囊保持原标识。

| 集合 | 写法 |
| --- | --- |
| `behaviorNodes` | `nodeType` 为节点种类，`parentId` 为空的节点是根。同级用 `order` 定执行顺序。选择 `selector`、顺序 `sequence` 和并行 `parallel` 可带多个子节点，修饰节点只带一个。动作 `action` 可指定 `capsuleId` 和 `result`，未指定结果时由推演者回答。判断 `condition` 可用 `inputId`、`op`、`literal` 或条件表达式 `test`。图表的 `direction` 取 `down` 或 `right`，不影响顺序 |
| `behaviorColumns` | `role` 为 `in` 或 `out`。`itemType` 取 `flag`、`number`、`enum`、`text`、`capsule` 或仅限输出的 `behavior`。枚举值在 `choices` 中用逗号分隔，`inputId` 可关联同类型参数 |
| `behaviorRows` | 以 `order` 表示正式顺序，`join` 取 `all` 或 `any`。行可带 `enabled`、`priority`、`weight`、`result`、`group`、`fallback`。没有普通行命中后才选默认行。图表的 `policy` 可为 `first`、`priority`、`all`、`unique` 或 `weighted` |
| `behaviorCells` | `rowId` 和 `columnId` 在表内唯一确定单元格。空输入匹配任意值。`test` 可为 `eq` 等比较配 `literal`，或 `range` 配 `low`、`high`、`boundary`，例如 `[)`。另支持 `ref` 配 `inputId`、`formula` 配 `formula`、胶囊 `capsuleId` 和行为选择 `behavior` 配 `targetId`。试算只返回所选标识 |
| `behaviorActors`、`behaviorMessages` | 参与者可引用 `capsuleId`。消息用 `kind`、`fromId`、`toId` 与 `order`。可引用 `eventId` 对照实际事件。图表 `timing` 取 `order` 或 `exact`。精确时间按秒累加 `delay`、`reaction`、`duration`。用 `branch`、`loop`、`parallel` 开始区段，`else` 分隔分支，`end` 收束。设计不会产生实际事件 |
| `behaviorPorts`、`behaviorArgs` | 参数声明用 `inputId` 关联图内参数，`role` 为 `in` 或 `out`。输入可标 `required` 或带默认 `literal`。树节点 `nodeType: "call"` 和步骤 `kind: "call"` 用 `targetId` 指向图表。调用方用 `nodeId` 或 `stepId` 配 `portId` 记录映射，`inputId` 取调用方参数，输入也可给 `literal`。每次调用单独保存局部进度 |

公式写作 `[距离] <= [听觉范围（米）]`，在单元格直接输入时前置 `=`，JSON 只写表达式。支持括号、算术、比较、逻辑、`min`、`max`、`abs`、`clamp`、`if` 等纯函数。表达式只读取显式给定的数据。未知函数、除数为零或缺少参数时不能据此作出决定。

状态的 `entryId` 可指定默认子状态，转换的 `entryId` 可指定本次进入的位置。`history` 取 `start`、`shallow` 或 `deep`，分别表示重新开始、恢复直接子状态和恢复完整路径。子状态与上层规则竞争时，优先级相同时子状态优先。结束状态的 `result` 可供上层或调用方以 `trigger: "result"` 接收。自身转换设置 `retain: true` 可以仅执行转换步骤，保留当前进度。

## 一次单步

- 触发方式 `trigger` 可为收到事件 `event`、检查条件 `condition`、进入状态后超时 `timeout`、收到事件后延迟 `delay`。事件用 `eventId`，计时用非负 `seconds`。离开状态取消该状态的未到期计时。
- 附加条件 `condition` 使用 `always`、`compare`、`manual` 或 `draft`。比较左侧用 `inputId`，右侧用常量 `value` 或同类型参数 `compareId`。布尔支持 `eq`、`ne`，数值另支持 `lt`、`lte`、`gt`、`gte`。在 `description` 里写人工判断问题。待完善的转换跳过。
- 一次单步读取同一批输入，按 `priority` 降序、`order` 升序选择首条成立的转换。默认优先级为 50，默认顺序为 0。完全并列时按稳定标识排序，建议显式写清顺序。一次最多切换一个状态。结束状态保留终态。
- 开始时执行初始状态的进入步骤。每步判断后处理持续步骤。发生转换时再依次处理离开、转换和新状态的进入步骤。步骤 `kind` 为 `describe` 时仅展示文字或动作胶囊。用 `set` 和 `inputId`、`value` 设置本次推演参数。用 `emit` 和事件 `inputId` 在下一步发出事件。
- 本阶段按手动输入验证决策。不会自动移动实际关卡实例、执行游戏动作或模拟感知。临时输入、计时和单步记录均不进入交换文件。

## 增量和冲突

`mode: "delta"` 只能合并到已有工程。用原标识提交变化的字段，新增对象需满足完整约束。省略字段保留原值，普通数组字段提交修改后的完整数组。要清除可选字段可写 `"unset": ["compareId"]`，同一项中不能再写这个字段。要移除转换可写 `"delete": {"transitions": ["旧转换"]}`。行为文件不允许彻底删除胶囊或分组。

按同步基准逐字段比较，布局默认保留本地。改变执行次序应明确写 `order`。同一字段在两边改成不同内容时需选择。遇到共享胶囊，先核对其他使用方。可以保留本地、在完整文件中另建对应胶囊，或确认更新所有使用方。删除或替换前还要核对由此失效的步骤和实例覆盖。有实际修改才自动建立导入前快照，整次应用可撤销。

## AI 任务

从选区、当前图或整份方案发起任务，核对可改字段。也可新建独立方案或只要分析。在预览中确认正文与大小，复制或下载后自行传递。任务不自动联网。正文默认不附私人备注、胶囊属性、图片和历史。任务记录按工程留在当前浏览器中，包含目标、权限和比对基准，支持取消与删除。工程包不会带走这份本机任务记录。

从关卡中的 02 号巡游鱼进入，选择「仅此实例」，只勾选听觉范围。任务给出当前值和返回所需的身份。接收时在「本机记录」找到原任务，沿用 `taskId`、`source` 和指定的覆盖标识。即使实例原来完全继承，也可创建第一次覆盖。此类任务只合入勾选参数的值，保留其他参数。若同时改写 01 号、方案默认值或共享胶囊，预览会单列并排除越界项。只有其余内容能独立成立，才可确认只接收范围内的修改。

分析任务仅用于阅读报告。需要实际修改时另开修改任务。若出现任务不符、主体变化或本地冲突，回到原任务核对来源与对象。使用方已变化时请重新准备任务。一般导入不能代替带任务标识的回传核对。

## 常见错误

| 预览提示 | 修正方法 |
| --- | --- |
| 找不到状态或转换端点不同图 | 给出同一张图中的起点和终点标识，补齐依赖，保留原来源 |
| 默认值或比较值类型不符 | 数值写 `8`，布尔写 `true`，不要写为字符串。事件不写 `value` |
| 缺少初始状态 | 在图属性中指定本图状态，或在检查面板预览修复。未指定时仍可保存草稿 |
| 实例待解析 | 导入同来源关卡，或在「引用位置」为该胶囊选择已有实例。不会凭名称创建关卡对象 |
| 越界或任务不符 | 核对原任务、范围、字段和来源。需要更大范围时重新发起任务 |
