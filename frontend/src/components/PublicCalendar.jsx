import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/App';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { CalendarIcon, User, MapPin } from 'lucide-react';
import { format, startOfMonth, endOfMonth, isBefore, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';

const PublicCalendar = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [showReservationModal, setShowReservationModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [dateStatus, setDateStatus] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchCalendarData();
  }, [currentDate]);

  const fetchCalendarData = async () => {
    try {
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth() + 1;
      const response = await axios.get(`${API}/reservations/calendar/${year}/${month}`);
      setDateStatus(response.data.dates || {});
    } catch (error) {
      console.error('Error fetching calendar data:', error);
      toast.error('Error al cargar el calendario');
    }
  };

  const handleDateClick = (date) => {
    if (!date) return;
    
    const dateStr = format(date, 'yyyy-MM-dd');
    const status = dateStatus[dateStr];
    const today = startOfDay(new Date());
    
    // Don't allow past dates
    if (isBefore(date, today)) {
      toast.error('No puedes reservar fechas pasadas');
      return;
    }
    
    if (status === 'occupied') {
      toast.error('Esta fecha ya está ocupada');
      return;
    }
    
    if (status === 'pending') {
      toast.warning('Esta fecha tiene una reserva pendiente');
      return;
    }
    
    setSelectedDate(date);
    setShowReservationModal(true);
  };

  const handleReservation = async (e) => {
    e.preventDefault();
    
    if (!customerName.trim()) {
      toast.error('Por favor ingresa tu nombre');
      return;
    }
    
    setLoading(true);
    
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      await axios.post(`${API}/reservations`, {
        customer_name: customerName,
        reservation_date: dateStr
      });
      
      toast.success('¡Reserva enviada! Espera la aprobación del administrador');
      setShowReservationModal(false);
      setCustomerName('');
      fetchCalendarData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Error al crear la reserva');
    } finally {
      setLoading(false);
    }
  };

  const modifiers = {
    available: (date) => {
      const dateStr = format(date, 'yyyy-MM-dd');
      const status = dateStatus[dateStr];
      const today = startOfDay(new Date());
      return !isBefore(date, today) && !status;
    },
    pending: (date) => {
      const dateStr = format(date, 'yyyy-MM-dd');
      return dateStatus[dateStr] === 'pending';
    },
    occupied: (date) => {
      const dateStr = format(date, 'yyyy-MM-dd');
      return dateStatus[dateStr] === 'occupied';
    }
  };

  const modifiersClassNames = {
    available: 'rdp-day_available',
    pending: 'rdp-day_pending',
    occupied: 'rdp-day_occupied'
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8 animate-fade-in">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-3 rounded-2xl">
              <MapPin className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-gray-800 mb-3 heading">
            Reserva tu Local
          </h1>
          <p className="text-lg text-gray-600">
            Selecciona una fecha disponible para hacer tu reserva
          </p>
        </div>

        {/* Calendar Card */}
        <div className="glass-card rounded-3xl p-6 md:p-8 mb-6 animate-fade-in">
          <div className="flex justify-center">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={handleDateClick}
              month={currentDate}
              onMonthChange={setCurrentDate}
              locale={es}
              modifiers={modifiers}
              modifiersClassNames={modifiersClassNames}
              className="rounded-2xl"
            />
          </div>
        </div>

        {/* Legend */}
        <div className="glass-card rounded-2xl p-5 animate-fade-in">
          <h3 className="font-semibold text-gray-700 mb-3 text-sm uppercase tracking-wide">Leyenda</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-lg bg-green-200 border-2 border-green-300"></div>
              <span className="text-sm text-gray-700 font-medium">Disponible</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-lg bg-yellow-100 border-2 border-yellow-300"></div>
              <span className="text-sm text-gray-700 font-medium">Pendiente</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-lg bg-red-100 border-2 border-red-300"></div>
              <span className="text-sm text-gray-700 font-medium">Ocupado</span>
            </div>
          </div>
        </div>

        {/* Admin Link */}
        <div className="text-center mt-6">
          <a
            href="/admin/login"
            className="text-blue-600 hover:text-blue-800 font-medium text-sm transition-colors"
          >
            Acceso administrador →
          </a>
        </div>
      </div>

      {/* Reservation Modal */}
      <Dialog open={showReservationModal} onOpenChange={setShowReservationModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold heading">Nueva Reserva</DialogTitle>
            <DialogDescription>
              {selectedDate && (
                <span className="text-base">
                  Reserva para el {format(selectedDate, "d 'de' MMMM, yyyy", { locale: es })}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReservation} className="space-y-6 mt-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-semibold text-gray-700">
                Tu Nombre
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <Input
                  id="name"
                  data-testid="customer-name-input"
                  type="text"
                  placeholder="Ingresa tu nombre completo"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="pl-10 h-12 rounded-xl border-gray-300"
                  required
                />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowReservationModal(false)}
                className="flex-1 h-12 rounded-xl"
                data-testid="cancel-reservation-btn"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={loading}
                className="flex-1 h-12 rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
                data-testid="submit-reservation-btn"
              >
                {loading ? 'Enviando...' : 'Reservar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PublicCalendar;