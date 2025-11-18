import React, { useState } from 'react';
import { UserPlus, Edit, Trash2 } from 'lucide-react';
import { useUsers } from '../../hooks/useUsers';
import { CopyButton } from '../common/CopyButton';
import { UserEditModal } from './UserEditModal';

export const UsersTab = ({ session, onUpdateSessionUser }) => {
  const {
    users,
    loading,
    error,
    setError,
    addUser,
    updateUser,
    deleteUser,
    generateCredentials
  } = useUsers();

  const [newUser, setNewUser] = useState({
    login: '',
    password: '',
    name: '',
    role: 'operator',
    phone: '',
    workplace: '',
    address: '',
    requisites: '',
    description: ''
  });

  const [editingUser, setEditingUser] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [success, setSuccess] = useState('');

  const handleGenerateCredentials = () => {
    const credentials = generateCredentials();
    setNewUser({ ...newUser, ...credentials });
  };

  const handleAddUser = async () => {
    try {
      setError('');
      await addUser(newUser);
      setNewUser({
        login: '',
        password: '',
        name: '',
        role: 'operator',
        phone: '',
        workplace: '',
        address: '',
        requisites: '',
        description: ''
      });
      setSuccess('Пользователь успешно добавлен');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      // Error already set in hook
    }
  };

  const handleEditUser = (user) => {
    setEditingUser({
      id: user.id,
      login: user.login || '',
      originalLogin: user.login || '',
      name: user.name,
      role: user.role,
      phone: user.phone || '',
      workplace: user.workplace || '',
      address: user.address || '',
      requisites: user.requisites || '',
      description: user.description || '',
      password: ''
    });
    setShowEditModal(true);
    setError('');
  };

  const handleSaveEdit = async () => {
    try {
      const payload = {
        login: editingUser.login,
        name: editingUser.name,
        role: editingUser.role,
        phone: editingUser.phone,
        workplace: editingUser.workplace,
        address: editingUser.address,
        requisites: editingUser.requisites,
        description: editingUser.description
      };

      if (editingUser.password && editingUser.password.trim()) {
        payload.password = editingUser.password.trim();
      }

      await updateUser(editingUser.id, payload);
      setSuccess('Пользователь успешно обновлен');

      // Update session if editing current user
      if (session?.user && (editingUser.id === session.user.id || editingUser.originalLogin === session.user.login)) {
        if (typeof onUpdateSessionUser === 'function') {
          onUpdateSessionUser({
            login: editingUser.login,
            name: editingUser.name,
            role: editingUser.role,
            phone: editingUser.phone,
            workplace: editingUser.workplace,
            address: editingUser.address,
            requisites: editingUser.requisites,
            description: editingUser.description
          });
        }
      }

      setShowEditModal(false);
      setEditingUser(null);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      // Error already set in hook
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!window.confirm('Вы уверены, что хотите удалить этого пользователя?')) return;

    try {
      await deleteUser(userId);
    } catch (err) {
      // Error already set in hook
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-3 sm:px-4 py-2 sm:py-3 rounded-lg text-sm">
          {success}
        </div>
      )}

      <div className="bg-gray-50 p-3 sm:p-4 rounded-lg">
        <h3 className="font-bold text-base sm:text-lg mb-3 sm:mb-4 flex items-center">
          <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />
          Добавить нового пользователя
        </h3>

        <div className="space-y-3 sm:space-y-4">
          <div>
            <button
              onClick={handleGenerateCredentials}
              className="w-full sm:w-auto bg-indigo-100 text-indigo-700 px-4 py-2 rounded-lg hover:bg-indigo-200 transition-colors text-sm sm:text-base font-medium"
            >
              Сгенерировать логин и пароль
            </button>
          </div>

          {newUser.login && (
            <div className="space-y-3">
              <div className="bg-white p-3 rounded-lg border border-indigo-200">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                  Логин
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={newUser.login}
                    readOnly
                    className="flex-1 px-3 py-2 bg-gray-50 border rounded-lg text-sm sm:text-base font-mono"
                  />
                  <CopyButton text={newUser.login} label="логин" />
                </div>
              </div>

              <div className="bg-white p-3 rounded-lg border border-indigo-200">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                  Пароль
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={newUser.password}
                    readOnly
                    className="flex-1 px-3 py-2 bg-gray-50 border rounded-lg text-sm sm:text-base font-mono"
                  />
                  <CopyButton text={newUser.password} label="пароль" />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <input
              type="text"
              placeholder="Полное имя *"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            >
              <option value="operator">Оператор</option>
              <option value="admin">Администратор</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <input
              type="text"
              placeholder="Номер телефона"
              value={newUser.phone}
              onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
              className="px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
            <input
              type="text"
              placeholder="Место работы"
              value={newUser.workplace}
              onChange={(e) => setNewUser({ ...newUser, workplace: e.target.value })}
              className="px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            />
          </div>

          <input
            type="text"
            placeholder="Адрес"
            value={newUser.address}
            onChange={(e) => setNewUser({ ...newUser, address: e.target.value })}
            className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
          />

          <textarea
            placeholder="Реквизиты"
            value={newUser.requisites}
            onChange={(e) => setNewUser({ ...newUser, requisites: e.target.value })}
            className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            rows="2"
          />

          <textarea
            placeholder="Описание"
            value={newUser.description}
            onChange={(e) => setNewUser({ ...newUser, description: e.target.value })}
            className="w-full px-3 sm:px-4 py-2 border rounded-lg text-sm sm:text-base"
            rows="2"
          />

          <button
            onClick={handleAddUser}
            disabled={!newUser.login || !newUser.password || !newUser.name || loading}
            className="w-full bg-indigo-600 text-white px-4 sm:px-6 py-2 rounded-lg hover:bg-indigo-700 transition-colors text-sm sm:text-base disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            Добавить пользователя
          </button>
        </div>
      </div>

      <div>
        <h3 className="font-bold text-base sm:text-lg mb-3 sm:mb-4">Существующие пользователи</h3>
        <div className="space-y-2">
          {users.map(user => (
            <div key={user.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-4 bg-white border rounded-lg space-y-2 sm:space-y-0">
              <div className="flex-1">
                <div className="font-medium text-sm sm:text-base">{user.name}</div>
                <div className="text-xs sm:text-sm text-gray-600">Логин: {user.login}</div>
                <div className="text-xs sm:text-sm text-gray-500 mt-1">
                  Роль: {user.role === 'admin' ? 'Администратор' : 'Оператор'}
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleEditUser(user)}
                  className="text-indigo-600 hover:text-indigo-800 p-1"
                  title="Редактировать"
                >
                  <Edit className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
                {user.id !== session.user.id && (
                  <button
                    onClick={() => handleDeleteUser(user.id)}
                    className="text-red-600 hover:text-red-800 p-1"
                    title="Удалить"
                  >
                    <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showEditModal && editingUser && (
        <UserEditModal
          user={editingUser}
          onSave={handleSaveEdit}
          onClose={() => {
            setShowEditModal(false);
            setEditingUser(null);
            setError('');
          }}
          onChange={setEditingUser}
          error={error}
        />
      )}
    </div>
  );
};
