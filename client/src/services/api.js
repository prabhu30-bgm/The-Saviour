import axios from 'axios';
import {
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
  clearAuthSession
} from '../utils/authStorage';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api'),
  withCredentials: false, // Per-tab Bearer tokens prevent cross-tab cookie collisions
  headers: {
    'Content-Type': 'application/json'
  }
});

const refreshUrl = `${api.defaults.baseURL}/auth/refresh`;

// Request Interceptor: Inject this tab's JWT token into headers
api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Auto refresh token on expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    // Check if error is unauthorized (401) and request has not been retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        const refreshToken = getRefreshToken();
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        // Request a new access token
        const refreshResponse = await axios.post(refreshUrl, {
          refreshToken
        });

        if (refreshResponse.data.status === 'success') {
          const { accessToken, refreshToken: newRefreshToken } = refreshResponse.data.data;
          
          setAuthTokens(accessToken, newRefreshToken);
          
          // Retry the original request with new token
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalRequest);
        }
      } catch {
        console.error('Refresh token expired or invalid, forcing logout');
        clearAuthSession();
        
        // Only redirect if we are not already on the login/register page
        if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
          window.location.href = '/login';
        }
      }
    }
    
    return Promise.reject(error);
  }
);

export default api;
