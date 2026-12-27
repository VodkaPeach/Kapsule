# GW-02　连续写作、AI 任务与人工审核

对应 [#111](https://github.com/VodkaPeach/Kapsule/issues/111) 和[文案规格](../specs/game-writing.md)。本阶段沿用 GW-01 的审核记录与版本保护。

## 覆盖路径

| 操作 | 本地实测 |
| --- | --- |
| 连续写作 | 水下无线电三句，仅第三句改词、换说话人和增加表演说明。刷新恢复本机草稿，保存只新增一个正文版本。插入、送审、拆分、合并、调序和连读通过，已批旧稿保留。选区交换第二句不改变第一句的位置 |
| 长文与表格 | 粘贴带引号和换行的船长日志，设置字号和深色主题。替换前预览差异和影响位置，整批撤销与重做逐字段相同。模型中 86 份正式稿替换后仍为 86 份正式稿，另有 86 份待审 |
| 队列 | 导入模拟 AI 的 300 份稿件，全部待审。浏览第 87 份时另收 23 份，队列仍为 300，刷新保持阅读位置，临时勾选消失。100 份已核对并勾选，2 份改变，实际批准 98 份 |
| 权限 | 审校任务的预览内容与下载 JSON 相同。越权改稿、跨工程授权、伪造标题、撤销授权、选区外反馈被排除或拒绝。相同结果重放不重复。V3 发出后本机批准 V4，V3 的回传改稿仍以 V3 为依据。覆盖比较与合成 |
| 返修 | 两条共同要求和单独意见互不串用。原文标注不匹配时阻止提交。返修任务只有两条，导回后原退回记录保留，能看见原文和返修要求。只审校不改稿的建议可以从对应版本查看 |
| 保存与兼容 | 浏览器断网重开、完整包恢复、写入失败、容量不足和多窗口冲突由 foundation 回归。文案交换、旧版模型、快照、导航目录与 JSON Schema 示例通过 |

使用与 GW-01 相同的 Node 24 和外置 Playwright 1.61.1。执行下列本地套件。用 `node scripts/writing-schema.cjs` 更新协议和示例，用 Python jsonschema Draft 2020-12 校验本阶段的 79 份工作区示例。

```sh
for test in writing-model writing-exchange writing-batch writing-structure writing-tasks exchange foundation navigation-catalog; do
  node "tests/$test.cjs" || exit 1
done
for test in writing-editor writing-links writing-queue writing-ai-browser writing-compose writing-return; do
  node "tests/$test.cjs" && LD_WEBKIT=1 node "tests/$test.cjs" || exit 1
done
```

## unslop

初评 **Light**。实看 1400 像素的对白、批量核对、差异预览和过期项，385 与 390 像素的深色长文、对白、返修比较和审核清单。过期项从原始标识改为内部标题和版本。窄屏保留末端审核操作，临时提示移离按钮并允许点透。修复新建篇章的空状态与草稿送审，复查实际场景。隐藏品牌后仍能从改稿基准、逐句指令、探索告警和审核决定辨明任务。复评 **Healthy**。

模拟回传没有请求外部模型，未使用团队真实资料。测试在桌面浏览器与窄视口完成，未覆盖实体手机输入法或触摸键盘。仅做本地阶段验收，尚无正式包或真实游戏接入结论。

## 整合工程搜索

整合 IA-03 之后在两个浏览器检查匿名条目。首次测试发现默认搜索会泄露正文首行，且位置与版本也显示同一句。现用「未命名条目」标识无标题文案，版本路径只显示语言和创作来源。勾选「搜索全部内容」才匹配待审与当前正式正文，排除私人参考资料、临时草稿和审核意见。通过 `tests/writing-search.cjs` 验证普通查询无命中、全文命中一个版本，跳转后既不勾选也不批准。补充 `tests/navigation-destinations.cjs` 的明确恢复受信任样本步骤，九个工作区逐个定位，不更改工程。
