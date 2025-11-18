import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DoctorBonusService } from '../../services/doctor-bonus.service';

const formatCurrency = (value) => `${Number(value || 0).toLocaleString('ru-RU')} ₽`;

const formatMonthLabel = (monthKey, range) => {
  if (monthKey) {
    const date = new Date(`${monthKey}-01T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('ru-RU', { month: 'long', year: 'numeric' });
    }
  }

  if (range?.from) {
    const date = new Date(range.from);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('ru-RU', { month: 'long', year: 'numeric' });
    }
  }

  return 'Текущий месяц';
};

export const RatingTab = () => {
  const [state, setState] = useState({
    rating: [],
    month: '',
    range: null,
    totalBonus: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [workplaceFilter, setWorkplaceFilter] = useState('');
  const [metric, setMetric] = useState('bonus');

  const loadRating = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await DoctorBonusService.getMonthlyRating();
      setState({
        rating: Array.isArray(data?.rating) ? data.rating : [],
        month: data?.month || '',
        range: data?.range || null,
        totalBonus: Number(data?.totalBonus || 0),
      });
    } catch (err) {
      setError(err?.message || 'Не удалось загрузить рейтинг врачей');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRating();
  }, [loadRating]);

  const monthLabel = useMemo(
    () => formatMonthLabel(state.month, state.range),
    [state.month, state.range]
  );

  const workplaceOptions = useMemo(() => {
    const options = Array.from(
      new Set(state.rating.map((doctor) => doctor.workplace).filter(Boolean))
    );
    return options.sort((a, b) => a.localeCompare(b, 'ru'));
  }, [state.rating]);

  const metricOptions = [
    { value: 'bonus', label: 'По бонусам' },
    { value: 'servicesCount', label: 'По количеству услуг' },
    { value: 'servicesTotal', label: 'По сумме услуг' },
  ];

  const metricConfig = {
    bonus: {
      label: 'по бонусам',
      format: (value) => formatCurrency(value),
      hint: 'бонусов за месяц',
    },
    servicesCount: {
      label: 'по количеству услуг',
      format: (value) => `${Number(value || 0).toLocaleString('ru-RU')}`,
      hint: 'услуг за месяц',
    },
    servicesTotal: {
      label: 'по сумме услуг',
      format: (value) => formatCurrency(value),
      hint: 'сумма услуг за месяц',
    },
  };

  const filteredRating = useMemo(() => {
    if (!workplaceFilter) return state.rating;
    return state.rating.filter((doctor) => doctor.workplace === workplaceFilter);
  }, [state.rating, workplaceFilter]);

  const sortedRating = useMemo(() => {
    const list = [...filteredRating];
    list.sort((a, b) => {
      const valueFor = (item) => {
        if (metric === 'bonus') return Number(item.totalBonus || 0);
        if (metric === 'servicesCount') {
          return Number(item.servicesCount ?? item.entriesCount ?? 0);
        }
        return Number(item.servicesTotal || 0);
      };
      const av = valueFor(a);
      const bv = valueFor(b);
      if (bv !== av) return bv - av;
      return (a.doctorName || '').localeCompare(b.doctorName || '', 'ru');
    });
    return list;
  }, [filteredRating, metric]);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h3 className="font-bold text-base sm:text-lg">Рейтинг врачей</h3>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <label className="flex flex-col text-sm text-gray-600 w-full sm:w-56">
              Место работы
              <select
                value={workplaceFilter}
                onChange={(event) => setWorkplaceFilter(event.target.value)}
                className="mt-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800"
              >
                <option value="">Все места</option>
                {workplaceOptions.map((place) => (
                  <option key={place} value={place}>
                    {place}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-sm text-gray-600 w-full sm:w-56">
              Тип рейтинга
              <select
                value={metric}
                onChange={(event) => setMetric(event.target.value)}
                className="mt-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800"
              >
                {metricOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
        {loading ? (
          <div className="p-6 text-center text-gray-500 text-sm">Загружаем рейтинг...</div>
        ) : sortedRating.length === 0 ? (
          <div className="p-6 text-center text-gray-500 text-sm">
            В этом месяце ещё нет подтверждённых бонусов.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {sortedRating.map((doctor, index) => {
              const displayRank = index + 1;
              const isLeader = displayRank === 1;
              const isTopThree = displayRank <= 3;
              const servicesCount = Number(doctor.servicesCount ?? doctor.entriesCount ?? 0);
              const metricValue =
                metric === 'bonus'
                  ? Number(doctor.totalBonus || 0)
                  : metric === 'servicesCount'
                  ? servicesCount
                  : Number(doctor.servicesTotal || 0);
              const metricDisplay = metricConfig[metric].format(metricValue);
              return (
                <div
                  key={doctor.normalizedKey || doctor.rank}
                  className="flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center space-x-4">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
                        isLeader
                          ? 'bg-yellow-400 text-white'
                          : isTopThree
                          ? 'bg-indigo-100 text-indigo-600'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {displayRank}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{doctor.doctorName}</p>
                      <p className="text-xs text-gray-500">{doctor.workplace || 'Место работы не указано'}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-green-600">{metricDisplay}</p>
                    <p className="text-xs text-gray-500">{metricConfig[metric].hint}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
