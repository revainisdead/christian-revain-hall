import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from 'boot/axios';

// Guest mode lives in sessionStorage: this tab only, gone when it closes. Never on the server.
const GUEST_KEY = 'bp-guest';
const GUEST_FAIR_PLAY_KEY = 'bp-guest-fair-play';

function readFlag(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean) {
  try {
    if (on) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch {
    // storage blocked: guest mode then lasts until the page reloads
  }
}

export interface User {
  id: number;
  username: string;
  email: string;
  fair_play_accepted: boolean; // accepted the current fair-play policy version
}

export interface AuthConfig {
  password_login: boolean; // dev-only username/password login
  google_client_id: string | null; // null = Google sign-in not configured
  guest_mode: boolean; // "Continue as guest" offered (server GUEST_MODE_ENABLED)
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null);
  const checked = ref(false); // has /auth/me/ been asked this page load?
  const config = ref<AuthConfig | null>(null);
  const isLoggedIn = computed(() => user.value !== null);

  // Guest: the board without an account, while the server allows it (config.guest_mode). The
  // server never sees guests; its API still answers 401, and the board doesn't need the API.
  const guest = ref(readFlag(GUEST_KEY));
  const guestFairPlayAccepted = ref(readFlag(GUEST_FAIR_PLAY_KEY));
  const isGuest = computed(
    () => guest.value && !isLoggedIn.value && config.value?.guest_mode === true,
  );
  /** A guest flag is stored for this tab (the router loads the config to confirm it's allowed). */
  const hasGuestFlag = computed(() => guest.value);

  function enterGuest() {
    if (config.value?.guest_mode !== true) return;
    guest.value = true;
    writeFlag(GUEST_KEY, true);
  }

  function leaveGuest() {
    guest.value = false;
    guestFairPlayAccepted.value = false;
    writeFlag(GUEST_KEY, false);
    writeFlag(GUEST_FAIR_PLAY_KEY, false);
  }

  async function fetchMe() {
    try {
      user.value = (await api.get<User>('/auth/me/')).data;
    } catch {
      user.value = null;
    } finally {
      checked.value = true;
    }
    return user.value;
  }

  async function loadConfig() {
    if (!config.value) {
      config.value = (await api.get<AuthConfig>('/auth/config/')).data;
    }
    return config.value;
  }

  // Sets the csrftoken cookie; axios echoes it back as X-CSRFToken on POSTs.
  async function ensureCsrf() {
    await api.get('/auth/csrf/');
  }

  async function login(username: string, password: string) {
    await ensureCsrf();
    user.value = (await api.post<User>('/auth/login/', { username, password })).data;
  }

  async function googleLogin(credential: string) {
    await ensureCsrf();
    user.value = (await api.post<User>('/auth/google/', { credential })).data;
  }

  /** Record that the user read and accepted the fair-play policy. */
  async function acceptFairPlay() {
    if (isGuest.value) {
      guestFairPlayAccepted.value = true;
      writeFlag(GUEST_FAIR_PLAY_KEY, true);
      return;
    }
    await ensureCsrf();
    user.value = (await api.post<User>('/auth/fair-play/accept/')).data;
  }

  async function logout() {
    if (isGuest.value) {
      leaveGuest();
      return;
    }
    await ensureCsrf();
    await api.post('/auth/logout/');
    user.value = null;
  }

  return {
    user,
    checked,
    config,
    isLoggedIn,
    isGuest,
    hasGuestFlag,
    guestFairPlayAccepted,
    enterGuest,
    fetchMe,
    loadConfig,
    login,
    googleLogin,
    acceptFairPlay,
    logout,
  };
});
