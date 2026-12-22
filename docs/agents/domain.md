# Domain Docs

本项目采用单上下文（single-context）领域文档布局。

## Before exploring, read these

- `GLOSSARY.md`：项目领域术语及其定义。
- `docs/adr/`：与当前任务相关的架构决策记录。

文件不存在时直接继续工作，无需提示或提前创建。
由 domain-modeling 技能在术语或决策正式确定后按需创建。

## File structure

```text
/
├── GLOSSARY.md
└── docs/
    └── adr/
        ├── 0001-<decision>.md
        └── 0002-<decision>.md
```

## Use the glossary's vocabulary

Issue 标题、需求规格、重构方案、测试名称及其他工程输出
均应使用术语表定义的领域词汇。

避免使用术语表明确排除的同义词。
发现未定义的概念时，先检查是否已有对应术语，
确有缺失时交由 domain-modeling 处理。

## Flag ADR conflicts

当方案与已有 ADR 冲突时，明确指出 ADR 编号、
冲突内容及重新讨论的理由，不得静默覆盖已有决策。
