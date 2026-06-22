# 每日财经与科技动态摘要

每天**北京时间早上 6:00**自动整理"前一天"的财经新闻与科技发展动态，并发布为 Cloudflare Pages 网页。

## 文件

- `digests/YYYY-MM-DD.md` — 某一天的摘要（日期为被整理的"前一天"）。
- `digests/2026-06-21.md` — 首份示例摘要（手动生成）。

## 自动化（GitHub Actions）

工作流：[`.github/workflows/daily-news-digest.yml`](../.github/workflows/daily-news-digest.yml)

- **触发时间**：`cron: "0 22 * * *"`（UTC 22:00 == 北京时间次日 06:00），也支持在 Actions 页面手动 `workflow_dispatch`。
- **流程**：
  1. 用 Claude（`anthropics/claude-code-action`）+ WebSearch 整理前一天的财经/科技要闻，写入 `digests/<日期>.md`；
  2. 运行 `scripts/publish-digest.mjs` 渲染并部署到 Cloudflare Pages；
  3. 把新生成的摘要提交回仓库。

## 启用前需要配置的密钥 / 变量

在仓库 **Settings → Secrets and variables → Actions** 添加：

| 类型 | 名称 | 说明 |
|------|------|------|
| Secret | `ANTHROPIC_API_KEY` | 用于运行 Claude 整理新闻 |
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API Token（Account → Cloudflare Pages → Edit） |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID |
| Variable | `CF_PAGES_PROJECT` | Cloudflare Pages 项目名（如 `daily-news-digest`） |

> 首次发布前，请确保该 Pages 项目已存在（可在 Cloudflare 控制台创建，或本地运行
> `node setup.mjs --project <name> --auth env` 创建一次）。

## 手动发布某一天的摘要

```bash
export CLOUDFLARE_API_TOKEN=...   # Pages:Edit
export CLOUDFLARE_ACCOUNT_ID=...
export CF_PAGES_PROJECT=daily-news-digest
node scripts/publish-digest.mjs digests/2026-06-21.md
```

脚本会渲染内容哈希页面、将其设为站点首页，并部署整个 `public/` 目录，
最终输出形如 `https://<project>.pages.dev/<hash>/` 的永久链接。

## 说明

- 摘要内容来自公开网络来源，仅供参考，**不构成投资建议**。
- 每份摘要使用内容哈希生成永久链接，历史链接不会失效。
