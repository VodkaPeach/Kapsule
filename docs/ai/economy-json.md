# 数值推演 JSON v1

在「数值推演」打开 **JSON → AI 规范**。基于现有胶囊生成时，勾选「附带当前工程的名称、标识和引用」，先检查再复制。规范包含属性名和类型，不附带已有属性值、图片、备注或工程快照。需要计算时，可再提供经检查的模型导出文件。工作台在本地预览和试算。

- [独立 JSON Schema](economy.schema.json) 和 [工作区总规范](workspace.schema.json) 使用 JSON Schema 2020-12。单位、相互引用、作用域和收支由工作台补充检查。
- [最小文件](examples/minimal.economy.json) 让随身瓶从 80 点消耗到 45 点。没有指定钱包时不计算收入。
- [完整文件](examples/full.economy.json) 在沉船打捞模型中购买补给、转移氧气、潜水、拾取、撤离和出售。初始 500 金币，出售前 400 金币，出售后 655 金币。
- 在同一工程合并[增量文件](examples/delta.economy.json)，把补给费调为 110 金币、回收率调为 84%。钱包结束时有 642 金币，净收益为 142 金币。再次导入同一文件应复用原对象。

## 给生成者的约定

只返回一个 JSON 对象。使用 `type: "kapsule-workspace"`、`version: 1`、`workspace: "economy"`。新设计取稳定的 `source`，后续保留来源、行的 `id` 和工作台生成的 `baseline`。已有工程给出引用清单时，沿用工程的来源与胶囊标识，可以省略未改动的胶囊。每个集合内标识唯一，不含方括号与换行。名称可以相同。

默认 `mode` 为 `full`。范围 `scope` 选 `all`、`ecModels` 或 `ecDefinitions`。整份工作区和指定模型可替换，指定定义只能合并。增量用 `mode: "delta"`，只写发生变化的字段，数组字段提交完整的新列表。新增行带齐必填字段。用 `"unset": ["capacity"]` 取消容量上限。删除须明确列在 `delete` 中，例如 `"delete": {"ecNodes":["node-wallet"]}` 仅移除钱包的一处展示。此文件不能删除共享胶囊、分组或其他工作区内容。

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
