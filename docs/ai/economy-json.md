# 数值推演 JSON v1

在「数值推演」打开 **JSON → AI 规范**。基于现有胶囊生成时，勾选「附带当前工程的名称、标识和引用」，先检查再复制。规范包含属性名和类型，不附带已有属性值、图片、备注或工程快照。需要计算时，可再提供经检查的模型导出文件。工作台在本地预览和试算。

- [独立 JSON Schema](economy.schema.json) 和 [工作区总规范](workspace.schema.json) 使用 JSON Schema 2020-12。单位、相互引用、作用域和收支由工作台补充检查。
- [最小文件](examples/minimal.economy.json) 让随身瓶从 80 点消耗到 45 点。没有指定钱包时不计算收入。
- [完整文件](examples/full.economy.json) 在沉船打捞模型中购买补给、转移氧气、潜水、拾取、撤离和出售。初始 500 金币，出售前 400 金币，出售后 655 金币。
- 在同一工程合并[增量文件](examples/delta.economy.json)，把补给费调为 110 金币、回收率调为 84%。钱包结束时有 642 金币，净收益为 142 金币。再次导入同一文件应复用原对象。

## 给生成者的约定

只返回一个 JSON 对象。使用 `type: "kapsule-workspace"`、`version: 1`、`workspace: "economy"`。新设计取稳定的 `source`，后续保留来源、行的 `id` 和工作台生成的 `baseline`。已有工程给出引用清单时，沿用工程的来源与胶囊标识，可以省略未改动的胶囊。每个集合内标识唯一，不含方括号与换行。名称可以相同。

默认 `mode` 为 `full`。`scope` 默认 `all`。可替换整个工作区，或完整的 `ecModels`、`ecTables`、`ecCurves`、`ecPlans`、`ecScenarios`。指定目标时保留导出文件的 `ecTargets` 标识数组，只替换这些目标，随附的子模型和共享依赖可独立合并。指定 `ecDefinitions`、`ecTemplates`、`ecQueries`、`ecSubjects` 时只合并。增量用 `mode: "delta"`，只写发生变化的字段，数组字段提交完整的新列表。新增行带齐必填字段。用 `"unset": ["capacity"]` 取消容量上限。删除须明确列在 `delete` 中，例如 `"delete": {"ecNodes":["node-wallet"]}` 仅移除钱包的一处展示。此文件不能删除共享胶囊、分组或其他工作区内容。

| 数组 | 每行除 id 外的内容 |
| --- | --- |
| groups、items | 沿用[工作区格式](workspace-json.md)。新胶囊填 title，可保留既有 attrs 的文本和类型 |
| ecUnits | name 为单位名。存在 base 时，1 个新单位等于 factor 个基准单位，默认 1 |
| ecDefinitions | name 必填。role 选 parameter、variable、attribute、result。type、unit、value 或 formula、min、max、step、digits、rounding、precision、options 见下文 |
| ecResources | capsuleId、unit 必填。integer 限定整数计量，levelKey 记录手工选取的关卡资源名。同一胶囊只建一种资源 |
| ecBindings | definitionId、capsuleId、key 指向定义和胶囊的属性名。可用 objectId 指定本工程中的关卡实例 |
| ecModels | name 必填。walletId 指向本模型的结算库存。outcome 选 success 或 failure。scaleLevelId 可关联本工程的关卡，1 格折合该关卡的 grid × meters 米 |
| ecOverrides | modelId 必填。definitionId 或 bindingId 二选一，用 value 或 formula 逐项覆盖。删掉这行可恢复继承 |
| ecStocks | name、modelId、resourceId、initial 必填。ownerId 引用持有者胶囊。capacity 为上限，minimum 为下限，负数表示允许透支。price 为单位估值，priceAt 可选 live、receive、exit |
| ecRules | name、modelId、kind 必填。指定投入、产出、顺序和条件，见下文 |
| ecNodes | modelId、x、y 必填。stockId 或 ruleId 二选一。同一对象可以有多处展示，不重复记账 |

## 数值与表达式

