import { useState, useEffect } from 'react';
import { AUTH_API_URL } from '../config/api.config.js';
import { SecurityUtils } from '../utils/security.utils.js';

export const useUsers = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [userCounter, setUserCounter] = useState(1);

  useEffect(() => {
    loadUsers();
    loadUserCounter();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${AUTH_API_URL}/users`);
      const data = await res.json();
      if (data.success) {
        setUsers(data.users);
      }
    } catch (err) {
      console.error('Ошибка загрузки пользователей:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadUserCounter = async () => {
    try {
      const res = await fetch(`${AUTH_API_URL}/users`);
      const data = await res.json();
      if (data.success) {
        const alfaUsers = data.users.filter(u => u.login.startsWith('alfa'));
        const maxNumber = alfaUsers.reduce((max, u) => {
          const match = u.login.match(/alfa(\d+)/);
          return match ? Math.max(max, parseInt(match[1])) : max;
        }, 0);
        setUserCounter(maxNumber + 1);
      }
    } catch (err) {
      console.error('Ошибка загрузки счетчика:', err);
    }
  };

  const addUser = async (userData) => {
    try {
      setLoading(true);
      setError('');

      if (!userData.login || !userData.password || !userData.name) {
        throw new Error('Заполните все обязательные поля');
      }

      const res = await fetch(`${AUTH_API_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.message);

      setUserCounter(userCounter + 1);
      await loadUsers();
      
      return data;
    } catch (err) {
      console.error('Ошибка сохранения:', err);
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateUser = async (userId, updates) => {
    try {
      setLoading(true);
      setError('');

      if (!updates.name) {
        throw new Error('Name is required');
      }
      if (updates.login === undefined || !String(updates.login).trim()) {
        throw new Error('Логин не может быть пустым');
      }

      const payload = { ...updates, login: String(updates.login).trim() };
      if (typeof payload.password === 'string') {
        payload.password = payload.password.trim();
        if (!payload.password) {
          delete payload.password;
        }
      }

      const res = await fetch(`${AUTH_API_URL}/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }

      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        console.error('Parse error:', text);
        throw new Error('Failed to parse server response');
      }

      if (!data.success) throw new Error(data.message);

      await loadUsers();
      return data;
    } catch (err) {
      console.error('Edit user error:', err);
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const deleteUser = async (userId) => {
    try {
      setLoading(true);
      const res = await fetch(`${AUTH_API_URL}/users/${userId}`, { 
        method: 'DELETE' 
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      
      await loadUsers();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const generateCredentials = () => {
    const login = `alfa${String(userCounter).padStart(4, '0')}`;
    const password = SecurityUtils.generatePassword();
    return { login, password };
  };

  return {
    users,
    loading,
    error,
    setError,
    userCounter,
    loadUsers,
    addUser,
    updateUser,
    deleteUser,
    generateCredentials
  };
};
