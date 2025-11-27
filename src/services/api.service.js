import { API_CONFIG } from '../config/api.config.js';
import { SecurityLogger } from '../utils/logger.utils.js';

export class ApiService {
  static async makeRequest(method, params = {}, attempt = 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.timeout);
    
    try {
      if (!API_CONFIG.apiKey) {
        throw new Error('API ключ не настроен');
      }
      
      const formData = new URLSearchParams();
      formData.append('api_key', API_CONFIG.apiKey);
      
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null) {
          formData.append(key, params[key]);
        }
      });
      
      const response = await fetch(`${API_CONFIG.baseUrl}/${method}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData,
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.error === 1) {
        throw new Error(data.data?.desc || 'API Error');
      }
      
      SecurityLogger.log('API_SUCCESS', { method, status: 'success' });
      return data.data;
      
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        if (attempt < API_CONFIG.retryAttempts) {
          await new Promise(resolve => setTimeout(resolve, API_CONFIG.retryDelay * attempt));
          return this.makeRequest(method, params, attempt + 1);
        }
        throw new Error('Превышено время ожидания ответа');
      }
      
      SecurityLogger.log('API_ERROR', { method, error: error.message, attempt });
      
      if (attempt < API_CONFIG.retryAttempts && !error.message.includes('API ключ')) {
        await new Promise(resolve => setTimeout(resolve, API_CONFIG.retryDelay * attempt));
        return this.makeRequest(method, params, attempt + 1);
      }
      
      throw error;
    }
  }
  
  static async getServiceCategories() {
    return await this.makeRequest('getServiceCategories', {
      show_deleted: false
    });
  }
  
  static async getServices(categoryId = null) {
    const params = {
      show_all: false,
      show_deleted: false
    };
    if (categoryId) {
      params.category_id = categoryId;
      params.show_children = true;
    }
    return await this.makeRequest('getServices', params);
  }
  
  static async getClinics() {
    return await this.makeRequest('getClinics', {
      show_deleted: false
    });
  }
  
  static async getUsers(clinicId = null) {
    const params = {
      show_deleted: false
    };
    if (clinicId) {
      params.clinic_id = clinicId;
    }
    return await this.makeRequest('getUsers', params);
  }
  
  static async createAppointment(data) {
    console.log('🧪 ТЕСТОВЫЙ РЕЖИМ: Запись НЕ отправлена в API');
    console.log('Данные записи:', data);
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ appointment_id: 'TEST_' + Date.now() });
      }, 1000);
    });
  }
}