- 类型可选 integer、number、boolean、percent、ratio、probability、duration、enum、range、capsule、text。百分比的 85 表示 85%，概率写 0.85。枚举在 options 中给出可选文字。区间写两个有序数值，胶囊引用填写胶囊标识。
- 使用内置单位如秒、分钟、点、金币、件和复合单位如点/秒、金币/件。自定义单位需要先声明。单位不同的加减必须可换算。min、max 可以是公式，step 为正数。digits 控制显示小数位，rounding 与 precision 控制实际取整和保留位数。
- 在公式中使用 `[def:time]`、`[attr:relicPrice]` 和 `[stock:bag]`。引用具体库存的公式宜放入该模型的 ecOverrides。读取时按本次试算、当前变量、模型覆盖、关联的实例或胶囊属性、定义取值来分辨来源。
- 可用四则运算、幂、比较和布尔运算，以及 min、max、sum、avg、abs、pow、log、clamp、if、floor、ceil、round、trunc。表达式中没有脚本、网络调用或赋值。直接填写的数量使用目标单位。计算中不能把缺失值视作 0。

## 一笔操作如何执行

按 order 升序，同序按行顺序。enabled 为 false 时停用。明确设置 draft 为 true 可以暂存尚未接好投入或产出的规则，试算会标为未验证。配置完成后清除此标记。when 可选 always、running、success、failure，condition 为布尔条件，duration 用秒或时间公式。相同 event 的重复触发只结算一次。edgeIds 关联当前工程的说明关系，不增加执行次数。external 可写外部来源或去向名称。

1. 产出 produce 使用 outputs，消耗 consume 使用 inputs。转移 transfer、交易 trade 和转换 convert 同时使用两端。每端是包含 stockId、amount 的数组。转移只允许同一种资源的两个不同库存，转出和转入量相等。
2. 先按操作前的库存计算数量，再核对整笔投入与容量。overflow 可用 reject、partial、leave、loss、redirect。部分接收只适用于转移和单项产出。分流需要单一输出及同资源的独立 overflowId。单项消耗可用 shortage 为 drain 扣至下限。onFailure 可选 continue、stop 或 fail。产出结算 rounding 选 none、round、floor、ceil、trunc，用 digits 指定小数位。
3. 设置变量 assign 指定 variableId 和 amount。撤离 exit 在失败时清除 lossIds 指定的正余额。只有明示的收支会改变钱包。当前持有量、累计收入和流水由本地生成，不写入初值。

## 修复例子

若报告「找不到数值定义 · speed2」，先检查现有标识。完整示例中耗氧速度的标识为 speed。对已成功导入的模型，可以合并以下修复。若原文件仍在预览，应直接修正该文件后重新预览。

```json
{
  "type": "kapsule-workspace",
  "version": 1,
  "workspace": "economy",
  "source": "kapsule-economy-wreck",
  "mode": "delta",
  "ecDefinitions": [
    { "id": "need", "formula": "[def:time] * [def:speed]" }
  ]
}
```

关卡、实例和关系只传引用，保持同一工程的 `source`，或先导入同一来源的关卡和画布。外部引用尚未匹配时会提示重新关联。若外部标识碰巧与本工程的其他对象重复，导入会暂停，以免误用比例和属性。

格式或结构引用错误会阻止应用。公式除零、容量超限等问题会在预览中提示，可先保留草稿。若共享改动影响另一个模型，检查「保留本地」「更新所有使用方」和适用时的「仅在导入模型覆盖数值」。完成前检查影响范围与单局试算。合并前自动保存快照，也可以整次撤销。

## 数值表、曲线与调参

[最小配置表](examples/tables-minimal.economy.json)有一列水深，第一行填 0 米。[水深与装备](examples/tables-full.economy.json)可在空工程独立导入。再导入[调整增量](examples/tables-delta.economy.json)，20 米处的耗氧倍率从 1.3 调为 1.4，预计耗氧从 45.5 点增至 49 点。负重 20 千克、困难方案的回收率和滑块步长也分别调整。示例共用沉船来源，已有本地改动时须先核对预览。

