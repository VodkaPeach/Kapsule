# 数值推演 JSON v1

在「数值推演」打开 **JSON → AI 规范**。基于现有胶囊生成时，勾选「附带当前工程的名称、标识和引用」，先检查再复制。规范包含属性名和类型，不附带已有属性值、图片、备注或工程快照。需要计算时，可再提供经检查的模型导出文件。工作台在本地预览和试算。

- [独立 JSON Schema](economy.schema.json) 和 [工作区总规范](workspace.schema.json) 使用 JSON Schema 2020-12。单位、相互引用、作用域和收支由工作台补充检查。
- [最小文件](examples/minimal.economy.json) 让随身瓶从 80 点消耗到 45 点。没有指定钱包时不计算收入。
- [完整文件](examples/full.economy.json) 在沉船打捞模型中购买补给、转移氧气、潜水、拾取、撤离和出售。初始 500 金币，出售前 400 金币，出售后 655 金币。
- 在同一工程合并[增量文件](examples/delta.economy.json)，把补给费调为 110 金币、回收率调为 84%。钱包结束时有 642 金币，净收益为 142 金币。再次导入同一文件应复用原对象。

## 给生成者的约定

只返回一个 JSON 对象。使用 `type: "kapsule-workspace"`、`version: 1`、`workspace: "economy"`。新设计取稳定的 `source`，后续保留来源、行的 `id` 和工作台生成的 `baseline`。已有工程给出引用清单时，沿用工程的来源与胶囊标识，可以省略未改动的胶囊。每个集合内标识唯一，不含方括号与换行。名称可以相同。

默认 `mode` 为 `full`。`scope` 默认 `all`。可替换整个工作区，或完整的 `ecModels`、`ecTables`、`ecCurves`、`ecPlans`。指定 `ecDefinitions`、`ecTemplates`、`ecQueries`、`ecSubjects` 时只合并。增量用 `mode: "delta"`，只写发生变化的字段，数组字段提交完整的新列表。新增行带齐必填字段。用 `"unset": ["capacity"]` 取消容量上限。删除须明确列在 `delete` 中，例如 `"delete": {"ecNodes":["node-wallet"]}` 仅移除钱包的一处展示。此文件不能删除共享胶囊、分组或其他工作区内容。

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
