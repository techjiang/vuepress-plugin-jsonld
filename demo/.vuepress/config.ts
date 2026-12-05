import { viteBundler } from '@vuepress/bundler-vite'
import { defineUserConfig } from 'vuepress'
import { defaultTheme } from '@vuepress/theme-default'
import { jsonldPlugin } from '../../lib/index'

// ⬇️ 使用示例：在 .vuepress/config.ts 中接入 vuepress-plugin-jsonld
export default defineUserConfig({
  bundler: viteBundler({
    // 确保 @vuepress/* 全部进入 SSR 打包（不外部化），
    // 避免 Node 运行时解析 @internal/* 别名失败
    viteOptions: {
      ssr: { noExternal: [/@vuepress\//, 'vuepress'] },
    },
  }),
  lang: 'zh-CN',
  // base 会参与图片与 URL 的绝对化补全
  base: '/blog/',
  title: '科技酱的技术博客',
  description: '分享前端工程化与 VuePress 的实践经验',

  theme: defaultTheme({
    // 侧边栏目录结构与 BreadcrumbList 的层级判定一致
    sidebar: {
      '/guide/': [
        { text: '指南', children: ['/guide/intro.md', '/guide/faq.md'] },
      ],
    },
  }),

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
