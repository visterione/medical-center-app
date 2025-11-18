import React, { useState, useEffect, useRef } from 'react';
import { ClipboardList, Settings, Menu, X, AlertCircle, Calendar, Search, UserCircle } from 'lucide-react';
import { ApiService } from '../../services/api.service';
import { SecurityUtils } from '../../utils/security.utils';
import { SecurityLogger } from '../../utils/logger.utils';
import { DatePicker } from '../common/DatePicker';
import { AUTH_API_URL } from '../../config/api.config';

export const AppointmentPage = ({ session, onLogout, onNavigateToAdmin, onNavigateToCabinet }) => {
  const [step, setStep] = useState(1);
  const [patientData, setPatientData] = useState({
    lastName: '',
    firstName: '',
    thirdName: '',
    birthDate: '',
    mobile: '',
    email: ''
  });
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [services, setServices] = useState([]);
  const [filteredServices, setFilteredServices] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  // Новая пошаговая логика выбора
  const [serviceEntries, setServiceEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateError, setDateError] = useState('');
  const datePickerRef = useRef(null);

  useEffect(() => {
    if (step === 2) {
      loadCategories();
    }
  }, [step]);

  useEffect(() => {
    if (selectedCategory) {
      loadServices(selectedCategory);
    }
  }, [selectedCategory]);

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredServices(services);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = services.filter(service => {
        const titleMatch = service.title.toLowerCase().includes(query);
        const codeMatch = service.code && service.code.toLowerCase().includes(query);
        return titleMatch || codeMatch;
      });
      setFilteredServices(filtered);
    }
  }, [searchQuery, services]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target)) {
        setShowDatePicker(false);
      }
    };

    if (showDatePicker) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDatePicker]);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const data = await ApiService.getServiceCategories();
      
      const excludedCategories = [
        'Альфа Kids',
        'Альфа ПРОФ',
        'Анализы Анализы Инвитро',
        'Анестезия',
        'Профилактика',
        'Живая очередь',
        'АЛЬФА',
        'ТОВАРЫ',
        'Стоматология Смайл'
      ];
      
      const filteredData = Array.isArray(data) 
        ? data
            .filter(cat => !excludedCategories.includes(cat.title))
            .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'))
        : [];
      
      setCategories(filteredData);
      
      console.log('📋 Загружено категорий:', filteredData.length);
      console.log('🚫 Исключено категорий:', (data?.length || 0) - filteredData.length);
      
    } catch (err) {
      setError('Ошибка загрузки категорий: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadServices = async (categoryId) => {
    try {
      setLoading(true);
      setSearchQuery('');
      const data = await ApiService.getServices(categoryId);
      const servicesList = Array.isArray(data) ? data : [];
      setServices(servicesList);
      setFilteredServices(servicesList);
    } catch (err) {
      setError('Ошибка загрузки услуг: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNameSubmit = () => {
    const { lastName, firstName } = patientData;
    
    if (!lastName.trim() || !firstName.trim()) {
      setError('Заполните обязательные поля: Фамилия и Имя');
      return;
    }

    if (!SecurityUtils.validateName(lastName) || !SecurityUtils.validateName(firstName)) {
      setError('ФИО должно содержать только буквы, пробелы и дефисы');
      return;
    }

    if (patientData.thirdName.trim() && !SecurityUtils.validateName(patientData.thirdName)) {
      setError('Отчество должно содержать только буквы, пробелы и дефисы');
      return;
    }

    const birthDateValidation = SecurityUtils.validateBirthDate(patientData.birthDate);
    if (!birthDateValidation.valid) {
      setError(birthDateValidation.error);
      return;
    }

    setError('');
    setStep(2);
    SecurityLogger.log('FORM_STEP_COMPLETED', { step: 1, user: session.user.login });
  };

  const handleBirthDateChange = (e) => {
    const formatted = SecurityUtils.formatDateInput(e.target.value);
    setPatientData({...patientData, birthDate: formatted});
    setDateError('');
    
    if (formatted.length === 10) {
      const validation = SecurityUtils.validateBirthDate(formatted);
      if (!validation.valid) {
        setDateError(validation.error);
      }
    }
  };

  const handleDatePickerChange = (formattedDate) => {
    setPatientData({...patientData, birthDate: formattedDate});
    setDateError('');
  };

  const handleToggleService = (serviceId) => {
    setError('');
    setServiceEntries((prev) => {
      const key = String(serviceId);
      const exists = prev.some(entry => String(entry.service.service_id) === key);
      if (exists) {
        return prev.filter(entry => String(entry.service.service_id) !== key);
      }

      const service = services.find(s => String(s.service_id) === key);
      if (!service) {
        return prev;
      }

      const categoryId = String(service.category_id ?? service.categoryId ?? selectedCategory);
      const categoryObj = categories.find(c => String(c.category_id ?? c.id) === categoryId);
      const categoryTitle = service.category_title || categoryObj?.title || '';

      return [
        ...prev,
        {
          category_id: categoryId,
          category_title: categoryTitle,
          service: {
            service_id: service.service_id,
            title: service.title,
            code: service.code || '',
            price: service.price || 0
          }
        }
      ];
    });
  };


  const handleSubmit = async () => {
    if (serviceEntries.length === 0) {
      setError('�������� �����������, ������ � �����.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const entriesToSubmit = [...serviceEntries];

      const appointmentData = {
        first_name: patientData.firstName,
        last_name: patientData.lastName,
        third_name: patientData.thirdName || '',
        birth_date: patientData.birthDate,
        services: entriesToSubmit.map(e => ({ service_id: e.service.service_id, count: 1 })),
        source: 'web_app',
        check_intersection: true
      };

      const result = await ApiService.createAppointment(appointmentData);
      
      const newAppointment = {
        patientData: {
          lastName: patientData.lastName,
          firstName: patientData.firstName,
          thirdName: patientData.thirdName,
          birthDate: patientData.birthDate
        },
        services: entriesToSubmit.map(e => ({
          service_id: e.service.service_id,
          title: e.service.title,
          code: e.service.code,
          price: e.service.price,
          category: e.category_title
        })),
        createdBy: session.user.name,
        createdByLogin: session.user.login,
        status: 'created'
      };

      const saveResponse = await fetch(`${AUTH_API_URL}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAppointment)
      });

      const saveResult = await saveResponse.json();
      if (!saveResult.success) {
        throw new Error('Не удалось сохранить запись');
      }
      
      const finalAppointmentId = saveResult.appointment?.appointmentId || result.appointment_id;
      
      console.log('✅ Запись сохранена с ID:', finalAppointmentId);
      
      SecurityLogger.log('APPOINTMENT_CREATED', { 
        appointmentId: finalAppointmentId,
        servicesCount: entriesToSubmit.length,
        user: session.user.login,
        savedToServer: true
      });
      
      setSuccess('Запись успешно создана и сохранена!');
      
      setTimeout(() => {
        setStep(1);
        setPatientData({
          lastName: '',
          firstName: '',
          thirdName: '',
          birthDate: '',
          mobile: '',
          email: ''
        });
        setSelectedCategory(null);
        setServiceEntries([]);
        setSearchQuery('');
        setSuccess('');
      }, 3000);
    } catch (err) {
      setError('Ошибка создания записи: ' + err.message);
      SecurityLogger.log('APPOINTMENT_ERROR', { error: err.message, user: session.user.login });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <ClipboardList className="w-6 h-6 sm:w-8 sm:h-8 text-indigo-600" />
              <div>
                <h1 className="text-base sm:text-xl font-bold text-gray-800">Запись пациентов</h1>
                <p className="text-xs sm:text-sm text-gray-600 hidden sm:block">
                  {session?.user?.role === 'admin' ? 'Администратор' : 'Оператор'}: {session?.user?.name || ''}
                </p>
              </div>
            </div>
            
            <div className="hidden sm:flex items-center space-x-4">
              {session.user.role === 'admin' && (
                <button 
                  onClick={onNavigateToAdmin}
                  className="flex items-center space-x-2 px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  <Settings className="w-5 h-5" />
                  <span>Администрирование</span>
                </button>
              )}
              <button 
                onClick={onNavigateToCabinet}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
              >
                <UserCircle className="w-5 h-5" />
                <span>Личный кабинет</span>
              </button>
            </div>

            <button 
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="sm:hidden p-2 rounded-lg hover:bg-gray-100"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="sm:hidden mt-3 pt-3 border-t space-y-2">
              <div className="text-xs text-gray-600 mb-2">
                {session?.user?.role === 'admin' ? 'Администратор' : 'Оператор'}: {session?.user?.name || ''}
              </div>
              {session.user.role === 'admin' && (
                <button 
                  onClick={() => {
                    onNavigateToAdmin();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center space-x-2 px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors text-sm"
                >
                  <Settings className="w-5 h-5" />
                  <span>Администрирование</span>
                </button>
              )}
              <button 
                onClick={() => {
                  if (onNavigateToCabinet) {
                    onNavigateToCabinet();
                  }
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center space-x-2 px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm"
              >
                <UserCircle className="w-5 h-5" />
                <span>Личный кабинет</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center justify-center space-x-2 sm:space-x-4">
            {[1, 2].map(num => (
              <React.Fragment key={num}>
                <div
                  className={`flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-full font-bold transition-all text-sm sm:text-base ${
                    step >= num ? 'bg-indigo-600 text-white scale-110' : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {num}
                </div>
                {num < 2 && (
                  <div className={`h-1 w-16 sm:w-24 transition-all ${step > num ? 'bg-indigo-600' : 'bg-gray-200'}`} />
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="flex justify-center mt-3 sm:mt-4 space-x-12 sm:space-x-28">
            <span className="text-xs sm:text-sm text-gray-600 font-medium">ФИО пациента</span>
            <span className="text-xs sm:text-sm text-gray-600 font-medium">Выбор услуг</span>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-4 sm:p-8">
          {error && (
            <div className="mb-4 sm:mb-6 bg-red-50 border border-red-200 text-red-700 px-3 sm:px-4 py-2 sm:py-3 rounded-lg flex items-start space-x-2 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 sm:mb-6 bg-green-50 border border-green-200 text-green-700 px-3 sm:px-4 py-2 sm:py-3 rounded-lg font-medium text-xs sm:text-sm">
              {success}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4 sm:space-y-6">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-800 mb-4 sm:mb-6">Введите данные пациента</h2>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Фамилия <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={patientData.lastName}
                  onChange={(e) => setPatientData({...patientData, lastName: SecurityUtils.sanitizeInput(e.target.value)})}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm sm:text-base"
                  placeholder="Иванов"
                  maxLength={50}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Имя <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={patientData.firstName}
                  onChange={(e) => setPatientData({...patientData, firstName: SecurityUtils.sanitizeInput(e.target.value)})}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm sm:text-base"
                  placeholder="Иван"
                  maxLength={50}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Отчество
                </label>
                <input
                  type="text"
                  value={patientData.thirdName}
                  onChange={(e) => setPatientData({...patientData, thirdName: SecurityUtils.sanitizeInput(e.target.value)})}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm sm:text-base"
                  placeholder="Иванович"
                  maxLength={50}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Дата рождения <span className="text-red-500">*</span>
                </label>
                <div className="relative" ref={datePickerRef}>
                  <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 pointer-events-none z-10" />
                  <input
                    type="text"
                    value={patientData.birthDate}
                    onChange={handleBirthDateChange}
                    onFocus={() => setShowDatePicker(true)}
                    className={`w-full pl-10 pr-3 sm:pr-4 py-2.5 sm:py-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm sm:text-base ${
                      dateError ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="ДД.ММ.ГГГГ"
                    maxLength={10}
                  />
                  {dateError && (
                    <p className="mt-1 text-xs text-red-500">{dateError}</p>
                  )}
                  {showDatePicker && (
                    <DatePicker
                      value={patientData.birthDate}
                      onChange={handleDatePickerChange}
                      onClose={() => setShowDatePicker(false)}
                    />
                  )}
                </div>
              </div>

              <button
                onClick={handleNameSubmit}
                className="w-full bg-indigo-600 text-white py-2.5 sm:py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors text-sm sm:text-base"
              >
                Далее
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 sm:mb-6 space-y-2 sm:space-y-0">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-800">Запись на приём</h2>
                <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs sm:text-sm font-medium w-fit">
                  Выбрано услуг: {serviceEntries.length}
                </span>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Выберите направление <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedCategory || ''}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSearchQuery('');
                  }}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm sm:text-base"
                >,
                  <option value="">-- Выберите направление --</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.title}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCategory && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-sm font-medium text-gray-700">
                      Выберите услуги <span className="text-red-500">*</span>
                    </label>
                    {services.length > 0 && (
                      <span className="text-xs text-gray-500">
                        Найдено: {filteredServices.length} из {services.length}
                      </span>
                    )}
                  </div>

                  {services.length > 0 && (
                    <div className="mb-3">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Поиск услуги по названию или коду..."
                          className="w-full pl-10 pr-4 py-2.5 sm:py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm sm:text-base"
                        />
                      </div>
                    </div>
                  )}

                  {loading ? (
                    <div className="text-center py-6 sm:py-8">
                      <div className="inline-block animate-spin rounded-full h-10 w-10 sm:h-12 sm:w-12 border-b-2 border-indigo-600"></div>
                      <p className="mt-3 sm:mt-4 text-gray-600 text-sm">Загрузка услуг...</p>
                    </div>
                  ) : filteredServices.length > 0 ? (
                    <div className="max-h-64 sm:max-h-80 overflow-y-auto space-y-2 border border-gray-200 rounded-lg p-3 sm:p-4">
                      {filteredServices.map((service) => {
                        const isSelected = serviceEntries.some(
                          entry => String(entry.service.service_id) === String(service.service_id)
                        );
                        return (
                          <label
                            key={service.service_id}
                            className={`flex items-start space-x-2 sm:space-x-3 p-2 sm:p-3 rounded-lg cursor-pointer transition-colors border ${
                              isSelected ? 'border-indigo-200 bg-indigo-50' : 'border-transparent hover:bg-gray-50'
                            }`}
                          >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleService(service.service_id)}
                            className="mt-1 w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-800 text-sm sm:text-base break-words">{service.title}</div>
                            {service.code && (
                              <div className="text-xs text-gray-500">Код: {service.code}</div>
                            )}
                            {service.price && (
                              <div className="text-xs sm:text-sm text-indigo-600 font-semibold mt-1">
                                {service.price} ₽
                              </div>
                            )}
                          </div>
                        </label>
                        );
                      })}
                    </div>
                  ) : searchQuery.trim() !== '' ? (
                    <div className="text-center py-6 sm:py-8 text-gray-500 bg-gray-50 rounded-lg text-sm">
                      <p>По запросу "{searchQuery}" ничего не найдено</p>
                      <button
                        onClick={() => setSearchQuery('')}
                        className="mt-2 text-indigo-600 hover:text-indigo-700 text-sm font-medium"
                      >
                        Сбросить поиск
                      </button>
                    </div>
                  ) : (
                    <div className="text-center py-6 sm:py-8 text-gray-500 bg-gray-50 rounded-lg text-sm">
                      <p>В выбранной категории нет услуг</p>
                      </div>
                  )}
                </div>
              )}


              {serviceEntries.length > 0 && (
                <div className="mt-6 border-t pt-4">
                  <h3 className="text-sm sm:text-base font-semibold text-gray-800 mb-2">Добавленные услуги</h3>
                  <div className="space-y-2">
                    {serviceEntries.map((e, idx) => (
                      <div key={idx} className="flex items-start justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="text-sm text-gray-700">
                          <div><span className="text-gray-500">Направление:</span> {e.category_title || '—'}</div>
                          <div><span className="text-gray-500">Услуга:</span> {e.service.title}{e.service.code ? ` (Код: ${e.service.code})` : ''}</div>
                        </div>
                        <button
                          onClick={() => setServiceEntries(prev => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:text-red-700 text-sm font-medium ml-4"
                        >
                          Удалить
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4 pt-2">
                <button
                  onClick={() => setStep(1)}
                  className="w-full sm:flex-1 bg-gray-200 text-gray-700 py-2.5 sm:py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors text-sm sm:text-base"
                >
                  Назад
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={loading || serviceEntries.length === 0}
                  className="w-full sm:flex-1 bg-indigo-600 text-white py-2.5 sm:py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed text-sm sm:text-base"
                >
                  Записать пациента
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};


















