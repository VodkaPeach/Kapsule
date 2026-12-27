# 状态与行为 JSON v1

用 `.behavior.json` 交换行为方案、状态图、行为树、条件规则表和设计时序。要连同实际关卡、素材、其他工作区和工程快照一起带走，用完整工程包。行为文件保留指向具体关卡实例的身份，导入时不会自动创建一份关卡或在关系画布上放置胶囊。

## 用巡游鱼试一次

1. 在「JSON」里导入[最小示例](examples/minimal.behavior.json)。打开推演，点「听见异响」，确认从巡逻进入调查。示例没有位置，首次导入会整理布局。
2. 在新工程导入[完整示例](examples/full.behavior.json)。声源距离为 6 米，听觉范围为 10 米，听见异响后进入调查。5 秒内发现玩家就转入追踪，原调查计时随之取消。失去目标进入搜索，等待 4 秒后返回，到达路线后继续巡逻。
3. 预览[增量示例](examples/delta.behavior.json)。它应只修改调查超时和听觉范围。接收后，6 米处发出的异响超出 4 米范围，巡游鱼留在巡逻。临时把声源距离设为 3 米，再触发异响。等待 2 秒，巡游鱼应从调查转入返回。
4. 在空白工程导入[沉船行为组合示例](examples/combination.behavior.json)。打开「搜索附近」单步，核对调用「是否调查」后返回「成功搜索」。在「水密门通行」中试算已供电、未解锁，应得到「保持锁定」。在状态图注入「警报」，推进 3 秒再注入「关门」，打开「警报与关门」对照。与设计的 2 秒相比，实际延迟了 1 秒。
5. 用[两种巡游鱼](examples/advanced.behavior.json)核对派生。普通型的追踪时长是 8 秒，胆小型是 2 秒。修改普通型的调查条件，两者一起更新。修改普通型的追踪时长，胆小型继续使用自己的值。
6. 重复导入相同文件不会再建一套方案。可在「导入记录」恢复导入前的版本。测试临时参数不会改写方案默认值。

## 文件与范围

文件头使用 `"type": "kapsule-workspace"`、`"version": 1` 和 `"workspace": "behavior"`。工程格式 v8、归档容器格式 1 与此文件版本分开管理。保留导出时的 `source`、对象 `id` 和 `baseline`。引用应使用同一来源的稳定标识，可以是中英文。不要按名称重新编号。

| scope | 包含内容 | 可替换 |
| --- | --- | --- |
| `all` | 整个行为工作区及使用的胶囊 | 整个行为工作区 |
| `behaviorPlans` | 选定的完整方案、图、步骤、输入、关联、覆盖、标记和检查处理记录 | 对应完整方案 |
| `machines` | 所选图及必要输入、标记和处理记录 | 否 |
| `selection` | 选中的状态和内部转换、树分支、规则行或时序内容，连同所属步骤、必要输入、调用目标和参与者 | 否 |
| `behaviorInputs` | 选定的事件或参数及其所属方案 | 否 |
| `behaviorScenes` | 指定独立测试场景、模拟对象、输入和所需方案 | 否 |
| `behaviorCases` | 验证用例、预期、初始布置和输入 | 否 |
| `behaviorExperiments` | 实验配置和需要的用例 | 否 |
| `behaviorRecords`、`behaviorResults` | 已保存的推演记录、实验结果和所需依赖 | 否 |

默认 `mode` 为 `full`，可合并或新建工程。只有完整内容中上表允许的范围可替换。替换会移除范围内未列出的对象，应用前要核对删除清单。局部合并保留省略内容。

默认随附直接引用的胶囊以及属性依赖。在「随附胶囊」里可取消勾选，留下 `capsuleRef`。若仍有随附胶囊的属性指向它，文件会保留该依赖。选区之外的主要入口、初始状态和子图链接用 `chartRef`。两种待解析引用都含 `source`、`key`、`name`，对应本地标识留空。导入时先按来源和标识尝试解析。可在「引用位置」指定本地对应对象，或稍后合并完整文件。不按同名自动改接待解析引用。

