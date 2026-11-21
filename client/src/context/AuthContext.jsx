import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import api from '../lib/api';
import { AuthContext } from './authContextValue';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Prevent older authentication requests from
  // overwriting newer login/logout state.
  const version = useRef(0);
  const navigate = useNavigate();

  const readSession = useCallback(async (current) => {
    try {
      const response = await api.get('/auth/me');
      const account = response.data?.data?.user;

      if (current === version.current) {
        setUser(account?.role ? account : null);
      }

      return account;
    } catch (error) {
      if (
        current === version.current &&
        error.response?.status === 401
      ) {
        setUser(null);
      }

      throw error;
    } finally {
      if (current === version.current) {
        setLoading(false);
      }
    }
  }, []);

  const initAuth = useCallback(() => {
    const current = ++version.current;
    setLoading(true);

    return readSession(current);
  }, [readSession]);

  // Restore the authenticated session on application startup.
 useEffect(() => {
  const current = ++version.current;

  readSession(current).catch(() => {
    // Preserve the current identity on transient network errors.
  });

  return () => {
    if (version.current === current) {
      version.current = current + 1;
    }
  };
}, [readSession]);

  const login = (account) => {
    ++version.current;
    setUser(account);
    setLoading(false);
  };

const logout = async () => {
  const current = ++version.current;

  // Don't set loading=true here: AppLayout would unmount
  // the entire page and logout confirmation dialog.
  try {
    await api.post('/auth/logout');

    if (current === version.current) {
      setUser(null);
      navigate('/login', { replace: true });
    }
  } catch (error) {
    console.error('Logout request failed:', {
      status: error.response?.status,
      response: error.response?.data,
      message: error.message,
    });

    throw error;
  }
};


  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        login,
        logout,
        initAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}