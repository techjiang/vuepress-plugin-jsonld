/**
 * Copyright 2026 科技酱 (TechSauce)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * vuepress-plugin-jsonld
 *
 * VuePress 2 插件：构建时（SSR 阶段）向每个页面的 head 注入符合
 * schema.org 规范的 JSON-LD 结构化数据。
 *
 * 作者：科技酱 (TechSauce) https://docs.asoe.cn
 * 核心行为：
 * 1. 通过 extendsPage 钩子读取页面 frontmatter：
 *    title / description / date / dateModified / author / image / tags
 * 2. 自动判断 schema 类型：
 *    - 首页（frontmatter.home === true 或站点根路径）→ WebSite + Organization
 *    - 普通文章 → TechArticle（可通过 options.type 覆盖）
 *    - 存在父级目录页（与主题侧边栏一致的层级结构）→ 额外生成 BreadcrumbList
 *    - frontmatter.faq → 额外生成 FAQPage
 * 3. 日期自动转为 ISO 8601；image 自动补全为基于站点 base 的 HTTPS 绝对 URL；
 *    缺失字段直接跳过该属性，绝不输出空值。
 * 4. 通过页面 head 配置注入 <script type="application/ld+json"> —— 这是 SSR
 *    静态标签，首屏 HTML 直接携带，不依赖任何客户端动态插入；
 *    相同内容自动去重，不会因钩子多次触发而重复注入。
 * 5. 构建时校验：图片非绝对 HTTPS、日期非法、必填字段缺失时输出清晰的
 *    中文警告，并指出具体文件路径。
 */
import type { App, Page, Plugin } from 'vuepress/core'
import type {
  AuthorItem,
  AuthorInput,
  JsonldFrontmatter,
  JsonldPage,
  JsonldPluginOptions,
  SchemaNode,
} from './types'

export type {
  AuthorInput,
  JsonldFrontmatter,
  JsonldPluginOptions,
  SchemaNode,
} from './types'

/** 插件名，也是所有警告的日志前缀 */
const PLUGIN_NAME = 'vuepress-plugin-jsonld'

/** 已警告过的「文件 + 消息」集合，避免构建时同一问题重复刷屏 */
const warned = new Set<string>()

/** 输出中文警告并附带具体文件路径（同一文件的同一问题只警告一次） */
function warnOnce(file: string, message: string): void {
  const key = `${file}#${message}`
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`[${PLUGIN_NAME}] 警告：${message}\n[${PLUGIN_NAME}] 文件：${file}`)
}

/** 是否为 https:// 开头的绝对 URL */
function isHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s]+$/i.test(value)
}

/** 去掉末尾斜杠 */
function trimSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

/**
 * 把任意日期输入（Date / ISO 字符串 / 时间戳）转为 ISO 8601 字符串。
 * 输入为空返回 null（上层直接跳过该属性）；非法格式打印警告。
 */
function toIsoDate(raw: unknown, file: string, field: string): string | null {
  if (raw === undefined || raw === null || raw === '') return null
  const date = raw instanceof Date ? raw : new Date(raw as string | number)
  if (Number.isNaN(date.getTime())) {
    warnOnce(
      file,
      `日期字段「${field}」的值 "${String(raw)}" 格式非法，无法解析为日期，已跳过该属性；请使用 ISO 8601 格式（如 2024-01-01T08:00:00+08:00）`,
    )
    return null
  }
  return date.toISOString()
}

/**
 * 图片地址解析：
 * - 已是 https:// 绝对 URL → 原样使用（http:// 触发警告，仍使用但不安全）
 * - 以 / 开头的站点内路径 → hostname + base + 路径 补全为绝对 URL
 * - 其他相对路径 → 同上按站点内路径处理
 * - 未配置 hostname 时打印警告并返回 null（跳过 image 属性）
 */
function resolveImage(
  raw: string | undefined,
  base: string,
  hostname: string,
  file: string,
): string | null {
  const value = (raw ?? '').trim()
  if (value === '') return null

  if (/^https?:\/\//i.test(value)) {
    if (!/^https:\/\//i.test(value)) {
      warnOnce(
        file,
        `图片地址 "${value}" 不是 HTTPS 协议，schema.org 建议（Google 要求）使用 https:// 绝对 URL`,
      )
    }
    return value
  }

  if (!hostname) {
    warnOnce(
      file,
      `图片地址 "${value}" 是相对路径，但插件未配置 hostname，无法补全为 HTTPS 绝对 URL，已跳过 image 属性；请在插件配置中添加 hostname（如 'https://example.com'），或直接使用 https:// 开头的绝对 URL`,
    )
    return null
  }

  // 站点内路径统一为：hostname + base + 去掉开头斜杠的路径
  return `${hostname}${trimSlash(base)}/${value.replace(/^\/+/, '')}`
}

/** 把站点内路径补全为绝对 URL；没有 hostname 时保留原路径 */
function toAbsoluteUrl(path: string, base: string, hostname: string): string {
  if (!hostname) return path
  const cleanPath = path.startsWith(base) ? path : `${trimSlash(base)}${path}`
  return `${hostname}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`
}

/** 规范化单个作者条目为 schema.org 节点；无法识别时警告并返回 null */
function normalizeAuthorItem(raw: AuthorItem, file: string, field: string): SchemaNode | null {
  // 字符串：'张三' → Person 节点
  if (typeof raw === 'string') {
    return raw === '' ? null : { '@type': 'Person', name: raw }
  }
  // 对象：{ name, url?, '@type'? }
  if (typeof raw === 'object' && raw !== null && typeof raw.name === 'string' && raw.name !== '') {
    const node: SchemaNode = { '@type': raw['@type'] ?? 'Person', name: raw.name }
    if (raw.url) node.url = raw.url
    return node
  }
  warnOnce(file, `字段「${field}」存在无法识别的作者条目（应为字符串或含 name 的对象），该条目已跳过`)
  return null
}

/**
 * 规范化作者：支持单条或数组输入，统一为 schema.org 节点。
 * - 单条 → 输出单个 Person / Organization 对象
 * - 数组 → 输出节点数组（schema.org 支持 author 为数组）
 * 全部无法识别时返回 null（上层跳过 author 属性）
 */
function normalizeAuthors(
  raw: AuthorInput | undefined,
  file: string,
  field: string,
): SchemaNode | SchemaNode[] | null {
  if (raw === undefined || raw === null || raw === '') return null

  const list = Array.isArray(raw) ? raw : [raw]
  const nodes = list
    .map((item) => normalizeAuthorItem(item, file, field))
    .filter((item): item is SchemaNode => item !== null)

  if (nodes.length === 0) return null
  return nodes.length === 1 ? nodes[0] : nodes
}

/** 把「存在才写入」的属性合并进 schema，缺失字段直接跳过，不输出空值 */
function assignIfDefined(node: SchemaNode, key: string, value: unknown): void {
  if (value === undefined || value === null || value === '') return
  node[key] = value
}

/** 判断是否为站点首页 */
function isHomePage(page: JsonldPage, base: string): boolean {
  return page.frontmatter.home === true || page.path === base || page.path === '/'
}

/**
 * 判断页面是否存在侧边栏式目录层级（即处于某个父级目录之下），
 * 并基于父级目录的索引页生成 BreadcrumbList。
 *
 * 约定：每个目录层级通过其 index 页面（如 /guide/ → /guide/index.html）命名，
 * 这与 VuePress 主题默认侧边栏的目录结构一致。
 */
function buildBreadcrumb(
  page: JsonldPage,
  app: App,
  pages: Page[],
  base: string,
  hostname: string,
): SchemaNode | null {
  // 路径异常（空字符串等）直接跳过
  if (typeof page.path !== 'string' || page.path === '') return null
  // 取页面路径的目录部分，如 /guide/setup.html → /guide/
  // 注意：不同 VuePress 版本中 page.path 可能带或不带 base 前缀，这里做兼容
  const dirPath = page.path.slice(0, page.path.lastIndexOf('/') + 1)
  const relativeDir = dirPath.startsWith(base) ? dirPath.slice(base.length) : dirPath
  const segments = relativeDir.split('/').filter(Boolean)
  // 无层级（根下直接一层且无父目录页）不生成
  if (segments.length === 0) return null

  const siteName = app.options.title || page.title
  if (!siteName) return null

  const items: SchemaNode[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: siteName,
      item: toAbsoluteUrl(base, base, hostname),
    },
  ]

  // 逐级匹配父级目录页，匹配到的才加入面包屑
  // 兼容三种目录索引页路径形态：/guide/、/blog/guide/（带 base）、/guide/index.html
  let acc = ''
  for (const segment of segments) {
    acc += `${segment}/`
    const parentPath = `/${acc}`
    const parent = pages.find(
      (p) =>
        p.path === parentPath ||
        p.path === `${base}${acc}` ||
        p.path === `${parentPath}index.html` ||
        p.path === `${base}${acc}index.html`,
    )
    if (!parent) continue
    items.push({
      '@type': 'ListItem',
      position: items.length + 1,
      name: parent.title || segment,
      item: toAbsoluteUrl(parent.path, base, hostname),
    })
  }

  // 当前页面本身
  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: page.title || page.path,
    item: toAbsoluteUrl(page.path, base, hostname),
  })

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  }
}

/** 基于 frontmatter.faq 生成 FAQPage schema */
function buildFaqPage(page: JsonldPage, file: string): SchemaNode | null {
  const faq = page.frontmatter.faq
  if (!Array.isArray(faq) || faq.length === 0) return null

  const mainEntity = faq
    .map((entry): SchemaNode | null => {
      // 兼容 question/q 与 answer/a 两种字段命名
      const question = entry.question ?? entry.q
      const answer = entry.answer ?? entry.a
      if (!question || !answer) {
        warnOnce(
          file,
          `frontmatter.faq 中存在缺少 question 或 answer 的条目（JSON.stringify: ${JSON.stringify(entry)}），已跳过该条目`,
        )
        return null
      }
      return {
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      }
    })
    .filter((item): item is SchemaNode => item !== null)

  if (mainEntity.length === 0) return null

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity,
  }
}

/** 生成首页的 WebSite + Organization schema */
function buildHomepageSchemas(
  page: JsonldPage,
  app: App,
  base: string,
  hostname: string,
): SchemaNode[] {
  const file = page.filePath ?? page.path
  const siteName = page.title || app.options.title
  const siteDescription = page.frontmatter.description || app.options.description

  // WebSite 必填字段：name
  if (!siteName) {
    warnOnce(file, '首页缺少站点名称（frontmatter.title 或站点 config.title），无法生成 WebSite schema')
  }

  const website: SchemaNode = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName || 'Untitled Site',
    url: toAbsoluteUrl(base, base, hostname),
  }
  assignIfDefined(website, 'description', siteDescription)

  // Organization：有站点名才生成，避免输出空壳
  const schemas: SchemaNode[] = [website]
  if (siteName) {
    const organization: SchemaNode = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: toAbsoluteUrl(base, base, hostname),
    }
    // 首页若声明了 logo（frontmatter.logo），输出为 Organization.logo
    const logo = page.frontmatter.logo
    if (typeof logo === 'string') {
      assignIfDefined(
        organization,
        'logo',
        resolveImage(logo, base, hostname, file),
      )
    }
    schemas.push(organization)
  }

  return schemas
}

/** 生成文章页的 TechArticle（或 options.type 覆盖的类型）schema */
function buildArticleSchema(
  page: JsonldPage,
  file: string,
  base: string,
  hostname: string,
  options: JsonldPluginOptions,
): SchemaNode | null {
  const fm = page.frontmatter

  // 必填字段校验：headline（页面标题）
  if (!page.title) {
    warnOnce(file, '缺少必填字段 title（对应 schema.org 的 headline），已跳过该页面的文章 schema')
    return null
  }

  const schemaType = options.type || 'TechArticle'
  const schema: SchemaNode = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    headline: page.title,
    // 页面唯一标识，利于搜索引擎去重
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': toAbsoluteUrl(page.path, base, hostname),
    },
  }

  // 存在才写入的属性：缺失字段直接跳过
  assignIfDefined(schema, 'description', fm.description)
  assignIfDefined(
    schema,
    'datePublished',
    // frontmatter.date 优先；缺失时兜底使用 VuePress 从 git 提取的页面创建日期
    // （无 git 环境时 page.date 为 '0000-00-00' 占位值，需过滤掉）
    toIsoDate(fm.date, file, 'date') ??
      toIsoDate(
        typeof page.date === 'string' && page.date !== '' && page.date !== '0000-00-00'
          ? page.date
          : null,
        file,
        'page.date',
      ),
  )
  assignIfDefined(
    schema,
    'dateModified',
    toIsoDate(fm.dateModified, file, 'dateModified') ??
      toIsoDate(fm.date, file, 'date'),
  )
  assignIfDefined(
    schema,
    'author',
    normalizeAuthors(fm.author, file, 'author') ??
      normalizeAuthors(options.author, file, 'options.author'),
  )
  assignIfDefined(
    schema,
    'image',
    resolveImage(fm.image ?? options.image, base, hostname, file),
  )
  // tags → keywords（逗号分隔，符合 schema.org Text 规范）
  const keywords = resolveKeywords(fm.tags)
  if (keywords) schema.keywords = keywords

  return schema
}

/** tags → keywords：支持字符串数组或逗号分隔字符串；无效输入返回 null */
function resolveKeywords(raw: JsonldFrontmatter['tags']): string | null {
  if (raw === undefined || raw === null || raw === '') return null
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : []
  const cleaned = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item !== '')
  return cleaned.length > 0 ? cleaned.join(', ') : null
}