| 集合 | 写法与约束 |
| --- | --- |
| `ecTemplates` | `definitionIds` 引用属性定义。`capsuleIds` 只填持续关联的胶囊。一次性应用时写入实际属性和 `ecBindings`。两者均复用已有胶囊与同一定义。 |
| `ecSubjects`、`ecAssignments` | 情境取值以 `name`、`bindingId` 指明默认对象。模型可以用 `modelId`、`subjectId`、`bindingId` 指向共用同一定义的另一对象。`[subject:equipped]` 在示例中默认读取 150 金币，在沉船模型中为 80 金币。 |
| `ecTables` | `mode` 选独立配置 `config`、胶囊属性 `attributes` 或参数对照 `parameters`。`freeze` 固定表头与首列。 |
| `ecColumns`、`ecRows` | 用 `tableId` 归属。列填 `name`，按需设 `type`、`unit`、`formula`、`unique`、约束、精度和显示。行按 `order` 的业务顺序计算。属性与参数列指定 `definitionId`，属性行用 `capsuleId` 与可选的关卡 `objectId`。参数行不填目标时读取工程基础，否则填 `targetModelId` 或 `planId`。 |
| `ecCells` | 只用于独立配置表。每个 `rowId` 和 `columnId` 组合至多一次。提供 `value`、`formula`、`itemId` 中的一项。省略时继承整列规则。`original` 只保留外部原文，单独使用时不参加计算。数字改公式须同时 `unset: ["value"]`。 |
| `ecQueries` | `tableId`、`keyId` 与结果 `columnId` 对应同表。`match` 可选 `exact`、`pair`、`interval`、`band`、`nearest`、`below`、`above`、`linear`。组合键和分类区间增加 `key2Id`，区间增加 `endId`，默认左闭右开，用 `leftOpen`、`rightClosed` 修改。无匹配且没有 `fallback` 时报告错误。重复键和重叠区间不会任取一项。 |
| `ecCurves`、`ecPoints` | `origin` 选 `points`、`table`、`formula`、只读对照 `reference`。表格曲线指定 `tableId`、`xId`、`yId`，不重复写入点。控制点和公式的局部覆盖用 `curveId`、`at`、`amount`。贝塞尔柄用 `inX`、`inY`、`outX`、`outY`。 |
| `ecPlans` | 方案用 `name` 命名。`rerun` 可选 `auto`、`idle`、`manual`，决定调整时何时重跑单局。试算与基础设计分离。 |
| `ecPins` | 固定 `definitionId` 或 `bindingId` 到 `planId`，设置 `group`、`lower`、`upper`、`step`、`locked`。`linkId` 指向联动定义，联动值按 `ratio` 计算。 |
| `ecAdjustments` | 一次只调整 `definitionId`、`bindingId`、`cellId`、`columnId`、`curveId`、`pointId`、`stockId` 中的一项。`field` 指定字段，对应填 `value`、`formula` 或 `itemId`。用 `beforeValue`、`beforeFormula` 或 `beforeItemId` 记录调整前的值，应用前核对基准。 |

### 生成与验证

1. 整列公式按业务顺序读 `[col:列标识]`、`[prev:列标识]`、`[next:列标识]`。`[index]` 从 1 开始，`[first]`、`[last]` 判断首尾。跨行固定引用使用 `at([col:列标识],[row:行标识])`，已有单元格可用 `[cell:单元格标识]`。排序、分组和筛选不改变相邻行的含义。
2. 查表使用 `lookup([query:visible],[def:depth])`。二维或分类查询传入第二个键。曲线使用 `sample([curve:pressureCurve],[def:depth])`。常数按输入单位解读，带量纲的表达式须可换算。公式曲线用 `[x]` 表示输入，`[input]` 保留输入单位。`inputUnit` 与 `unit` 分别为输入与输出单位。
3. `interpolation` 可选 `exact`、`step`、`linear`、`smooth`、`bezier`，`boundary` 可选 `hold`、`extend`、`default`、`error`。使用默认值时给出 `fallback`。`increasing`、`nonnegative` 用于检查单调性和非负约束。参考曲线只作对照。采样为独立表会固定当前读数。
4. `suggestMin`、`suggestMax` 只供调参参考。基础定义的 `min`、`max` 和 `step` 是计算约束，可用引用设置动态上下限。工作区交换以稳定标识追踪单元格和控制点，保留字段冲突供用户核对。复制或改名时勿用名称代替标识。
5. CSV、TSV 和 XLSX 用于导入和导出读数。首行列名可带单位，如「水深 (厘米)」。可逐行、追加或按键回填，空值跳过。仅转换可确定对应关系的同表 A1 算术公式，单位冲突或外部工作表引用请改用缓存结果或保留原文。文本导出防止起始运算符被当作公式执行。要保留身份、继承与引用，请用工作区 JSON。

