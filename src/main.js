/**
 * 渲染进程入口：创建 Vue 应用并挂载
 *
 * 依赖来源说明：
 *  - vue / vue-router / pinia：https://vuejs.org、https://router.vuejs.org、https://pinia.vuejs.org
 *  - material-symbols/outlined.css：Google Material Symbols 图标字体（https://fonts.google.com/icons）
 *  - ./assets/styles.css：项目全局样式（含 CSS 变量主题）
 */
import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router.js";
import "material-symbols/outlined.css";
import "./assets/styles.css";

const app = createApp(App);

/**
 * Vue 全局错误处理器：统一捕获组件渲染/事件中的未处理异常，
 * 避免单个组件报错导致白屏，同时输出到控制台便于排查。
 */
app.config.errorHandler = (err, _instance, info) => {
  console.error("[Vue error]", info, err);
};

app.use(createPinia()); // Pinia 状态管理
app.use(router);        // Hash 路由
app.mount("#app");      // 挂载到 index.html 中的 #app
