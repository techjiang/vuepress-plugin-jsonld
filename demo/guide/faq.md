---
title: 常见问题
description: 关于 JSON-LD 插件的常见问题
faq:
  - question: 插件如何注入 JSON-LD？
    answer: 在构建时通过 extendsPage 钩子把 script 标签写入页面 head，SSR 首屏直接输出。
  - question: 支持哪些 schema 类型？
    answer: TechArticle、WebSite、Organization、BreadcrumbList 与 FAQPage。
---

# 常见问题

这个页面声明了 `frontmatter.faq`，插件会额外生成 `FAQPage` schema。