## 库存与经营

- [免费补氧](examples/operations-minimal.economy.json)把随身瓶从 80 点补到 120 点。
- [打捞与维修](examples/operations-full.economy.json)使用同一玩家钱包支付补给 100、收回 255、支付维修 20，扣费后的余额为 635 金币。耗时 70 秒，回收废金属与清洗装备有重叠。撤离失败时余额为 400。
- 合并[维修费与掉落增量](examples/operations-delta.economy.json)后，维修费改为 25，出售每笔另扣 5，废金属改为 4 件，回收用时改为 12 秒，余额为 625。再次合并不会重复增加规则或扣款。

配方、商店、商品、掉落表用工程级定义，库存和接口绑定属于具体模型。局部导出可选 ecBins、ecRecipes、ecStores、ecOffers、ecDrops、ecEndings，导入时逐项合并。效果、耗时、件数等字段写数值或同单位公式。规则中的专用操作不再另填 inputs 或 outputs。将既有通用操作改为专用操作时，用空数组清掉旧的投入和产出。

| 数组 | 生成与核对 |
| --- | --- |
| ecResources、ecStocks | storage 选 continuous、count、stack、individual、lot。堆叠时填 stackLimit。每件占格 spaces，重量 weight 按千克，体积 volume 按升。库存可覆盖资源的默认配置，binId 为所在容器，lifetime 选 operation、phase、round、campaign。resetIf 为重置条件。deficit 可选 reject、drain、debt、pause，onEmpty 写耗尽时发出的事件 |
| ecBins、ecLots | 容器填 modelId、name，可设 slots、maxWeight、maxVolume、allowed、constraint 或软上限 softWeight。明细填 modelId、stockId、name、quantity，另可填 quality、originName、paid、durability、insideId。明细已计入初值，insideId 另指库存。geometry 表示还需检查摆放形状 |
| ecRecipes、ecParts | 配方填 name，payment 选 start、reserve、staged。deposit、cancelRefund、failureRefund 和 chance 用 0 到 1 的比例。明细填 recipeId、resourceId、side、amount，side 选 take、tool、give、waste。同一 alternative 消耗组按顺序选可用材料，工具只检查。craft 填 recipeId，queue 可排队。cancel、collect 用 sourceRuleId 指向原规则 |
| ecStores、ecOffers、ecPrices | 商店填 name，discount 是成交倍率，fee 是手续费率。商品填 storeId、name、resourceId、direction，方向选 buy、sell、swap。quantity 是每份数量，supply 是供应份数，limit 为限购份数。partial 明示允许部分成交。对价填 offerId、resourceId、price，fixedFee 每笔一次。roundAt 选 unit 或 deal。shop 引用 offerId，restock 引用 storeId |
| ecDrops、ecRewards | 表填 name，draws 控制加权抽取次数，replacement 控制放回，pity 指定保底。奖励填 dropId、name、draw，选 fixed、chance、weight。resourceId、nestedId 至多一项，两者留空为空奖励。支持随机数量上下界 amount、maxQuantity。reward 的 rewardStep 选 place、roll、pick、grant。拾取时引用已抽出的 sourceRuleId，避免重复抽取 |
| ecEndings、ecDisposals | 结果填 name、modelId、state，状态选 success 或 failure。result 规则引用 endingId。明细填 endingId、modelId、stockId、method。keep、lose、retain、random、move、sell、defer 对应保留、失去、按比例保留、随机损失、转移、出售、暂存。后三项填 targetId。claim 用 sourceRuleId 领取暂存。按件、按笔、按局和最终取整分别用 unit、deal、round、final |
| ecChannels | 填 modelId、ruleId、resourceId、stockId、stream。投入和产出选 take、give，商人的收入和支出选 merchantIn、merchantOut。多处持有同一资源时必须消除歧义 |
| ecPorts、ecLinks | 子模型接口填 modelId、name、pass。输入、输出和共享库存选 input、output、shared 并填 stockId。参数选 parameter 并填 definitionId。调用规则 call 填 childId。在父模型按 modelId、ruleId、portId 绑定库存或提供定义或数值。共用库存只核算一次 |
| ecZones、ecNodes | 区域填 modelId、name，可选 collapsed、locked、notes、tone。展示以 zoneId 归入区域，可以锁定、收藏或填 tags。删除展示不删除库存 |

