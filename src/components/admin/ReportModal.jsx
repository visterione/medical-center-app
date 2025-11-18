import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import { ReportService } from '../../services/report.service';
import { ApiService } from '../../services/api.service';
import { useUsers } from '../../hooks/useUsers';

const REPORT_TITLES = {
  period: 'Отчёт по периоду',
  services: 'Отчёт по направлениям',
};

const formatCurrency = (value) => {
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    return `${numeric.toLocaleString('ru-RU')} ₽`;
  }
  return value ?? '—';
};

const formatDateTime = (value) => {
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

const formatDateOnly = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      const [year, month, day] = String(value).split('-');
      return `${day}.${month}.${year}`;
    }
    return String(value);
  }
  return parsed.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatDateRange = (from, to) => {
  if (!from && !to) return '—';
  const formattedFrom = from ? formatDateOnly(from) : '—';
  const formattedTo = to ? formatDateOnly(to) : '—';
  return `${formattedFrom} - ${formattedTo}`;
};

const EXCLUDED_DIRECTIONS = [
  'Альфа Kids',
  'Альфа ПРОФ',
  'Анализы Анализы Инвитро',
  'Анестезия',
  'Профилактика',
  'Живая очередь',
  'АЛЬФА',
  'ТОВАРЫ',
  'Стоматология Смайл',
];

const EXCLUDED_DIRECTIONS_SET = new Set(
  EXCLUDED_DIRECTIONS.map((title) => title.trim().toLowerCase())
);

const shouldExcludeDirection = (title = '') => {
  if (!title || !title.trim()) {
    return false;
  }
  return EXCLUDED_DIRECTIONS_SET.has(title.trim().toLowerCase());
};

const TypeaheadInput = ({ value, onChange, options, placeholder, multiple = false }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const normalizedValue = useMemo(() => {
    if (multiple) {
      return Array.isArray(value) ? value : [];
    }
    return value ?? '';
  }, [multiple, value]);

  const filteredOptions = useMemo(() => {
    const lookup = query.trim().toLowerCase();
    return options
      .filter((option) => {
        if (!option) return false;
        const selected = multiple
          ? normalizedValue.includes(option)
          : normalizedValue === option;
        if (selected) return false;
        if (!lookup) return true;
        return option.toLowerCase().includes(lookup);
      })
      .slice(0, 12);
  }, [multiple, normalizedValue, options, query]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (option) => {
    if (!option) return;
    if (multiple) {
      if (normalizedValue.includes(option)) return;
      onChange([...normalizedValue, option]);
      setQuery('');
      setOpen(true);
      return;
    }
    onChange(option);
    setQuery('');
    setOpen(false);
  };

  const handleRemove = (option) => {
    if (!multiple) return;
    onChange(normalizedValue.filter((item) => item !== option));
  };

  const handleClear = () => {
    if (multiple) {
      onChange([]);
    } else {
      onChange('');
    }
    setQuery('');
  };

  if (multiple) {
    return (
      <div ref={containerRef} className="relative">
        <div
          className={`flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 text-sm ${
            open ? 'border-indigo-500 ring-1 ring-indigo-200' : 'border-gray-300'
          }`}
        >
          {normalizedValue.map((item) => (
            <span
              key={item}
              className="flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700"
            >
              {item}
              <button
                type="button"
                onClick={() => handleRemove(item)}
                className="text-xs text-indigo-500 transition hover:text-indigo-700"
                aria-label={`Удалить ${item}`}
              >
                &times;
              </button>
            </span>
          ))}
          <input
            className="flex-1 min-w-[6rem] border-none bg-transparent py-1 text-sm outline-none"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              setOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Backspace' && !query && normalizedValue.length > 0) {
                handleRemove(normalizedValue[normalizedValue.length - 1]);
              }
              if (event.key === 'Enter' && filteredOptions[0]) {
                event.preventDefault();
                handleSelect(filteredOptions[0]);
              }
            }}
            placeholder={normalizedValue.length === 0 ? placeholder : ''}
          />
          {normalizedValue.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="ml-auto text-xs text-gray-400 transition hover:text-gray-600"
              aria-label="Очистить выбранных врачей"
            >
              Очистить
            </button>
          )}
        </div>
        {open && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <button
                  type="button"
                  key={option}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    handleSelect(option);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-indigo-50"
                >
                  {option}
                </button>
              ))
            ) : (
              <div className="px-3 py-2 text-sm text-gray-500">
                Нет совпадений
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const displayValue = open ? query : normalizedValue;

  return (
    <div ref={containerRef} className="relative">
      <div
        className={`flex items-center rounded-lg border px-2 py-1 text-sm ${
          open ? 'border-indigo-500 ring-1 ring-indigo-200' : 'border-gray-300'
        }`}
      >
        <input
          className="flex-1 border-none bg-transparent py-1 text-sm outline-none"
          value={displayValue}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery(normalizedValue);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && filteredOptions[0]) {
              event.preventDefault();
              handleSelect(filteredOptions[0]);
            }
          }}
          placeholder={normalizedValue ? '' : placeholder}
        />
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                type="button"
                key={option}
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleSelect(option);
                }}
                className="block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-indigo-50"
              >
                {option}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-gray-500">
              Нет совпадений
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const renderSnapshotValue = (value, column) => {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-gray-400">—</span>;
    }
    return (
      <ul className="list-disc space-y-1 pl-4 text-left">
        {value.map((item, index) => (
          <li key={`${item}-${index}`} className="text-gray-800">
            {item}
          </li>
        ))}
      </ul>
    );
  }

  if (value === null || value === undefined || value === '') {
    return <span className="text-gray-400">—</span>;
  }

  if (column?.currency) {
    return <span>{formatCurrency(value)}</span>;
  }

  return <span>{String(value)}</span>;
};

