<!--
提交前请先阅读仓库内的提 PR 指南：.agents/skills/pr-guide/SKILL.md
Before opening a PR, please read .agents/skills/pr-guide/SKILL.md.
注意：本仓库已关闭 Issues，问题讨论请前往 aimod-cc/Agent2API Issues；PR 目标分支必须选 beta。
-->

## 改动说明 / Summary

<!-- 说明涉及哪个定时任务插件（plugins/<id>）、解决了什么问题及核心实现 -->
- 目标插件 / Target plugin:

## 关联主程序 Issue / Related Main Repo Issue

- Related:

## 验证情况 / Verification

- [ ] 已通过元数据与语法校验（`node scripts/pack.mjs --check-only`）
- [ ] 本地 Agent2API 实测状态（请二选一如实勾选）：
  - [ ] 已在本地 Agent2API 中导入并实际执行验证
  - [ ] 仅通过脚本格式与语法校验，尚未做真实环境运行测试

验证说明：

## 提交前自查 / Pre-Submission Checklist

- [ ] 本 PR 目标分支（base）为 **`beta`**（非 `main`）
- [ ] 只聚焦单一目标插件/问题，未顺手改动无关插件，未提交 `dist/` 产物，且**未擅自修改版本号**
- [ ] 无硬编码账号密码/密钥，敏感输入均使用加密字段，无无关网络请求
- [ ] Commit 记录中不包含 AI 的 `Co-Authored-By` trailer
- [ ] 我已亲自审阅全部 diff 并对本次提交负责（如正文由 AI 生成或代笔，已在末尾单独一行附注固定落款）