规则的 trigger 可选 ordered、manual、event、continuous、period、condition、quantity、phase、delay。持续变化填写每秒速率。period、moment、cooldown、duration 按秒。signal 发出事件，listen 指定监听的事件或阶段，event 是每局去重键。rearm 指定 first、each 或 again。passId 和 failId 只能指向同一模型中按序执行的步骤。连续的同名 parallel 组共享开始时刻。用 cycles、until、runs 和模型 stepLimit 约束重复执行。模型 seed 与各规则的 streamKey 用来重现随机结果，不要用流水覆盖初值。

## 连续推演与玩家策略

- [三局耗氧](examples/simulation-minimal.economy.json)的随身瓶跨局保留。每局经过 10 秒，氧气从 80 依次降到 60、40、20，第二局达到观察阈值。
- [多局经营](examples/simulation-full.economy.json)使用种子 `wreck-17`。用同一初始钱包运行 6 局，保守、均衡、激进策略的余额分别是 1,310、1,820、880 金币。
- 合并[延长经营增量](examples/simulation-delta.economy.json)，均衡策略经营 8 局，返程需求在 40 到 58 之间，累计收入 3,060、支出 960，余额 2,600。改动只出现一次。

| 数组 | 生成与核对 |
| --- | --- |
| ecScenarios | 填 name、targetModelId，可选 planId、strategyId、seed、rounds、timeLimit（秒）、maxSteps、stopIf。program 选 model 沿用流程或 steps 用给定序列。roundDefId、previousDefId、lossDefId 分别写入局次、上局净收益、当前连续亏损次数。carryIds 指向跨局变量。跨局库存用 lifetime 为 campaign。规则计时器用 carryTimer，按局次补货用商店的 everyRounds |
| ecStrategies、ecDecisions | 策略填 name、targetModelId。knowledge 选 known、estimate、limited、all。stockIds 与 knownIds 列出可见信息，errorRate 与 mistake 填 0 到 1。delay 用秒。选择填 strategyId、cueId、name，可加 condition、priority、preference、weight、fallback、actionId 或 omit。behaviorPlanId 供核对 |
| ecInputs | 填 scenarioId、name 和一个输入目标，选 definitionId、stockId 或 exitChance。distribution 选 fixed、uniform、normal、triangle、weighted、empirical 或 curve。依次使用 amount，low 与 high，amount 与 deviation，low、amount 与 high，samples（如 `80:3,120:1`），samples（如 `42,49,57`），或 curveId（输入为 0 到 1 的分位数）。同一 correlation 组共用分位数，reverse 可反向，once 每次实验只取一次 |
| ecSteps | 填 scenarioId、name、placement、command。script 用于指定序列，before 和 after 指定 cueId，at 指定 moment 秒数，index 指定从 0 开始的 eventIndex。round 从 1 开始。skip 放在 before，force 仍检查可用资源。judge 可选 ask、default、random、split、unverified，按需要填 defaultAnswer、chance、ruleId 和 alternativeId |
| ecWatches | 填 scenarioId、name、metric。可用 stockId、definitionId、formula 或统计量。style 选 number、bar、trend。用 compare 和 threshold 或条件 condition 判断，pause 为真在首次满足时暂停播放 |
| ecRoutes | 先在推演方案指定 routeRunId 或 routeCaseId，按需要加 caseSeed。每个映射填 scenarioId、ruleId、metric。duration 取经过时间，resource 和 item 取指定 key 的净变化并指定 stockId，exit 接替撤离判断。insteadIds 列出一并停用的重复规则。来源缺失或待确认会标明未验证 |

