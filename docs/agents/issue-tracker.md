# Issue tracker: GitHub

本项目的需求规格和开发任务统一存放在
VodkaPeach/Kapsule 的 GitHub Issues 中，使用 gh CLI 操作。

## Conventions

- 创建任务使用 `gh issue create`，多行正文使用 heredoc。
- 读取任务使用 `gh issue view <number> --json number,title,body,labels,comments`。
- 查询任务使用 `gh issue list`，按状态和标签筛选。
- 创建子任务使用 `gh issue create --parent <parent>`。
- 关联已有子任务使用 `gh issue edit <parent> --add-sub-issue <child>`。
- 设置依赖使用 `gh issue edit <child> --add-blocked-by <blocker>`。
- 所有阻塞任务关闭后，当前任务才可开始。
- 不支持原生依赖时，在正文顶部记录 `Blocked by: #<n>`。
- 添加评论使用 `gh issue comment <number>`。
- 管理标签使用 `gh issue edit <number> --add-label` 或 `--remove-label`。
- 关闭任务前先发表评论说明原因，再执行 `gh issue close <number>`。

每次会话首次创建 Issue 前，使用 `gh repo view --json nameWithOwner`
确认目标仓库为 VodkaPeach/Kapsule，避免误发至其他仓库。

## Pull requests as a triage surface

**PRs as a request surface: no.**

默认仅对 Issues 进行需求分诊。
如以后需要将外部 PR 纳入分诊，可将上述字段改为 yes。

## When a skill says "publish to the issue tracker"

创建 GitHub Issue。

## When a skill says "fetch the relevant ticket"

读取对应 GitHub Issue 的正文、标签和评论。

## Wayfinding operations

- Map 使用带有 `wayfinder:map` 标签的独立 Issue，
  记录 Notes、Decisions so far 和 Fog。
- 子任务使用 GitHub 原生子 Issue，并标注
  `wayfinder:research`、`wayfinder:prototype`、
  `wayfinder:grilling` 或 `wayfinder:task`。
- 不支持子 Issue 时，在 Map 中维护任务清单，
  并在子任务正文顶部记录 `Part of #<map>`。
- 按 Map 顺序选择第一个未关闭、未分配且无阻塞的任务。
- 开始工作前使用 `gh issue edit <n> --add-assignee @me` 认领。
- 解决后发表评论记录答案，关闭任务，
  并在 Map 的 Decisions so far 中补充摘要和链接。
