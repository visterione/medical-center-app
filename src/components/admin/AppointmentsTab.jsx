import React, { useEffect, useState, useMemo } from 'react';
import { ClipboardList, Trash2, User, Calendar, Search, CheckCircle } from 'lucide-react';
import { useAppointments } from '../../hooks/useAppointments';

export const AppointmentsTab = () => {
  const { 
    appointments, 
    loading, 
    error, 
    loadAppointments, 
    deleteAppointment,
    setServiceConfirmation,
    appointmentCreators 
  } = useAppointments();

  const [aptSearch, setAptSearch] = useState('');
  const [aptSortBy, setAptSortBy] = useState('date');
  const [aptSortDir, setAptSortDir] = useState('desc');
  const [aptCreatorFilter, setAptCreatorFilter] = useState('');
  const [page, setPage] = useState(1);
  const [expandedAppointments, setExpandedAppointments] = useState(() => new Set());
  const pageSize = 10;

  const makeAppointmentKey = (apt, idx) =>
    String((apt && (apt.id || apt.appointmentId)) || `idx-${idx}`);

  useEffect(() => {
    loadAppointments();
  }, []);

  const processedAppointments = useMemo(() => {
    const norm = (s) => (s || '').toString().toLowerCase();
    const q = norm(aptSearch);

    let list = appointments.filter(apt => {
      if (aptCreatorFilter && apt.createdBy !== aptCreatorFilter) return false;
      if (!q) return true;
      const fullName = `${apt.patientData?.lastName || ''} ${apt.patientData?.firstName || ''} ${apt.patientData?.thirdName || ''}`;
      const hay = `${fullName} ${apt.appointmentId || ''} ${apt.createdBy || ''}`.toLowerCase();
      return hay.includes(q);
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (aptSortBy === 'creator') {
        cmp = (a.createdBy || '').localeCompare(b.createdBy || '', 'ru');
      } else {
        const at = new Date(a.createdAt || 0).getTime();
        const bt = new Date(b.createdAt || 0).getTime();
        cmp = at - bt;
      }
      return aptSortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [appointments, aptSearch, aptCreatorFilter, aptSortBy, aptSortDir]);

  // Reset to first page on filters/sort change
  useEffect(() => {
    setPage(1);
  }, [aptSearch, aptCreatorFilter, aptSortBy, aptSortDir]);

  const totalPages = Math.max(1, Math.ceil(processedAppointments.length / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [totalPages, page]);

  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const pagedAppointments = processedAppointments.slice(start, end);

  const pageRange = useMemo(() => {
    const items = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) items.push(i);
      return items;
    }
    items.push(1);
    const winStart = Math.max(2, page - 2);
    const winEnd = Math.min(totalPages - 1, page + 2);
    if (winStart > 2) items.push('…');
    for (let i = winStart; i <= winEnd; i++) items.push(i);
    if (winEnd < totalPages - 1) items.push('…');
    items.push(totalPages);
    return items;
  }, [page, totalPages]);

  const handleDeleteAppointment = async (appointmentId) => {
    if (!window.confirm('Вы уверены, что хотите удалить эту запись на прием?')) return;
    try {
      await deleteAppointment(appointmentId);
    } catch (err) {
      console.error('Error deleting appointment:', err);
    }
  };

  const handleToggleServiceConfirmation = async (appointmentId, serviceKey, nextState) => {
    if (!appointmentId || !serviceKey) return;
    try {
      await setServiceConfirmation(appointmentId, serviceKey, nextState);
    } catch (err) {
      console.error('Error updating service confirmation:', err);
    }
  };

  const toggleAppointmentDetails = (key) => {
    setExpandedAppointments(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-base sm:text-lg">Записи на прием</h3>
        <div className="flex items-center space-x-2">
          <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs sm:text-sm font-medium">
            Найдено: {processedAppointments.length}
          </span>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={aptSearch}
            onChange={(e) => setAptSearch(e.target.value)}
            placeholder="Поиск"
            className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm sm:text-base"
          />
        </div>
        <select
          value={aptCreatorFilter}
          onChange={(e) => setAptCreatorFilter(e.target.value)}
          className="px-3 py-2 border rounded-lg text-sm sm:text-base"
        >
          <option value="">Все создатели</option>
          {appointmentCreators.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={aptSortBy}
          onChange={(e) => setAptSortBy(e.target.value)}
          className="px-3 py-2 border rounded-lg text-sm sm:text-base"
        >
          <option value="date">По дате</option>
          <option value="creator">По создателю</option>
        </select>
        <select
          value={aptSortDir}
          onChange={(e) => setAptSortDir(e.target.value)}
          className="px-3 py-2 border rounded-lg text-sm sm:text-base"
        >
          <option value="desc">По убыванию</option>
          <option value="asc">По возрастанию</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-12">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
          <p className="mt-4 text-gray-600">Загрузка...</p>
        </div>
      ) : processedAppointments.length === 0 ? (
        <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-lg">
          <ClipboardList className="w-12 h-12 mx-auto mb-3 text-gray-400" />
          <p className="text-sm sm:text-base">Записи на прием не найдены</p>
          <p className="text-xs sm:text-sm mt-1">Попробуйте изменить фильтры поиска или создайте новую запись</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pagedAppointments.map((appointment, index) => {
            const appointmentKey = makeAppointmentKey(appointment, (page - 1) * pageSize + index);
            const isExpanded = expandedAppointments.has(appointmentKey);
            const patientData = appointment.patientData || {};
            const fullNameParts = [patientData.lastName, patientData.firstName, patientData.thirdName].filter(Boolean);
            const fullName = fullNameParts.length > 0 ? fullNameParts.join(' ') : '-';
            const birthDate = patientData.birthDate || '-';
            const createdAt = appointment.createdAt ? new Date(appointment.createdAt).toLocaleString('ru-RU') : '-';
            const createdBy = appointment.createdBy || '-';
            const services = Array.isArray(appointment.services) ? appointment.services : [];
            const confirmedCount = services.filter(service => service && service.confirmed).length;
            const servicesTotal = services.reduce((sum, s) => {
              if (!s || !s.confirmed) return sum;
              return sum + (Number(s.price) || 0);
            }, 0);
            const allServicesConfirmed = services.length > 0 && confirmedCount === services.length;
            const hasAnyConfirmed = confirmedCount > 0;
            const confirmationBadgeClass = allServicesConfirmed
              ? 'bg-green-100 text-green-700'
              : hasAnyConfirmed
                ? 'bg-yellow-100 text-yellow-700'
                : 'bg-gray-100 text-gray-500';
           const appointmentNumber = appointment.appointmentId || '';

            return (
              <div
                key={appointmentKey}
                className={`border border-gray-200 rounded-lg p-4 transition-shadow ${isExpanded ? 'shadow-md' : 'hover:shadow-sm'} cursor-pointer`}
                onClick={() => toggleAppointmentDetails(appointmentKey)}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="flex items-start space-x-3">
                    <User className="w-5 h-5 text-indigo-600 flex-shrink-0" />
                    <div>
                      <div className="font-semibold text-base sm:text-lg text-gray-800 break-words">
                        {fullName}
                      </div>
                      <div className="text-xs sm:text-sm text-gray-500 mt-0.5">
                        Дата рождения: {birthDate}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 justify-end">
                    {appointmentNumber && (
                      <span className="text-xs text-gray-500 font-mono">
                        ID: {appointmentNumber}
                      </span>
                    )}
                    {services.length > 0 && (
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${confirmationBadgeClass}`}
                      >
                        Подтверждено: {confirmedCount}/{services.length}
                      </span>
                    )}
                    {typeof appointment.id !== 'undefined' && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleDeleteAppointment(appointment.id);
                        }}
                        className="text-red-600 hover:text-red-800 p-1"
                        title="Удалить"
                      >
                        <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`transition-all duration-300 ease-in-out overflow-hidden ${isExpanded ? 'max-h-[1200px] mt-3 opacity-100' : 'max-h-0 mt-0 opacity-0'}`}
                  aria-hidden={!isExpanded}
                >
                  <div
                    className={`space-y-3 transition-opacity duration-200 ${isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm text-gray-600">
                      <div className="flex items-center space-x-2">
                        <Calendar className="w-4 h-4 flex-shrink-0" />
                        <span>Записан: {createdAt}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <User className="w-4 h-4 flex-shrink-0" />
                        <span>Оформил: {createdBy}</span>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs sm:text-sm font-medium text-gray-700 mb-2">
                        Услуги ({services.length}):
                      </div>
                      <div className="overflow-x-auto overflow-y-auto border border-gray-200 rounded-lg max-h-[500px]">
                        <table className="min-w-full text-xs sm:text-sm">
                          <thead className="bg-gray-50 text-gray-600">
                            <tr>
                              <th className="px-3 py-2 text-center">Направление</th>
                              <th className="px-3 py-2 text-center">Код</th>
                              <th className="px-3 py-2 text-center">Наименование услуги</th>
                              <th className="px-3 py-2 text-center w-28 sm:w-36">Стоимость</th>
                              <th className="px-3 py-2 text-center w-12 sm:w-16">
                                <span className="sr-only">Подтверждение</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {services.map((service, idx) => {
                              const direction =
                                service.category_title ||
                                service.category ||
                                service.categoryTitle ||
                                service.categoryName ||
                                service.category_name ||
                                service.direction ||
                                service.directionTitle ||
                                service.direction_name ||
                                service.directionName ||
                                service.department ||
                                service.departmentTitle ||
                                service.department_title ||
                                (service.service && (
                                  service.service.category_title ||
                                  service.service.category ||
                                  service.service.categoryTitle
                                )) ||
                                '-';
                              const code = service.code || '';
                              const title = service.title || '';
                              const price = Number(service.price) || 0;
                              const confirmed = Boolean(service.confirmed);
                              const serviceKey =
                                service.localServiceId ||
                                String(
                                  service.service_id ??
                                  service.serviceId ??
                                  service.id ??
                                  service.code ??
                                  `svc-${idx}`
                                );
                              const priceDisplay = price > 0 ? `${price} ₽` : '';
                              const priceClass = confirmed
                                ? 'text-indigo-600 font-semibold'
                                : 'text-gray-400 font-medium';
                              return (
                                <tr key={serviceKey || idx} className="bg-white">
                                  <td className="px-3 py-2 text-gray-700">{direction}</td>
                                  <td className="px-3 py-2 text-gray-500 text-center">{code}</td>
                                  <td className="px-3 py-2 text-gray-800">{title}</td>
                                  <td className={`px-3 py-2 text-center whitespace-nowrap w-28 sm:w-36 ${priceClass}`}>
                                    {priceDisplay}
                                  </td>
                                  <td className="px-3 py-1 text-center w-0">
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        handleToggleServiceConfirmation(
                                          appointment.id,
                                          serviceKey,
                                          !confirmed
                                        );
                                      }}
                                      className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full transition ${
                                        confirmed
                                          ? 'text-green-600 hover:text-green-700'
                                          : 'text-gray-400 hover:text-gray-600'
                                      }`}
                                      title={confirmed ? 'Снять подтверждение услуги' : 'Подтвердить услугу'}
                                      aria-label={confirmed ? 'Отменить подтверждение услуги' : 'Подтвердить услугу'}
                                      aria-pressed={confirmed}
                                      disabled={!appointment.id}
                                    >
                                      <CheckCircle className="h-4 w-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-50 font-bold text-sm sm:text-base">
                              <td className="px-3 py-2 text-left text-gray-800 border-t-2 border-indigo-500" colSpan={4}>
                                Итого: <span className="text-indigo-700">{servicesTotal} ₽</span>
                              </td>
                              <td className="px-3 py-2 border-t-2 border-indigo-500"></td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1 pt-2 flex-wrap">
              <button
                className="px-2.5 py-1.5 text-sm rounded border disabled:opacity-50"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                aria-label="Предыдущая страница"
              >
                ←
              </button>
              {pageRange.map((it, idx) => (
                typeof it === 'number' ? (
                  <button
                    key={`p-${it}`}
                    className={`px-2.5 py-1.5 text-sm rounded border min-w-[2.25rem] ${
                      it === page ? 'bg-indigo-600 text-white border-indigo-600' : 'hover:bg-gray-50'
                    }`}
                    onClick={() => setPage(it)}
                    aria-current={it === page ? 'page' : undefined}
                  >
                    {it}
                  </button>
                ) : (
                  <span key={`e-${idx}`} className="px-2.5 py-1.5 text-sm text-gray-500 select-none">…</span>
                )
              ))}
              <button
                className="px-2.5 py-1.5 text-sm rounded border disabled:opacity-50"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                aria-label="Следующая страница"
              >
                →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