局部范围可以导出推演方案或玩家策略。完整替换推演方案时，策略、数值方案、模型和胶囊依然按共享依赖核对。策略可独立合并。单个方案最多 100,000 局、100,000 步。导入预览至多试跑 5 个方案，每个至多 30 局、2,000 步。预览截断后在工作区复核完整结果。关卡和行为标识依赖目标工程已有对象。回放分支和本机进度不随设计 JSON 传递。

## 批量实验与验证

- [四次独立准备](examples/experiments-minimal.economy.json)每次从 80 点氧气重新开始，三局之后均剩 20 点。用确定性验证核对。
- [经营风险示例](examples/experiments-full.economy.json)沿用同一个沉船设计和标识。首次合并后可选择「激进打捞的经营风险」。每次最多 30 局，1,000 次中有 31 次暂时短缺。对照组只有支出且明确关闭其他来源，1,000 次中有 502 次确认死局。循环回收用例实际得到 3 件废钢，超过预期上限 1 件。
- [追加样本量](examples/experiments-delta.economy.json)把激进策略的独立实验次数和统计用例要求改成 2,000 次，允许误差改成 0.02。用原 source、id 重复合并不会增加实验对象。任务须在本机明确启动，导入预览只估算规模。

| 数组 | 必填与选填 |
| --- | --- |
| ecBatches | 填 name、scenarioId、runs。runs 为 1 到 100,000 次，rounds 为每次最多几局。可用 seed、planId、strategyId、manual 覆盖推演条件。manual 选 default、random 或 unverified，问题缺少对应设置时保留未验证 |
| ecBatches 观察范围 | stockId 观察一个库存，accountIds 合计同一模型同一种资源的库存，省略则使用钱包。lowStock、swingLimit、inflationLimit 分别检查库存下限、单笔钱包变化和平均每局净收益。acceptedIds 指向已有设计意图的规则 |
| ecBatches 任务设置 | budgetTime 以秒计，budgetMB 以 MiB 计。store 选 typical、summary、specified、anomaly 或 full。指定流水时用 keepers 给出文本，如 `"1,13,88"`。每次都保留统计摘要，完整流水会增加存储用量 |
| ecCases | 填 name、batchId、kind、metric、compare、target。compare 选 ge、le、eq。可增设非负 tolerance。fixed 需要确定条件，seeded 指定 seed 和从 1 开始的 sample。statistical 需要 required 及 error，可指定字符串 confidence 为 90、95 或 99，默认 95 |
| ecCases 指标 | 钱包 wallet、累计净收益 profit、每局净收益 growth、余额 balance、最低量 minimum、累计消耗 consumed、经营中止 interrupted、确认死局 risk、末局成功 exitSuccess、逐局撤离率 exitRate。完整枚举见 Schema。比例写小数，10% 对应 0.1。统计目标按每次独立实验取读数 |

独立实验和数值验证用例可选范围导出、增量合并。改动涉及范围外已使用的方案或规则时先核对冲突。设计交换不接受实验流水、本机进度或外部验证结论。下载的 `kapsule-economy-history` 是复查资料，包含启动时的工程设计和所选流水，分享前核对隐私。

## 参数实验

- [最小设计](examples/studies-minimal.economy.json)只需每秒 1.2 点耗氧、90 秒探索和 30 秒返程。最低氧气容量 144 点。模拟探索后还有 36 点，正好返程。
- [完整设计](examples/studies-full.economy.json)复用沉船示例。困难方案按 75% 回收，单件遗物值 300 金币，固定补给费用 100 金币。目标净收益 150 金币，首个可行整数百分比是 84%。第二个实验将氧气容量、战利品倍率与出航费做 36 种组合，每种试 100 个相同编号的样本。
- [增量](examples/studies-delta.economy.json)把目标改到 160 金币，搜索上界扩大到 95%，最低可行回收率变为 87%。在示例文件上改动时保留原标识。在 AI 任务中以任务内的本地标识为准。