## 对象与字段

[完整 Schema](workspace.schema.json) 声明字段、枚举、类型和完整文件的必填项。工作台还会核对引用、所属方案、值类型、任务权限及本机的并发修改。每个集合内的标识必须唯一。所有会被引用或更新的对象都应显式给出 `id`。坐标以状态图左上方向为原点，向右和向下为正，时间单位为秒。

| 集合 | 含义与约束 |
| --- | --- |
| `groups`、`items` | 沿用工程胶囊及分组。名称用 `title`，属性用原有的 `attrs`。关卡的实例属性覆盖仍在关卡里 |
| `behaviorPlans` | 行为方案需要 `name`。可用 `mainId` 选本方案的主图 |
| `machines` | 图表用 `kind` 指定状态图 `state`（默认）、行为树 `tree`、规则表 `rules` 或时序图 `sequence`。需要 `name` 和 `planId`。可设同图 `initialId`、目录 `folder`、排序 `order`、收藏和备注 |
| `behaviorInputs` | 需要 `planId`、`name`、`kind`。事件 `event` 没有默认值。其他输入必须带对应类型的 `value`，类型和范围见下文 |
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

## 参数、条件与行为设置

`behaviorInputs` 的 `scope` 为行为参数 `parameter`、只读胶囊属性 `attribute`、同一对象的共享变量 `shared`、局部变量 `local` 或关卡公共状态 `public`。胶囊属性按 `capsuleId` 和 `attrKey` 读取 `items[].attrs`。未指定胶囊时使用当前主体。关卡实例的属性覆盖优先，不改写原始文本。共享变量和公共状态可通过 `sharedKey` 指定同名数据。

- 小数 `number`、整数 `integer`、时间 `time` 和方向 `direction` 用数字。时间是非负秒数，方向用度。布尔 `flag` 用 true 或 false。
- 文本 `text`、枚举 `enum`、具体对象 `object` 和胶囊 `capsule` 用字符串。枚举需在 `choices` 中用逗号列出有效选项。对象集合 `objects` 是不重复的标识数组。坐标 `point` 写成 `{"x":3,"y":5}`。
- 事件用 `topic` 选择内置来源或自定义。用 `behaviorEventFields` 定义 `eventId`、参数名、类型、默认值和 `required`。发送步骤的 `payload` 按参数名填值，`receiver` 选择自身、指定对象、同类、附近、参与者、协作组或全部。连续传递保留来源与途经对象。

下列集合使用 `planId`、`name`，可附 `order` 和 `notes`。

| 集合 | 写法 |
| --- | --- |
| `behaviorConditions` | `operator` 取 `all`、`any`、`not` 时用 `parentId` 组织子条件，取反只接一项。可用 `compare`、`range`、`contains`、`exists`、`event`、`state`、`time`、`space` 和 `expr`。以 `ref` 和 `groupId` 复用命名条件，禁止循环。缺数据时保留「无法判断」 |
| `behaviorSenses` | `kind` 为视觉、听觉、接触、距离或自定义。用 `rangeId` 引用作用范围。渐进模式 `gradual` 的 `gain`、`decay` 按秒计，`delay` 延迟衰减。约束为 `low ≤ leave ≤ enter ≤ high`。记忆使用 `ttl`、`confidence` 与 `loss`。未开启 `omniscient` 时不能追踪不可见对象的实时位置 |
| `behaviorTargets` | `sources` 可包含当前感知、记忆、事件、指定集合与报告。按 `strategy` 排序，`weights` 以指标名映射系数。数量 `limit` 为 0 表示全选。用 `hold`、`margin`、`untilInvalid`、`pursue` 和 `forceEventId` 控制换目标 |
| `behaviorTeams` | 同名协作组以 `shareTargets`、`sharePosition`、`shareAlert`、`shareTasks` 区分共享内容。报告有独立可信度和有效期 |
| `behaviorChannels` | 同名通道用 `exclusive` 或 `shared` 声明使用方式。可用 `stateId` 限定状态。按 `priority` 竞争，`interrupt` 选择暂停、取消、等待或保护 |
| `behaviorRandoms` | `uniform` 等概率、`weighted` 加权、`bag` 无放回、`range` 数值区间。可设 `repeat`、`cooldown`、动态 `expression` 和 `integer`。抽取按种子、对象、规则与抽取序号分别记录 |
| `behaviorVersions` | 单方案快照包含 `time` 与独立的 `data`，其中 `root` 指定方案，其他集合保存当时内容。快照不递归包含快照，AI 上下文默认省略它们 |

