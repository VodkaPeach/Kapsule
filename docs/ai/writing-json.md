# 文案策划 JSON 与离线协作

从工作区工具栏打开 **JSON**。在「文案表」选中条目后可只导出当前选区。使用 [最小示例](examples/minimal.writing.json) 起草一句提示，或先导入 [沉船打捞示例](examples/full.writing.json)，人工批准 V1，再导入 [有意写错的改稿](examples/delta.writing.json)。改稿建议玩家去找附近的补给站，和使用语境矛盾。可写明原因退回，或修改后核对新版本再决定。

## 给开发 Agent

1. 按用途和玩家场景查找条目。通过稳定标识引用已批准的具体版本，保留正在使用的位置。不要把内部标题写进玩家界面。
2. 缺文案先登记位置、必要性和触发条件，可以附测试用候选稿。新位置需由人确认适用。即使正文相同，两个按钮也可有独立身份。
3. AI 新稿用 `source: "ai"`，改稿用 `"rewrite"` 和实际依据的 `baseId`。用新的稿件标识。改写、生成或检查均无权批准、代为处理警告、确认位置、修改规则、删除历史或解除交付阻断。
4. 预览中可以单独排除改动。接收正文一律产生待审稿。请保留原正式稿，交回项目负责人决定。开发测试时清楚标注未批准内容。

## 文件字段

公共头见 [工作区协议](workspace-json.md)，结构见 [Schema](workspace.schema.json)。`workspace` 为 `writing`。`source` 是来源工程标识，`language` 默认为 `zh-CN`。`scope` 为 `all` 或 `selection`，后者用 `ids` 指定条目标识。选区只包含这些条目和直接关联的位置、正文。引用胶囊只传标识。接收端缺少对应胶囊时须先检查预览中的提示。

| 字段 | 作用 |
| --- | --- |
| `entries` | 每条一个 `id`，可有内部 `title`、斜杠分隔的 `folder`、`category`、`tags`、`refs`、`purpose`、`speaker`、`listener`、`tone`、`limit`、`duration`、`context` 和 `reference` |
| `usages` | 每处一个 `id` 和 `name`。`entryId` 可暂空，`condition` 记触发条件，`owner` 是相关胶囊标识，`required` 默认真 |
| `texts` | 每稿一个 `id`、`entryId` 和 `text`。可传 `source`、`author`、`baseId`、`parents`、`ai`、`lang`、`variant` 和 `group`。版本号由接收工程分配 |
| `batch` | 本批名称及来源说明，不能充当授权 |
| `baseline` | 导出时的比较基准，仅用于判断改动 |
| `delete` | 按集合列出建议移除的标识。导入不会删除位置、正文或历史 |

完整文件 `mode: "full"` 可以继续在另一工程中写稿。增量 `mode: "delta"` 可以历史快照或上次同步来源为基准。元数据冲突默认保留本地，按需勾选。改动既有正文时即使使用相同标识也另建待审稿。相同来源和内容重放不新增版本。

**本地工程备份** 会保留正式决定。打开含文案的备份时，可查阅外部记录、对照并接收改动，或明确选择恢复受信任的备份。只在信任文件时恢复决定。保存未完成的表单、核对与勾选都不算批准。
