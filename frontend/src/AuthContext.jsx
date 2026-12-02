import { createContext, useContext, useEffect, useState } from 'react';
import { api, AUTH_STORAGE_KEY } from './api.js';

const AuthContext = createContext(null);

const readSession = () => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession);

  const saveSession = data => {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
    setSession(data);
  };

  const login = async (role, credentials) => {
    const { data } = await api.post('/auth/login', { role, ...credentials });
    saveSession(data);
    return data.user;
  };

  const signup = async payload => {
    const { data } = await api.post('/auth/signup', payload);
    saveSession(data);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setSession(null);
  };

  useEffect(() => {
    const onUnauthorized = () => setSession(null);
    window.addEventListener('amber-cutlery:unauthorized', onUnauthorized);
    return () => window.removeEventListener('amber-cutlery:unauthorized', onUnauthorized);
  }, []);

  return (
    <AuthContext.Provider value={{
      user: session?.user || null,
      token: session?.token || null,
      login,
      signup,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