方案绑定的 `combination` 取 `choice` 时按 `slot` 择一，`parallel` 单独启停。实例用 `plans` 显式选择启用的组合。派生方案及每条继承记录以 `baseId` 指向直接父方案中同一集合的来源，`ownFields` 只列主动覆盖的字段。导出指定方案时默认带父方案，可勾选合并生效内容为独立方案。父方案变化先核对直接和间接影响。个人行为库留在本机。

执行步骤用 `ruleId` 指定前提，`completionId` 指定完成条件，`execution` 指定立即、持续、人工或外部处理，`deadline` 为超时秒数。支持变量增减与清空、事件、计时、等待、转换、启停、移动、转向、查找和切换目标、交互、动作及子行为。步骤按所属状态或转换的 `order` 排列。动作胶囊和游戏侧逻辑需要明确指定如何完成。

## 独立推演

从「更多操作」导入[异响与追踪](examples/lab.behavior.json)，选普通型巡游鱼，点「独立推演」。选择「异响之后」可以只看决策。切换到「断桅遮挡」，方向键控制玩家，拖动可直接调试对象位置。按步长推进时，时钟会先处理期间到期的事件。相同种子和输入可以重现选择。

| 集合 | 主要字段及约束 |
| --- | --- |
| `behaviorScenes` | 每个场景用 `planId` 指向所属方案。`mode` 为 `logic` 或 `space`。空间尺寸 `width`、`height`、网格间距 `grid` 和模拟步长 `delta` 均为正数，单位文字用 `unit`。种子 `seed` 是文本。`answers` 可选交互询问 `interactive`、预设 `preset` 和严格自动 `strict` |
| `behaviorObjects` | 场景内对象需 `name`、所属 `planId`、`sceneId`、`x`、`y` 与 `kind`。主体 `actor` 和玩家 `player` 复用 `capsuleId`，也可临时模拟。给 `solutionId` 指定一个方案，或通过 `plans` 列出实际组合。默认按胶囊绑定决定。可写 `initialId`、`values`、`angle`、`speed` 和 `routeId` |
| 布置 | 墙 `wall`、障碍 `obstacle` 和触发范围 `zone` 使用中心坐标、`w`、`h` 和角度。墙与障碍的 `blockMove`、`blockSight` 分别控制移动和视线。区域用 `eventId` 和可选 `receiverId` 指定进入时的事件。路线 `route` 使用绝对坐标点列 `points`，至少两个点，`loop` 控制循环 |
| `behaviorSignals` | 需 `planId`、`sceneId`、`name`、`kind`、`time`。指定 `receiverId`、`sourceId`、`subjectId` 对应本场景的接收方、来源和目标。`event` 用 `eventId`、`payload`，`sense` 用 `senseId`、目标和布尔 `value`，`value` 用 `inputId` 与同类型 `value`。`timer` 用 `transitionId` 或 `stepId` 标明计时来源，用 `value` 写剩余秒数。其余可选 `position`、`state`、`target`、`forget`、`enable`、`answer`。预设判断用 `transitionId`、`nodeId` 或 `stepId` 指定位置 |

所有时间以秒计。序列里的 `time` 从开始计时，临时发送时从当前时刻计时。重复发送时 `interval` 为正数，`count` 为含首次在内的正整数。`preset: true` 只把输入放入常用操作，点选或批量发送后才执行。单次注入和关闭前的临时改值不会保存，选择「写回初值」会列出涉及的模拟对象、参数、位置和初始状态。

