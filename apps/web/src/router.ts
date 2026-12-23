import { createRouter, createWebHistory } from 'vue-router'

const placeholder = () => import('./RoutePlaceholder.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: placeholder },
    { path: '/entries', name: 'entries', component: placeholder },
    { path: '/analytics', name: 'analytics', component: placeholder },
    { path: '/budgets', name: 'budgets', component: placeholder },
    { path: '/accounts', name: 'accounts', component: placeholder },
    { path: '/transfers', name: 'transfers', component: placeholder },
    { path: '/categories', name: 'categories', component: placeholder },
    { path: '/:pathMatch(.*)*', redirect: { name: 'dashboard' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

export default router