| 数组 | 内容 |
| --- | --- |
| ecStudies | name、mode 必填。grid 遍历，single 逐项变动，sample 以 seed 抽取 limit 组，solve 按目标排序。可设 batchId、planId、constraint、limit、budgetTime 秒、budgetMB MiB。不指定批量实验时只计算公式 |
| ecAxes | studyId 和一个 definitionId、bindingId、cellId、stockId 或 pointId。field 指定字段，例如 value、initial、amount。选择逗号分隔的 values，或 lower、upper、step。连续抽样可省略步长。locked 锁定当前值。调参项的范围、步长、联动仍有效 |
| ecGoals | studyId、name、direction。definitionId 和 metric 二选一。方向 ge、le、eq 需填 target，可带非负 tolerance。min、max 表示偏好。priority 从 1 开始，weight 为正数。measure 选 mean、p10、p50、p90、p95、min、max、lower 或 upper |

仅在指定有限网格全部算完且无未验证项时，才能判断网格内无解。抽样或受预算限制的搜索只评价已试组合。目标先看约束是否全满足，再按优先级比较，每一级先合计加权偏差、再合计加权偏好。偏差扣除容差后除以目标绝对值与 1 中的较大值。多项偏好量纲不同时请按业务取舍调整权重。

`scope` 选 `ecStudies` 可合并指定实验、参数和目标。工作区数据只包含设计，导入预览给出上限，不会启动计算。独立实验与候选试算按同一份启动条件和样本序号执行。中断可从最近完成的组合继续，未完成的一组重新计算。

## 数值 AI 任务

通过「参数实验 → AI 任务」生成 `kapsule-economy-task`。它包含授权范围、所选任务依赖和必要的当前取值。补充材料可选推演摘要、指定样本和检查。完整流水要明确指定样本序号。私人备注、图像、其他工作区设计和历史默认排除。完整任务归档包含本地设计，请检查后再分享。

1. 纯分析任务直接返回文字。修改任务沿用资料中的 `response` 作为增量外壳，行写原标识和需要改变的字段。也可按[回填规范](economy-reply.schema.json)包装为 `kapsule-economy-reply`。外层 `source` 是建议来源，`taskId` 取原任务 id，`patch.source` 必须等于 `response.source`。增量字段见[数值工作区规范](economy.schema.json)。参考[整表生成](economy-reply.example.json)时替换两个占位标识，先开放新增表、列、行、单元格的权限。
2. 回填窗口只按本地保存的权限检查实际改动。引用用稳定标识，如 `[def:cost]`。拒绝越界项、手改某个值、按类别选入，或显式扩大可读对象的权限后重查。受保护项和不在读取范围的对象不能临时放行。部分采纳仍需满足依赖。不要发送工程快照、脚本或自拟权限。
3. `generate` 按顺序展开在独立配置表上。`rows` 用 prefix 和序号构造行 id，默认 first 为 1。其余规则指定 tableId 和 columnId，默认按业务顺序，可列 rowIds，也可设从 0 开始的 offset 和 count。`values` 提供数值数组，`fill` 提供公式，`series` 的第 i 项为 `(start + step * i) * growth^i * multiplier^floor(i / every)`，i 从 0 开始。step 默认 0，growth 默认 1，multiplier 和 every 成对出现。可用 digits 取 0 到 10 位小数。每次最多 1,000 条规则、50,000 项变更，超出请按新任务读取最新设计后分批回填。
4. 例如第 6 项为 `100 × 1.08⁵ × 1.1 ≈ 161.63`，同一行保底为 `[col:price] * 0.8`，得 129.304 金币。若返回除零错误，复制 `kapsule-economy-errors`，沿用原表、行、列标识，修正公式后重新提交整份建议。格式错误先改正，计算错误只能明确选择作为未验证草稿保留。
5. 任务生成后费用等相关输入有变动时，即使回收率没有字段冲突，也须重新验证。可在本地试算结果中发起下一轮，复用本轮摘要并读取当前设计。外部说明按文本保留，不参与通过判定。采纳会写入整次撤销和采纳前快照，计算与任务记录单独存于浏览器。

## 组合选区与交付配置

[完整示例](examples/delivery-full.economy.json)包含「三件遗物的回收结算」与「沉船打捞平衡报告」两套配置。合并[增量示例](examples/delivery-delta.economy.json)后，第一套改用 Markdown，曲线采样改为 80 段，模型与收支保持原样。[最小示例](examples/delivery-minimal.economy.json)独立核对逐件和整笔取整。