### 执行顺序与恢复

- 先运算空间位置和同刻输入，再判断感知、目标和通道。每个状态机按优先级降序、子状态优先、`order` 升序选择转换。离开、转换步骤、进入依次执行。新发出的事件进入下一轮，时间可以不变。单步能在事件、条件、转换和子行为边界停下。连续 64 轮没有推进时间时暂停，保留路径。
- 转换的 `held` 表示条件需连续成立的时长。超时转换可加 `interval` 重复检查。步骤的 `timerPolicy` 默认 `cancel`，离开取消。选择 `keep` 跨状态保留，`pause` 在重入时继续，`restart` 重入时重计，`object` 可保留到行为停止之后。`deadline` 限定执行时长。步骤 `when: "interrupt"` 在抢占时执行清理。
- 方案的 `interruptPlanId` 和 `interruptEventId` 限定允许抢占的行为或事件。步骤和树节点的 `protected` 可保护执行进度。恢复方式 `resume` 取 `decide`、`continue`、`restart` 或 `follow`。最后一种用 `followId` 指向后续方案。恢复前检查目标和 `resumeRuleId` 指定的条件。
- 行为树和规则表的 `sampling` 可选 `reactive`、`event`、`interval` 和 `continuous`。固定更新间隔用 `interval`，单位为秒。动作结果和条件不确定时可以暂停补答，严格自动模式会报告缺少依据的位置。
- 场景保存与方案副本和快照一起处理。新派生方案可独立安排测试。场景坐标、尺寸和路线点都是执行输入，合并时不受图表布局偏好影响。跨场景引用会被拒绝。

## 一次单步

- 触发方式 `trigger` 可为收到事件 `event`、检查条件 `condition`、进入状态后超时 `timeout`、收到事件后延迟 `delay`。事件用 `eventId`，计时用非负 `seconds`。超时和延迟转换可写 `secondsId`，引用本方案可调的 `time` 参数。进入状态或收到延迟事件时读取当时的生效值。离开状态取消该状态的未到期计时。
- 附加条件 `condition` 使用 `always`、`compare`、`manual`、`draft`、`group` 或 `expression`。命名条件用 `ruleId`，表达式写入 `expression`。比较左侧用 `inputId`，右侧用常量 `value` 或同类型参数 `compareId`。布尔支持 `eq`、`ne`，数值另支持 `lt`、`lte`、`gt`、`gte`。在 `description` 里写人工判断问题。待完善的转换跳过。
- 一次单步读取同一批输入，按 `priority` 降序、`order` 升序选择首条成立的转换。默认优先级为 50，默认顺序为 0。完全并列时按稳定标识排序，建议显式写清顺序。一次最多切换一个状态。结束状态保留终态。
- 开始时执行初始状态的进入步骤。每步判断后处理持续步骤。发生转换时再依次处理离开、转换和新状态的进入步骤。步骤 `kind` 为 `describe` 时仅展示文字或动作胶囊。用 `set` 和 `inputId`、`value` 设置本次推演参数。用 `emit` 和事件 `inputId` 在下一步发出事件。
- 图内单步按手动输入验证决策。不会自动移动实际关卡实例、执行游戏动作或模拟感知。临时输入、计时和单步记录均不进入交换文件。

## 增量和冲突

`mode: "delta"` 只能合并到已有工程。用原标识提交变化的字段，新增对象需满足完整约束。省略字段保留原值，普通数组字段提交修改后的完整数组。要清除可选字段可写 `"unset": ["compareId"]`，同一项中不能再写这个字段。要移除转换可写 `"delete": {"transitions": ["旧转换"]}`。行为文件不允许彻底删除胶囊或分组。

按同步基准逐字段比较，布局默认保留本地。改变执行次序应明确写 `order`。同一字段在两边改成不同内容时需选择。遇到共享胶囊，先核对其他使用方。可以保留本地、在完整文件中另建对应胶囊，或确认更新所有使用方。删除或替换前还要核对由此失效的步骤和实例覆盖。有实际修改才自动建立导入前快照，整次应用可撤销。

