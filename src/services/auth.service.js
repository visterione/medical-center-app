import { AUTH_API_URL } from '../config/api.config.js';
import { SECURITY_CONFIG } from '../config/security.config.js';
import { SecurityUtils } from '../utils/security.utils.js';
import { SecurityLogger } from '../utils/logger.utils.js';

export class AuthService {
  static async login(login, password) {
    
    const sanitizedLogin = SecurityUtils.sanitizeInput(login);
    const sanitizedPassword = SecurityUtils.sanitizeInput(password);

    const response = await fetch(`${AUTH_API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: sanitizedLogin, password: sanitizedPassword })
    });

    const result = await response.json();
    if (!result.success) throw new Error(result.message || 'Ошибка авторизации');

    const { token, user } = result.data;

    const session = {
      token,
      user,
      expiresAt: Date.now() + SECURITY_CONFIG.sessionTimeout,
      createdAt: Date.now()
    };

    localStorage.setItem('medicalAppSession', JSON.stringify(session));
    SecurityLogger.log('LOGIN_SUCCESS', { user: user.login });
    
    return session;
  }

  static logout() {
    const session = this.getSession();
    if (session?.user) {
      SecurityLogger.log('LOGOUT', { user: session.user.login });
    }
    localStorage.removeItem('medicalAppSession');
  }

  static getSession() {
    try {
      const savedSession = localStorage.getItem('medicalAppSession');
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed?.user && parsed.expiresAt > Date.now()) {
          return parsed;
        } else {
          localStorage.removeItem('medicalAppSession');
        }
      }
    } catch (err) {
      console.error('Session check failed:', err);
    }
    return null;
  }

  static updateSession(updates) {
    const session = this.getSession();
    if (!session) return null;

    const updated = {
      ...session,
      user: { ...session.user, ...updates }
    };

    localStorage.setItem('medicalAppSession', JSON.stringify(updated));
    return updated;
  }

  static async initDemoUsers() {
    try {
      const existingUsers = localStorage.getItem('demoUsers');
      if (!existingUsers) {
        const salt1 = SecurityUtils.generateSalt();
        const salt2 = SecurityUtils.generateSalt();
        
        const users = [
          {
            id: 1,
            login: 'admin',
            passwordHash: await SecurityUtils.hashPassword('admin123', salt1),
            salt: salt1,
            role: 'admin',
            name: 'Администратор Системы'
          },
          {
            id: 2,
            login: 'operator',
            passwordHash: await SecurityUtils.hashPassword('operator123', salt2),
            salt: salt2,
            role: 'operator',
            name: 'Оператор Записи'
          }
        ];
        localStorage.setItem('demoUsers', JSON.stringify(users));
        SecurityLogger.log('DEMO_USERS_INITIALIZED', { count: users.length });
      }
    } catch (err) {
      console.error('Failed to init demo users:', err);
    }
  }
}
