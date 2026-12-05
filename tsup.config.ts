import { defineConfig } from 'tsup'

export default defineConfig({
  // 入口：插件主文件
  entry: ['src/index.ts'],
  // 只输出 ESM（package.json 已声明 "type": "module"）
  format: ['esm'],
  // 输出目录，与 package.json 的 main/exports 保持一致
  outDir: 'lib',
  // 同时生成 .d.ts 类型声明（lib/index.d.ts）
  dts: true,
  // 构建前清空 lib/
  clean: true,
  // sourcemap 便于调试定位
  sourcemap: true,
  target: 'node18',
})
