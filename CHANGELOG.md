# Changelog

本插件遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。

## 1.1.1 (2026-12-05)

- npm 包改用作用域名 `@techjiang/vuepress-plugin-jsonld` 发布（无作用域名已被第三方占用）
- 构建产物新增 CJS 格式（`lib/index.cjs`），`exports` 增加 `require` 条件，兼容 CJS `require()` 消费方式
- 新增 GitHub Actions CI（Node 18/20/22：build + test）与 `prepublishOnly` 发布前检查
- 首次发布到 npm

## 1.1.0 (2026-12-05)

- 支持 `author` 数组输入（多作者），统一解析为 schema.org Person / Organization 节点
- 支持 `tags` 逗号分隔字符串写法
- `datePublished` 缺失时兜底使用 VuePress 从 git 提取的页面创建日期
- 注入去重：相同 ld+json 内容不会因钩子多次触发而重复输出
- 配置项预校验：`hostname` / `type` 非法配置在插件注册阶段即给出中文警告
- 防御性增强：frontmatter 缺失兜底、空路径守卫、无效作者条目逐条警告并跳过
- 补充单元测试（`node tests/run.mjs`）

## 1.0.0 (2026-12-05)

- 首个版本
- `extendsPage` 钩子注入 SSR 首屏 JSON-LD（TechArticle / WebSite / Organization / BreadcrumbList / FAQPage）
- 日期自动转 ISO 8601、图片自动补全 HTTPS 绝对 URL、缺失字段跳过不输出空值
- 构建时中文警告校验（指向具体文件路径）
- 配置项：`type` / `author` / `image` / `hostname` / `additionalSchemas`
