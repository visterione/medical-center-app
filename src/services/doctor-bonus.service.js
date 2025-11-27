import { AUTH_API_URL } from '../config/api.config.js';

export class DoctorBonusService {
  static async getMonthlySummary({ userId, month, doctorName } = {}) {
    const params = new URLSearchParams();
    if (userId) {
      params.append('userId', userId);
    }
    if (doctorName) {
      params.append('doctorName', doctorName);
    }
    if (month) {
      params.append('month', month);
    }

    const query = params.toString();
    const response = await fetch(
      `${AUTH_API_URL}/doctor-bonuses/summary${query ? `?${query}` : ''}`
    );
    const data = await response.json();
    if (!response.ok || data.success === false) {
      throw new Error(data.message || 'Не удалось получить данные по бонусам врача');
    }
    return data;
  }

  static async getMonthlyRating({ month } = {}) {
    const params = new URLSearchParams();
    if (month) {
      params.append('month', month);
    }

    const query = params.toString();
    const response = await fetch(
      `${AUTH_API_URL}/doctor-bonuses/rating${query ? `?${query}` : ''}`
    );
    const data = await response.json();
    if (!response.ok || data.success === false) {
      throw new Error(data.message || 'Не удалось получить рейтинг врачей');
    }
    return data;
  }
}