## AI 任务

从选区、当前图或整份方案发起任务，核对可改字段。也可新建独立方案或只要分析。在预览中确认正文与大小，复制或下载后自行传递。任务不自动联网。正文默认省略私人备注、图片和整份历史。附参数默认值时可带上当前行为实际读取的胶囊属性，未引用的属性仍省略。任务记录按工程留在当前浏览器中，包含目标、权限和比对基准，支持取消与删除。工程包不会带走这份本机任务记录。

从关卡中的 02 号巡游鱼进入，选择「仅此实例」，只勾选调查时长。任务给出当前值和返回所需的身份。接收时在「本机记录」找到原任务，沿用 `taskId`、`source` 和指定的覆盖标识。即使实例原来完全继承，也可创建第一次覆盖。此类任务只合入勾选参数的值，保留其他参数。若同时改写 01 号、方案默认值或共享胶囊，预览会单列并排除越界项。只有其余内容能独立成立，才可确认只接收范围内的修改。

分析任务仅用于阅读报告。需要实际修改时另开修改任务。若出现任务不符、主体变化或本地冲突，回到原任务核对来源与对象。使用方已变化时请重新准备任务。一般导入不能代替带任务标识的回传核对。

## 常见错误

| 预览提示 | 修正方法 |
| --- | --- |
| 找不到状态或转换端点不同图 | 给出同一张图中的起点和终点标识，补齐依赖，保留原来源 |
| 默认值或比较值类型不符 | 数值写 `8`，布尔写 `true`，不要写为字符串。事件不写 `value` |
| 缺少初始状态 | 在图属性中指定本图状态，或在检查面板预览修复。未指定时仍可保存草稿 |
| 实例待解析 | 导入同来源关卡，或在「引用位置」为该胶囊选择已有实例。不会凭名称创建关卡对象 |
| 越界或任务不符 | 核对原任务、范围、字段和来源。需要更大范围时重新发起任务 |

## 断点、验证用例与结果

用[巡游鱼验证示例](examples/verification.behavior.json)对照普通型与胆小型。用[三秒钟的调查记录](examples/trace.behavior.json)检查历史证据和当前重跑的区别。将「前往调查」改成手动判断，旧记录里鱼仍在第 2 秒进入调查，重跑时需要重新回答。

| 集合 | 写法 |
| --- | --- |
| `behaviorBreaks` | `kind` 取 `enter`、`exit`、`transition`、`emit`、`event`、`nodeStart`、`success`、`failure`、`write`、`condition`、`target`、`interrupt`、`time`、`conflict` 或 `stop`。`interrupt` 在实际让出通道前暂停。`time` 用秒数指定时刻。可限定 `sceneId`、`actorId`、`solutionId`、`expression` 和具体设计标识。`hits` 为命中间隔，`once` 表示只停一次 |
| `behaviorCases` | `planId`、`name`、`sceneId`、`duration` 必填。场景保存对象和输入。`seed`、`answers` 可覆盖场景设置。`sequenceId` 标明预期从哪张时序图生成。转换为独立场景时保留主体的随机序列 `streamId` |
| `behaviorExpectations` | 指定 `planId`、`caseId`、`name`、`kind`，用 `actorId` 指定观察对象。可用 `solutionId` 限制运行方案。时间窗口用 `start`、`end`，时间和数值容差分别为 `jitter`、`tolerance` |
| `behaviorExperiments` | `caseIds`、`plans`、`seeds` 和参数的每个取值逐项组合，`repeats` 为重复次数。用 `inputId` 与 `values` 给第一组参数，`dimensions` 的每项包含另一对 `inputId` 和 `values`。同一参数只能指定一次。`trackId` 指定要统计追踪时长的状态。派生方案按继承关系对应输入和状态 |
| `behaviorRecords` | 保存时写入 `created`、独立设计 `data` 和 `history`。后者包括场景、种子、结束时刻、操作序号、外部操作 `commands` 和当时证据 `events`。同刻有多步时按操作序号回看。原回答可用于回放，转用例时不作为预设 |
| `behaviorResults` | 保存时写入当时设计、实验配置、每个样本的参数与判断、首次差异及统计。`report.samples` 每一项都带 `status`、`variation` 和 `results`，`report.stats` 只统计已完成的样本。取消后未运行的组合不计入样本量 |

