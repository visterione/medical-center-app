import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ClipboardList, Eye, FileSpreadsheet, Trash2 } from 'lucide-react';
import { useAppointments } from '../../hooks/useAppointments';
import { useReports } from '../../hooks/useReports';
import { ReportService } from '../../services/report.service';
import { ReportView, SavedReportView } from './ReportModal';

const formatPeriod = (from, to) => {
  if (!from && !to) return '—';
  return [from || '—', to || '—'].join(' — ');
};

const formatShortDate = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('ru-RU', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
};

export const ReportsTab = () => {
  const { appointments, loadAppointments } = useAppointments();
  const {
    reports,
    loadReports,
    createReport,
    deleteReport,
    getReport,
    loading: reportsLoading,
    error: reportsError,
    setError: setReportsError,
  } = useReports();

  const [reportType, setReportType] = useState(null);
  const [activeSavedReport, setActiveSavedReport] = useState(null);
  const [loadingSavedReport, setLoadingSavedReport] = useState(false);
  const [exportingReportId, setExportingReportId] = useState(null);

  useEffect(() => {
    loadAppointments();
    loadReports();
  }, []);

  const confirmedAppointments = useMemo(() => {
    return appointments
      .map((appointment) => {
        const confirmedServices = (appointment.services || []).filter(
          (service) => service && service.confirmed
        );
        return { ...appointment, services: confirmedServices };
      })
      .filter((appointment) => appointment.services.length > 0);
  }, [appointments]);

  const handleSaveReport = async (payload) => {
    try {
      const saved = await createReport(payload);
      if (saved) {
        setReportType(null);
        setActiveSavedReport(saved);
      }
    } catch {
      // Error already forwarded through hook state
    }
  };

  const handleOpenSavedReport = async (reportId) => {
    setLoadingSavedReport(true);
    setReportsError('');
    try {
      const data = await getReport(reportId);
      if (data) {
        setActiveSavedReport(data);
      }
    } catch {
      // errors handled by hook
    } finally {
      setLoadingSavedReport(false);
    }
  };

  const handleDeleteReport = async (reportId) => {
    if (!reportId) return;
    if (typeof window !== 'undefined') {
      const confirm = window.confirm('Удалить сохранённый отчёт?');
      if (!confirm) return;
    }
    try {
      await deleteReport(reportId);
      if (activeSavedReport?.id === reportId) {
        setActiveSavedReport(null);
      }
    } catch {
      // hook error state already updated
    }
  };

  const handleRefreshArchive = () => {
    setReportsError('');
    loadReports();
  };

  const handleExportReport = async (reportId) => {
    if (!reportId) return;
    setExportingReportId(reportId);
    setReportsError('');
    try {
      const data = await getReport(reportId);
      if (!data || !data.payload) {
        throw new Error('Не удалось загрузить данные отчёта для экспорта');
      }
      ReportService.exportSavedReportSnapshot(data);
    } catch (error) {
      console.error('Failed to export report', error);
      setReportsError(error?.message || 'Не удалось экспортировать отчёт');
    } finally {
      setExportingReportId(null);
    }
  };

  if (reportType) {
    return (
      <ReportView
        reportType={reportType}
        appointments={confirmedAppointments}
        onBack={() => setReportType(null)}
        onSaveReport={handleSaveReport}
      />
    );
  }

  if (activeSavedReport) {
    return (
      <SavedReportView
        report={activeSavedReport}
        onBack={() => setActiveSavedReport(null)}
        onDelete={handleDeleteReport}
      />
    );
  }

  return (
    <div className="space-y-6">
      <h3 className="mb-4 text-base font-bold sm:text-lg">Отчёты</h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setReportType('period')}
          className="group flex cursor-pointer flex-col rounded-xl border border-gray-200 p-4 text-left transition hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-start space-x-3">
            <div className="rounded-lg bg-blue-100 p-2">
              <Calendar className="h-6 w-6 text-blue-600" />
            </div>
            <div className="flex-1">
              <h4 className="mb-1 text-sm font-semibold text-gray-900 sm:text-base">
                Отчёт по периоду
              </h4>
              <span className="text-xs font-medium text-indigo-600 sm:text-sm">Сформировать →</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setReportType('services')}
          className="group flex cursor-pointer flex-col rounded-xl border border-gray-200 p-4 text-left transition hover:border-purple-300 hover:shadow-md"
        >
          <div className="flex items-start space-x-3">
            <div className="rounded-lg bg-purple-100 p-2">
              <ClipboardList className="h-6 w-6 text-purple-600" />
            </div>
            <div className="flex-1">
              <h4 className="mb-1 text-sm font-semibold text-gray-900 sm:text-base">
                Отчёт по направлениям
              </h4>
              <span className="text-xs font-medium text-purple-600 sm:text-sm">Сформировать →</span>
            </div>
          </div>
        </button>
      </div>

      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-lg sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-base font-semibold text-gray-900">Архив отчётов</h4>
          </div>
          <div className="flex items-center gap-2">
          </div>
        </div>

        {reportsError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {reportsError}
          </div>
        )}

        {loadingSavedReport && (
          <div className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-sm text-indigo-700">
            Загружаем сохранённый отчёт…
          </div>
        )}

        {reportsLoading && reports.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-6 text-center text-sm text-gray-500">
            Загружаем сохранённые отчёты…
          </div>
        ) : reports.length > 0 ? (
          <ul className="divide-y divide-gray-100">
            {reports.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-gray-900">
                    {item.title || 'Без названия'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenSavedReport(item.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border-0 bg-transparent text-indigo-600 transition hover:text-indigo-700 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={
                      reportsLoading ||
                      loadingSavedReport ||
                      exportingReportId === item.id
                    }
                    aria-label="Открыть отчёт"
                    title="Открыть отчёт"
                  >
                    <Eye className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport(item.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border-0 bg-transparent text-emerald-600 transition hover:text-emerald-700 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={
                      reportsLoading ||
                      loadingSavedReport ||
                      exportingReportId === item.id
                    }
                    aria-label="Экспортировать отчёт"
                    title="Экспортировать отчёт"
                  >
                    <FileSpreadsheet className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteReport(item.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border-0 bg-transparent text-red-600 transition hover:text-red-700 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={reportsLoading || exportingReportId === item.id}
                    aria-label="Удалить отчёт"
                    title="Удалить отчёт"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-500">
            Пока нет сохранённых отчётов. Сформируйте отчёт и сохраните его для повторного использования.
          </div>
        )}
      </div>
    </div>
  );
};
