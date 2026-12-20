import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  authApi,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);

function extractErrorMessage(err, fallback) {
  return err?.response?.data?.message || err?.message || fallback;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()));

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function verifySession() {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (isMounted) {
          setIsLoading(false);
        }
        return;
      }

      try {
        const data = await authApi.getMe();
        if (isMounted) {
          setUser(data.user);
          setToken(existingToken);
        }
      } catch {
        clearStoredToken();
        if (isMounted) {
          setUser(null);
          setToken(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    verifySession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    try {
      const data = await authApi.login({ email, password });
      setStoredToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Unable to sign in. Please try again.'), {
        cause: err,
      });
    }
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    try {
      const data = await authApi.register({ name, email, password });
      setStoredToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data;
    } catch (err) {
      throw new Error(
        extractErrorMessage(err, 'Unable to create account. Please try again.'),
        { cause: err }
      );
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Proceed with client-side token removal even if the logout endpoint fails
    } finally {
      clearStoredToken();
      setToken(null);
      setUser(null);
    }
  }, []);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
