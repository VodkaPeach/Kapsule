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
| `texts` | 每稿一个 `id`、`entryId` 和 `text`。可传 `source`、`author`、`baseId`、`translationOf`、`parents`、`ai`、`lang`、`variant` 和 `group`。版本号由接收工程分配 |
| `batch` | 本批名称及来源说明，不能充当授权 |
| `baseline` | 导出时的比较基准，仅用于判断改动 |
| `delete` | 按集合列出建议移除的标识。导入不会删除位置、正文或历史 |

完整文件 `mode: "full"` 可以继续在另一工程中写稿。增量 `mode: "delta"` 可以历史快照或上次同步来源为基准。元数据冲突默认保留本地，按需勾选。改动既有正文时即使使用相同标识也另建待审稿。相同来源和内容重放不新增版本。

**本地工程备份** 会保留正式决定。打开含文案的备份时，可查阅外部记录、对照并接收改动，或明确选择恢复受信任的备份。只在信任文件时恢复决定。保存未完成的表单、核对与勾选都不算批准。

## 工程核对与表格

[工程回收与正式交付](writing-recovery.md)介绍 Unity 只读工具、手动补证、工程差异处理、CSV 和 XLSX。工作区资料 `destinations` 对应使用位置，`deliveryPlans` 保存交付范围。`scans` 只携带回收原始报告。选区交换不覆盖工程级核验范围或报告。

## 写作与返修

打开[水下无线电示例](examples/dialogue.writing.json)查看连续对白。`materials` 中的 `manuscripts` 保存篇章、行序、长文或对白模式，以及只给团队看的表演说明。使用选区交换时只携带选中的行，保留其他行的相对顺序和篇章设置。每句台词继续用自己的条目标识和版本。

从「AI 任务」选择稿件或待写位置，选好资料后预览即将外发的完整 JSON。复制或下载才会在发出任务的浏览器中记录授权。文件不会自行上传。在该设备的原工程里用「已发任务」核对回传，也可以随时停止接收。备份只保留批次和已经接收的结果。

- 按任务的 `reply` 返回对象，原样保留 `taskId`。目标由 `entryId`、`lang` 和 `variant` 对应。依据原稿用 `baseId`。授权范围和改稿基准以本机记录为准，未回传的目标继续保留。
- `texts` 中每条新稿使用独立标识。同一次比选的候选可手动合成。批准合成稿时保留原稿来源和同组审阅结果。
- `feedback` 中每项写 `id`、`entryId`、`message`，可附 `lang`、`variant`、`quote`、`basis`、`suggestion`、`category` 和 `confidence`。只要求审校的任务中，提交正文会被排除。审校建议跟随被检查的原版本，仍需人判断。
- 退回稿可在「批次」中准备返修。共同要求、逐条意见、标注的词句与范例会显示在外发预览里。返修稿保留原依据，单独进入审核。

变量、条件分支、表达版本和设备用例见[动态文案说明](writing-dynamic.md)与[随身氧气示例](examples/dynamic.writing.json)。

完整模式可勾选「附带范围内的共享书签」。只交换所含条目、位置和具体稿件的共享书签。未接收的目标会跳过，同标识书签有冲突时保留本地内容。

角色、术语、剧透和授权资料见[写作规范与专项审校](writing-standards.md)。[第一章示例](examples/lore.writing.json)展示如何分别接收剧情语境和待核对规范。

翻译基准、术语、数量形式与语言媒介覆盖见[多语言写作](writing-localization.md)和[中英日示例](examples/locales.writing.json)。

逐句字幕、录音登记和表演要求见[字幕与配音](writing-production.md)及[无线电制作资料](examples/production.writing.json)。普通交换文件不携带音频、时间轴核对或录音采用决定。
