# Kapsule 工作区 JSON v1

要把一条环路交给合作者，点工作区工具栏的 **JSON**，选「指定环路」，勾选要交换的环路。默认只带引用的系统名称与标识。需要对方一起编辑系统内部关系时，再勾选相应系统。用「复制 JSON」或「下载 JSON」交付。完整工程备份请另存为 .kapsule。

## 从零生成

选择一个最小示例，可以直接在离线工作台粘贴。完整示例和增量使用相同来源，应先导入完整示例再试同一行的增量。

| 工作区 | 从零生成 | 带依赖的设计 | 局部修改 |
|---|---|---|---|
| 关系画布 | [胶囊和实例](examples/minimal.graph.json) | [系统内消耗关系](examples/full.graph.json) | [修改源胶囊标题](examples/delta.graph.json) |
| 核心循环 | [搜索到撤离](examples/minimal.cycle.json) | [系统引用与共享胶囊](examples/full.cycle.json) | [修改阶段名称](examples/delta.cycle.json) |
| 操作映射 | [键盘下潜](examples/minimal.mapping.json) | [三端输入和场景停用](examples/full.mapping.json) | [修改方案名称](examples/delta.mapping.json) |
| [文案策划](writing-json.md) | [门禁提示](examples/minimal.writing.json) | [低氧告警与使用位置](examples/full.writing.json) | [供退回的错误改稿](examples/delta.writing.json) |
| 界面设计 | [深度数字](examples/minimal.ui.json) | [探索、打捞和触屏道具栏](examples/full.ui.json) | [只缩小打捞地图](examples/delta.ui.json) |
| 成长与解锁 | [基础工程学与图纸](examples/minimal.progression.json) | [沉船打捞三张成长图](examples/full.progression.json) | [将制造成本改为 12](examples/delta.progression.json) |
| 等级与成长曲线 | [潜水员训练](examples/minimal.levels.progression.json) | [装备强化与经验](examples/full.progression.json) | [调整曲线、升级与奖励](examples/delta.levels.progression.json) |
| 成长途径与条件 | [两项潜水专精](examples/minimal.paths.progression.json) | [三种取得切割器的途径](examples/full.progression.json) | [前置下限与专精上限](examples/delta.paths.progression.json) |
| 成长模板和快照 | [研究图纸模板](examples/minimal.library.progression.json) | [科技树、模板和原图快照](examples/full.library.progression.json) | [模板说明和快照名](examples/delta.library.progression.json) |
| 成长记录和验证 | [走查起点与方案](examples/minimal.walk.progression.json) | [按原步骤验证](examples/minimal.case.progression.json) | [沉船示例的逐级修改](examples/delta.edits.progression.json) |
| 库存与经营 | [免费补氧](examples/operations-minimal.economy.json) | [打捞与维修](examples/operations-full.economy.json) | [维修费与掉落](examples/operations-delta.economy.json) |
| 连续推演 | [三局耗氧](examples/simulation-minimal.economy.json) | [多局经营](examples/simulation-full.economy.json) | [延长经营并调整返程耗氧](examples/simulation-delta.economy.json) |
| 批量实验 | [四次独立准备](examples/experiments-minimal.economy.json) | [经营风险与增产反例](examples/experiments-full.economy.json) | [追加样本量](examples/experiments-delta.economy.json) |
| 数值交付 | [两种取整](examples/delivery-minimal.economy.json) | [沉船交付与回收](examples/delivery-full.economy.json) | [调整文件格式](examples/delivery-delta.economy.json) |
| 参数实验 | [返程氧气](examples/studies-minimal.economy.json) | [回收率与参数组合](examples/studies-full.economy.json) | [增加收益目标](examples/studies-delta.economy.json) |
| 数值表与曲线 | [单列水深](examples/tables-minimal.economy.json) | [水深与装备](examples/tables-full.economy.json) | [调整耗氧与回收率](examples/tables-delta.economy.json) |
| 数值推演 | [潜水耗氧](examples/minimal.economy.json) | [沉船打捞](examples/full.economy.json) | [改变成本和回收率](examples/delta.economy.json) |
| 状态与行为 | [听见异响](examples/minimal.behavior.json) | [巡游鱼警戒巡逻](examples/full.behavior.json)、[多图组合](examples/combination.behavior.json)、[两种巡游鱼](examples/advanced.behavior.json)、[独立推演](examples/lab.behavior.json)、[验证用例](examples/verification.behavior.json)、[货舱警报与多对象验收](examples/salvage.behavior.json) | [调整调查时间与听觉范围](examples/delta.behavior.json) |
| 关卡设计 | [码头一只巡游鱼](examples/minimal.level.json) | [两层沉船打捞](examples/full.level.json) | [只调整一只巡游鱼](examples/delta.level.json) |
| 区域与批量布置 | [码头通路](examples/minimal.structure.level.json) | [沉船通路与组合模板](examples/full.level.json) | [局部移速与通行成本](examples/delta.structure.level.json) |
| 感知、巡逻与生成 | [栈桥哨兵](examples/minimal.dynamics.level.json) | [交替巡逻与货舱补给](examples/full.level.json) | [快进、视野和数量](examples/delta.dynamics.level.json) |
| 事件与走查 | [见习打捞员取零件](examples/minimal.events.level.json) | [拾取、警报和撤离](examples/full.level.json) | [延迟、等待和交互距离](examples/delta.events.level.json) |
| 检查与验证 | [最小验证用例](examples/minimal.analysis.level.json) | [潜行与撤离](examples/full.level.json) | [修改用例](examples/delta.analysis.level.json) |
| 局部协作与交付 | [按种子散布并保存配置](examples/minimal.handoff.level.json) | [含资源标识的沉船](examples/full.level.json) | [改货舱并调整图纸](examples/delta.handoff.level.json) |

