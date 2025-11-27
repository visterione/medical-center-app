import { useState, useMemo } from 'react';
import { AUTH_API_URL } from '../config/api.config.js';

const SERVICE_CONFIRM_STORAGE_KEY = 'confirmedAppointmentServices';
const LEGACY_CONFIRM_STORAGE_KEY = 'confirmedAppointments';

const hasLocalStorage = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const safeReadStorage = (key) => {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const safeWriteStorage = (key, value) => {
  if (!hasLocalStorage()) return;
  if (!value || (typeof value === 'object' && Object.keys(value).length === 0)) {
    window.localStorage.removeItem(key);
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
};

const readServiceConfirmationMap = () => {
  const parsed = safeReadStorage(SERVICE_CONFIRM_STORAGE_KEY);
  return parsed && typeof parsed === 'object' ? parsed : {};
};

const writeServiceConfirmationMap = (map) => {
  safeWriteStorage(SERVICE_CONFIRM_STORAGE_KEY, map);
};

const readLegacyConfirmationMap = () => {
  const parsed = safeReadStorage(LEGACY_CONFIRM_STORAGE_KEY);
  return parsed && typeof parsed === 'object' ? parsed : {};
};

const clearLegacyConfirmationMap = () => {
  if (!hasLocalStorage()) return;
  window.localStorage.removeItem(LEGACY_CONFIRM_STORAGE_KEY);
};

const getAppointmentStorageKey = (appointmentOrId) => {
  if (typeof appointmentOrId === 'object' && appointmentOrId !== null) {
    const obj = appointmentOrId;
    return String(obj.id ?? obj.appointmentId ?? '');
  }
  if (appointmentOrId === undefined || appointmentOrId === null) return '';
  return String(appointmentOrId);
};

const buildServiceLocalKey = (service, idx = 0) => {
  if (!service) return `svc-${idx}`;
  const candidate =
    service.localServiceId ??
    service.service_id ??
    service.serviceId ??
    service.id ??
    service.code;
  if (candidate !== undefined && candidate !== null && candidate !== '') {
    return String(candidate);
  }
  const suffix = service.title ? service.title.toString().slice(0, 10) : 'svc';
  return `${suffix}-${idx}`;
};

const computeStatusFromServices = (services) => {
  if (!Array.isArray(services) || services.length === 0) return 'created';
  return services.every((service) => service.confirmed) ? 'confirmed' : 'created';
};

const stripServiceMeta = (services = []) => (
  services.map(({ confirmed, localServiceId, ...rest }) => rest)
);

const normalizeAppointmentsPayload = (rows) => {
  const confirmedMap = readServiceConfirmationMap();
  const legacyMap = readLegacyConfirmationMap();
  let mapChanged = false;
  let legacyMigrated = false;

  const normalized = (rows || []).map((row) => {
    const appointmentKey = getAppointmentStorageKey(row);
    const rawServices = Array.isArray(row?.services) ? row.services : [];
    const storedMap = (confirmedMap[appointmentKey] && typeof confirmedMap[appointmentKey] === 'object')
      ? confirmedMap[appointmentKey]
      : {};
    const hasStoredConfirmations = Object.keys(storedMap).length > 0;
    const shouldForceConfirmAll =
      !hasStoredConfirmations &&
      rawServices.length > 0 &&
      (row?.status === 'confirmed' || legacyMap?.[appointmentKey]);

    const services = rawServices.map((service, idx) => {
      const localServiceId = buildServiceLocalKey(service, idx);
      const confirmed = shouldForceConfirmAll ? true : !!storedMap[localServiceId];
      return { ...service, localServiceId, confirmed };
    });

    if (shouldForceConfirmAll) {
      confirmedMap[appointmentKey] = services.reduce((acc, svc) => {
        acc[svc.localServiceId] = true;
        return acc;
      }, {});
      mapChanged = true;
      if (legacyMap?.[appointmentKey]) {
        legacyMigrated = true;
      }
    }

    const status = computeStatusFromServices(services);

    return { ...row, services, status };
  });

  if (mapChanged) {
    writeServiceConfirmationMap(confirmedMap);
  }
  if (legacyMigrated) {
    clearLegacyConfirmationMap();
  }

  return normalized;
};

const setLocalServiceConfirmation = (appointmentId, serviceKey, nextState) => {
  const appointmentKey = getAppointmentStorageKey(appointmentId);
  if (!appointmentKey || !serviceKey) return;

  const map = readServiceConfirmationMap();
  const entry = (map[appointmentKey] && typeof map[appointmentKey] === 'object') ? { ...map[appointmentKey] } : {};
  let changed = false;

  if (nextState) {
    if (!entry[serviceKey]) {
      entry[serviceKey] = true;
      map[appointmentKey] = entry;
      changed = true;
    }
  } else if (entry[serviceKey]) {
    delete entry[serviceKey];
    changed = true;
    if (Object.keys(entry).length === 0) {
      delete map[appointmentKey];
    } else {
      map[appointmentKey] = entry;
    }
  }

  if (changed) {
    writeServiceConfirmationMap(map);
  }
};

const clearLocalAppointmentConfirmations = (appointmentId) => {
  const appointmentKey = getAppointmentStorageKey(appointmentId);
  if (!appointmentKey) return;
  const map = readServiceConfirmationMap();
  if (map[appointmentKey]) {
    delete map[appointmentKey];
    writeServiceConfirmationMap(map);
  }
};

export const useAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAppointments = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${AUTH_API_URL}/appointments`);
      const data = await res.json();
      if (data.success) {
        const normalized = normalizeAppointmentsPayload(data.appointments || []);
        setAppointments(normalized);
      }
    } catch (err) {
      console.error('Ошибка загрузки списка записей:', err);
      setError('Не удалось загрузить список записей: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const createAppointment = async (appointmentData) => {
    try {
      setLoading(true);
      const res = await fetch(`${AUTH_API_URL}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appointmentData)
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.message);

      await loadAppointments();
      return data.appointment;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const deleteAppointment = async (appointmentId) => {
    try {
      setLoading(true);
      const res = await fetch(`${AUTH_API_URL}/appointments/${appointmentId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);

      setAppointments((prev) => prev.filter((a) => a.id !== appointmentId));
      clearLocalAppointmentConfirmations(appointmentId);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const persistAppointmentStatus = async (appointmentId, nextStatus, snapshot) => {
    if (!appointmentId || !nextStatus) return;

    const tryRequest = async (url, options) => {
      try {
        const res = await fetch(url, options);
        const ct = res.headers.get('content-type') || '';
        let payload = null;
        if (ct.includes('application/json')) {
          try { payload = await res.json(); } catch {}
        } else {
          try { payload = await res.text(); } catch {}
        }
        return { ok: res.ok, status: res.status, payload };
      } catch (err) {
        return { ok: false, status: 0, payload: err };
      }
    };

    const sanitizedSnapshot = snapshot
      ? { ...snapshot, status: nextStatus, services: stripServiceMeta(snapshot.services) }
      : null;

    const jsonHeaders = { 'Content-Type': 'application/json' };
    const actionSuffix = nextStatus === 'confirmed' ? 'confirm' : 'unconfirm';

    const steps = [
      {
        url: `${AUTH_API_URL}/appointments/${appointmentId}`,
        options: { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ status: nextStatus }) }
      },
      {
        url: `${AUTH_API_URL}/appointments/${appointmentId}/${actionSuffix}`,
        options: { method: 'POST', headers: jsonHeaders }
      },
      {
        url: `${AUTH_API_URL}/appointments/${actionSuffix}`,
        options: { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ appointmentId }) }
      }
    ];

    if (sanitizedSnapshot) {
      steps.push({
        url: `${AUTH_API_URL}/appointments/${appointmentId}`,
        options: { method: 'PUT', headers: jsonHeaders, body: JSON.stringify(sanitizedSnapshot) }
      });
    }

    for (const step of steps) {
      const result = await tryRequest(step.url, step.options);
      if (result.ok) return;
      if (result.status !== 404) break;
    }

    console.warn('Appointment status endpoint unavailable, kept local confirmation state');
  };

  const setServiceConfirmation = async (appointmentId, serviceKey, shouldConfirm) => {
    if (!appointmentId || !serviceKey) return;

    const appointmentKey = getAppointmentStorageKey(appointmentId);
    const current = appointments.find((apt) => getAppointmentStorageKey(apt) === appointmentKey);

    setLocalServiceConfirmation(appointmentId, serviceKey, shouldConfirm);

    if (!current) {
      return;
    }

    const updatedServices = current.services.map((service, idx) => {
      const localServiceId = service.localServiceId || buildServiceLocalKey(service, idx);
      if (localServiceId !== serviceKey) {
        return service.localServiceId ? service : { ...service, localServiceId };
      }
      if (service.confirmed === shouldConfirm && service.localServiceId) {
        return service;
      }
      return { ...service, localServiceId, confirmed: shouldConfirm };
    });

    const nextStatus = computeStatusFromServices(updatedServices);

    setAppointments((prev) =>
      prev.map((apt) =>
        getAppointmentStorageKey(apt) === appointmentKey
          ? { ...apt, services: updatedServices, status: nextStatus }
          : apt
      )
    );

    if (current.status !== nextStatus) {
      try {
        await persistAppointmentStatus(appointmentId, nextStatus, {
          ...current,
          services: updatedServices,
        });
      } catch (err) {
        console.warn('Failed to sync appointment status with backend', err);
      }
    }
  };

  const appointmentCreators = useMemo(() => {
    return Array.from(new Set(appointments.map((a) => a.createdBy || '')))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'ru'));
  }, [appointments]);

  return {
    appointments,
    loading,
    error,
    setError,
    loadAppointments,
    createAppointment,
    deleteAppointment,
    setServiceConfirmation,
    appointmentCreators,
  };
};
