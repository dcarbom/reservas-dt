import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '@/App';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { LogOut, CheckCircle, XCircle, Clock, Mail, Settings, CalendarDays, User, Trash2 } from 'lucide-react';
import { format, isPast, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const AdminDashboard = () => {
  const [reservations, setReservations] = useState([]);
  const [adminEmail, setAdminEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [reservationToDelete, setReservationToDelete] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchReservations();
    fetchAdminSettings();
  }, []);

  const fetchReservations = async () => {
    try {
      const token = localStorage.getItem('admin_token');
      const response = await axios.get(`${API}/reservations`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setReservations(response.data);
    } catch (error) {
      if (error.response?.status === 401) {
        toast.error('Sesión expirada');
        handleLogout();
      } else {
        toast.error('Error al cargar reservas');
      }
    }
  };

  const fetchAdminSettings = async () => {
    try {
      const token = localStorage.getItem('admin_token');
      const response = await axios.get(`${API}/admin/settings`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAdminEmail(response.data.email || '');
    } catch (error) {
      console.error('Error fetching settings:', error);
    }
  };

  const handleApprove = async (reservationId) => {
    try {
      const token = localStorage.getItem('admin_token');
      await axios.put(`${API}/reservations/${reservationId}/approve`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Reserva aprobada');
      fetchReservations();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Error al aprobar');
    }
  };

  const handleReject = async (reservationId) => {
    try {
      const token = localStorage.getItem('admin_token');
      await axios.put(`${API}/reservations/${reservationId}/reject`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Reserva rechazada');
      fetchReservations();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Error al rechazar');
    }
  };

  const confirmDelete = (reservation) => {
    setReservationToDelete(reservation);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!reservationToDelete) return;

    try {
      const token = localStorage.getItem('admin_token');
      await axios.delete(`${API}/reservations/${reservationToDelete.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Reserva eliminada');
      setDeleteDialogOpen(false);
      setReservationToDelete(null);
      fetchReservations();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Error al eliminar');
    }
  };

  const handleUpdateEmail = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const token = localStorage.getItem('admin_token');
      await axios.put(`${API}/admin/settings`, 
        { email: adminEmail },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success('Email actualizado correctamente');
    } catch (error) {
      toast.error('Error al actualizar email');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    navigate('/admin/login');
  };

  // Filter and sort reservations
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Current reservations (future or today, any status)
  const currentReservations = reservations
    .filter(r => {
      const resDate = parseISO(r.reservation_date);
      return resDate >= today;
    })
    .sort((a, b) => {
      const dateA = parseISO(a.reservation_date);
      const dateB = parseISO(b.reservation_date);
      return dateA - dateB; // Sort ascending (closest first)
    });

  // History (past approved reservations)
  const historyReservations = reservations
    .filter(r => {
      const resDate = parseISO(r.reservation_date);
      return resDate < today && r.status === 'approved';
    })
    .sort((a, b) => {
      const dateA = parseISO(a.reservation_date);
      const dateB = parseISO(b.reservation_date);
      return dateB - dateA; // Sort descending (most recent first)
    });

  const pendingReservations = currentReservations.filter(r => r.status === 'pending');
  const approvedReservations = reservations.filter(r => r.status === 'approved');
  const rejectedReservations = reservations.filter(r => r.status === 'rejected');

  const ReservationCard = ({ reservation, showDelete = true }) => {
    const statusConfig = {
      pending: { icon: Clock, color: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-200' },
      approved: { icon: CheckCircle, color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200' },
      rejected: { icon: XCircle, color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200' }
    };

    const config = statusConfig[reservation.status];
    const StatusIcon = config.icon;

    return (
      <div className={`${config.bg} ${config.border} border-2 rounded-2xl p-4 mb-3 animate-slide-in`}>
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`${config.bg} p-2 rounded-xl`}>
              <User className={`w-5 h-5 ${config.color}`} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-800">{reservation.customer_name}</h4>
              <p className="text-sm text-gray-600">
                {format(parseISO(reservation.reservation_date), "d 'de' MMMM, yyyy", { locale: es })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusIcon className={`w-5 h-5 ${config.color}`} />
            <span className={`text-xs font-semibold uppercase ${config.color}`}>
              {reservation.status === 'pending' ? 'Pendiente' : 
               reservation.status === 'approved' ? 'Aprobada' : 'Rechazada'}
            </span>
          </div>
        </div>

        <div className="flex gap-2 mt-3">
          {reservation.status === 'pending' && (
            <>
              <Button
                onClick={() => handleApprove(reservation.id)}
                className="flex-1 h-10 rounded-xl bg-green-600 hover:bg-green-700"
                data-testid={`approve-btn-${reservation.id}`}
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Aprobar
              </Button>
              <Button
                onClick={() => handleReject(reservation.id)}
                variant="outline"
                className="flex-1 h-10 rounded-xl border-2 border-red-300 text-red-700 hover:bg-red-50"
                data-testid={`reject-btn-${reservation.id}`}
              >
                <XCircle className="w-4 h-4 mr-2" />
                Rechazar
              </Button>
            </>
          )}
          {showDelete && (
            <Button
              onClick={() => confirmDelete(reservation)}
              variant="outline"
              className={`${reservation.status === 'pending' ? 'w-10' : 'flex-1'} h-10 rounded-xl border-2 border-gray-300 text-gray-700 hover:bg-gray-100`}
              data-testid={`delete-btn-${reservation.id}`}
            >
              <Trash2 className="w-4 h-4" />
              {reservation.status !== 'pending' && <span className="ml-2">Eliminar</span>}
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 py-6 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 animate-fade-in">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 heading">Panel Admin</h1>
            <p className="text-gray-600 mt-1">Gestiona las reservas del local</p>
          </div>
          <Button
            onClick={handleLogout}
            variant="outline"
            className="rounded-xl border-2"
            data-testid="logout-btn"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Salir
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="glass-card rounded-2xl p-5 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="bg-yellow-100 p-3 rounded-xl">
                <Clock className="w-6 h-6 text-yellow-700" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{pendingReservations.length}</p>
                <p className="text-sm text-gray-600">Pendientes</p>
              </div>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-5 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="bg-green-100 p-3 rounded-xl">
                <CheckCircle className="w-6 h-6 text-green-700" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{approvedReservations.length}</p>
                <p className="text-sm text-gray-600">Aprobadas</p>
              </div>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-5 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="bg-red-100 p-3 rounded-xl">
                <XCircle className="w-6 h-6 text-red-700" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-800">{rejectedReservations.length}</p>
                <p className="text-sm text-gray-600">Rechazadas</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="glass-card rounded-3xl p-6 animate-fade-in">
          <Tabs defaultValue="pending" className="w-full">
            <TabsList className="grid w-full grid-cols-4 mb-6 bg-gray-100 p-1 rounded-xl">
              <TabsTrigger value="pending" className="rounded-lg data-[state=active]:bg-white" data-testid="pending-tab">
                Pendientes ({pendingReservations.length})
              </TabsTrigger>
              <TabsTrigger value="all" className="rounded-lg data-[state=active]:bg-white" data-testid="all-tab">
                Actuales ({currentReservations.length})
              </TabsTrigger>
              <TabsTrigger value="history" className="rounded-lg data-[state=active]:bg-white" data-testid="history-tab">
                Historial ({historyReservations.length})
              </TabsTrigger>
              <TabsTrigger value="settings" className="rounded-lg data-[state=active]:bg-white" data-testid="settings-tab">
                Config
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="space-y-3">
              {pendingReservations.length === 0 ? (
                <div className="text-center py-12">
                  <CalendarDays className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">No hay reservas pendientes</p>
                </div>
              ) : (
                pendingReservations.map(reservation => (
                  <ReservationCard key={reservation.id} reservation={reservation} />
                ))
              )}
            </TabsContent>

            <TabsContent value="all" className="space-y-3 max-h-[600px] overflow-y-auto">
              {currentReservations.length === 0 ? (
                <div className="text-center py-12">
                  <CalendarDays className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">No hay reservas actuales</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-600 mb-3">
                    Mostrando reservas futuras ordenadas por fecha (más próxima primero)
                  </p>
                  {currentReservations.map(reservation => (
                    <ReservationCard key={reservation.id} reservation={reservation} />
                  ))}
                </>
              )}
            </TabsContent>

            <TabsContent value="history" className="space-y-3 max-h-[600px] overflow-y-auto">
              {historyReservations.length === 0 ? (
                <div className="text-center py-12">
                  <CalendarDays className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">No hay reservas en el historial</p>
                  <p className="text-xs text-gray-400 mt-2">Las reservas aprobadas pasadas aparecerán aquí</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-600 mb-3">
                    Historial de reservas aprobadas pasadas
                  </p>
                  {historyReservations.map(reservation => (
                    <ReservationCard key={reservation.id} reservation={reservation} />
                  ))}
                </>
              )}
            </TabsContent>

            <TabsContent value="settings">
              <div className="max-w-md mx-auto">
                <div className="flex items-center gap-3 mb-6">
                  <div className="bg-indigo-100 p-3 rounded-xl">
                    <Settings className="w-6 h-6 text-indigo-700" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">Configuración</h3>
                    <p className="text-sm text-gray-600">Actualiza tu email de contacto</p>
                  </div>
                </div>

                <form onSubmit={handleUpdateEmail} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-sm font-semibold text-gray-700">
                      Email de Notificaciones
                    </Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                      <Input
                        id="email"
                        data-testid="admin-email-input"
                        type="email"
                        placeholder="admin@ejemplo.com"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className="pl-10 h-12 rounded-xl border-gray-300"
                      />
                    </div>
                    <p className="text-xs text-gray-500">
                      Este email se usará para recibir notificaciones de nuevas reservas (próximamente)
                    </p>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700"
                    data-testid="save-settings-btn"
                  >
                    {loading ? 'Guardando...' : 'Guardar Cambios'}
                  </Button>
                </form>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Back to public view */}
        <div className="text-center mt-6">
          <a
            href="/"
            className="text-indigo-600 hover:text-indigo-800 font-medium text-sm transition-colors"
          >
            ← Ver calendario público
          </a>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar reserva?</AlertDialogTitle>
            <AlertDialogDescription>
              {reservationToDelete && (
                <>
                  Esta acción eliminará la reserva de <strong>{reservationToDelete.customer_name}</strong> para
                  el {format(parseISO(reservationToDelete.reservation_date), "d 'de' MMMM, yyyy", { locale: es })}.
                  <br /><br />
                  La fecha quedará disponible nuevamente para reservas.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="cancel-delete-btn">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
              data-testid="confirm-delete-btn"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminDashboard;