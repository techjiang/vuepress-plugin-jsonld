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
 * vuepress-plugin-jsonld 类型声明
 *
 * 插件配置项与内部使用的 schema.org 节点类型定义。
 */
import type { App, Page } from 'vuepress/core'

/** 单个作者条目：字符串或 schema.org Person / Organization 对象 */
export type AuthorItem =
  | string
  | { '@type'?: 'Person' | 'Organization'; name: string; url?: string }

/** 作者输入：兼容字符串 / 对象 / 数组（多作者），统一解析为 schema.org 节点 */
export type AuthorInput = AuthorItem | AuthorItem[]

/** schema.org JSON-LD 节点（宽松结构，允许任意 schema.org 属性） */
export type SchemaNode = Record<string, unknown>

/** 页面 frontmatter 中可识别的 JSON-LD 相关字段 */
export interface JsonldFrontmatter {
  title?: string
  description?: string
  /** 发布日期，接受 Date / ISO 字符串 / 时间戳 */
  date?: unknown
  /** 修改日期，接受 Date / ISO 字符串 / 时间戳 */
  dateModified?: unknown
  /** 作者，字符串、对象或数组（多作者） */
  author?: AuthorInput
  /** 封面图，站点内相对路径（以 / 开头）或 https 绝对 URL */
  image?: string
  /** 标签列表，输出为 keywords；也接受逗号分隔字符串 */
  tags?: string[] | string
  /**
   * FAQ 结构：存在时额外生成 FAQPage schema
   * question / q 与 answer / a 均可识别
   */
  faq?: { question?: string; q?: string; answer?: string; a?: string }[]
  /** 设为 false 可完全关闭该页面的 JSON-LD 注入 */
  jsonld?: boolean
  // 允许携带其他任意 frontmatter 字段
  [key: string]: unknown
}

/** 插件配置项 */
export interface JsonldPluginOptions {
  /**
   * 手动覆盖普通文章页的 schema 类型（默认 'TechArticle'）。
   * 例如 'Article'、'BlogPosting'、'HowTo' 等 schema.org 类型名。
   */
  type?: string

  /**
   * 默认作者：页面 frontmatter.author 缺失时使用。
   * 字符串或 schema.org Person / Organization 对象。
   */
  author?: AuthorInput

  /**
   * 默认图片：页面 frontmatter.image 缺失时使用。
   * 相对路径会基于站点 base 与 hostname 自动补全为 HTTPS 绝对 URL。
   */
  image?: string

  /**
   * 站点域名（不带末尾斜杠），如 'https://example.com'。
   * 用于把相对路径的图片 / 面包屑 URL 补全为绝对 URL；
   * 未配置时，frontmatter 中的相对路径图片会触发中文警告。
   */
  hostname?: string

  /**
   * 额外的 JSON-LD schema，会原样追加到每个页面的 head 中。
   * 支持静态数组，或根据页面动态返回数组的函数。
   */
  additionalSchemas?: SchemaNode[] | ((page: Page, app: App) => SchemaNode[])
}

/** 扩展了 JSON-LD 字段识别的页面类型（第二个泛型参数即自定义 frontmatter） */
export type JsonldPage = Page<Record<string, unknown>, JsonldFrontmatter>
