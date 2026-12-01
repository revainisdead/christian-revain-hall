import { route } from 'quasar/wrappers';
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router';

import routes from './routes';
import { useAuthStore } from 'stores/auth';

/*
 * If not building with SSR mode, you can
 * directly export the Router instantiation;
 *
 * The function below can be async too; either use
 * async/await or return a Promise which resolves
 * with the Router instance.
 */

export default route(function ({ store }) {
  const createHistory = process.env.SERVER
    ? createMemoryHistory
    : (process.env.VUE_ROUTER_MODE === 'history' ? createWebHistory : createWebHashHistory);

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,

    // Leave this as is and make changes in quasar.conf.js instead!
    // quasar.conf.js -> build -> vueRouterMode
    // quasar.conf.js -> build -> publicPath
    history: createHistory(process.env.VUE_ROUTER_BASE),
  });

  // Send logged-out users to /login (and logged-in users away from it).
  Router.beforeEach(async (to) => {
    // Pass Quasar's Pinia explicitly (quasar.config sourceFiles.store); guards can run before it's active.
    const auth = useAuthStore(store);
    if (!auth.checked) {
      await auth.fetchMe();
    }
    // A guest tab: load the auth config so isGuest can confirm the server still allows guests.
    if (auth.hasGuestFlag && !auth.isLoggedIn && !auth.config) {
      await auth.loadConfig().catch(() => undefined);
    }
    if (to.meta.public) {
      return to.name === 'login' && auth.isLoggedIn ? { name: 'home' } : true;
    }
    if (!auth.isLoggedIn && !auth.isGuest) {
      // Opening the site lands on the front page; deeper links go to sign-in and come back.
      return to.name === 'home' ? { name: 'landing' } : { name: 'login', query: { next: to.fullPath } };
    }
    // Everyone accepts the current fair-play policy before using the app. Guests too (kept for
    // the tab, not on the server).
    const accepted = auth.isGuest ? auth.guestFairPlayAccepted : auth.user?.fair_play_accepted;
    if (!accepted && to.name !== 'fair-play') {
      return { name: 'fair-play', query: { next: to.fullPath } };
    }
    if (accepted && to.name === 'fair-play') {
      return { name: 'home' };
    }
    return true;
  });

  return Router;
});