export const SavedReportView = ({ report, onBack, onDelete }) => {
  if (!report) return null;

  const snapshot = report.payload || {};
  const columns = Array.isArray(snapshot.columns) ? snapshot.columns : [];
  const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
  const totals = snapshot.totals || {};
  const filters = snapshot.filters || {};
  const meta = snapshot.meta || {};

  const directionTitle = filters.directionTitle || '';
  const dateFrom = filters.dateFrom || report.dateFrom || '';
  const dateTo = filters.dateTo || report.dateTo || '';
  const notes = meta.notes || '';
  const generatedAt = snapshot.generatedAt || report.updatedAt || report.createdAt;
  const isPeriodReport = report.type === 'period';
  const isServicesReport = report.type === 'services';

  const infoItems = [
    {
      key: 'type',
      label: 'Тип отчёта',
      value: REPORT_TITLES[report.type] || report.type || '—',
    },
    {
      key: 'period',
      label: 'Период',
      value: formatDateRange(dateFrom, dateTo),
    },
  ];

  const showCreated = !isPeriodReport && !isServicesReport;
  if (showCreated) {
    infoItems.push({
      key: 'created',
      label: 'Создан',
      value: formatDateTime(report.createdAt),
    });
  }

  const handleDelete = () => {
    if (typeof onDelete === 'function') {
      onDelete(report.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center justify-center rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 sm:w-auto"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          
        </button>
        <div className="flex flex-col items-center gap-1 text-center sm:items-end sm:text-right">
          <h3 className="text-lg font-bold text-gray-800 sm:text-xl">
            {report.title || REPORT_TITLES[report.type] || 'Сохранённый отчёт'}
          </h3>
          <p className="text-xs text-gray-500 sm:text-sm">
            {formatDateTime(generatedAt)}
          </p>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-lg sm:p-6">
        <div className="grid grid-cols-1 gap-3 text-sm text-gray-700 sm:grid-cols-2 md:grid-cols-3">
          {infoItems.map((item) => (
            <div key={item.key}>
              <span className="text-xs uppercase text-gray-400">{item.label}</span>
              <p className="font-medium text-gray-800">{item.value}</p>
            </div>
          ))}
        </div>

        {notes && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {notes}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-gray-200">
          {rows.length > 0 && columns.length > 0 ? (
            <table className="min-w-full text-xs sm:text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} className="px-3 py-2 text-center font-semibold">
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((column) => {
                      const alignClass =
                        column.align === 'center'
                          ? 'text-center'
                          : column.align === 'right'
                          ? 'text-right'
                          : 'text-left';
                      const value = row && typeof row === 'object'
                        ? (row.data && column.key in row.data ? row.data[column.key] : row[column.key])
                        : null;
                      return (
                        <td
                          key={`${row.id}-${column.key}`}
                          className={`px-3 py-2 align-top text-gray-800 ${alignClass}`}
                        >
                          {renderSnapshotValue(value, column)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="py-6 text-center text-sm text-gray-500">
              Данные отчёта недоступны.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const getServiceDirection = (service) => {
  if (!service) return '';

  if (service.category && typeof service.category === 'object') {
    const title = service.category.title ?? service.category.name ?? '';
    if (typeof title === 'string' && title.trim()) {
      return title.trim();
    }
  }

  const raw =
    service.category_title ??
    service.categoryTitle ??
    service.categoryName ??
    service.category ??
    '';

  return typeof raw === 'string' ? raw.trim() : '';
};

const normalizeKeyPart = (value) => {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
};

const parseNumberLikeValue = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const normalized = value
      .replace(/\u00A0/g, ' ')
      .replace(/\s+/g, '')
      .replace(/[^0-9,.-]/g, '')
      .replace(/,/g, '.');
    if (
      !normalized ||
      normalized === '-' ||
      normalized === '.' ||
      normalized === '-.' ||
      normalized === '.-'
    ) {
      return null;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const getServiceQuantity = (service) => {
  if (!service || typeof service !== 'object') return 1;
  const quantityFields = ['quantity', 'count', 'qty', 'amount', 'units'];
  for (const field of quantityFields) {
    if (Object.prototype.hasOwnProperty.call(service, field)) {
      const parsed = parseNumberLikeValue(service[field]);
      if (parsed !== null && parsed > 0) {
        return parsed;
      }
    }
  }
  return 1;
};

const getServiceRevenue = (service) => {
  const priceValue = parseNumberLikeValue(
    service?.price ?? service?.cost ?? service?.sum ?? service?.amount
  );
  if (priceValue === null) return 0;
  const quantity = getServiceQuantity(service);
  return priceValue * quantity;
};

const extractBonusValue = (source) => {
  if (!source || typeof source !== 'object') return 0;
  const fields = ['bonus', 'bonus_value', 'bonusValue', 'doctor_bonus', 'doctorBonus'];
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      const parsed = parseNumberLikeValue(source[field]);
      if (parsed !== null) {
        return parsed;
      }
    }
  }
  return 0;
};

const buildReportContent = (type, data, options = {}) => {
  switch (type) {
    case 'services': {
      const users = Array.isArray(options.users) ? options.users : [];
      const directionCatalog = Array.isArray(options.directionCatalog) ? options.directionCatalog : [];
      const directions = [];
      const directionMap = new Map();

      const registerDirection = (title) => {
        const safeTitle = (title || '').trim();
        if (shouldExcludeDirection(safeTitle)) {
          return null;
        }
        const label = safeTitle || 'Без направления';
        const key = `direction:${normalizeKeyPart(label) || 'no-direction'}`;
        if (directionMap.has(key)) {
          return directionMap.get(key);
        }
        const meta = { key, label };
        directionMap.set(key, meta);
        directions.push(meta);
        return meta;
      };

      directionCatalog.forEach((item) => {
        if (item && item.title) {
          registerDirection(item.title);
        }
      });

      const rows = [];
      const rowLookup = new Map();

      const registerUserRow = (user, fallbackLabel = '') => {
        const rowIndex = rows.length;
        const fio = (user?.name || fallbackLabel || '').trim() || user?.login || '—';
        const row = {
          id: user?.id ? `user:${user.id}` : `user:${rowIndex}`,
          fio,
          workplace: (user?.workplace || '').trim() || '—',
          bonus: 0,
          total: 0,
          __directions: {},
        };
        rows.push(row);

        const keys = [
          user?.id !== undefined && user?.id !== null ? `id:${user.id}` : null,
          user?.login ? `login:${normalizeKeyPart(user.login)}` : null,
          user?.name ? `name:${normalizeKeyPart(user.name)}` : null,
        ];
        keys.forEach((key) => {
          if (key) {
            rowLookup.set(key, row);
          }
        });
        return row;
      };

      users.forEach((user, index) => {
        registerUserRow(user, `Пользователь ${index + 1}`);
      });

      let fallbackCounter = 1;
      const resolveRowForAppointment = (appointment) => {
        const loginKey = appointment?.createdByLogin
          ? `login:${normalizeKeyPart(appointment.createdByLogin)}`
          : null;
        const nameKey = appointment?.createdBy
          ? `name:${normalizeKeyPart(appointment.createdBy)}`
          : null;

        if (loginKey && rowLookup.has(loginKey)) return rowLookup.get(loginKey);
        if (nameKey && rowLookup.has(nameKey)) return rowLookup.get(nameKey);

        const syntheticUser = {
          name:
            (appointment?.createdBy || appointment?.createdByLogin || '').trim() ||
            `Без имени ${fallbackCounter}`,
          login: appointment?.createdByLogin || '',
          workplace: '',
        };
        fallbackCounter += 1;
        const row = registerUserRow(syntheticUser, syntheticUser.name);
        if (loginKey) rowLookup.set(loginKey, row);
        if (nameKey) rowLookup.set(nameKey, row);
        return row;
      };

      data.forEach((appointment) => {
        const targetRow = resolveRowForAppointment(appointment);
        const services = Array.isArray(appointment?.services) ? appointment.services : [];
        let bonusAccumulator = 0;

        services.forEach((service) => {
          const directionTitle = getServiceDirection(service);
          const meta = registerDirection(directionTitle);
          const quantity = getServiceQuantity(service);
          if (!meta || quantity === 0) return;

          targetRow.__directions[meta.key] =
            (targetRow.__directions[meta.key] || 0) + quantity;

          const revenue = getServiceRevenue(service);
          if (revenue) {
            targetRow.total += revenue;
          }

          const serviceBonus = extractBonusValue(service);
          if (serviceBonus) {
            bonusAccumulator += serviceBonus;
          }
        });

        if (bonusAccumulator === 0) {
          bonusAccumulator = extractBonusValue(appointment);
        }

        if (bonusAccumulator) {
          targetRow.bonus += bonusAccumulator;
        }
      });

      if (directions.length > 0) {
        directions.sort((a, b) => a.label.localeCompare(b.label, 'ru'));
      }

      const finalRows = rows
        .map((row, index) => {
          const directionValues = directions.reduce((acc, meta) => {
            acc[meta.key] = Number(row.__directions[meta.key] || 0);
            return acc;
          }, {});
          return {
            id: row.id || `row-${index}`,
            fio: row.fio,
            workplace: row.workplace,
            bonus: row.bonus,
            total: row.total,
            ...directionValues,
          };
        })
        .sort((a, b) => a.fio.localeCompare(b.fio, 'ru'));

      const rowsWithActivity =
        directions.length === 0
          ? finalRows
          : finalRows.filter((row) =>
              directions.some((meta) => Number(row[meta.key] || 0) > 0)
            );

      const directionTotals = directions.map((meta) => ({
        meta,
        total: rowsWithActivity.reduce((sum, row) => sum + (Number(row[meta.key]) || 0), 0),
      }));
      const visibleDirections = directionTotals
        .filter((item) => item.total > 0)
        .map((item) => item.meta);

      return {
        columns: [
          { key: 'fio', label: 'ФИО', align: 'left', wrap: true },
          { key: 'workplace', label: 'ЛПУ', align: 'left', wrap: true },
          ...visibleDirections.map((meta) => ({
            key: meta.key,
            label: meta.label,
            align: 'center',
          })),
        ],
        rows: rowsWithActivity,
        totals: {
          items: rowsWithActivity.length,
          bonus: rowsWithActivity.reduce((sum, row) => sum + (row.bonus || 0), 0),
          revenue: rowsWithActivity.reduce((sum, row) => sum + (row.total || 0), 0),
          directionsByType: visibleDirections.reduce((acc, meta) => {
            acc[meta.key] = rowsWithActivity.reduce(
              (sum, row) => sum + (row[meta.key] || 0),
              0
            );
            return acc;
          }, {}),
        },
      };
    }
    case 'operators': {
      const byOperator = data.reduce((accumulator, appointment) => {
        const key = appointment.createdBy || 'Не указано';
        if (!accumulator[key]) {
          accumulator[key] = { appointments: 0, services: 0, revenue: 0 };
        }
        accumulator[key].appointments += 1;
        accumulator[key].services += (appointment.services || []).length;
        accumulator[key].revenue += (appointment.services || []).reduce(
          (sum, service) => sum + (Number(service.price) || 0),
          0
        );
        return accumulator;
      }, {});

      const rows = Object.entries(byOperator)
        .map(([operator, stats]) => ({
          id: operator,
          operator,
          appointments: stats.appointments,
          services: stats.services,
          revenue: stats.revenue,
          average: stats.appointments ? stats.revenue / stats.appointments : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue);

      return {
        columns: [
          { key: 'operator', label: 'Оператор', align: 'left', wrap: true },
          { key: 'appointments', label: 'Приёмов', align: 'center' },
          { key: 'services', label: 'Услуг', align: 'center' },
          { key: 'revenue', label: 'Выручка, ₽', align: 'right', currency: true },
          { key: 'average', label: 'Средний чек, ₽', align: 'right', currency: true },
        ],
        rows,
        totals: {
          items: rows.length,
          appointments: rows.reduce((sum, row) => sum + row.appointments, 0),
          services: rows.reduce((sum, row) => sum + row.services, 0),
          revenue: rows.reduce((sum, row) => sum + row.revenue, 0),
        },
      };
    }
    case 'patients': {
      const rows = data.map((appointment, index) => {
        const fullName = [
          appointment.patientData?.lastName,
          appointment.patientData?.firstName,
          appointment.patientData?.thirdName,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();

        const revenue = (appointment.services || []).reduce(
          (sum, service) => sum + (Number(service.price) || 0),
          0
        );

        return {
          id: appointment.id ?? appointment.appointmentId ?? index,
          patient: fullName || 'Не указано',
          visitDate: new Date(appointment.createdAt).toLocaleString('ru-RU'),
          appointmentId: appointment.appointmentId || '—',
          services: (appointment.services || []).length,
          revenue,
          creator: appointment.createdBy || 'Не указано',
        };
      });

      return {
        columns: [
          { key: 'patient', label: 'Пациент', align: 'left', wrap: true },
          { key: 'visitDate', label: 'Дата визита', align: 'left' },
          { key: 'appointmentId', label: 'ID', align: 'center' },
          { key: 'services', label: 'Услуг', align: 'center' },
          { key: 'revenue', label: 'Выручка, ₽', align: 'right', currency: true },
          { key: 'creator', label: 'Создал', align: 'left', wrap: true },
        ],
        rows,
        totals: {
          items: rows.length,
          services: rows.reduce((sum, row) => sum + row.services, 0),
          revenue: rows.reduce((sum, row) => sum + row.revenue, 0),
        },
      };
    }
    case 'period':
    default: {
      const rows = data.map((appointment, index) => {
        const fullName = [
          appointment.patientData?.lastName,
          appointment.patientData?.firstName,
          appointment.patientData?.thirdName,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();

        const services = (appointment.services || [])
          .map((service) => service.title)
          .filter(Boolean);

        const doctorNames = Array.from(
          new Set(
            (appointment.services || []).map(
              (service) =>
                service?.doctor?.name ||
                service?.doctor_name ||
                service?.doctorName ||
                ''
            )
          )
        ).filter(Boolean);

        const revenue = (appointment.services || []).reduce(
          (sum, service) => sum + (Number(service.price) || 0),
          0
        );
        const creatorFallback =
          (appointment.createdBy && appointment.createdBy.trim()) ||
          (appointment.createdByLogin && appointment.createdByLogin.trim()) ||
          '';
        const defaultDoctor = doctorNames[0] || creatorFallback;

        return {
          id: appointment.id ?? appointment.appointmentId ?? index,
          patient: fullName || 'Не указано',
          visitDate: new Date(appointment.createdAt).toLocaleString('ru-RU'),
          services,
          doctor: defaultDoctor || '',
          revenue,
          serviceCount: (appointment.services || []).length,
          bonus: '',
          referrer: '',
        };
      });

      return {
        columns: [
          { key: 'patient', label: 'Пациент', align: 'left', wrap: true },
          { key: 'visitDate', label: 'Дата визита', align: 'left' },
          { key: 'services', label: 'Услуги', align: 'left', type: 'services' },
          { key: 'doctor', label: 'Доктор', align: 'left', type: 'doctor' },
          { key: 'revenue', label: 'Стоимость', align: 'right', currency: true },
          { key: 'serviceCount', label: 'Кол-во услуг', align: 'center' },
          { key: 'bonus', label: 'Бонус врача', align: 'right', type: 'bonus' },
          { key: 'referrer', label: 'Отправитель', align: 'left', type: 'referrer' },
        ],
        rows,
        totals: {
          items: rows.length,
          services: rows.reduce((sum, row) => sum + row.serviceCount, 0),
          revenue: rows.reduce((sum, row) => sum + row.revenue, 0),
        },
      };
    }
  }
};

export const ReportView = ({ reportType, appointments, onBack, onSaveReport }) => {
  const today = new Date().toISOString().split('T')[0];
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const [reportDateFrom, setReportDateFrom] = useState(monthAgo);
  const [reportDateTo, setReportDateTo] = useState(today);
  const [edits, setEdits] = useState({});
  const [directionOptionsRaw, setDirectionOptionsRaw] = useState([]);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveNotes, setSaveNotes] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  const isPeriodReport = reportType === 'period';
  const isServicesReport = reportType === 'services';
  const isCompactReport = isPeriodReport || isServicesReport;

  useEffect(() => {
    if (!isServicesReport) return;

    let cancelled = false;

    const loadDirections = async () => {
      try {
        const data = await ApiService.getServiceCategories();
        if (cancelled) return;

        const normalized = Array.isArray(data)
          ? data
              .map((item) => {
                const title = (item?.title ?? item?.name ?? '').trim();
                if (!title) return null;
                return { title };
              })
              .filter(Boolean)
          : [];

        setDirectionOptionsRaw(normalized);
      } catch (error) {
        if (!cancelled) {
          console.error('Не удалось загрузить направления для отчётов:', error);
          setDirectionOptionsRaw([]);
        }
      }
    };

    loadDirections();

    return () => {
      cancelled = true;
    };
  }, [isServicesReport]);

  const rangeInvalid = useMemo(() => {
    if (!reportDateFrom || !reportDateTo) return true;
    return new Date(reportDateFrom) > new Date(reportDateTo);
  }, [reportDateFrom, reportDateTo]);

  const filteredAppointments = useMemo(() => {
    if (rangeInvalid) return [];
    return ReportService.filterAppointmentsByDateRange(
      appointments,
      reportDateFrom,
      reportDateTo
    );
  }, [appointments, reportDateFrom, reportDateTo, rangeInvalid]);

  const directionCatalog = useMemo(() => {
    if (!isServicesReport) return [];

    const byTitle = new Map();

    const registerTitle = (value) => {
      const title = (value || '').trim();
      if (!title || shouldExcludeDirection(title)) return;
      const key = title.toLocaleLowerCase('ru');
      if (!byTitle.has(key)) {
        byTitle.set(key, { title });
      }
    };

    directionOptionsRaw.forEach((item) => registerTitle(item?.title));

    filteredAppointments.forEach((appointment) => {
      (appointment.services || []).forEach((service) => {
        registerTitle(getServiceDirection(service));
      });
    });

    return Array.from(byTitle.values()).sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }, [directionOptionsRaw, filteredAppointments, isServicesReport]);

  const appointmentsForReport = useMemo(() => filteredAppointments, [filteredAppointments]);

  const { users } = useUsers();

  const canRenderTable = !rangeInvalid;

  const { columns, rows, totals } = useMemo(
    () => buildReportContent(reportType, appointmentsForReport, { users, directionCatalog }),
    [appointmentsForReport, directionCatalog, reportType, users]
  );

  const userOptions = useMemo(() => {
    const list = users.map((user) => {
      const trimmedName = (user?.name || '').trim();
      const value = trimmedName || user?.login || '';
      return value;
    });
    return Array.from(new Set(list.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [users]);

  const availableDoctors = useMemo(() => {
    return userOptions;
  }, [userOptions]);

  const availableReferrers = useMemo(() => {
    return userOptions;
  }, [userOptions]);

  const rowsForRender = useMemo(() => {
    if (!isPeriodReport) return rows;
    return rows.map((row) => {
      const stored = edits[row.id] || {};
      const hasDoctor = Object.prototype.hasOwnProperty.call(stored, 'doctor');
      const hasLegacyDoctors = Object.prototype.hasOwnProperty.call(stored, 'doctors');
      const hasBonus = Object.prototype.hasOwnProperty.call(stored, 'bonus');
      const hasReferrer = Object.prototype.hasOwnProperty.call(stored, 'referrer');

      let doctorState = row.doctor || '';
      if (hasDoctor) {
        doctorState = stored.doctor ?? '';
      } else if (hasLegacyDoctors) {
        const legacy = stored.doctors;
        doctorState = Array.isArray(legacy) ? legacy[0] || '' : '';
      }

      return {
        ...row,
        state: {
          doctor: doctorState,
          bonus: hasBonus ? stored.bonus : '',
          referrer: hasReferrer ? stored.referrer || '' : row.referrer || '',
        },
      };
    });
  }, [edits, isPeriodReport, rows]);

  const buildSnapshot = useCallback(
    (options = {}) => {
      const rowsSnapshot = rowsForRender.map((row) => {
        const rowState = row.state || { doctor: '', bonus: '', referrer: '' };
        const data = {};

        columns.forEach((column) => {
          let value;
          if (isPeriodReport) {
            if (column.key === 'services') {
              value = Array.isArray(row.services) ? row.services : [];
            } else if (column.key === 'doctor') {
              value = rowState.doctor ?? '';
            } else if (column.key === 'bonus') {
              value = rowState.bonus ?? '';
            } else if (column.key === 'referrer') {
              value = rowState.referrer ?? '';
            } else {
              value = row[column.key];
            }
          } else {
            value = row[column.key];
          }
          data[column.key] = value;
        });

        return { id: row.id, data };
      });

      return {
        type: reportType,
        generatedAt: new Date().toISOString(),
        filters: {
          dateFrom: reportDateFrom || '',
          dateTo: reportDateTo || '',
        },
        columns,
        rows: rowsSnapshot,
        totals,
        meta: {
          rowCount: rowsForRender.length,
          notes: options.notes || '',
          edits: isPeriodReport ? edits : undefined,
        },
      };
    },
    [
      columns,
      edits,
      isPeriodReport,
      reportDateFrom,
      reportDateTo,
      reportType,
      rowsForRender,
      totals,
    ]
  );

  const canSaveReport = useMemo(() => {
    return typeof onSaveReport === 'function' && !rangeInvalid && rowsForRender.length > 0;
  }, [onSaveReport, rangeInvalid, rowsForRender.length]);

  const openSaveModal = useCallback(() => {
    if (!canSaveReport) return;

    const parts = [];
    const title = REPORT_TITLES[reportType];
    if (title) parts.push(title);
    if (reportDateFrom && reportDateTo) {
      parts.push(`${reportDateFrom} - ${reportDateTo}`);
    }

    setSaveName(parts.join(' · ') || 'Отчёт');
    setSaveNotes('');
    setSaveError('');
    setSaveModalOpen(true);
  }, [canSaveReport, reportDateFrom, reportDateTo, reportType]);

  const closeSaveModal = useCallback(() => {
    if (savingReport) return;
    setSaveModalOpen(false);
    setSaveError('');
  }, [savingReport]);

  const handleConfirmSave = useCallback(async () => {
    if (!canSaveReport || typeof onSaveReport !== 'function') return;

    const trimmedName = saveName.trim();
    if (!trimmedName) {
      setSaveError('Укажите название отчёта');
      return;
    }

    try {
      setSavingReport(true);
      setSaveError('');

      const snapshot = buildSnapshot({ notes: saveNotes.trim() });
      await onSaveReport({
        title: trimmedName,
        type: reportType,
        dateFrom: reportDateFrom || '',
        dateTo: reportDateTo || '',
        filters: {
          dateFrom: reportDateFrom || '',
          dateTo: reportDateTo || '',
        },
        payload: snapshot,
      });

      setSaveModalOpen(false);
      setSaveName('');
      setSaveNotes('');
    } catch (error) {
      setSaveError(error?.message || 'Не удалось сохранить отчёт');
    } finally {
      setSavingReport(false);
    }
  }, [
    buildSnapshot,
    canSaveReport,
    onSaveReport,
    reportDateFrom,
    reportDateTo,
    reportType,
    saveName,
    saveNotes,
  ]);

  const handleRowUpdate = (row, patch) => {
    if (!row || !row.id) return;
    if (!isPeriodReport) return;

    const normalizedPatch = { ...patch };
    if ('doctor' in normalizedPatch && Array.isArray(normalizedPatch.doctor)) {
      normalizedPatch.doctor = normalizedPatch.doctor[0] || '';
    }

    setEdits((prev) => {
      const current = prev[row.id] || {};
      const nextRow = { ...current, ...normalizedPatch };
      delete nextRow.doctors;
      const defaults = {
        doctor: row.doctor || '',
        bonus: '',
        referrer: row.referrer || '',
      };

      const cleaned = { ...nextRow };
      if ('doctor' in cleaned) {
        const doctorValue = cleaned.doctor ?? '';
        if (!doctorValue || doctorValue === defaults.doctor) {
          delete cleaned.doctor;
        }
      }
      if ('bonus' in cleaned) {
        const bonusValue = cleaned.bonus ?? '';
        if (bonusValue === '' || bonusValue === null) {
          delete cleaned.bonus;
        }
      }
      if ('referrer' in cleaned) {
        const refValue = cleaned.referrer ?? '';
        if (!refValue || refValue === defaults.referrer) {
          delete cleaned.referrer;
        }
      }

      const next = { ...prev };
      if (Object.keys(cleaned).length === 0) {
        delete next[row.id];
      } else {
        next[row.id] = cleaned;
      }
      return next;
    });
  };

  const renderCell = (row, column) => {
    if (isPeriodReport) {
      const rowState = row.state || { doctor: '', bonus: '', referrer: '' };
    if (column.key === 'services') {
      const items = Array.isArray(row.services) ? row.services : [];
      return items.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-left">
          {items.map((service) => (
            <li key={service} className="text-gray-800">
              {service}
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-gray-400">Нет услуг</span>
      );
    }
    if (column.key === 'doctor') {
      const options = Array.from(new Set([...availableDoctors, rowState.doctor].filter(Boolean)));
      return (
        <TypeaheadInput
          value={rowState.doctor}
          onChange={(value) => handleRowUpdate(row, { doctor: value })}
          options={options}
          placeholder=""
        />
      );
    }
    if (column.key === 'bonus') {
      return (
        <input
          type="text"
          className="w-full rounded-lg border border-gray-300 px-2 py-1 text-right text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-200"
          value={rowState.bonus ?? ''}
          onChange={(event) => handleRowUpdate(row, { bonus: event.target.value })}
          placeholder=""
        />
      );
    }
    if (column.key === 'referrer') {
      const options = Array.from(new Set([...availableReferrers, rowState.referrer].filter(Boolean)));
      return (
        <TypeaheadInput
          value={rowState.referrer}
          onChange={(value) => handleRowUpdate(row, { referrer: value })}
          options={options}
          placeholder=""
        />
      );
    }
  }

    const rawValue = row[column.key];
    if (column.currency) {
      return <span>{formatCurrency(rawValue)}</span>;
    }
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return <span className="text-gray-400">—</span>;
    }
    return <span>{rawValue}</span>;
  };

  return (
    <>
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700 sm:w-auto"
          >
            <ArrowLeft className="mr-2 h-4 w-4" /></button>
          <h3 className="text-center text-lg font-bold text-gray-800 sm:text-left sm:text-xl">
            {REPORT_TITLES[reportType] || 'Отчёт'}
          </h3>
        </div>
        {typeof onSaveReport === 'function' && (
          <button
            type="button"
            onClick={openSaveModal}
            disabled={!canSaveReport || savingReport}
            className="inline-flex h-10 w-10 items-center justify-center text-indigo-600 transition hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:text-indigo-300"
            aria-label={savingReport ? 'Сохраняем отчёт' : 'Сохранить отчёт'}
            title={savingReport ? 'Сохраняем отчёт' : 'Сохранить отчёт'}
          >
            <Save className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="space-y-6 rounded-xl border border-gray-100 bg-white p-4 shadow-lg sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-medium text-gray-700 sm:text-sm">
              Дата начала
            </label>
            <input
              type="date"
              value={reportDateFrom}
              onChange={(event) => setReportDateFrom(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-200"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-gray-700 sm:text-sm">
              Дата окончания
            </label>
            <input
              type="date"
              value={reportDateTo}
              onChange={(event) => setReportDateTo(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-200"
            />
          </div>
        </div>

        {rangeInvalid && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            Дата окончания должна быть позже даты начала.
          </div>
        )}

        {canRenderTable && (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            {rowsForRender.length > 0 ? (
              <table className={`min-w-full text-xs${isCompactReport ? '' : ' sm:text-sm'}`}>
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column.key}
                        className="px-3 py-2 text-center font-semibold"
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {rowsForRender.map((row) => (
                    <tr key={row.id}>
                      {columns.map((column) => {
                        const alignClass =
                          column.align === 'center'
                            ? 'text-center'
                            : column.align === 'right'
                              ? 'text-right'
                              : 'text-left';
                        return (
                          <td
                            key={`${row.id}-${column.key}`}
                            className={`px-3 py-2 align-top text-gray-800 ${alignClass}`}
                          >
                            {renderCell(row, column)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-6 text-center text-sm text-gray-500">
                Нет данных для отображения за выбранный период.
              </div>
            )}
          </div>
        )}
      </div>
    </div>

    {saveModalOpen && (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-gray-900/40 px-4 py-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <h4 className="text-lg font-semibold text-gray-900">Сохранение отчёта</h4>
          <p className="mt-1 text-sm текст-gray-500">
            Укажите название и при необходимости добавьте комментарий.
          </p>
          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Название отчёта</label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                value={saveName}
                onChange={(event) => setSaveName(event.target.value)}
                disabled={savingReport}
                placeholder="Например: Отчёт за неделю"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Комментарий</label>
              <textarea
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                value={saveNotes}
                onChange={(event) => setSaveNotes(event.target.value)}
                disabled={savingReport}
                placeholder=""
              />
            </div>
            {saveError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {saveError}
              </div>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={closeSaveModal}
              className="inline-flex items-center justify-center rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-70"
              disabled={savingReport}
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
              disabled={savingReport || !saveName.trim()}
            >
              {savingReport ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
};
