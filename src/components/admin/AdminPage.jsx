import React, { useState } from 'react';
import { Settings, ArrowLeft, ClipboardList, Calendar, Users } from 'lucide-react';
import { AppointmentsTab } from './AppointmentsTab';
import { RatingTab } from './RatingTab';
import { ReportsTab } from './ReportsTab';
import { UsersTab } from './UsersTab';

export const AdminPage = ({ session, onBack, onUpdateSessionUser }) => {
  const [activeTab, setActiveTab] = useState('appointments');

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex items-center space-x-3 sm:space-x-4">
            <button
              onClick={onBack}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <Settings className="w-6 h-6 sm:w-8 sm:h-8 text-indigo-600" />
            <div>
              <h1 className="text-base sm:text-xl font-bold text-gray-800">Панель администратора</h1>
              <p className="text-xs sm:text-sm text-gray-600">
                {session?.user?.name || ''}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="bg-white rounded-xl shadow-lg">
          <div className="flex border-b overflow-x-auto">
            <button
              onClick={() => setActiveTab('appointments')}
              className={`flex-1 px-3 sm:px-6 py-3 sm:py-4 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                activeTab === 'appointments'
                  ? 'border-b-2 border-indigo-600 text-indigo-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5 inline mr-1 sm:mr-2" />
              <span className="hidden sm:inline">Записи пациентов</span>
              <span className="sm:hidden">Записи</span>
            </button>
            <button
              onClick={() => setActiveTab('rating')}
              className={`flex-1 px-3 sm:px-6 py-3 sm:py-4 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                activeTab === 'rating'
                  ? 'border-b-2 border-indigo-600 text-indigo-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5 inline mr-1 sm:mr-2" />
              <span className="hidden sm:inline">Рейтинг</span>
              <span className="sm:hidden">Рейтинг</span>
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`flex-1 px-3 sm:px-6 py-3 sm:py-4 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                activeTab === 'reports'
                  ? 'border-b-2 border-indigo-600 text-indigo-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5 inline mr-1 sm:mr-2" />
              <span className="hidden sm:inline">Отчёты</span>
              <span className="sm:hidden">Отчёты</span>
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`flex-1 px-3 sm:px-6 py-3 sm:py-4 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                activeTab === 'users'
                  ? 'border-b-2 border-indigo-600 text-indigo-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              <Users className="w-4 h-4 sm:w-5 sm:h-5 inline mr-1 sm:mr-2" />
              <span className="hidden sm:inline">Пользователи</span>
              <span className="sm:hidden">Пользователи</span>
            </button>
          </div>

          <div className="p-4 sm:p-6">
            {activeTab === 'appointments' && <AppointmentsTab />}
            {activeTab === 'rating' && <RatingTab />}
            {activeTab === 'reports' && <ReportsTab />}
            {activeTab === 'users' && <UsersTab session={session} onUpdateSessionUser={onUpdateSessionUser} />}
          </div>
        </div>
      </main>
    </div>
  );
};
