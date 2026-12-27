# 文案工作区联合验收

覆盖 [#109](https://github.com/VodkaPeach/Kapsule/issues/109)、[#116](https://github.com/VodkaPeach/Kapsule/issues/116) 和[工程面板](../specs/information-architecture.md#版本与文件)中的文案操作。各阶段用例从 [GW-07](game-writing-gw07.md) 追溯。

## 保存与录音

合入 `6cab99a` 后，在 Chrome 和 WebKit 运行 [录音备份测试](../../tests/writing-audio-archive.cjs)。带录音下载完整工程，再另存无录音的归档和 JSON。两次精简保存后核对本机记录与保存详情，仍指向带录音的完整归档。再次保存带录音的工程 JSON 才改记这份文件。两种归档均可离线重开，当前工程始终保留试听文件。下载回退只记录已请求下载，无法证明用户已写入磁盘。

`$unslop` 评为 Healthy。查看 1440 宽和 390 宽的录音取舍弹窗、820 宽写作规范的泄露提示，遮去品牌后仍能辨识录音引用、当前工程和规范的关系。保留原有文案和布局。Chrome 还复跑编辑、AI 回传、队列、沉船样本和工程面板的任务、交换与历史操作。
