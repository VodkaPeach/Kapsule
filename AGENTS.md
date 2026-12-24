# Kapsule

## Agent skills

### Issue tracker

需求规格和开发任务统一使用 GitHub Issues 管理。
详见 `docs/agents/issue-tracker.md`。

### Triage labels

使用 Matt Pocock Skills 默认的五个分诊标签。
详见 `docs/agents/triage-labels.md`。

### Domain docs

采用单上下文（single-context）布局，使用根目录的
`GLOSSARY.md` 和 `docs/adr/`。
详见 `docs/agents/domain.md`。

## 开发收尾（必做）

每轮开发完成后，在提交或交付前运行 `$unslop`，检查本轮改动涉及的界面、交互和面向用户的文案。纯内部改动也要核对影响范围，确认没有用户可见变化时记录「无适用项」。

- 先看实际渲染，覆盖受影响的操作路径、关键状态和宽窄屏。按技能判定 Healthy、Light 或 Heavy。Healthy 保持原样，Light 只修命中项，Heavy 按技能要求先确认改造方向。
- 先定文案，再调布局。保留领域术语、用户内容和已有操作。修改后复看同一场景，做换名盲测并回归受影响的功能。
- 在验收记录或交付说明中写明分级、修正、验证结果和未验证范围。技能或预览环境不可用时明确说明，不能将未执行的检查记为通过。

## Kapsule 分支发布

每轮开发交付时，默认由 Agent 将已验收的 `feature/*` 同步到 `main`，无需用户再手动合并。仅限 `VodkaPeach/Kapsule`。中途备份、草稿及用户明确要求只推 feature 的任务不发布。

1. 完成上述收尾，记录待发布的提交 SHA，在该版本上跑完相关回归。检查未通过或工作区有其他修改时不发布。
2. 交付时自动执行 `scripts/publish-feature.sh <已验收的完整提交 SHA>`。两个远端分支须能同时快进。遇到分叉先整合最新提交并重新验收，禁止强推或绕过分支保护。
3. 核对两个远端分支的 SHA。更新 `main` 会触发现有 GitHub Pages 工作流，分别报告分支、工作流与线上验证状态。不要代执行部署脚本或手动触发部署。
