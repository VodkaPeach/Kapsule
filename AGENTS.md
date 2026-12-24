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