/**
 * 向页面 head 配置注入 ld+json 标签。
 * 相同内容自动去重，避免热更新 / 钩子多次触发导致的重复注入；
 * 用户自己在 frontmatter.head 中声明的 ld+json 不受影响。
 */
function pushJsonldHead(page: JsonldPage, schema: SchemaNode): void {
  page.frontmatter ??= {}
  const head = (page.frontmatter.head ??= [])
  const payload = JSON.stringify(schema)
  const duplicated = head.some(
    (tag) =>
      tag[0] === 'script' &&
      (tag[1] as { type?: string } | undefined)?.type === 'application/ld+json' &&
      tag[2] === payload,
  )
  if (!duplicated) {
    head.push(['script', { type: 'application/ld+json' }, payload])
  }
}

/** 插件工厂：返回 VuePress 2 插件对象 */
export function jsonldPlugin(options: JsonldPluginOptions = {}): Plugin {
  // 配置项预校验：在插件注册阶段尽早发现配置错误
  if (options.hostname !== undefined && !isHttpsUrl(trimSlash(options.hostname))) {
    console.warn(
      `[${PLUGIN_NAME}] 警告：配置项 hostname 应为 https:// 开头的不带路径域名（如 'https://example.com'），当前值为 "${options.hostname}"，相对路径图片将无法正确补全`,
    )
  }
  if (options.type !== undefined && (typeof options.type !== 'string' || options.type === '')) {
    console.warn(
      `[${PLUGIN_NAME}] 警告：配置项 type 应为非空字符串的 schema.org 类型名（如 'Article'），当前值已忽略，将使用默认的 TechArticle`,
    )
  }

  return {
    name: PLUGIN_NAME,

    /**
     * extendsPage 在每个页面编译时逐页调用。
     * 在这里往 page.frontmatter.head 追加 <script type="application/ld+json">，
     * VuePress SSR 会把它渲染进首屏 HTML，无需任何客户端脚本。
     *
     * 注意：此阶段 app.pages 尚未收集完成，所以依赖全站页面的
     * BreadcrumbList 延后到 onPrepared 钩子注入。
     */
    extendsPage(page, app) {
      // frontmatter 极端情况下可能为空（虚拟页面等），兜底为空对象
      page.frontmatter ??= {}
      const file = page.filePath ?? page.path

      // 允许页面通过 frontmatter.jsonld: false 完全关闭注入
      if (page.frontmatter.jsonld === false) return

      const base = app.options.base ?? '/'
      const hostname = options.hostname ? trimSlash(options.hostname) : ''

      const schemas: SchemaNode[] = []

      // 1) 首页 → WebSite + Organization；2) 其他页面 → 文章 schema
      if (isHomePage(page, base)) {
        schemas.push(...buildHomepageSchemas(page, app, base, hostname))
      } else {
        const article = buildArticleSchema(page, file, base, hostname, options)
        if (article) schemas.push(article)
      }

      // 2) 识别到 FAQ 结构 → 额外生成 FAQPage
      const faqPage = buildFaqPage(page, file)
      if (faqPage) schemas.push(faqPage)

      // 3) 追加 additionalSchemas（静态数组或动态函数）
      if (typeof options.additionalSchemas === 'function') {
        schemas.push(...options.additionalSchemas(page, app))
      } else if (Array.isArray(options.additionalSchemas)) {
        schemas.push(...options.additionalSchemas)
      }

      // 注入 head：通过 frontmatter.head（VuePress 的 head 配置机制）追加
      // <script type="application/ld+json">{...}</script>，
      // SSR 渲染时会静态写入首屏 HTML，不依赖客户端动态插入
      for (const schema of schemas) {
        pushJsonldHead(page, schema)
      }
    },

    /**
     * onPrepared 在全部页面收集完成后调用一次。
     * 此时 app.pages 可用，可以为存在目录层级的页面生成 BreadcrumbList。
     */
    onPrepared(app) {
      const base = app.options.base ?? '/'
      const hostname = options.hostname ? trimSlash(options.hostname) : ''
      const pages = app.pages ?? []

      for (const page of pages) {
        // 尊重页面级开关（可选链防御 frontmatter 缺失）
        if (page.frontmatter?.jsonld === false) continue

        const breadcrumb = buildBreadcrumb(page, app, pages, base, hostname)
        if (!breadcrumb) continue

        pushJsonldHead(page, breadcrumb)
      }
    },
  }
}

export default jsonldPlugin
