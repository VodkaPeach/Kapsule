# 发现游戏里的文字，核对正式交付

在「文案策划 → 工程核对」设置交付范围。设置稳定的游戏工程标识、工程版本和构建版本，再按里程碑、章节、关卡、场景、模块、平台、设备、媒介、语言或指定位置筛选。没有指定归属的位置按共用内容检查。外部检查只对声明的游戏工程版本、范围和来源有效。

## 本地只读扫描

从「扫描说明」下载[扫描脚本](../../assets/scan-writing-unity.py)。需要 Python 3.9 及以上版本，仅用标准库。以下命令在 Kapsule 仓库运行，使用专为核对准备的[静态 Unity 样本](writing-unity/Assets)，不会打开 Unity。下载脚本单独使用时，改用本地脚本路径和实际工程目录。

```sh
python3 assets/scan-writing-unity.py docs/ai/writing-unity --project ship --scope dive --revision r1 --build pc --output scan-r1.json
python3 assets/scan-writing-unity.py docs/ai/writing-unity --project ship --scope dive --revision r2 --build pc --previous scan-r1.json --output scan-r2.json
```

- 指定包含 `Assets` 的工程目录。按文件路径排序，不加载项目代码、不跟随符号链接。输出须是游戏工程外的新文件。省略 `--output` 时写到标准输出。路径与行内容可能包含内部资料，外发前检查。
- `--project`、`--revision` 必填。`--scope` 默认 `all`。`--language` 默认 `zh-CN`。`--build` 用来对应目标构建。`--include 'Assets/Scenes/**'` 可重复指定局部范围，这种结果只供补查。`--previous` 比较同一工程和范围的上次报告。
- 可读来源包括 C# 字面量、常用本地化调用、拼接线索，文本序列化的场景、预制体、常见 Unity 字段，UXML、XML、JSON、CSV、TSV、文本和字幕线索。场景和预制体使用可用的 GUID、文件内对象和属性对应位置。可附 `writingEntry`、`writingUsage`、`writingLanguage`、`writingVariant`。JSON 可用 `entryId`、`usageId`、`lang`、`variant`、`text`。CSV 可用同样列，也能用 `key,usageId,zh-CN,en` 这样的语言列。
- 使用词法与字段模式查找候选，无法穷举宏、生成代码、自定义序列化、嵌套插值、运行时覆盖和全部 Unity Localization 资产。文件名或代码结构变化可能使线索需要重新关联。未识别的格式、非文本资料、超过 24 MiB 的单文件、图像、语音和运行时结果列入未核验。未发现文件不代表该来源已检查通过。
- `source` 为 `ai` 时，只能使用原设备、原工程已发送的回收任务。保持 `taskId`、目录、工程、语种与范围，只读指定来源。回传标为局部线索。只给出依据，不代填已扫描或批准结论。

## 对照与修正

1. 导入[文案交付样本](examples/inspection.writing.json)后，人工核对低氧告警和探索 HUD。导入首轮报告，查看实际位置、脚本、两个用途不同的「确认」、动态拼接、临时文案和内部日志。先阅读再署名记录。报告本身不会创建正式稿。
2. 未登记提示可以新建，或选已有文案并核对实际位置。文字相同仅作匹配建议。采用游戏文字会留下待审稿和回收批次。确认仅供内部使用时写明理由。内容、字段或用途变化会使排除依据失效。
3. 游戏仍显示旧稿时，选择要求恢复正式稿，再导出接入校对包。由开发者在游戏工程接入修正。复扫、核实引用和位置，缺失的原位置须说明是否真的移除。不可读的必查来源由人补充核验依据。检查结果可附截图或资料路径。
4. 「交付检查」分别列出正文、位置、来源和实机问题。正式运行只取正式版本和必要依赖。随手填写的临时稿、外部自由生成文字和待审新稿均不能作为正式稿发布。实机失败须按相同条件复核。导出不会生成接入回执。
5. 「记录」可追溯版本、核验依据、接入回执和实机条件。核验未覆盖的部分保持可见。完整工程保留记录。普通工作区交换保留交付设置和回收线索，不继承外部签署或实机结论。

| 文件 | 使用方式 |
| --- | --- |
| `kapsule-writing-report` 输入 | 扫描器输出的 [v1 报告](writing-report.schema.json)。`sources` 标明覆盖，`problems` 标明未核验，`findings` 逐项保留位置、语言、标识、实际文字和依据 |
| 开发预览包 | `testOnly` 为真，逐条标记 `approved`。禁止正式使用 |
| 接入校对包 | `pendingVerification` 为真，`fixes` 说明需修正的位置。供开发接入，等待复核 |
| 正式文案包 | `rows` 携带 `entryId`、`usageId`、`revisionId`、`lang`、`variant` 与 `text`。相对同范围旧包生成增量时，`baseline` 指明基准，`removed` 列出退出范围的版本。交付检查仍核对全部范围 |
| 审核与交付报告 | `kapsule-writing-audit` 供内部核对。保留进度、限制、问题与依据，单独保存，禁止接入玩家显示 |

## 电子表格

在文案表用「表格工具 → 表格交接」。导出 CSV 和 XLSX，导入 CSV、TSV 和 XLSX。保留列名、条目标识、语言、表达版本和依据版本，逐条填写正文。空正文不删除旧稿。同一条目、语种与表达只能有一行。使用多工作表文件时选择需要的工作表。外部公式须先转换成普通文字。只改表中审核状态不会产生批准，正文修改须预览和人工审阅。