导出时，`full` 模式可选附带 `sharedBookmarks`。它只包含当前工作区、实际导出对象或视角对应的共享书签。书签的名称、分组和目标按工程中的原值传递。导入时按预览中的对象对应关系重定向，遇到同一标识的不同书签会保留本地内容并提示。个人书签、偏好和草稿不会附带。增量与 AI 任务无需生成此字段。请勿把书签当作局部编辑指令。

文件固定使用 `type: "kapsule-workspace"`、数字 `version: 1`，工作区 `workspace` 选 graph、cycle、mapping、ui、writing、level、progression、economy 或 behavior。新设计使用新的稳定 `source`。中英文 `id` 在同一集合中唯一。方案内部的场景、映射和控件标识各自在本方案内唯一。需要引用或以后会修改的对象应显式给出标识。可省略未引用对象的标识和新对象的位置、颜色。颜色写作 #RRGGBB。

- 关系画布用 items 的 title 定义胶囊，instances 的 capsuleId 引用它，roleTag 只描述当前实例。groups 和 relationTypes 需要 name。关系 edges 的 from、to 是两个不同实例，relationTypeId 引用关系种类，label 写具体动词。方向可用 forward、backward、both、none。系统 systems 的 nodeIds 不能为空，每个实例只能属于一个系统。关系不得跨系统边界。
- 核心循环的 phases 需要 name，kind 用 normal、choice 或 exit。loops 用 name、phases 定义环路，start 属于本环。level 可用微、中、外，parent 不得形成祖先循环。flows 可以在环内写对象，也可以在顶层定义后按标识引用。from、to 都在本环，label 写条件，sign 选 →、+、−、!，media 最多引用两枚胶囊。defaults 列出默认流转。仅引用系统时使用阶段的 systems 和顶层 refs。缺少的系统或父环路可以稍后关联。
- 操作映射 plans 需要 name。bindings 的 platform 选 keyboard、gamepad、touch，base.keys 列出输入位，如 E、A 或本方案控件标识。base.targets 引用 fixed-action 动作或 fixed-item 道具，可各取一个。trigger 默认单击。scene 为空表示通用，changes 按场景标识覆盖，null 表示停用。触屏 nodes 以及 backgrounds 引用 media 的标识，精简文件可不带图片 data。完整文件接受 PNG、JPEG 或 WebP 数据地址。
- 界面设计用 gameScenes 关联控制方案内的操作场景，uiPlans 保存或引用 HUD，uiDevices 保存独立设备，uiLayouts 记录逐项覆盖。玩家画面的坐标、大小和显隐随设计合并。见[界面设计 JSON 与 AI 规范](ui-json.md)。只交换一套交付设置时可选 `uiDeliveries`，按顺序列出画面并带上依赖。[通用引擎数据](ui-runtime.md)由游戏程序读取，不能用作工作区导入文件。
- 数值推演用 ecResources 复用胶囊，ecModels 下的 ecStocks 和 ecRules 分别定义初值与收支。组合选区用 ecScope 列出所选内容与外部引用，只能合并。ecDeliveries 可保存交付配置。见[数值推演 JSON](economy-json.md)、[独立字段规范](economy.schema.json)和[开发端核对](economy-delivery.md)。
- 关卡设计用 levels、floors、layers 区分关卡、空间层和图层，objects 中的实例引用 items。坐标与朝向参与设计合并。用 cases 验证当下设计，runs 只保留走查时的事实。见[关卡 JSON 的字段、覆盖和示例](level-json.md)和[验证用例](examples/minimal.analysis.level.json)。