用 `at` 在 `time` 检查 `stateId`，用 `order` 按 `states` 逐项核对状态，允许重复。用 `never` 和 `forbid` 禁止进入指定状态或执行 `stepId`。`response` 从收到 `eventId` 计至进入指定状态，`time` 表示时限。`duration` 以 `time` 表示预计停留时长。`value` 比较 `inputId` 与 `value`。`event` 与 `emit` 区分收发。`target` 用 `targetId`，留空表示没有目标。`position` 比较 `x`、`y` 的直线距离。`parallel` 核对 `plans` 同时运行。`interrupt` 和 `resume` 分别核对中断与恢复。`node` 检查 `nodeId` 的结果，`rule` 检查 `rowId` 的命中。`manual` 由人填写验收依据。

每条预期独立判断。`pass` 已通过，`fail` 有违反预期的证据，`pending` 需要人工判断，`unverified` 缺少配置或没有执行完毕。例如示例里缺坐标的预期需要补充 `x`、`y` 后再运行。使用预设答案时保留标记。实验的覆盖项可反查用例，未覆盖不能证明该路径不可达。

保存记录与结果时不会把其他历史递归写入 `data`。跨工程导入时，`identities` 另记历史标识和当前对象的对应关系。默认 AI 上下文排除记录、结果、断点与私人备注。

## 在关卡走查中启用行为

先预览[引擎室关卡](examples/engine-room.level.json)，再预览[引擎室警戒](examples/engine-room.behavior.json)。两份文件的 `source` 一致。反向导入时，`objectSource` 保存待解析的原始身份。不要按实例名称猜测目标。

`behaviorOverrides.walk` 只对指定的关卡实例生效。没有启用时沿用关卡的固定巡逻。每条 `behaviorLinks` 记录都要给出 `id`、`overrideId`、`planId` 与 `kind`。方案必须关联这个实例的胶囊。将 `enabled` 设为 `false` 可停用一条联动并保留配置。

| 联动方式 | 必要内容与效果 |
|---|---|
| `event` | 关卡发出自定义事件 `key`，向实例投递行为事件 `inputId`。可用 `payload` 指定符合事件定义的参数 |
| `set` | 收到 `key`，把可调整的参数 `inputId` 临时设为 `value` |
| `start`、`stop` | 收到 `key` 后启停该实例组合中的方案 |
| `emit` | 行为发出 `inputId` 时通知关卡事件 `key`。由关卡触发器决定目标、延迟与操作 |
| `enter`、`exit` | 进入或离开 `stateId` 时通知关卡事件 `key` |
| `point`、`object`、`player` | 给移动步骤 `stepId` 指定同层坐标 `px`、`py`，或同层 `objectId`，或当前玩家。同一步骤只允许一个已启用的目的地 |

直接指定对象或玩家允许读取其同层实时位置。需要遵守视线和记忆时，省略这种绑定，使用感知和目标选择规则。事件名相同不会自动联动。

移动步骤可设 `travel` 为 `move`、`follow`、`search`、`flee`、`return`、`pause`。沿路线使用 `kind: "route"`，保持距离使用 `kind: "distance"`。按米、秒和度设置 `speed`、`distance`、`turnSpeed`、`tolerance`、`replan` 和 `deadline`。返回位置 `backTo` 可选 `leave`、`nearest`、`next`、`start` 和 `spawn`。失败处理 `onFailure` 可选 `stop`、`retry`、`return`。计时已到上限会结束重试。可在转换中用 `trigger: "result"` 区分 `blocked`、`unreachable`、`timeout` 与 `success`。

