import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from './api';

export type Role = 'student' | 'instructor' | 'admin';

export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
};

export type AuthSession = {
  token: string;
  user: User;
};

type AuthContextValue = {
  token: string | null;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const TOKEN_KEY = 'portal.token';
const USER_KEY = 'portal.user';

const AuthContext = createContext<AuthContextValue | null>(null);

const readUser = (): User | null => {
  const raw = localStorage.getItem(USER_KEY);

  if (!raw) {
    return null;
  }

  try {
    const user = JSON.parse(raw) as Partial<User>;

    if (
      typeof user.id === 'number' &&
      typeof user.name === 'string' &&
      typeof user.email === 'string' &&
      (user.role === 'student' ||
        user.role === 'instructor' ||
        user.role === 'admin')
    ) {
      return user as User;
    }
  } catch {
    return null;
  }

  return null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_KEY),
  );
  const [user, setUser] = useState<User | null>(readUser);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      login: async (email, password) => {
        const result = await apiRequest<AuthSession>(
          import.meta.env.VITE_AUTH_SERVICE_URL,
          '/api/login',
          null,
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          },
        );

        localStorage.setItem(TOKEN_KEY, result.data.token);
        localStorage.setItem(USER_KEY, JSON.stringify(result.data.user));
        setToken(result.data.token);
        setUser(result.data.user);
      },
      logout: () => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setToken(null);
        setUser(null);
      },
    }),
    [token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
}
