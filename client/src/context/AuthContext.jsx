import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

/**
 * AuthProvider — Context for Authentication Persistence.
 * Manages token, user, isAuthenticated, loading, login, and logout.
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    return localStorage.getItem('token') || localStorage.getItem('debugify_token') || null;
  });

  const [loading, setLoading] = useState(true);

  // Validate token on initial mount or page refresh
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem('token') || localStorage.getItem('debugify_token');

      if (!storedToken) {
        setUser(null);
        setToken(null);
        setLoading(false);
        return;
      }

      try {
        setToken(storedToken);
        const res = await api.get('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${storedToken}`,
          },
        });

        if (res.data && (res.data.success || res.data._id || res.data.id)) {
          const validatedUser = res.data.user || res.data;
          setUser(validatedUser);
          localStorage.setItem('user', JSON.stringify(validatedUser));
          localStorage.setItem('token', storedToken);
          localStorage.setItem('debugify_token', storedToken);
        } else {
          throw new Error('Invalid user response');
        }
      } catch (error) {
        console.warn('[Auth Initialization Warning]: Invalid or expired token', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('debugify_token');
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = (newToken, userData) => {
    if (newToken) {
      localStorage.setItem('token', newToken);
      localStorage.setItem('debugify_token', newToken);
      setToken(newToken);
    }
    if (userData) {
      const cleanUser = userData.user || userData;
      localStorage.setItem('user', JSON.stringify(cleanUser));
      setUser(cleanUser);
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('debugify_token');
    setToken(null);
    setUser(null);
  };

  const updateUser = (updatedFields) => {
    setUser((prev) => {
      const updated = { ...prev, ...updatedFields };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  };

  const isAuthenticated = Boolean(user && token);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        loading,
        login,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
