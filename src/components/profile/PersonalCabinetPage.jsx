import React from 'react';
import { ArrowLeft, LogOut, UserCircle } from 'lucide-react';
import { UserStatistics } from '../statistics/UserStatistics';

export const PersonalCabinetPage = ({ session, onBack, onLogout }) => {
  const userName = session?.user?.name || '';
  const userRole = session?.user?.role === 'admin' ? 'Администратор' : 'Оператор';

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 sm:space-x-4">
              <button
                onClick={onBack}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
              <UserCircle className="w-8 h-8 sm:w-10 sm:h-10 text-indigo-600" />
              <div>
                <h1 className="text-base sm:text-xl font-bold text-gray-800">Личный кабинет</h1>
                <p className="text-xs sm:text-sm text-gray-600">{userRole}: {userName}</p>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="flex items-center space-x-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors text-sm sm:text-base"
            >
              <LogOut className="w-5 h-5" />
              <span>Выход</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <section className="bg-white rounded-xl shadow-lg p-4 sm:p-6">
          <UserStatistics session={session} title="Моя статистика" showUserBadge={false} />
        </section>
      </main>
    </div>
  );
};