批量实验的 `profiles` 保存选中实例的名称、初始状态和当时的类型化参数与属性值。每份配置为 `{name, initialId?, values: [{inputId, value}]}`。对象引用和坐标沿用测试场景，显式指定的实验参数最后覆盖。不需要把关卡一并交给实验接收者。

## 沉船打捞验收

从「更多操作 → 沉船打捞验收」或[货舱示例](examples/salvage.behavior.json)新建独立工程。在普通型巡游鱼的「独立推演 → 验证」中运行「取得遗物后，舱门封锁、两鱼分头返回」。用例时长 12 秒，种子为 274，共 20 条预期。6 个对象运行 8 份方案。

| 时间 | 可观察到的行为 |
| --- | --- |
| 0.2 秒至 2 秒 | 水密门断电时没有打开。0.5 秒恢复供电，1 秒收到开门命令，2 秒可以通行 |
| 1.5 秒至 3 秒 | 诱饵的发声状态吸引两条鱼。失效后不再发声。没有钥匙，宝箱仍然上锁 |
| 4 秒至 4.3 秒 | 01 号亲眼发现潜水员，02 号先收到同伴报告，可信度 0.65。02 号亲眼看到目标后逃离 |
| 5 秒 | 宝箱确认钥匙并发出警报。水密门封锁。警戒闪烁抢占交互通道，开箱中断，游泳继续 |
| 6 秒至 11 秒 | 01 号失去目标，搜索后返回。02 号在 8 秒回到巡逻。9 秒解除封锁，门仍关闭。11 秒 01 号恢复巡逻 |

