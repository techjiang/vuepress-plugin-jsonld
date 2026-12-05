/**
 * vuepress-plugin-jsonld 单元测试
 * 运行：node tests/run.mjs（或 npm test）
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { jsonldPlugin } from '../lib/index.js'

/** 构造合成页面对象 */
function makePage(overrides = {}) {
  return {
    path: '/posts/hello.html',
    title: '测试文章',
    date: '',
    filePath: '/tmp/posts/hello.md',
    frontmatter: {},
    ...overrides,
  }
}

/** 构造合成 app 对象 */
function makeApp(overrides = {}) {
  return {
    options: { base: '/', title: '测试站点', description: '测试描述' },
    pages: [],
    ...overrides,
  }
}

/** 从 head 中提取所有 ld+json 解析结果 */
function ldTags(page) {
  return (page.frontmatter.head ?? [])
    .filter((t) => t[0] === 'script' && t[1]?.type === 'application/ld+json')
    .map((t) => JSON.parse(t[2]))
}

function byType(page, type) {
  return ldTags(page).filter((o) => o['@type'] === type)
}

test('普通文章生成 TechArticle，日期转 ISO 8601', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({
    frontmatter: { date: '2024-03-10T09:30:00+08:00', tags: ['A', 'B'] },
  })
  plugin.extendsPage(page, makeApp())

  const article = byType(page, 'TechArticle')[0]
  assert.ok(article, '应生成 TechArticle')
  assert.equal(article.headline, '测试文章')
  assert.equal(article.datePublished, '2024-03-10T01:30:00.000Z')
  assert.equal(article.keywords, 'A, B')
  assert.equal(article.image, undefined, '未配置 image 时不应输出 image 属性')
  assert.equal(article.dateModified, '2024-03-10T01:30:00.000Z', 'dateModified 兜底 date')
})

test('datePublished 缺失时兜底 page.date（git 提取日期）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({ date: '2023-08-01', frontmatter: {} })
  plugin.extendsPage(page, makeApp())

  const article = byType(page, 'TechArticle')[0]
  assert.equal(article.datePublished, '2023-08-01T00:00:00.000Z')
})

test('缺失必填字段 title 时跳过文章 schema 并警告', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({ title: '', path: '/404.html' })
  plugin.extendsPage(page, makeApp())

  assert.equal(byType(page, 'TechArticle').length, 0, '不应生成 TechArticle')
})

test('首页生成 WebSite + Organization', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({
    path: '/',
    title: '测试站点',
    frontmatter: { home: true },
  })
  plugin.extendsPage(page, makeApp())

  assert.ok(byType(page, 'WebSite')[0])
  assert.ok(byType(page, 'Organization')[0])
})

test('frontmatter.faq 生成 FAQPage（兼容 q/a 命名）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({
    frontmatter: {
      faq: [
        { question: 'Q1', answer: 'A1' },
        { q: 'Q2', a: 'A2' },
      ],
    },
  })
  plugin.extendsPage(page, makeApp())

  const faq = byType(page, 'FAQPage')[0]
  assert.ok(faq, '应生成 FAQPage')
  assert.equal(faq.mainEntity.length, 2)
  assert.equal(faq.mainEntity[1].name, 'Q2')
})

test('相对路径图片基于 base 与 hostname 补全为 HTTPS 绝对 URL', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({ frontmatter: { image: '/images/cover.png' } })
  plugin.extendsPage(page, makeApp({ options: { base: '/blog/', title: 't' } }))

  const article = byType(page, 'TechArticle')[0]
  assert.equal(article.image, 'https://example.com/blog/images/cover.png')
})

test('未配置 hostname 时相对路径图片被跳过', () => {
  const plugin = jsonldPlugin({})
  const page = makePage({ frontmatter: { image: '/images/cover.png' } })
  plugin.extendsPage(page, makeApp())

  const article = byType(page, 'TechArticle')[0]
  assert.equal(article.image, undefined)
})

test('options.type 覆盖文章 schema 类型', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com', type: 'BlogPosting' })
  const page = makePage()
  plugin.extendsPage(page, makeApp())

  assert.ok(byType(page, 'BlogPosting')[0])
})

