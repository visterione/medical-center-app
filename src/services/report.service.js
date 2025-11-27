import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import { formatDateDMY, arrayBufferToBase64 } from '../utils/format.utils.js';

export class ReportService {
  static sanitizeForPdf(doc, value) {
    const s = String(value ?? '');
    try {
      const hasUnicode = !!(doc && doc.getFont && doc.getFont().metadata && doc.getFont().metadata.Unicode);
      if (hasUnicode) return s;
    } catch {}
    return s.replace(/[^\x00-\x7F]/g, '?');
  }
  static getTotalRevenue(appointments) {
    return appointments.reduce((sum, apt) => {
      return sum + apt.services.reduce((serviceSum, service) => {
        return serviceSum + (service.price || 0);
      }, 0);
    }, 0);
  }

  static filterAppointmentsByDateRange(appointments, dateFrom, dateTo) {
    const from = new Date(dateFrom);
    const to = new Date(dateTo);
    to.setHours(23, 59, 59, 999);

    return appointments.filter(apt => {
      const date = new Date(apt.createdAt);
      return date >= from && date <= to;
    });
  }
  
  static detectHeaderRowIndex(worksheetData) {
    if (!Array.isArray(worksheetData)) return -1;
    for (let index = 0; index < worksheetData.length; index += 1) {
      const row = worksheetData[index];
      if (Array.isArray(row) && row.length > 0) {
        const prev = index > 0 ? worksheetData[index - 1] : null;
        const prevEmpty = !Array.isArray(prev) || prev.length === 0;
        if (row.length > 1 || prevEmpty || index === 0) {
          return index;
        }
      }
    }
    return -1;
  }

  static analyzeWorksheetLayout(worksheetData) {
    if (!Array.isArray(worksheetData)) return null;

    const headerRowIndex = this.detectHeaderRowIndex(worksheetData);
    if (headerRowIndex < 0) return null;

    const columnCount = Array.isArray(worksheetData[headerRowIndex])
      ? worksheetData[headerRowIndex].length
      : 0;
    if (columnCount === 0) return null;

    const hasTitleRow =
      headerRowIndex > 0 &&
      Array.isArray(worksheetData[0]) &&
      worksheetData[0].length > 0;
    const titleRowIndex = hasTitleRow ? 0 : null;

    const subtitleRowIndexes = [];
    const subtitleStart = titleRowIndex !== null ? titleRowIndex + 1 : 0;
    for (let idx = subtitleStart; idx < headerRowIndex; idx += 1) {
      if (Array.isArray(worksheetData[idx]) && worksheetData[idx].length > 0) {
        subtitleRowIndexes.push(idx);
      }
    }

    let dataStartRowIndex = headerRowIndex + 1;
    while (
      dataStartRowIndex < worksheetData.length &&
      (!Array.isArray(worksheetData[dataStartRowIndex]) ||
        worksheetData[dataStartRowIndex].length === 0)
    ) {
      dataStartRowIndex += 1;
    }
    if (dataStartRowIndex >= worksheetData.length) {
      dataStartRowIndex = headerRowIndex;
    }

    let dataEndRowIndex = headerRowIndex;
    for (let idx = dataStartRowIndex; idx < worksheetData.length; idx += 1) {
      if (Array.isArray(worksheetData[idx]) && worksheetData[idx].length > 0) {
        dataEndRowIndex = idx;
      }
    }

    return {
      headerRowIndex,
      columnCount,
      titleRowIndex,
      subtitleRowIndexes,
      dataStartRowIndex,
      dataEndRowIndex,
    };
  }

