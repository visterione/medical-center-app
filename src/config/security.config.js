export const SECURITY_CONFIG = {
  sessionTimeout: 8 * 60 * 60 * 1000,
  maxLoginAttempts: 5,
  lockoutDuration: 15 * 60 * 1000,
  passwordMinLength: 8,
  saltRounds: 10
};