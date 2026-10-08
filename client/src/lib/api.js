import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/api',
    withCredentials: true,
});

api.interceptors.request.use(async (config) => {
    if (['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())) {
        try {
            const response = await api.get('/auth/csrf-token');
            const token = response.data?.data?.csrfToken;
            if (token) {
                config.headers['X-CSRF-Token'] = token;
            }
        } catch (err) {
            console.error('CSRF token fetch failed', err);
        }
    }
    return config;
});

export default api;
