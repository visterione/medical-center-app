// Используем относительные пути при наличии proxy
const isDevelopment = process.env.NODE_ENV === 'development';

export const API_CONFIG = {
  baseUrl: 'https://rnova.medcentralfa.ru:3010/api/public',
  apiKey: 'c58544bba9e867e1adea5743c418c5fa',
  timeout: 30000,
  retryAttempts: 3,
  retryDelay: 1000
};

// Allow env override, otherwise in dev bind to current host
const envUrl = process.env.REACT_APP_AUTH_API_URL;
export const AUTH_API_URL = envUrl || (
  isDevelopment
    ? `${window.location.protocol}//${window.location.hostname}:3011/api`
    : 'https://alfa-appointments.ru/auth/api'
);