### 只交付一部分设计

- `scope: "selection"` 表示组合选区，可含经济图、表格、配方等多种对象。`ecScope.focus` 按集合名列出用户选中的标识，`ecScope.external` 逐一写明未随附的引用。两者都要提供。组合选区和一切增量只允许合并。
- 完整选区要附上所有选中对象。用明确的行与列标识确定单元格，计算格可以只有行、列和来源公式。配方的投入与产出、曲线的控制点、数值方案的各条调整都有自己的标识。增量只写发生变化的内容，清空某个已有单元格时只删除它的 `ecCells` 记录。
- 按原文件保留 `baseline`。相同来源的独立改动可以同时采纳。例如本地调了公式倍率，外部换了被引用的定义，可分别判断表达式与引用。双方改了同一字段时，在预览中选择采纳哪一边。涉及范围外的共享来源时可保留本地、在指定模型或方案覆盖、独立复制或明确更新共享定义。
- 原工程中的关卡、实例、走查、行为方案和画布关系按标识关联。外部来源的同名同号对象不能直接认作本地对象。请先核对关联工作区。数值选区中缺失的依赖可以在导入记录中重新对应。受影响的内容暂存，独立内容仍可合并。

下例把回收率留在原工程，只发送与它相关的公式。导入新工程后，在导入记录里关联已有的百分比定义，或再导入相同来源的 `rate`。

```json
{
  "type": "kapsule-workspace",
  "version": 1,
  "workspace": "economy",
  "source": "ec-settlement",
  "mode": "full",
  "scope": "selection",
  "ecScope": {
    "focus": { "ecDefinitions": ["per-item"] },
    "external": [{ "kind": "ecDefinitions", "id": "rate", "name": "回收率" }]
  },
  "ecDefinitions": [
    { "id": "per-item", "name": "单件折后读数", "role": "result", "formula": "11 * [def:rate]" }
  ]
}
```

### ecDeliveries

一条记录须有 `id`、`name`、`format`、`scope`。这里的范围属于交付配置，独立于外层工作区文件的 `scope`。

| 字段 | 写法与作用 |
| --- | --- |
| format | workspace、engine、html、md、pdf、csv、tsv、xlsx、png、svg、analysis、archive |
| scope | all 表示整个数值工作区。selection 需提供非空 picks。archive 始终导出整个工程 |
| picks、exclude | 形如 `[{"kind":"ecModels","id":"receipt-unit"}]`。一个单元格用 `{"kind":"ecRows","id":"行标识","columnId":"列标识"}`。胶囊随设计引用，可在 exclude 排除。选择失效时重新选择，不自动扩大范围 |
| dependencies | auto 随附计算依赖。picked 只带所选内容和所属明细，其余成为外部引用。缺少依赖时可交付工作区 JSON，先补齐再生成计算结果 |
| engine、values、segments | 目标引擎名可留空。rules 保留规则，sampled 另列静态值。曲线默认 40 段，取 1 至 100,000 的整数 |
| examples、includeNotes、tolerance | 是否包含单局示例或开发端验证样例，是否随附设计备注，绝对误差上限。默认包含示例、省略备注、误差 0.000000001。工作区 JSON 和工程包保留编辑资料 |
| modelIdForReport、planIdForReport | 为属性和公式指定计算情境与数值方案。未选择时使用共享基础值。单局示例按各自的模型计算 |
| figure、curveIdForReport、tableIdForReport | model、curve、stat 分别输出经济模型、曲线和统计图。可指定曲线或选单张数值表。未选表时输出配置和结果汇总 |
| batchIdForReport、samples、metrics、detail、checks | 可筛选本机独立实验。样本编号用文本，如 `"2,13"`。metrics 为统计指标名数组，detail 和 checks 控制所选流水和检查。保存配置只记录条件，不会将本机记录一并分享 |

外部实际结果只在「交付 → 核对结果」读取。数值工作区 JSON、AI 建议、通用引擎数据与实际结果各有用途，见[开发端数据与回填](economy-delivery.md)。
