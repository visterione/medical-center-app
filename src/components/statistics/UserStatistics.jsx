import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Wallet } from 'lucide-react';
import { useAppointments } from '../../hooks/useAppointments';
import { DoctorBonusService } from '../../services/doctor-bonus.service';

export const UserStatistics = ({ session, title = 'Статистика пользователя', showUserBadge = true }) => {
  const { appointments, loadAppointments } = useAppointments();
  const sessionUserId = session?.user?.id || null;
  const currentLogin = session?.user?.login || '';
  const [doctorBonusStats, setDoctorBonusStats] = useState({
    total: 0,
    month: '',
    range: null,
    loading: false,
    error: '',
  });

  useEffect(() => {
    loadAppointments();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sessionUserId) {
      setDoctorBonusStats((prev) => ({
        ...prev,
        total: 0,
        month: '',
        range: null,
        error: '',
        loading: false,
      }));
      return;
    }

    let cancelled = false;
    setDoctorBonusStats((prev) => ({ ...prev, loading: true, error: '' }));

    DoctorBonusService.getMonthlySummary({ userId: sessionUserId })
      .then((data) => {
        if (cancelled) return;
        setDoctorBonusStats({
          total: Number(data?.total ?? 0),
          month: data?.month || '',
          range: data?.range || null,
          loading: false,
          error: '',
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setDoctorBonusStats((prev) => ({
          ...prev,
          loading: false,
          error: error?.message || 'Не удалось загрузить бонусы врача',
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUserId]);

  const confirmedAppointments = useMemo(() => {
    return appointments
      .map((apt) => {
        const confirmedServices = (apt.services || []).filter(
          (service) => service && service.confirmed
        );
        return { ...apt, services: confirmedServices };
      })
      .filter((apt) => apt.services.length > 0);
  }, [appointments]);

  const myAppointments = useMemo(
    () => confirmedAppointments.filter((apt) => (apt.createdByLogin || '') === currentLogin),
    [confirmedAppointments, currentLogin]
  );

  const myMonthlyAppointments = useMemo(() => {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const nextMonthStart = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    return myAppointments.filter((apt) => {
      if (!apt?.createdAt) return false;
      const createdAt = new Date(apt.createdAt);
      return createdAt >= monthStart && createdAt < nextMonthStart;
    });
  }, [myAppointments]);

  const servicesStats = myAppointments.reduce((acc, apt) => {
    apt.services.forEach(service => {
      const key = service.title;
      if (!acc[key]) acc[key] = { count: 0, revenue: 0, price: service.price || 0 };
      acc[key].count++;
      acc[key].revenue += service.price || 0;
    });
    return acc;
  }, {});

  const topServices = Object.entries(servicesStats)
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, 5);

  const doctorBonusAmount = useMemo(
    () => formatBonusCurrency(doctorBonusStats.total),
    [doctorBonusStats.total]
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-base sm:text-lg">{title}</h3>
        {showUserBadge && (
          <div className="text-xs sm:text-sm text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
            {session?.user?.name || ''}
          </div>
        )}
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs sm:text-sm text-blue-600 font-medium">Всего записей</p>
              <p className="text-2xl sm:text-3xl font-bold text-blue-900 mt-1">
                {myMonthlyAppointments.length}
              </p>
            </div>
            <ClipboardList className="w-10 h-10 text-blue-400" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs sm:text-sm text-green-600 font-medium">Бонусы врача</p>
              <p className="text-2xl sm:text-3xl font-bold text-green-900 mt-1">
                {doctorBonusStats.loading ? '—' : `${doctorBonusAmount} \u20BD`}
              </p>
              {!doctorBonusStats.loading && doctorBonusStats.error && (
                <p className="text-[11px] sm:text-xs text-red-600 mt-1">
                  {doctorBonusStats.error}
                </p>
              )}
            </div>
            <Wallet className="w-10 h-10 text-green-400" />
          </div>
        </div>

      </div>

      <div className="bg-gray-50 p-4 sm:p-6 rounded-lg">
        <h4 className="font-bold text-sm sm:text-base mb-4">Популярные услуги</h4>
        <div className="space-y-2">
          {topServices.length > 0 ? (
            topServices.map(([service, stats]) => (
              <div key={service} className="flex items-center justify-between bg-white p-3 rounded-lg border">
                <div className="flex items-center space-x-3 flex-1 min-w-0">
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base block truncate">{service}</span>
                    <span className="text-xs text-gray-500">{stats.price.toLocaleString('ru-RU')} ₽ × {stats.count}</span>
                  </div>
                </div>
                <span className="font-semibold text-indigo-600 ml-2">{stats.revenue.toLocaleString('ru-RU')} ₽</span>
              </div>
            ))
          ) : (
            <div className="text-center py-6 text-gray-500 text-sm">
              <p>Вы ещё не создали ни одной записи</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const formatBonusCurrency = (value) => {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return Number(value).toLocaleString('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};
