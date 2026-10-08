import http from './http.js';

export async function getMyWallet({
  page = 1,
  limit = 10,
  signal,
} = {}) {
  const response = await http.get('/wallets/me', {
    params: { page, limit },
    signal,
  });

  return response.data;
}