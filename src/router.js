/**
 * 路由配置（Vue Router，hash 模式）
 *
 * 说明：
 *  - 使用 createWebHashHistory，路由形如 `#/work/1`（打包为 file:// 协议时必须用 hash 模式）
 *  - 页面组件采用动态 import() 懒加载，首屏只加载当前路由对应的组件
 */
import { createRouter, createWebHashHistory } from "vue-router";

// 懒加载：进入对应路由时才加载该页面组件
const WorksPage = () => import("./pages/WorksPage.vue");
const WorkDetail = () => import("./pages/WorkDetail.vue");
const PlaylistView = () => import("./pages/PlaylistView.vue");
const HistoryView = () => import("./pages/HistoryView.vue");

const routes = [
  {
    path: "/", // 我的音声库（首页）
    name: "works",
    component: WorksPage,
  },
  {
    path: "/work/:id", // 作品详情页（id 作为 prop 传入）
    name: "work-detail",
    component: WorkDetail,
    props: true,
  },
  {
    path: "/history", // 播放历史
    name: "history",
    component: HistoryView,
  },
  {
    path: "/playlist/:id", // 播放列表详情页（id 作为 prop 传入）
    name: "playlist",
    component: PlaylistView,
    props: true,
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

export default router;
