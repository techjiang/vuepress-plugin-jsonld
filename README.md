# JSON-LD

VuePress 2 插件：**构建时**向每个页面的 head 注入符合 [schema.org](https://schema.org) 规范的 JSON-LD 结构化数据。

- 技术栈：TypeScript + ES Modules + tsup 打包
- 注入方式：通过 `extendsPage` / `onPrepared` 钩子写入页面的 head 配置，**SSR 首屏静态输出**，不依赖客户端动态插入
- 收录分类：VuePress 官方插件市场 · 站点管理 → SEO

## 自动生成的 schema 类型

| 页面特征 | 生成类型 |
| --- | --- |
| 首页（`frontmatter.home: true` 或站点根路径） | `WebSite` + `Organization` |
| 普通文章 | `TechArticle`（可用 `type` 配置覆盖） |
| 存在父级目录页（与主题侧边栏一致的层级结构） | 额外生成 `BreadcrumbList` |
| frontmatter 声明 `faq` | 额外生成 `FAQPage` |

## 特性

- 读取 frontmatter 的 `title` / `description` / `date` / `dateModified` / `author` / `image` / `tags`
- 日期自动转为 ISO 8601（如 `2024-03-10T01:30:00.000Z`）；缺失时兜底使用 VuePress 从 git 提取的页面创建日期
- `author` 支持字符串 / 对象 / 数组（多作者），统一解析为 schema.org 节点
- `tags` 支持数组或逗号分隔字符串，输出为 `keywords`
- `image` 自动补全为基于站点 `base` 与 `hostname` 的 HTTPS 绝对 URL
- 缺失字段直接跳过该属性，绝不输出空值
- 相同 ld+json 内容自动去重，不会因钩子多次触发而重复注入
- 构建时校验：图片非绝对 HTTPS、日期格式非法、必填字段缺失时输出清晰的中文警告，并指出具体文件路径

## 安装

```bash
npm install @techjiang/vuepress-plugin-jsonld
```

> 说明：无作用域的 `vuepress-plugin-jsonld` 包名已被第三方占用，故 npm 包使用 `@techjiang` 作用域发布。

## 使用示例（.vuepress/config.ts）

```ts
import { defineUserConfig } from 'vuepress'
import { defaultTheme } from '@vuepress/theme-default'
import { jsonldPlugin } from '@techjiang/vuepress-plugin-jsonld'

export default defineUserConfig({
  base: '/blog/',
  title: '科技酱的技术博客',
  description: '分享前端工程化与 VuePress 的实践经验',

  theme: defaultTheme({ /* ... */ }),

  plugins: [
    jsonldPlugin({
      // 站点域名：用于把相对路径图片 / 面包屑 URL 补全为 HTTPS 绝对 URL
      hostname: 'https://example.com',
      // 手动覆盖文章 schema 类型（默认 'TechArticle'）
      type: 'TechArticle',
      // 默认作者：页面未写 author 时使用
      author: { name: '科技酱', url: 'https://www.asoe.cn' },
      // 默认图片：页面未写 image 时使用
      image: '/images/default-cover.png',
      // 额外追加的自定义 schema（原样输出到每个页面）
      additionalSchemas: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          potentialAction: {
            '@type': 'SearchAction',
            target: 'https://example.com/blog/search?q={search_term_string}',
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    }),
  ],
})
```

### 页面 frontmatter 示例

```yaml
---
title: 使用 JSON-LD 插件的第一篇文章
description: 演示 TechArticle schema 的自动生成
author:
  - 张三
  - name: 李四
    url: https://example.com/lisi
date: 2024-03-10 09:30:00
dateModified: 2026-01-15T10:30:00+08:00
image: /images/cover.png
tags: JSON-LD, 结构化数据   # 数组写法亦可
faq:            # 声明后额外生成 FAQPage
  - question: 插件如何注入 JSON-LD？
    answer: 构建时写入页面 head 配置，SSR 首屏直接输出。
---
```

### 关闭单个页面的注入

```yaml
---
jsonld: false
---
```

## 配置项

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `hostname` | `string` | 站点域名（如 `https://example.com`），用于图片与 URL 的绝对化补全 |
| `type` | `string` | 覆盖文章 schema 类型，默认 `TechArticle` |
| `author` | `string \| object \| array` | 默认作者 |
| `image` | `string` | 默认图片 |
| `additionalSchemas` | `SchemaNode[] \| ((page, app) => SchemaNode[])` | 额外追加的 schema，支持按页面动态返回 |

## 构建警告示例

```text
[vuepress-plugin-jsonld] 警告：图片地址 "/images/cover.png" 是相对路径，但插件未配置 hostname，无法补全为 HTTPS 绝对 URL，已跳过 image 属性；请在插件配置中添加 hostname（如 'https://example.com'），或直接使用 https:// 开头的绝对 URL
[vuepress-plugin-jsonld] 文件：/path/to/posts/hello.md
```

## 本地开发

```bash
npm run build        # tsup 构建插件（lib/）
npm test             # 运行单元测试（node:test）
npm run demo:dev     # 运行示例站点 dev server
npm run demo:build   # 构建示例站点，可检查产物 HTML 中的 ld+json
```

## 收录到 VuePress 官方插件市场

本插件计划提交至 [VuePress 插件市场](https://marketplace.vuejs.press/zh/plugins/) 的「站点管理 → SEO」分类（与 `@vuepress/plugin-seo`、`vuepress-plugin-open-graph` 同类）。

提交 PR 时将遵循官方[贡献指南](https://marketplace.vuejs.press/zh/reference/contributing.html) 并声明：

- 本作品是 VuePress 2 的插件，开源且采用 Apache-2.0 协议
- 已建立详细的中文使用文档
- 兼容最新 VuePress 2 版本，并持续跟进后续版本
- 如放弃维护，将提交 PR 从列表中移除

## 作者

**科技酱 (TechSauce)**

- 作者描述：同一个世界，同一个互联网！
- 技术文档：https://docs.asoe.cn
- GitHub：https://github.com/techjiang/
- 哔哩哔哩：https://space.bilibili.com/1768832152
- 邮箱：official@tech.asoe.cn
- 玲珑（论坛）：https://forums.asoe.cn/
- QQ 群：291974598 / 474819022 / 631167288

## License

[Apache-2.0](./LICENSE) © 科技酱 (TechSauce)
