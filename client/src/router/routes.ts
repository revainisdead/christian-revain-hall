import { RouteRecordRaw } from 'vue-router';

// Routes need a logged-in user unless meta.public is set (see the guard in router/index.ts).
const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('layouts/BlankLayout.vue'),
    children: [
      { path: '', name: 'login', component: () => import('pages/LoginPage.vue'), meta: { public: true } },
    ],
  },
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('pages/IndexPage.vue') },
      // Public: the fair-play policy should be readable before signing in.
      { path: 'about', name: 'about', component: () => import('pages/AboutPage.vue'), meta: { public: true } },
    ],
  },
  {
    // The public front page: what BlunderProof is, a demo board (pricing hidden for now). Logged-out visitors land here.
    path: '/welcome',
    component: () => import('layouts/BlankLayout.vue'),
    children: [
      { path: '', name: 'landing', component: () => import('pages/LandingPage.vue'), meta: { public: true } },
    ],
  },
  {
    // First visit (or a new policy version): read the fair-play policy to the end and accept it.
    path: '/fair-play',
    component: () => import('layouts/BlankLayout.vue'),
    children: [{ path: '', name: 'fair-play', component: () => import('pages/FairPlayAcceptPage.vue') }],
  },
  {
    // Bare board in its own tab: draws ?board= (FEN placement) and marks ?square=. It analyzes
    // nothing; the board page works out the battle before opening it.
    path: '/battle',
    component: () => import('layouts/BlankLayout.vue'),
    children: [{ path: '', name: 'battle', component: () => import('pages/BattlePage.vue') }],
  },

  // Always leave this as last one,
  // but you can also remove it
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/ErrorNotFound.vue'),
    meta: { public: true },
  },
];

export default routes;
