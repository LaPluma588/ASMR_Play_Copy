/**
 * ESLint 扁平配置（Flat Config，ESLint 9+/10）
 * 使用：npm run lint（检查）/ npm run lint:fix（自动修复）
 *
 * 依赖：
 *  - eslint：JS 静态检查
 *  - eslint-plugin-vue：Vue 文件规则（https://eslint.vuejs.org/）
 *  - eslint-config-prettier：关闭与 Prettier 冲突的格式规则
 */
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import eslintConfigPrettier from 'eslint-config-prettier'
import globals from 'globals'

export default [
  // 忽略构建产物与依赖
  {
    ignores: ['dist/**', 'outputs/**', 'node_modules/**', 'smoke-test.cjs', 'scripts/**'],
  },

  // JS 基础推荐规则
  js.configs.recommended,

  // Vue 推荐规则（essential 级别：仅语法与必错项）
  ...pluginVue.configs['flat/essential'],

  {
    files: ['src/**/*.{js,vue}'],
    languageOptions: {
      // Electron 渲染进程同时拥有浏览器与部分 Node 全局对象
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      // 未使用变量：保留已声明的、以下划线开头与 catch 参数
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      // Vue 单文件组件无需强制多单词命名
      'vue/multi-word-component-names': 'off',
      // 模板中的 console 允许保留（Electron 渲染进程调试）
      'no-console': 'off',
      // 禁止直接修改 props（应通过事件/状态刷新）
      'vue/no-mutating-props': 'error',
    },
  },

  // 最后应用 Prettier 冲突关闭规则
  eslintConfigPrettier,
]
