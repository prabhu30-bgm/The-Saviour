const ACCESS_TOKEN_KEY = 'accessToken';
const REFRESH_TOKEN_KEY = 'refreshToken';
const USER_KEY = 'user';

// Use per-tab sessionStorage so multiple tabs can hold independent user logins
const storage = typeof window !== 'undefined' ? window.sessionStorage : null;

export const getAccessToken = () => storage?.getItem(ACCESS_TOKEN_KEY) || null;

export const getRefreshToken = () => storage?.getItem(REFRESH_TOKEN_KEY) || null;

export const getStoredUser = () => {
  const raw = storage?.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const setAuthTokens = (accessToken, refreshToken) => {
  if (!storage) return;
  if (accessToken) storage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) storage.setItem(REFRESH_TOKEN_KEY, refreshToken);
};

export const setStoredUser = (user) => {
  if (!storage) return;
  if (user) {
    storage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    storage.removeItem(USER_KEY);
  }
};

export const setAuthSession = ({ user, accessToken, refreshToken }) => {
  setAuthTokens(accessToken, refreshToken);
  setStoredUser(user);
};

export const clearAuthSession = () => {
  if (!storage) return;
  storage.removeItem(ACCESS_TOKEN_KEY);
  storage.removeItem(REFRESH_TOKEN_KEY);
  storage.removeItem(USER_KEY);
};
