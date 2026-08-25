import { createRouter, createWebHashHistory } from 'vue-router';
import WorksPage from './pages/WorksPage.vue';
import WorkDetail from './pages/WorkDetail.vue';
import PlaylistView from './pages/PlaylistView.vue';

const routes = [
  {
    path: '/',
    name: 'works',
    component: WorksPage
  },
  {
    path: '/work/:id',
    name: 'work-detail',
    component: WorkDetail,
    props: true
  },
  {
    path: '/history',
    name: 'history',
    component: WorksPage,
    props: { historyMode: true }
  },
  {
    path: '/playlist/:id',
    name: 'playlist',
    component: PlaylistView,
    props: true
  }
];

const router = createRouter({
  history: createWebHashHistory(),
  routes
});

export default router;
