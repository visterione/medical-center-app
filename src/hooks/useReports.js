import { useCallback, useState } from 'react';
import { AUTH_API_URL } from '../config/api.config.js';

const jsonHeaders = { 'Content-Type': 'application/json' };

const parseResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  const text = await response.text();
  return { success: false, message: text };
};

export const useReports = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleError = useCallback((err) => {
    const message = err?.message || 'Не удалось выполнить операцию с отчётами';
    setError(message);
    return Promise.reject(err);
  }, []);

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`${AUTH_API_URL}/reports`);
      const data = await parseResponse(response);

      if (!response.ok || data.success === false) {
        throw new Error(data.message || `HTTP ${response.status}`);
      }

      setReports(Array.isArray(data.reports) ? data.reports : []);
      return data.reports || [];
    } catch (err) {
      return handleError(err);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  const createReport = useCallback(
    async (payload) => {
      try {
        setLoading(true);
        setError('');

        const response = await fetch(`${AUTH_API_URL}/reports`, {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify(payload),
        });

        const data = await parseResponse(response);
        if (!response.ok || data.success === false) {
          throw new Error(data.message || `HTTP ${response.status}`);
        }

        if (data.report) {
          setReports((prev) => {
            const existing = prev.filter((item) => item.id !== data.report.id);
            return [data.report, ...existing];
          });
        }

        return data.report;
      } catch (err) {
        return handleError(err);
      } finally {
        setLoading(false);
      }
    },
    [handleError]
  );

  const deleteReport = useCallback(
    async (reportId) => {
      try {
        setLoading(true);
        setError('');

        const response = await fetch(`${AUTH_API_URL}/reports/${reportId}`, {
          method: 'DELETE',
        });
        const data = await parseResponse(response);

        if (!response.ok || data.success === false) {
          throw new Error(data.message || `HTTP ${response.status}`);
        }

        setReports((prev) => prev.filter((item) => item.id !== reportId));
        return true;
      } catch (err) {
        return handleError(err);
      } finally {
        setLoading(false);
      }
    },
    [handleError]
  );

  const getReport = useCallback(
    async (reportId) => {
      try {
        setError('');

        const response = await fetch(`${AUTH_API_URL}/reports/${reportId}`);
        const data = await parseResponse(response);

        if (!response.ok || data.success === false) {
          throw new Error(data.message || `HTTP ${response.status}`);
        }

        return data.report;
      } catch (err) {
        return handleError(err);
      }
    },
    [handleError]
  );

  return {
    reports,
    loading,
    error,
    setError,
    loadReports,
    createReport,
    deleteReport,
    getReport,
  };
};

