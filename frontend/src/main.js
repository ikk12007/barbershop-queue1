import { createApp } from 'vue';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource-variable/noto-sans-thai';
import 'leaflet/dist/leaflet.css';
import './style.css';
import App from './App.vue';
import router from './router';
import { setUnauthorizedHandler } from './api/http';
import { authApi } from './api';
import { session, setSession, hasValidSession } from './stores/session';
import { initTheme } from './composables/useTheme';

initTheme();

setUnauthorizedHandler(() => {
  const current = router.currentRoute.value;
  if (current.meta.requiresAuth && current.name !== 'login') {
    router.replace({ name: 'login', query: { redirect: current.fullPath } });
  }
});

createApp(App).use(router).mount('#app');

if (hasValidSession()) {
  authApi
    .me({ silent: true })
    .then((user) => {
      if (user && session.token) setSession(session.token, user, session.keep);
    })
    .catch(() => {});
}
