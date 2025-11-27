export const SecurityUtils = {
  hashPassword: async (password, salt = '') => {
    const encoder = new TextEncoder();
    const data = encoder.encode(password + salt);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  },
  
  generateSalt: () => {
    const array = new Uint8Array(16);
    crypto.getRandomValues(array);
    return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
  },
  
  generateSessionToken: () => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
  },
  
  generatePassword: () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let password = '';
    for (let i = 0; i < 8; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  },
  
  sanitizeInput: (input) => {
    if (typeof input !== 'string') return '';
    return input.replace(/[<>"'`]/g, '').replace(/javascript:/gi, '').replace(/on\w+=/gi, '').trim();
  },
  
  validateName: (name) => {
    const regex = /^[А-ЯЁа-яёA-Za-z\s-]+$/;
    return regex.test(name) && name.length >= 2 && name.length <= 50;
  },
  
  validateDate: (date) => {
    const regex = /^\d{2}\.\d{2}\.\d{4}$/;
    if (!regex.test(date)) return false;
    const [day, month, year] = date.split('.').map(Number);
    if (year < 1900 || year > new Date().getFullYear()) return false;
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    const d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
  },
  
  validateBirthDate: (date) => {
    const value = typeof date === 'string' ? date.trim() : '';

    if (!value) {
      return { valid: true, error: '' };
    }

    if (!SecurityUtils.validateDate(value)) {
      return { valid: false, error: 'Дата рождения указана неверно' };
    }

    const [day, month, year] = value.split('.').map(Number);
    const birthDate = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (birthDate > today) {
      return { valid: false, error: 'Дата рождения ещё не наступила' };
    }

    return { valid: true, error: '' };
  },

  validateTime: (time) => {
    const regex = /^\d{2}:\d{2}$/;
    if (!regex.test(time)) return false;
    const [hours, minutes] = time.split(':').map(Number);
    return hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60;
  },
  
  formatDateInput: (value) => {
    const cleaned = value.replace(/\D/g, '');
    let formatted = cleaned;
    if (cleaned.length >= 2) {
      formatted = cleaned.slice(0, 2) + '.' + cleaned.slice(2);
    }
    if (cleaned.length >= 4) {
      formatted = cleaned.slice(0, 2) + '.' + cleaned.slice(2, 4) + '.' + cleaned.slice(4, 8);
    }
    return formatted;
  },
  
  formatTimeInput: (value) => {
    const cleaned = value.replace(/\D/g, '');
    if (cleaned.length >= 2) {
      return cleaned.slice(0, 2) + ':' + cleaned.slice(2, 4);
    }
    return cleaned;
  }
};