- 成长与解锁用 growthGraphs、growthItems、growthPaths 表示成长图、成长项和取得途径。条件和成本属于途径，效果属于成长项。跨图和区域引用按身份解析。用 growthScope 指明选区，growthEdits 增量指定等级。用 growthTaskId 回传本机生成的原任务。见[成长 JSON 指南](progression-json.md)。

- 状态与行为用 behaviorPlans、machines、states、transitions 和 behaviorSteps 表示方案、图、状态、转换和步骤。通过 behaviorBindings 关联已有胶囊，behaviorOverrides 只存关卡实例差异。见[行为 JSON 与任务回传](behavior-json.md)。继续编辑应选 `.behavior.json`。交给开发的 `.behavior-data.json` 和只读 HTML 见[行为交付](behavior-json.md#选择交付文件)。

## 修改已有设计

让对方沿用导出文件里的 source、id 和 baseline。不要重新编号或凭名称改接引用。完整内容通常使用 mode 为 full，默认合并。只修改局部字段时使用 delta，在相应集合中给出带 id 的对象。新增对象要补全必填字段，省略字段保留本地值，数组字段需给出修改后的完整列表。用空字符串清空说明，用空数组清空可选列表。保留人工布局时省略 x、y。只有明确要求移除对象时才写 `"delete": {"instances": ["b"]}`。移除实例保留源胶囊，彻底删除胶囊另需确认。

从「内容与比较基准」选择上次同步或历史快照即可生成增量。接收方应持有相同基准。导出不会推进同步记录。无来源文件只对相同内容自动识别。需要另一套独立对象时，在完整内容预览中选「作为独立副本导入」。

## 和 AI 协作

点「AI 规范」选择工作区。默认只复制规范和示例。需要修改现有对象时，勾选附带当前工程的名称、标识和引用，检查文字后再交给对方。若需修改映射列表等完整字段，请另附相应范围的文件。自行检查设计内容和素材的分享范围。

可直接附上这段要求。

> 仅修改我点名的对象。保留来源、标识、所有未要求改变的引用和布局。返回一个工作区 JSON v1 增量。需要完整数组但资料不足时先向我索取。收到错误报告后按对象和字段修正，先保留其余设计。

用 [JSON Schema](workspace.schema.json) 检查文件形状。工作台还会检查实际引用、系统边界、层级、素材解码及与本地工程的冲突。选文件或粘贴后点「预览导入」。多个 Markdown 代码块须先选一段。可复制错误，在原文中修改后再次预览。确认前核对范围、冲突与删除项。修改已有工程后可撤销，或从「导入记录」恢复最近 20 次实际导入前的快照。临时会话关闭后会丢失内存中的修改，请先保存备份。