test('author 支持数组（多作者）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({
    frontmatter: { author: ['张三', { name: '李四', url: 'https://e.com/l' }] },
  })
  plugin.extendsPage(page, makeApp())

  const article = byType(page, 'TechArticle')[0]
  assert.ok(Array.isArray(article.author), '多作者应输出数组')
  assert.equal(article.author.length, 2)
  assert.equal(article.author[1]['@type'], 'Person')
  assert.equal(article.author[1].url, 'https://e.com/l')
})

test('frontmatter.author 缺失时回退 options.author', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com', author: '科技酱' })
  const page = makePage()
  plugin.extendsPage(page, makeApp())

  const article = byType(page, 'TechArticle')[0]
  assert.deepEqual(article.author, { '@type': 'Person', name: '科技酱' })
})

test('非法日期触发警告并跳过该属性', () => {
  const warnings = []
  const originalWarn = console.warn
  console.warn = (msg) => warnings.push(String(msg))
  try {
    const plugin = jsonldPlugin({ hostname: 'https://example.com' })
    const page = makePage({ frontmatter: { date: '不是日期' } })
    plugin.extendsPage(page, makeApp())
  } finally {
    console.warn = originalWarn
  }

  const joined = warnings.join('\n')
  assert.ok(joined.includes('日期字段'), '应输出日期非法警告')
})

test('frontmatter.jsonld === false 完全关闭注入', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({ frontmatter: { jsonld: false } })
  plugin.extendsPage(page, makeApp())

  assert.equal(ldTags(page).length, 0)
})

test('additionalSchemas 支持静态数组', () => {
  const plugin = jsonldPlugin({
    hostname: 'https://example.com',
    additionalSchemas: [{ '@context': 'https://schema.org', '@type': 'WebSite' }],
  })
  const page = makePage()
  plugin.extendsPage(page, makeApp())

  assert.ok(byType(page, 'WebSite').length >= 1)
})

test('additionalSchemas 支持动态函数', () => {
  const plugin = jsonldPlugin({
    hostname: 'https://example.com',
    additionalSchemas: (page) => [{ '@type': 'Custom', page: page.path }],
  })
  const page = makePage()
  plugin.extendsPage(page, makeApp())

  assert.ok(byType(page, 'Custom')[0])
})

test('相同内容注入自动去重（钩子多次触发不重复）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage()
  const app = makeApp()
  plugin.extendsPage(page, app)
  plugin.extendsPage(page, app)

  assert.equal(byType(page, 'TechArticle').length, 1, '不应重复注入')
})

test('onPrepared 生成 BreadcrumbList（兼容带/不带 base 的路径）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })

  // 不带 base 前缀的路径形态
  const app1 = makeApp({
    options: { base: '/blog/', title: '测试站点' },
    pages: [
      makePage({ path: '/guide/index.html', title: '指南' }),
      makePage({ path: '/guide/intro.html', title: '快速上手' }),
    ],
  })
  plugin.onPrepared(app1)
  const bc1 = byType(app1.pages[1], 'BreadcrumbList')[0]
  assert.ok(bc1, '应生成 BreadcrumbList')
  assert.deepEqual(
    bc1.itemListElement.map((i) => i.name),
    ['测试站点', '指南', '快速上手'],
  )

  // 带 base 前缀的路径形态
  const app2 = makeApp({
    options: { base: '/blog/', title: '测试站点' },
    pages: [
      makePage({ path: '/blog/guide/index.html', title: '指南' }),
      makePage({ path: '/blog/guide/intro.html', title: '快速上手' }),
    ],
  })
  plugin.onPrepared(app2)
  const bc2 = byType(app2.pages[1], 'BreadcrumbList')[0]
  assert.ok(bc2, '应生成 BreadcrumbList')
  assert.deepEqual(
    bc2.itemListElement.map((i) => i.name),
    ['测试站点', '指南', '快速上手'],
  )
})

test('frontmatter 缺失时不崩溃（防御性兜底）', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage()
  page.frontmatter = undefined
  assert.doesNotThrow(() => plugin.extendsPage(page, makeApp()))
  assert.equal(byType(page, 'TechArticle').length, 1)
})

test('tags 支持逗号分隔字符串', () => {
  const plugin = jsonldPlugin({ hostname: 'https://example.com' })
  const page = makePage({ frontmatter: { tags: 'A, B , C' } })
  plugin.extendsPage(page, makeApp())

  assert.equal(byType(page, 'TechArticle')[0].keywords, 'A, B, C')
})