这里只用独立场景演示配合。水密门的供电与钥匙由定时输入提供，诱饵吸引目标、警报与通道抢占由方案决定。实际关卡的路线、触发器与延迟关门见[关卡联合推演](#在关卡走查中启用行为)。

跨方案发消息时，发送与接收事件各用自己的 `id` 和名称，公共事件标识 `sharedKey` 明确填为同一个值，例如 `wreck.alarm`。发出事件的步骤用 `inputId` 指向本方案的事件，`receiver` 决定发送给哪些对象。接收方按自己的参数定义核对消息并决定如何响应。只有名称相同不会自动联动。关卡触发器仍通过 `behaviorLinks` 明确接入。

示例故意保留独立的反例方案，其中有离开状态后继续运行的计时器、循环调用和被完全遮挡的规则。它没有绑定到货舱的任何对象。另有失败、需人工确认、配置不完整的用例。交付可运行的货舱场景时，选择普通型巡游鱼，并只勾选货舱及其用例。

## 选择随附依赖

- 方案默认附带父方案。省略父方案时，`baseRef` 用 `source`、`key`、`name` 记录来源。子项在未接回时仍可编辑，重新导入父方案后，局部覆盖继续保留。选择合并生效内容会得到独立方案，不会解除原工程的继承。
- 导出一张图或选区时，可以只保留调用引用。选定多张图后，范围内的调用继续相连。省略的调用图、指定入口和调用参数端口分别用 `chartRef`、`entryRef`、`portRef` 表示。重新导入同来源的依赖后在「查找引用」核对。
- 取消随附某个用例，同时省略依赖它的实验和历史存档。单独省略存档可保留全部当前用例。这类文件用 `behaviorPartial: true` 标识，限定 `mode: "full"`、`scope: "behaviorPlans"`。接收方可以合并，不可用省略的内容替换现有方案。
- 修改共享内容时，确认使用方和受影响的实例。仅修改一份方案的可调参数值时，可只写入可用的实例覆盖或直接派生的末级方案。独立副本重接副本内部的引用，原有主体继续使用原方案。明确选择更新全部使用方才会改共享定义。删除内容另行确认。

## 只改 02 号的调查时长

使用[引擎室关卡](examples/engine-room.level.json)和[行为文件](examples/engine-room.behavior.json)。从「巡游鱼 02」的实例进入，选「AI 任务 → 仅此实例」，勾选调查时长。任务返回示例中的来源、任务、覆盖和输入标识以当前浏览器生成的为准。下方仅说明值应该写在哪里，不能用示意标识替代实际标识。

```json
{
  "type": "kapsule-workspace",
  "version": 1,
  "workspace": "behavior",
  "mode": "delta",
  "source": "本机工程来源",
  "taskId": "原任务标识",
  "behaviorOverrides": [
    {
      "id": "任务中指定的覆盖标识",
      "values": [{ "inputId": "调查时长参数标识", "value": 8 }]
    }
  ]
}
```

1. 保存任务记录，重新打开工程后从「本机记录」接收。02 号原来使用 5 秒，接收后为 8 秒。01 号以及方案默认值保持 5 秒。若本地期间已改成 7 秒，先比较 7 秒与 8 秒。
2. 如果回传同时含有 `behaviorInputs` 的共享默认值、其他实例的值或不在任务内的步骤，预览会标出并排除。先核对待接收项，只在剩余改动能独立成立时确认。应用前可以在预览副本中运行相关用例。一次撤销会恢复整次导入。
3. 「扩展当前方案」允许按新标识补充所选范围的内容。「仅补充场景和用例」只能增加场景、对象、输入、用例及预期，不能借此改写已有步骤。共享调用关系变化后，仍同时核对原授权和当前实际影响。需要更大范围时重新准备任务。

### 分析失败用例

打开[验证示例](examples/verification.behavior.json)，运行「反例 · 过早返回」。在首次差异点「分析此次推演」，时间填 4 至 5 秒。核对实际为追踪，预期为返回。可删去设计或预期后再复制。材料包含现场初始值、种子、起止时刻、期间输入、决策、条件实际值、计时及中断信息。恢复旧记录时使用当时保存的设计。

分析时先区分记录直接证明的事实、可能原因和仍需验证的假设。仅分析的任务没有接收修改的入口。修复需要单独选定可改字段。通过外部工具处理时，请自行核对并发送预览中的正文。工作台不会自动联系模型。

## 选择交付文件

打开「交付」或「更多操作 → 交付行为设计」，先选方案、图表或选区，再核对随附依赖、备注、参数、胶囊、检查和验证资料。原始工程保留。只有带必要依赖的完整方案或工作区能启动随附场景。

| 使用目的 | 文件与范围 |
| --- | --- |
| 继续在 Kapsule 中编辑 | 用「JSON」导出的 `.behavior.json`，支持工作区合并和同步 |
| 接入游戏逻辑 | `.behavior-data.json` 的 `type` 为 `kapsule-behavior`。`roots` 指出交付方案，`behavior` 保存行为集合，`reuse` 标明保留继承或合并生效内容，`lineage` 记录来源 |
| 核对开发依赖 | 通用行为数据中 `items` 提供胶囊身份、相关 `attrs`、感知范围和已有的 `engineRefs`。`execution` 列出顺序和时间单位，`dependencies` 指向关卡实例与外部依赖，`tasks` 列出未实现和待接入的操作。图上坐标用于排版 |
| 给团队看图 | PNG 多页时打包为 ZIP，SVG 在一个矢量文件中按图排列。两者可附说明页 |
| 评审与开发说明 | PDF 含目录、图表和分页说明，内容为图片。Markdown 可搜索和编辑。CSV、XLSX 提供逐行清单 |
| 断网查阅 | HTML 设计浏览版可缩放、平移、点节点、换图、查看参数与回看随附记录。它不加载推演内核 |
| 断网复验 | HTML 交互推演版可选择开放的场景、事件和临时参数，播放、暂停、单步、重启或重跑用例。用例独立执行，不改正在查看的现场。重启恢复初值，网页不回写原工程 |

交付文件供阅读和接入。原工程、完整关卡、游戏引擎的运行代码和本机任务记录都要另行保管。导出前请核对勾选的历史与验证报告，其中可能有当时的名称、输入和决策。若只想减小工程文件，在「历史占用与清理」下载精简副本。整工程快照可能仍有旧记录，可在下载副本时另选省略全部工程快照。
