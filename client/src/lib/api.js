import axios from 'axios';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', withCredentials: true });
let csrfPromise = null;
async function csrfToken() {
  if (!csrfPromise) {
    csrfPromise = api.get('/auth/csrf-token', {timeout: 12000}).then(r => {
      const token = r.data?.data?.csrfToken;
      if (!token) throw new Error('CSRF token missing from server response');
      return token;
    }).finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}
api.interceptors.request.use(async config => {
  // Login is explicitly exempt from CSRF middleware on the server.
  const isLogin = config.method?.toLowerCase() === 'post' && config.url === '/auth/login';
  if (!isLogin && ['post','put','patch','delete'].includes(config.method?.toLowerCase())) {
    config.headers['X-CSRF-Token'] = await csrfToken();
  }
  return config;
});
export default api;
