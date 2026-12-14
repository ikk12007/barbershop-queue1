import { createRouter, createWebHistory } from 'vue-router';
import { hasValidSession } from '../stores/session';
import { currentRole, homeFor } from '../composables/useAuth';
import { toast } from '../composables/useToast';
import { t } from '../i18n';

export const routes = [
  {
    path: '/',
    name: 'home',
    redirect: () => (hasValidSession() ? homeFor(currentRole()) : '/login'),
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('../views/RegisterView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/radar',
    name: 'radar',
    component: () => import('../views/RadarView.vue'),
    meta: { requiresAuth: true, roles: ['customer'] },
  },
  {
    path: '/barber',
    name: 'barber',
    component: () => import('../views/BarberDashboardView.vue'),
    meta: { requiresAuth: true, roles: ['barber'] },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('../views/AdminView.vue'),
    meta: { requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/display',
    name: 'display',
    component: () => import('../views/QueueDisplayView.vue'),
    meta: { fullscreen: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../views/NotFoundView.vue'),
  },
];

export function authGuard(to) {
  const signedIn = hasValidSession();
  const role = signedIn ? currentRole() : null;

  if (to.meta.guestOnly && signedIn) return homeFor(role);

  if (to.meta.requiresAuth && !signedIn) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (to.meta.roles && !to.meta.roles.includes(role)) {
    toast.info(t('nav.forbiddenPage'));
    return homeFor(role);
  }
  return true;
}

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, saved) => saved ?? { top: 0 },
});

router.beforeEach(authGuard);

export default router;
