import React from 'react';
import { CopyButton } from '../common/CopyButton';
import { SecurityUtils } from '../../utils/security.utils';

export const UserEditModal = ({ user, onSave, onClose, onChange, error }) => {
  const handleGeneratePassword = () => {
    const generated = SecurityUtils.generatePassword();
    onChange({ ...user, password: generated });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b sticky top-0 bg-white">
          <h3 className="text-lg sm:text-xl font-bold text-gray-800">Редактировать пользователя</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Полное имя <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={user.name}
              onChange={(e) => onChange({ ...user, name: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Логин <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center">
              <input
                type="text"
                value={user.login}
                onChange={(e) => onChange({ ...user, login: e.target.value })}
                className="flex-1 px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
              />
              <CopyButton text={user.login || ''} label="логин" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Новый пароль
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-3 space-y-2 sm:space-y-0">
              <div className="flex-1 flex items-center">
                <input
                  type="text"
                  value={user.password || ''}
                  placeholder="Оставьте пустым, если не нужно менять"
                  onChange={(e) => onChange({ ...user, password: e.target.value })}
                  className="flex-1 px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
                />
                {user.password ? <CopyButton text={user.password} label="новый пароль" /> : null}
              </div>
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-sm font-medium hover:bg-indigo-100 transition-colors"
              >
                Сгенерировать
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Скопируйте новый пароль и передайте пользователю перед сохранением.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Роль
            </label>
            <select
              value={user.role}
              onChange={(e) => onChange({ ...user, role: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            >
              <option value="operator">Оператор</option>
              <option value="admin">Администратор</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Номер телефона
            </label>
            <input
              type="text"
              value={user.phone}
              onChange={(e) => onChange({ ...user, phone: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
              placeholder="+7 (___) ___-__-__"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Место работы
            </label>
            <input
              type="text"
              value={user.workplace}
              onChange={(e) => onChange({ ...user, workplace: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Адрес
            </label>
            <input
              type="text"
              value={user.address}
              onChange={(e) => onChange({ ...user, address: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Реквизиты
            </label>
            <textarea
              value={user.requisites}
              onChange={(e) => onChange({ ...user, requisites: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
              rows="3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Описание
            </label>
            <textarea
              value={user.description}
              onChange={(e) => onChange({ ...user, description: e.target.value })}
              className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
              rows="3"
            />
          </div>

          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3 pt-4">
            <button
              onClick={onClose}
              className="flex-1 bg-gray-200 text-gray-700 py-2 rounded-lg font-semibold hover:bg-gray-300 transition-colors text-sm sm:text-base"
            >
              Отмена
            </button>
            <button
              onClick={onSave}
              className="flex-1 bg-indigo-600 text-white py-2 rounded-lg font-semibold hover:bg-indigo-700 transition-colors text-sm sm:text-base"
            >
              Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