  static applyWorksheetStyling(
    ws,
    worksheetData,
    {
      headerRowIndex,
      columnCount,
      titleRowIndex = null,
      subtitleRowIndexes = [],
      dataStartRowIndex,
      dataEndRowIndex,
      summaryMatchers = ['итог', 'итога', 'итоги', 'средний чек'],
    } = {}
  ) {
    if (
      !ws ||
      !Array.isArray(worksheetData) ||
      typeof headerRowIndex !== 'number' ||
      headerRowIndex < 0 ||
      columnCount <= 0
    ) {
      return;
    }

    const createBorder = (color = 'E5E7EB') => ({
      top: { style: 'thin', color: { rgb: color } },
      bottom: { style: 'thin', color: { rgb: color } },
      left: { style: 'thin', color: { rgb: color } },
      right: { style: 'thin', color: { rgb: color } },
    });

    const titleStyle = {
      font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: '111827' } },
      alignment: { vertical: 'center', horizontal: 'left' },
    };

    const subtitleStyle = {
      font: { name: 'Calibri', sz: 11, color: { rgb: '4B5563' } },
      alignment: { vertical: 'center', horizontal: 'left' },
    };

    const headerStyle = {
      font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '111827' } },
      alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
      border: createBorder('D1D5DB'),
      fill: { fgColor: { rgb: 'E5E7EB' } },
    };

    const createDataStyle = ({ alt = false, bold = false } = {}) => {
      const style = {
        font: {
          name: 'Calibri',
          sz: 11,
          color: { rgb: '1F2937' },
          ...(bold ? { bold: true } : {}),
        },
        alignment: { vertical: 'center', wrapText: true },
        border: createBorder(),
      };
      if (alt) {
        style.fill = { fgColor: { rgb: 'F9FAFB' } };
      }
      return style;
    };

    const encode = XLSX.utils.encode_cell;
    const ensureCell = (rowIndex, colIndex) => {
      const address = encode({ r: rowIndex, c: colIndex });
      if (!ws[address]) {
        ws[address] = { t: 's', v: '' };
      }
      return address;
    };
    const getExistingCell = (rowIndex, colIndex) => {
      const address = encode({ r: rowIndex, c: colIndex });
      return ws[address] ? address : null;
    };
    const applyStyle = (rowIndex, colIndex, style, { createIfMissing = true } = {}) => {
      const address = createIfMissing
        ? ensureCell(rowIndex, colIndex)
        : getExistingCell(rowIndex, colIndex);
      if (!address) return;
      ws[address].s = style;
    };

    if (titleRowIndex !== null && worksheetData[titleRowIndex]) {
      const rowLength = worksheetData[titleRowIndex].length;
      for (let c = 0; c < rowLength; c += 1) {
        applyStyle(titleRowIndex, c, titleStyle, { createIfMissing: false });
      }
    }

    const uniqueSubtitleRows = Array.from(
      new Set(
        subtitleRowIndexes.filter(
          (idx) =>
            idx !== null &&
            idx !== titleRowIndex &&
            idx !== headerRowIndex &&
            Array.isArray(worksheetData[idx]) &&
            worksheetData[idx].length > 0
        )
      )
    );
    uniqueSubtitleRows.forEach((rowIdx) => {
      const rowLength = worksheetData[rowIdx].length;
      for (let c = 0; c < rowLength; c += 1) {
        applyStyle(rowIdx, c, subtitleStyle, { createIfMissing: false });
      }
    });

    for (let c = 0; c < columnCount; c += 1) {
      applyStyle(headerRowIndex, c, headerStyle);
    }

    const startRow = Math.max(
      typeof dataStartRowIndex === 'number' ? dataStartRowIndex : headerRowIndex + 1,
      headerRowIndex + 1
    );
    const endRow =
      typeof dataEndRowIndex === 'number' && dataEndRowIndex >= startRow
        ? dataEndRowIndex
        : worksheetData.length - 1;

    const summaryMatchersLower = summaryMatchers
      .filter(Boolean)
      .map((item) => String(item).toLowerCase());

    for (let r = startRow; r <= endRow; r += 1) {
      const row = worksheetData[r];
      if (!Array.isArray(row) || row.length === 0) continue;

      const firstCell = row[0];
      const normalized = typeof firstCell === 'string' ? firstCell.toLowerCase() : '';
      const isSummaryRow = summaryMatchersLower.some((matcher) => normalized.includes(matcher));
      const alt = (r - startRow) % 2 === 1;

      for (let c = 0; c < columnCount; c += 1) {
        const style = createDataStyle({ alt, bold: isSummaryRow });
        applyStyle(r, c, style);
      }
    }

    ws['!rows'] = ws['!rows'] || [];
    if (titleRowIndex !== null) {
      ws['!rows'][titleRowIndex] = {
        ...(ws['!rows'][titleRowIndex] || {}),
        hpt: 24,
      };
    }
    ws['!rows'][headerRowIndex] = {
      ...(ws['!rows'][headerRowIndex] || {}),
      hpt: 22,
    };
  }

  // Excel Reports
  static generateExcelReport(reportType, data, dateFrom, dateTo) {
    let worksheetData = [];
    
    switch(reportType) {
      case 'period':
        worksheetData = this.generateExcelPeriodDataDetailed(data, dateFrom, dateTo);
        break;
      case 'operators':
        worksheetData = this.generateExcelOperatorsData(data, dateFrom, dateTo);
        break;
      case 'services':
        worksheetData = this.generateExcelServicesData(data, dateFrom, dateTo);
        break;
      case 'patients':
        worksheetData = this.generateExcelPatientsData(data, dateFrom, dateTo);
        break;
      default:
        throw new Error('Unknown report type');
    }

    const ws = XLSX.utils.aoa_to_sheet(worksheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Отчёт');

    const maxWidth = worksheetData.reduce((w, r) => Math.max(w, r.length), 10);
    ws['!cols'] = Array(maxWidth).fill({ wch: 20 });

    const layout = ReportService.analyzeWorksheetLayout(worksheetData);

    try {
      const colCount = layout?.columnCount ?? worksheetData.reduce((w, r) => Math.max(w, r.length), 0);
      if (colCount > 0) {
        ws['!merges'] = ws['!merges'] || [];
        ws['!merges'].push({ s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } });
      }
    } catch (e) {
      console.warn('Excel formatting skipped:', e)
    }

    try {
      const widthsByType = {
        // Period detailed columns: FIO, Date, Services, Doctor(s), Price, Count, Bonus, Creator
        period: [28, 18, 44, 28, 12, 10, 12, 18],
        operators: [24, 12, 16, 16],
        services: [36, 12, 14, 16],
        patients: [28, 22, 12, 10, 16, 20]
      };
      const chosen = widthsByType[reportType];
      if (Array.isArray(chosen)) {
        ws['!cols'] = chosen.map(w => ({ wch: w }));
      }
    } catch {}

    if (layout && layout.columnCount > 0 && layout.dataEndRowIndex >= layout.headerRowIndex) {
      ws['!autofilter'] = {
        ref: XLSX.utils.encode_range({
          s: { r: layout.headerRowIndex, c: 0 },
          e: { r: layout.dataEndRowIndex, c: layout.columnCount - 1 },
        }),
      };
    }

    const numericStartRow = layout
      ? Math.max(layout.headerRowIndex + 1, layout.dataStartRowIndex)
      : 0;
    const numericEndRow = layout ? layout.dataEndRowIndex : worksheetData.length - 1;

    const applyNumFmt = (columnIndex, fmt) => {
      if (!layout || columnIndex >= layout.columnCount) return;
      for (let r = numericStartRow; r <= numericEndRow; r += 1) {
        const addr = XLSX.utils.encode_cell({ r, c: columnIndex });
        const cell = ws[addr];
        if (cell && typeof cell.v === 'number') cell.z = fmt;
      }
    };

    if (layout) {
      if (reportType === 'period') {
        applyNumFmt(4, '#,##0 "руб"');
        applyNumFmt(5, '#,##0');
      } else if (reportType === 'operators') {
        applyNumFmt(1, '#,##0');
        applyNumFmt(2, '#,##0 "руб"');
        applyNumFmt(3, '#,##0.00 "руб"');
      } else if (reportType === 'services') {
        applyNumFmt(1, '#,##0');
        applyNumFmt(2, '#,##0 "руб"');
        applyNumFmt(3, '#,##0 "руб"');
      } else if (reportType === 'patients') {
        applyNumFmt(3, '#,##0');
        applyNumFmt(4, '#,##0 "руб"');
      }

      ReportService.applyWorksheetStyling(ws, worksheetData, {
        ...layout,
        summaryMatchers:
          reportType === 'period'
            ? ['итог', 'итога', 'итоги', 'средний чек']
            : ['итог', 'итога', 'итоги'],
      });
    }

    XLSX.writeFile(wb, `report_${reportType}_${Date.now()}.xlsx`, { cellStyles: true });
  }

  static exportSavedReportSnapshot(report) {
    if (!report) {
      throw new Error('Отчёт отсутствует');
    }

    const snapshot = report.payload || {};
    const columns = Array.isArray(snapshot.columns) ? snapshot.columns : [];
    const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];

    if (columns.length === 0) {
      throw new Error('Отчёт не содержит табличных данных для экспорта');
    }

    const filters = snapshot.filters || {};
    const meta = snapshot.meta || {};

    const worksheetData = [];
    const safeTitle = (report.title || `Отчёт ${report.type || ''}`).trim() || 'Отчёт';
    worksheetData.push([safeTitle]);

    const fromRaw = filters.dateFrom || report.dateFrom || '';
    const toRaw = filters.dateTo || report.dateTo || '';
    if (fromRaw || toRaw) {
      const formattedFrom = formatDateDMY(fromRaw) || '—';
      const formattedTo = formatDateDMY(toRaw) || '—';
      worksheetData.push([`Период: ${formattedFrom} - ${formattedTo}`]);
    }

    if (snapshot.generatedAt || report.createdAt) {
      const generatedAt = snapshot.generatedAt || report.createdAt;
      try {
        const formatted = new Date(generatedAt).toLocaleString('ru-RU');
        worksheetData.push([`Сохранён: ${formatted}`]);
      } catch {
        worksheetData.push([`Сохранён: ${generatedAt}`]);
      }
    }

    if (meta.notes) {
      worksheetData.push([]);
      worksheetData.push(['Комментарий']);
      worksheetData.push([String(meta.notes)]);
    }

    if (worksheetData.length > 0) {
      worksheetData.push([]);
    }

    worksheetData.push(
      columns.map((column) => column.label || column.key || '')
    );

    const resolveCellValue = (row, column) => {
      if (!row || typeof row !== 'object') return '';
      const data = row.data && typeof row.data === 'object' ? row.data : row;
      const raw = Object.prototype.hasOwnProperty.call(data, column.key)
        ? data[column.key]
        : row[column.key];

      if (Array.isArray(raw)) {
        if (raw.length === 0) return '';
        return raw.map((item) => (item === null || item === undefined ? '' : String(item))).join('\n');
      }

      if (raw === null || raw === undefined) {
        return '';
      }

      if (typeof raw === 'number') {
        return raw;
      }

      return String(raw);
    };

    const tableRows = rows.map((row) =>
      columns.map((column) => resolveCellValue(row, column))
    );

    tableRows.forEach((tableRow) => {
      worksheetData.push(tableRow);
    });

    const ws = XLSX.utils.aoa_to_sheet(worksheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Отчёт');

    const layout = ReportService.analyzeWorksheetLayout(worksheetData);

    if (columns.length > 0 && layout) {
      if (layout.dataEndRowIndex >= layout.headerRowIndex) {
        ws['!autofilter'] = {
          ref: XLSX.utils.encode_range({
            s: { r: layout.headerRowIndex, c: 0 },
            e: { r: layout.dataEndRowIndex, c: layout.columnCount - 1 },
          }),
        };
      }

      const columnWidths = columns.map((column, columnIndex) => {
        let maxLength = (column.label || column.key || '').length;

        tableRows.forEach((row) => {
          const cell = row[columnIndex];
          if (cell === null || cell === undefined) return;
          const cellString =
            typeof cell === 'number' ? cell.toString() : String(cell);
          const cellWidth = cellString
            .split('\n')
            .reduce((max, part) => Math.max(max, part.length), 0);
          maxLength = Math.max(maxLength, cellWidth);
        });

        return { wch: Math.min(60, Math.max(12, maxLength + 2)) };
      });

      ws['!cols'] = columnWidths;

      ReportService.applyWorksheetStyling(ws, worksheetData, {
        ...layout,
        summaryMatchers: [],
      });
    } else if (columns.length > 0) {
      const columnWidths = columns.map((column, columnIndex) => {
        let maxLength = (column.label || column.key || '').length;

        tableRows.forEach((row) => {
          const cell = row[columnIndex];
          if (cell === null || cell === undefined) return;
          const cellString =
            typeof cell === 'number' ? cell.toString() : String(cell);
          const cellWidth = cellString
            .split('\n')
            .reduce((max, part) => Math.max(max, part.length), 0);
          maxLength = Math.max(maxLength, cellWidth);
        });

        return { wch: Math.min(60, Math.max(12, maxLength + 2)) };
      });

      ws['!cols'] = columnWidths;
    }

    const sanitizeFileName = (value) =>
      value.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim() || 'report';
    const fileLabel = sanitizeFileName(safeTitle);
    XLSX.writeFile(wb, `${fileLabel}_${Date.now()}.xlsx`, { cellStyles: true });
  }

  static generateExcelPeriodData(data, dateFrom, dateTo) {
    const total = data.length;
    const revenue = this.getTotalRevenue(data);
    
    const rows = [
      ['Отчёт за период: ' + dateFrom + ' - ' + dateTo],
      [],
      ['Дата', 'Записей', 'Выручка (₽)']
    ];
    
    const byDate = data.reduce((acc, apt) => {
      const date = new Date(apt.createdAt).toLocaleDateString('ru-RU');
      if (!acc[date]) acc[date] = { count: 0, revenue: 0 };
      acc[date].count++;
      acc[date].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    Object.entries(byDate).forEach(([date, stats]) => {
      rows.push([date, stats.count, stats.revenue]);
    });
    
    rows.push([]);
    rows.push(['Итого', total, revenue]);
    rows.push(['Средний чек', '', (revenue / Math.max(1, total)).toFixed(2)]);

    return rows;
  }

  static generateExcelOperatorsData(data, dateFrom, dateTo) {
    const rows = [
      ['Отчёт по операторам: ' + dateFrom + ' - ' + dateTo],
      [],
      ['Оператор', 'Записей', 'Выручка (₽)', 'Средний чек (₽)']
    ];
    
    const byOperator = data.reduce((acc, apt) => {
      const op = apt.createdBy; 
      if (!acc[op]) acc[op] = { count: 0, revenue: 0 };
      acc[op].count++;
      acc[op].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    Object.entries(byOperator)
      .sort((a, b) => b[1].count - a[1].count)
      .forEach(([op, stats]) => {
        rows.push([op, stats.count, stats.revenue, (stats.revenue / stats.count).toFixed(2)]);
      });

    return rows;
  }

  static generateExcelServicesData(data, dateFrom, dateTo) {
    const rows = [
      ['Отчёт по направлениям: ' + dateFrom + ' - ' + dateTo],
      [],
      ['Услуга', 'Количество', 'Цена (₽)', 'Выручка (₽)']
    ];
    
    const byService = data.reduce((acc, apt) => {
      apt.services.forEach(service => {
        const key = service.title;
        if (!acc[key]) acc[key] = { count: 0, revenue: 0, price: service.price || 0 };
        acc[key].count++;
        acc[key].revenue += service.price || 0;
      });
      return acc;
    }, {});

    Object.entries(byService)
      .sort((a, b) => b[1].count - a[1].count)
      .forEach(([service, stats]) => {
        rows.push([service, stats.count, stats.price, stats.revenue]);
      });

    return rows;
  }

  static generateExcelPatientsData(data, dateFrom, dateTo) {
    const rows = [
      ['Отчёт по пациентам: ' + dateFrom + ' - ' + dateTo],
      [],
      ['ФИО', 'Дата записи', 'ID', 'Услуг', 'Сумма (₽)', 'Оператор']
    ];
    
    data.forEach((apt) => {
      const revenue = apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      const date = new Date(apt.createdAt);
      rows.push([fio, date, apt.appointmentId, apt.services.length, revenue, apt.createdBy]);
    });

    return rows;
  }

  // CSV Reports
  static generateCSVReport(reportType, data, dateFrom, dateTo) {
    let content = '';
    
    switch(reportType) {
      case 'period':
        content = this.generateCSVPeriodReportDetailed(data);
        break;
      case 'operators':
        content = this.generateCSVOperatorsReport(data);
        break;
      case 'services':
        content = this.generateCSVServicesReport(data);
        break;
      case 'patients':
        content = this.generateCSVPatientsReport(data);
        break;
      default:
        throw new Error('Unknown report type');
    }

    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
    this.downloadFile(blob, `report_${reportType}_${Date.now()}.csv`);
  }

  static generateCSVPeriodReport(data) {
    const total = data.length;
    const revenue = this.getTotalRevenue(data);
    
    let csv = 'Дата;Записей;Выручка (₽)\n';
    
    const byDate = data.reduce((acc, apt) => {
      const date = new Date(apt.createdAt).toLocaleDateString('ru-RU');
      if (!acc[date]) acc[date] = { count: 0, revenue: 0 };
      acc[date].count++;
      acc[date].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    Object.entries(byDate).forEach(([date, stats]) => {
      csv += `${date};${stats.count};${stats.revenue}\n`;
    });
    
    csv += `\nИтого;${total};${revenue}\n`;
    csv += `Средний чек;;${(revenue / Math.max(1, total)).toFixed(2)}\n`;

    return csv;
  }

  static generateCSVOperatorsReport(data) {
    let csv = 'Оператор;Записей;Выручка (₽);Средний чек (₽)\n';
    
    const byOperator = data.reduce((acc, apt) => {
      const op = apt.createdBy;
      if (!acc[op]) acc[op] = { count: 0, revenue: 0 };
      acc[op].count++;
      acc[op].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    Object.entries(byOperator)
      .sort((a, b) => b[1].count - a[1].count)
      .forEach(([op, stats]) => {
        csv += `${op};${stats.count};${stats.revenue};${(stats.revenue / stats.count).toFixed(2)}\n`;
      });

    return csv;
  }

  static generateCSVServicesReport(data) {
    let csv = 'Услуга;Количество;Цена (₽);Выручка (₽)\n';
    
    const byService = data.reduce((acc, apt) => {
      apt.services.forEach(service => {
        const key = service.title;
        if (!acc[key]) acc[key] = { count: 0, revenue: 0, price: service.price || 0 };
        acc[key].count++;
        acc[key].revenue += service.price || 0;
      });
      return acc;
    }, {});

    Object.entries(byService)
      .sort((a, b) => b[1].count - a[1].count)
      .forEach(([service, stats]) => {
        csv += `${service};${stats.count};${stats.price};${stats.revenue}\n`;
      });

    return csv;
  }

  static generateCSVPatientsReport(data) {
    let csv = 'ФИО;Дата записи;ID;Услуг;Сумма (₽);Оператор\n';
    
    data.forEach((apt) => {
      const revenue = apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      const date = new Date(apt.createdAt).toLocaleString('ru-RU');
      csv += `${fio};${date};${apt.appointmentId};${apt.services.length};${revenue};${apt.createdBy}\n`;
    });

    return csv;
  }

  // New: Detailed Period report (Excel)
  static generateExcelPeriodDataDetailed(data, dateFrom, dateTo) {
    const rows = [
      ['Отчёт по периоду: ' + dateFrom + ' - ' + dateTo],
      [],
      [
        'ФИО пациента',
        'Дата визита',
        'Список услуг',
        'ФИО врача',
        'Стоимость',
        'Кол-во услуг',
        'Бонус врача',
        'Создатель записи'
      ]
    ];

    data.forEach((apt) => {
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      const visitDate = new Date(apt.createdAt);
      const servicesList = (apt.services || []).map(s => s.title).filter(Boolean).join(', ');
      const doctorNames = Array.from(new Set((apt.services || []).map(s => (
        (s.doctor && s.doctor.name) || s.doctor_name || s.doctorName || ''
      )).filter(Boolean))).join(', ');
      const price = (apt.services || []).reduce((sum, s) => sum + (Number(s.price) || 0), 0);
      const count = (apt.services || []).length;
      const bonus = '';
      const creator = apt.createdBy || '';
      rows.push([fio, visitDate, servicesList, doctorNames, price, count, bonus, creator]);
    });

    return rows;
  }

  // New: Detailed Period report (CSV)
  static generateCSVPeriodReportDetailed(data) {
    let csv = 'ФИО пациента;Дата визита;Список услуг;ФИО врача;Стоимость;Кол-во услуг;Бонус врача;Создатель записи\n';

    data.forEach((apt) => {
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      const date = new Date(apt.createdAt).toLocaleDateString('ru-RU');
      const servicesList = (apt.services || []).map(s => s.title).filter(Boolean).join(', ');
      const doctorNames = Array.from(new Set((apt.services || []).map(s => (
        (s.doctor && s.doctor.name) || s.doctor_name || s.doctorName || ''
      )).filter(Boolean))).join(', ');
      const price = (apt.services || []).reduce((sum, s) => sum + (Number(s.price) || 0), 0);
      const count = (apt.services || []).length;
      const bonus = '';
      const creator = apt.createdBy || '';
      csv += `${fio};${date};${servicesList};${doctorNames};${price};${count};${bonus};${creator}\n`;
    });

    return csv;
  }


  // PDF Reports
  static async generatePDFReport(reportType, data, dateFrom, dateTo) {
    const doc = new jsPDF({ orientation: 'landscape' });
    await this.ensureCyrillicFont(doc);
    
    let yPosition = 20;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 20;
    const lineHeight = 7;
    
    doc.setFontSize(16);
    let title = '';
    switch (reportType) {
      case 'period':
        title = '\u041E\u0442\u0447\u0451\u0442 \u043F\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0443';
        break;
      case 'operators':
        title = '\u041E\u0442\u0447\u0451\u0442 \u043F\u043E \u043E\u043F\u0435\u0440\u0430\u0442\u043E\u0440\u0430\u043C';
        break;
      case 'services':
        title = '\u041E\u0442\u0447\u0451\u0442 \u043F\u043E \u0443\u0441\u043B\u0443\u0433\u0430\u043C';
        break;
      case 'patients':
        title = '\u041E\u0442\u0447\u0451\u0442 \u043F\u043E \u043F\u0430\u0446\u0438\u0435\u043D\u0442\u0430\u043C';
        break;
      default:
        title = '\u041E\u0442\u0447\u0451\u0442';
    }
    
    const header = `${title} \u0441 ${formatDateDMY(dateFrom)} \u043F\u043E ${formatDateDMY(dateTo)}`;
    const pageWidth = doc.internal.pageSize.width;
    doc.text(ReportService.sanitizeForPdf(doc, header), pageWidth / 2, yPosition, { align: 'center' });
    yPosition += lineHeight * 2;

    doc.setFontSize(6);
    
    switch(reportType) {
      case 'period':
        yPosition = this.generatePDFPeriodReportDetailed(doc, data, yPosition, pageHeight, margin, lineHeight, dateFrom, dateTo);
        break;
      case 'operators':
        yPosition = this.generatePDFOperatorsReport(doc, data, yPosition, pageHeight, margin, lineHeight);
        break;
      case 'services':
        yPosition = this.generatePDFServicesReport(doc, data, yPosition, pageHeight, margin, lineHeight);
        break;
      case 'patients':
        yPosition = this.generatePDFPatientsReport(doc, data, yPosition, pageHeight, margin, lineHeight);
        break;
    }

    try {
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        const pw = doc.internal.pageSize.width;
        const ph = doc.internal.pageSize.height;
        doc.setFontSize(6);
        doc.text(`${i}/${pageCount}`, pw - margin, ph - 10, { align: 'right' });
      }
    } catch {}

    doc.save(`report_${reportType}_${Date.now()}.pdf`);
  }

  static async ensureCyrillicFont(doc) {
    try {
      const hasFont = typeof doc.getFontList === 'function' && doc.getFontList().Roboto && doc.getFontList().Roboto.normal;
      if (hasFont) {
        doc.setFont('Roboto', 'normal');
        return;
      }

      // Fetch TTF from public root (public/Roboto-Regular.ttf)
      const url = `${process.env.PUBLIC_URL || ''}/Roboto-Regular.ttf`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Font fetch failed: ${res.status}`);
      const buf = await res.arrayBuffer();
      const base64 = arrayBufferToBase64(buf);

      // Register font with jsPDF VFS and select it
      doc.addFileToVFS('Roboto-Regular.ttf', base64);
      doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
      doc.setFont('Roboto', 'normal');
    } catch (e) {
      console.warn('Font load failed, falling back to core font:', e);
    }
  }

  static generatePDFPeriodReport(doc, data, y, pageHeight, margin, lineHeight, dateFrom, dateTo) {
    const total = data.length;
    const revenue = this.getTotalRevenue(data);
    const dayMs = 1000 * 60 * 60 * 24;
    const ds = new Date(dateFrom);
    const de = new Date(dateTo);
    ds.setHours(0, 0, 0, 0);
    de.setHours(0, 0, 0, 0);
    const daysInclusive = Math.max(1, Math.floor((de - ds) / dayMs) + 1);
    const avgPerDay = (total / daysInclusive).toFixed(1);

    doc.text(`Всего записей: ${total}`, margin, y);
    y += lineHeight;
    doc.text(`Общая выручка: ${revenue.toLocaleString('ru-RU')} руб`, margin, y);
    y += lineHeight;
    doc.text(`Средняя выручка на запись: ${(revenue / Math.max(1, total)).toFixed(2)} руб`, margin, y);
    y += lineHeight;
    doc.text(`Среднее количество записей в день: ${avgPerDay}`, margin, y);
    y += lineHeight * 2;

    doc.text('Детализация по дням:', margin, y);
    y += lineHeight;

    const byDate = data.reduce((acc, apt) => {
      const date = new Date(apt.createdAt).toLocaleDateString('ru-RU');
      if (!acc[date]) acc[date] = { count: 0, revenue: 0 };
      acc[date].count++;
      acc[date].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    const columns = [
      { header: 'Дата', width: 0.4 },
      { header: 'Записей', width: 0.25 },
      { header: 'Выручка, руб', width: 0.35 }
    ];

    // Adjust column widths: make patient FIO, date, price, count, doctor narrower
    try {
      columns[0].width = 0.16; // ФИО пациента
      columns[1].width = 0.10; // Дата визита
      columns[2].width = 0.36; // Список услуг (wider)
      columns[3].width = 0.14; // ФИО врача
      columns[4].width = 0.08; // Стоимость
      columns[5].width = 0.06; // Кол-во
      columns[6].width = 0.05; // Бонус
      columns[7].width = 0.05; // Создал
    } catch {}

    const rows = [];
    try {
      const start = new Date(dateFrom);
      const end = new Date(dateTo);
      const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      const pad = (n) => String(n).padStart(2, '0');
      while (cur <= endDay) {
        const dateKey = cur.toLocaleDateString('ru-RU');
        const stats = byDate[dateKey] || { count: 0, revenue: 0 };
        const label = pad(cur.getDate()) + '.' + pad(cur.getMonth() + 1) + '.' + cur.getFullYear();
        rows.push([label, stats.count, (stats.revenue || 0).toLocaleString('ru-RU')]);
        cur.setDate(cur.getDate() + 1);
      }
    } catch {
      Object.entries(byDate).forEach(([date, stats]) => {
        rows.push([date, stats.count, stats.revenue.toLocaleString('ru-RU')]);
      });
    }
    
    y = this.drawTable(doc, y, columns, rows, { margin, pageHeight, rowHeight: 6, wrapColumns: [2] });
    return y;
  }

  // New: Detailed Period report (PDF)
  static generatePDFPeriodReportDetailed(doc, data, y, pageHeight, margin, lineHeight, dateFrom, dateTo) {
    // Optional summary (disabled by user request)
    if (false) {
      const total = data.length;
      const revenue = this.getTotalRevenue(data);
      const dayMs = 1000 * 60 * 60 * 24;
      const ds = new Date(dateFrom);
      const de = new Date(dateTo);
      ds.setHours(0, 0, 0, 0);
      de.setHours(0, 0, 0, 0);
      const daysInclusive = Math.max(1, Math.floor((de - ds) / dayMs) + 1);
      const avgPerDay = (total / daysInclusive).toFixed(1);

      doc.text(`Всего записей: ${total}`, margin, y);
      y += lineHeight;
      doc.text(`Итого выручка: ${revenue.toLocaleString('ru-RU')} руб`, margin, y);
      y += lineHeight;
      doc.text(`Средний чек по записям: ${(revenue / Math.max(1, total)).toFixed(2)} руб`, margin, y);
      y += lineHeight;
      doc.text(`Среднее кол-во записей в день за период: ${avgPerDay}`, margin, y);
      y += lineHeight * 2;
    }

    const columns = [
      { header: 'ФИО пациента', width: 0.26 },
      { header: 'Дата визита', width: 0.14 },
      { header: 'Список услуг', width: 0.30 },
      { header: 'ФИО врача', width: 0.20 },
      { header: 'Стоимость', width: 0.12 },
      { header: 'Кол-во услуг', width: 0.10 },
      { header: 'Бонус врача', width: 0.12 },
      { header: 'Создатель записи', width: 0.16 }
    ];

    const rows = data.map((apt) => {
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      const date = new Date(apt.createdAt).toLocaleDateString('ru-RU');
      const servicesList = (apt.services || []).map(s => s.title).filter(Boolean).join(', ');
      const doctorNames = Array.from(new Set((apt.services || []).map(s => (
        (s.doctor && s.doctor.name) || s.doctor_name || s.doctorName || ''
      )).filter(Boolean))).join(', ');
      const price = (apt.services || []).reduce((sum, s) => sum + (Number(s.price) || 0), 0).toLocaleString('ru-RU');
      const count = (apt.services || []).length;
      const bonus = '';
      const creator = apt.createdBy || '';
      return [fio, date, servicesList, doctorNames, price, count, bonus, creator];
    });

    y = this.drawTable(doc, y, columns, rows, { margin, pageHeight, rowHeight: 6, wrapColumns: [2, 3] });
    return y;
  }

  static generatePDFOperatorsReport(doc, data, y, pageHeight, margin, lineHeight) {
    const byOperator = data.reduce((acc, apt) => {
      const op = apt.createdBy;
      if (!acc[op]) acc[op] = { count: 0, revenue: 0 };
      acc[op].count++;
      acc[op].revenue += apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      return acc;
    }, {});

    const columns = [
      { header: 'Оператор', width: 0.35 },
      { header: 'Записей', width: 0.2 },
      { header: 'Выручка, руб', width: 0.25 },
      { header: 'Средний чек, руб', width: 0.2 }
    ];
    const rows = Object.entries(byOperator)
      .sort((a, b) => b[1].count - a[1].count)
      .map(([op, stats]) => [
        op,
        stats.count,
        stats.revenue.toLocaleString('ru-RU'),
        (stats.revenue / stats.count).toFixed(2)
      ]);
    y = this.drawTable(doc, y, columns, rows, { margin, pageHeight, rowHeight: 6 });
    return y;
  }

  static generatePDFServicesReport(doc, data, y, pageHeight, margin, lineHeight) {
    const byService = data.reduce((acc, apt) => {
      apt.services.forEach(service => {
        const key = service.title;
        if (!acc[key]) acc[key] = { count: 0, revenue: 0, price: service.price || 0 };
        acc[key].count++;
        acc[key].revenue += service.price || 0;
      });
      return acc;
    }, {});

    const columns = [
      { header: 'Услуга', width: 0.45 },
      { header: 'Количество', width: 0.15 },
      { header: 'Цена, руб', width: 0.2 },
      { header: 'Выручка, руб', width: 0.2 }
    ];
    const rows = Object.entries(byService)
      .sort((a, b) => b[1].count - a[1].count)
      .map(([service, stats]) => [
        service,
        stats.count,
        stats.price.toLocaleString('ru-RU'),
        stats.revenue.toLocaleString('ru-RU')
      ]);
    y = this.drawTable(doc, y, columns, rows, { margin, pageHeight, rowHeight: 6 });
    return y;
  }

  static generatePDFPatientsReport(doc, data, y, pageHeight, margin, lineHeight) {
    const columns = [
      { header: 'ФИО', width: 0.34 },
      { header: 'Дата записи', width: 0.22 },
      { header: 'ID', width: 0.1 },
      { header: 'Услуг', width: 0.12 },
      { header: 'Сумма, руб', width: 0.12 },
      { header: 'Оператор', width: 0.1 }
    ];
    const rows = data.map((apt) => {
      const revenue = apt.services.reduce((sum, s) => sum + (s.price || 0), 0);
      const fio = `${apt.patientData.lastName} ${apt.patientData.firstName} ${apt.patientData.thirdName || ''}`.trim();
      return [
        fio,
        new Date(apt.createdAt).toLocaleString('ru-RU'),
        String(apt.appointmentId),
        apt.services.length,
        revenue.toLocaleString('ru-RU'),
        apt.createdBy
      ];
    });
    y = this.drawTable(doc, y, columns, rows, { margin, pageHeight, rowHeight: 6 });
    return y;
  }

  static drawTable(doc, y, columns, rows, opts = {}) {
    const margin = opts.margin ?? 20;
    const lineH = opts.rowHeight ?? 8;
    const padX = 2;
    const pageHeight = opts.pageHeight ?? doc.internal.pageSize.height;
    const pageWidth = doc.internal.pageSize.width;
    const x = margin;
    const tableWidth = pageWidth - margin * 2;

    const useFixedFractions = Array.isArray(columns) && columns.every(c => typeof c.width === 'number' && c.width > 0 && c.width <= 1);

    let widths;
    if (useFixedFractions) {
      widths = columns.map(c => Math.max(30, (c.width || (1 / columns.length)) * tableWidth));
    } else {
      const measureText = (s) => doc.getTextWidth(String(s ?? ''));
      const baseWidths = columns.map((c, i) => {
        let mw = measureText(c.header);
        const sample = rows.slice(0, 200);
        for (let r = 0; r < sample.length; r++) {
          mw = Math.max(mw, measureText(sample[r][i]));
        }
        mw += padX * 2;
        const minW = 30;
        const maxW = tableWidth * 0.6;
        return Math.min(Math.max(mw, minW), maxW);
      });
      const sumBase = baseWidths.reduce((a, b) => a + b, 0) || 1;
      widths = baseWidths.map(w => (w / sumBase) * tableWidth);
    }

    const drawHeader = () => {
      let headerH = lineH;
      if (!useFixedFractions) {
        const headerLinesPerCol = columns.map((c, i) => {
          const maxW = Math.max(10, widths[i] - padX * 2);
          const safeHeader = ReportService.sanitizeForPdf(doc, String(c.header));
          return doc.splitTextToSize(safeHeader, maxW);
        });
        const headerLines = Math.max(1, ...headerLinesPerCol.map(a => a.length));
        headerH = Math.max(lineH, headerLines * lineH);
      }

      if (y > pageHeight - margin - headerH) {
        doc.addPage();
        y = margin;
      }

      let cx = x;
      doc.setDrawColor(0);
      doc.setFillColor(255, 255, 255);
      for (let i = 0; i < columns.length; i++) {
        const w = widths[i];
        doc.rect(cx, y, w, headerH, 'S');
        doc.setTextColor(0);
        const text = ReportService.sanitizeForPdf(doc, String(columns[i].header));
        doc.text(text, cx + w / 2, y + lineH - 2, { align: 'center' });
        cx += w;
      }
      y += headerH;
      doc.setDrawColor(0);
      doc.line(x, y, x + tableWidth, y);
    };

    const drawRow = (row) => {
      // Precompute wrapped lines per column to know row height
      const wrapSet = new Set((opts.wrapColumns || []).map(Number));
      const linesPerCol = [];
      let maxLines = 1;
      for (let i = 0; i < columns.length; i++) {
        const w = widths[i];
        const maxW = Math.max(10, w - padX * 2);
        const rawVal = row[i] ?? '';
        const text = ReportService.sanitizeForPdf(doc, String(rawVal));
        if (wrapSet.has(i)) {
          const lines = doc.splitTextToSize(text, maxW);
          linesPerCol[i] = lines;
          maxLines = Math.max(maxLines, lines.length);
        } else {
          linesPerCol[i] = [text];
        }
      }
      const rowH = Math.max(lineH, maxLines * lineH);
      if (y > pageHeight - margin - rowH) {
        doc.addPage();
        y = margin;
        drawHeader();
      }

      let cx = x;
      for (let i = 0; i < columns.length; i++) {
        const w = widths[i];
        const align = wrapSet.has(i) ? 'left' : (i === 0 ? 'left' : 'center');
        const tx = align === 'left' ? (cx + padX) : (cx + w / 2);
        const lines = linesPerCol[i];
        if (lines.length === 1) {
          doc.text(lines[0], tx, y + lineH - 2, { align });
        } else {
          for (let li = 0; li < lines.length; li++) {
            doc.text(lines[li], tx, y + lineH * (li + 1) - 2, { align });
          }
        }
        doc.setDrawColor(0);
        doc.line(cx, y, cx, y + rowH);
        cx += w;
      }
      doc.setDrawColor(0);
      doc.line(x, y + rowH, x + tableWidth, y + rowH);
      y += rowH;
    };

    drawHeader();
    rows.forEach(drawRow);
    return y;
  }

  static downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
