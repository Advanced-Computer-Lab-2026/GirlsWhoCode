import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import api from '../lib/api';
import { endSession } from '../lib/logoutFlow.js';
import { AuthContext } from './authContextValue';
import { resetRevalidatingResources, revalidatingIdentity } from '../features/advising-directory/useDirectoryResource.js';

export function AuthProvider({ children }) {
  const [user, setStoredUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const cacheIdentity = useRef(null);

  // Cached page data belongs to one account. Clear it whenever the signed-in
  // identity changes so another account can never see it.
  const setUser = useCallback((next) => {
    if (typeof next !== 'function') {
      const identity = revalidatingIdentity(next);
      if (identity !== cacheIdentity.current) {
        cacheIdentity.current = identity;
        resetRevalidatingResources();
      }
    }
    setStoredUser(next);
  }, []);

  // Prevent older authentication requests from
  // overwriting newer login/logout state.
  const version = useRef(0);
  const logoutRequest = useRef(null);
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
  }, [setUser]);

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

  const updateProfilePicture = useCallback((email, picture) => {
    setUser(account => account && account.gucEmail === email && account.profilePicture !== picture
      ? { ...account, profilePicture: picture }
      : account);
  }, [setUser]);

  const logout = () => {
    if (logoutRequest.current) return logoutRequest.current;
    const current = ++version.current;
    // Abandon cached data and in-flight requests before the session ends.
    resetRevalidatingResources();
    window.dispatchEvent(new Event('winter:cancel-arrival'));
    const task = endSession(api).then(() => {
      if (current === version.current) {
        setUser(null);
        setLoading(false);
        navigate('/login', { replace: true });
      }
    }).finally(() => {
      logoutRequest.current = null;
    });
    logoutRequest.current = task;
    return task;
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
        updateProfilePicture,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}