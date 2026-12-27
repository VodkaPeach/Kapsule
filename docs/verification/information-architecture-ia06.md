# IA-06 双工作区并排

[总规格 #100](https://github.com/VodkaPeach/Kapsule/issues/100) · [任务 #106](https://github.com/VodkaPeach/Kapsule/issues/106) · [Q30–Q40](../specs/information-architecture.md#第五轮双工作区并排) · [工程撤销与共享草稿](../adr/0058-split-workspace-editing.md)

## 用沉船工程复验

1. 在「关卡设计」选中巡游鱼 02，打开导航器，在「状态与行为」旁点「在另一侧打开」。拖动分隔线，交换两侧，试用上下排列。将行为一侧设为只读，保存布局「敌人设计」。重开这个工程，再打开另一个工程，核对布局只在原工程可用。
2. 先在行为一侧查阅另一份方案。回到关卡点「单向联动」，依次选中配置了不同初态的两条鱼。检查行为侧显示每条鱼实际采用的方案和初态。后退时核对两侧原来的选区、镜头与位置。固定行为侧的对象，再选一条鱼，确认不再跟随。反向查阅同一胶囊的多个关卡实例时，可选具体位置。
3. 将关系画布的胶囊拖到关卡内的指定位置。确认新实例复用原胶囊，来源位置和原实例的覆盖值不变。试一次只读来源和只读目标。触屏选中胶囊后点「在另一侧使用」。退出并排后，一次工程撤销即可撤回这次放置。
4. 在关系画布和数值推演中打开同一枚「打捞遗物」。在数值侧改名称，留在表单内，在画布点「接续编辑」。修改另一属性，分别提交，确认同一字段只保留一份草稿。锁定画布，撤销到不同的原名称。核对草稿仍可复制，重做并解锁后可以接着写。重开前后分别检查草稿和导出的工程。
5. 让数值推演停在第 4 步。将胶囊的基础价值从 300 改到 400，旧结果仍为 300。点重算后仍在第 4 步，估值变为 400，预计净收益为 240 金币。再把数值与关卡并排，分别播放、手动单步、互换焦点并缩窄窗口。两侧可见时切换焦点保留播放，启动另一侧自动播放会暂停前一侧。
6. 在界面预览里绑定随身氧气瓶的持有量和容量。把数值推演中的潜水时间临时设为 25，读取「3 · 潜水耗氧」，血条显示 79.17%。切走数值侧并更改相关设计后，旧试算不再提供给界面取值。撤销回原设计后再次可读，临时参数和取值步骤均未写入工程。

## 覆盖与证据

使用隔离浏览器资料、[独立沉船工程](../../tests/support/workbench.cjs)、Node 24 和 Playwright。下列检查使用 Chromium 和 WebKit。

| 范围 | 复验依据 |
| --- | --- |
| 开启和布局 | [导航器、搜索、引用与边缘拖放](../../tests/workbench-beside.cjs)、[工程布局](../../tests/workbench-layout.cjs)和[两侧工具栏](../../tests/workbench-split.cjs)检查拖动、键盘调整、重开和退出。8 个工作区的 [28 种组合](../../tests/workbench-combinations.cjs)逐对检查左右、上下、交换、最大化、触控折叠和恢复，前后工程一致。 |
| 位置与焦点 | [双侧历史](../../tests/workbench-paired-history.cjs)、[按实例跟随](../../tests/workbench-follow.cjs)和[多目标选择](../../tests/workbench-follow-choices.cjs)检查后退、前进、留在此处、固定和无明确引用时的行为。[键盘](../../tests/workbench-focus-keys.cjs)和 [Guide](../../tests/workbench-guide.cjs)检查焦点侧、输入法组合期间抑制命令、公共面板及关闭后的选区。 |
| 跨区使用 | [画布与关卡](../../tests/workbench-cross-pane.cjs)验证实际落点、只读来源与目标、触屏替代及保留原位置。[成长、循环、数值](../../tests/workbench-reuse.cjs)核对多用途选择及无重复定义。[行为、操作、界面](../../tests/workbench-transfer-targets.cjs)核对关联动作、键位绑定、展示形式选择、确认框焦点和单步撤销。 |
| 编辑保护 | [只读参考](../../tests/workbench-readonly.cjs)、[顺序撤销](../../tests/workbench-paired-edits.cjs)、[双向接续与重开](../../tests/workbench-shared-drafts.cjs)和[字段冲突](../../tests/workbench-shared-conflicts.cjs)检查基础属性与实例别名、分字段提交、原值更改、整数校验、枚举接续失败、重做解锁、只读侧同步和草稿排除。 |
| 运行现场 | [播放互斥](../../tests/workbench-playback.cjs)、[关卡走查](../../tests/workbench-playback-changes.cjs)、[成长走查](../../tests/workbench-growth-run.cjs)、[界面走查](../../tests/workbench-interface-run.cjs)、[单局](../../tests/workbench-economy-run.cjs)、[多局](../../tests/workbench-simulation-run.cjs)和[界面取值](../../tests/workbench-interface-trial.cjs)检查原版本、撤销重做、重新计算和走查时拒收拖放。 |
| 小屏与内部视图 | [对照视图](../../tests/workbench-subviews.cjs)和[触屏工具](../../tests/workbench-compact-actions.cjs)检查内部标签、最大化与互换。每侧宽度不超过 960 像素时使用抽屉。容器宽度小于 860 像素或上下排列时窗口高度小于 670 像素，折叠为单侧并保留另一侧。 |
| 实际渲染 | `$unslop` 评为 Light。检查 320、390、820、930、1440 像素及更宽的深浅主题。先明确空画布、原版本重跑、解除只读和 Guide 的动作，再调整窄屏工具、撤销预告、走查选择框、胶囊图例和草稿按钮。换用「玻璃浮标」「后舱巡游鱼」「远海沉箱」「蓝瓷瓶」复看同一路径。 |

## 兼容与限制

沿用[工程 v12](../adr/0075-ui-project-format-v12.md)、归档容器 1 和工作区 JSON v1。并排布局、现场、输入与播放进度不会进入交换文件。布局按工程留在本机，重开恢复编辑位置，不自动恢复播放。只读参考仍会收到共享字段变更，固定旧设计请用历史快照。联动只沿已登记的引用进行，跨区复用保留来源。文案策划待其工作区接入。跨工作区设计分析与模拟时钟同步继续暂缓。

[导航性能脚本](../../tests/navigation-performance.cjs)设置 `KAPSULE_NAV_PERF=1` 和 `KAPSULE_SPLIT_PERF=1` 后可分别测量 1 万、5 万对象的搜索和定位，以及宽屏焦点切换和手机互换。两侧切换单列耗时，Q49 的门槛沿用原定义。

提交后的完整回归、性能、安装版断网重开、分支、自动工作流与线上核对结果在任务中分别记录。开发期间 WebKit 的数值编辑器曾在并行加载时超时，原样单独复跑两次通过。触控和中文输入法组合事件用浏览器模拟，旧版 v5 归档由样本构造。未使用真机、系统中文候选窗、原生文件选择器或外部 AI 服务。
