'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Truck,
  MapPin,
  Smartphone,
  Package,
  Dog,
  Circle,
  Hexagon,
  Wifi,
  WifiOff,
  Clock,
  Cpu,
  Radio,
  ShieldCheck,
  Check,
  Eye,
} from 'lucide-react';
import {
  TELTONIKA_DEVICE_MODELS,
  getTeltonikaModel,
  getTeltonikaModelsGrouped,
} from '@/lib/teltonika-models';
import { useGPSStore, type Geofence } from '@/store/gps-store';
import GeofenceDialog from '@/components/gps/geofence-dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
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
import { Skeleton } from '@/components/ui/skeleton';

// ── Types ───────────────────────────────────────────────────────────
interface Device {
  id: string;
  name: string;
  model?: string | null;
  type: string;
  status: string;
  iconColor: string;
  phoneNumber: string | null;
  imei: string | null;
  notes: string | null;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastSpeed: number;
  batteryLevel: number;
  userId: string | null;
  fleetId?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; email: string; role: string };
  fleet?: { id: string; name: string; color: string } | null;
  geofences?: Geofence[];
  _count?: { alerts: number; geofences?: number };
}

interface UserOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface DeviceFormData {
  name: string;
  model: string;
  type: string;
  iconColor: string;
  phoneNumber: string;
  imei: string;
  notes: string;
  userId: string;
  geofenceIds: string[];
}

const NO_USER = '__none__';

const emptyForm: DeviceFormData = {
  name: 'Teltonika FMC920',
  model: 'FMC920',
  type: 'vehicle',
  iconColor: '#22c55e',
  phoneNumber: '',
  imei: '',
  notes: '',
  userId: NO_USER,
  geofenceIds: [],
};

// ── Constants ───────────────────────────────────────────────────────
const typeLabels: Record<string, string> = {
  vehicle: 'Kendaraan',
  person: 'Orang',
  pet: 'Hewan',
  asset: 'Aset',
};

const typeIcons: Record<string, React.ReactNode> = {
  vehicle: <Truck className="w-4 h-4" />,
  person: <Smartphone className="w-4 h-4" />,
  pet: <Dog className="w-4 h-4" />,
  asset: <Package className="w-4 h-4" />,
};

const statusConfig: Record<string, { label: string; className: string; icon: React.ReactNode }> = {
  online: {
    label: 'Online',
    className: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100',
    icon: <Wifi className="w-3 h-3" />,
  },
  offline: {
    label: 'Offline',
    className: 'bg-gray-100 text-gray-600 hover:bg-gray-100',
    icon: <WifiOff className="w-3 h-3" />,
  },
  idle: {
    label: 'Idle',
    className: 'bg-amber-100 text-amber-700 hover:bg-amber-100',
    icon: <Clock className="w-3 h-3" />,
  },
};

const colorPresets = [
  '#22c55e',
  '#3b82f6',
  '#ef4444',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#14b8a6',
];

// ── Component ───────────────────────────────────────────────────────
export default function DeviceManagementPanel() {
  const {
    geofences: storeGeofences,
    setGeofences: setStoreGeofences,
    updateGeofence: updateStoreGeofence,
    setActiveNavTab,
    setFocusedGeofenceId,
    currentUser,
  } = useGPSStore();

  const [devices, setDevices] = useState<Device[]>([]);
  const [allGeofences, setAllGeofences] = useState<Geofence[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserOption[]>([]);

  // Create / Edit Device Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [form, setForm] = useState<DeviceFormData>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  // Dedicated Polygon / Geofence Activation Dialog for a specific Device
  const [polygonDevice, setPolygonDevice] = useState<Device | null>(null);
  const [gfDialogOpen, setGfDialogOpen] = useState(false);
  const [gfInitialShape, setGfInitialShape] = useState<'polygon' | 'circle'>('polygon');
  const [gfTargetDeviceId, setGfTargetDeviceId] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Device | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Fetch users (scoped to current user's subtree) ───────────────
  useEffect(() => {
    fetch('/api/users', {
      headers: {
        'x-user-id': currentUser?.id || '',
        'x-user-role': currentUser?.role || '',
      },
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setUsers(data);
      })
      .catch(() => {});
  }, [currentUser?.id, currentUser?.role]);

  // ── Fetch devices & geofences ────────────────────────────────────
  const fetchDevicesAndGeofences = useCallback(async () => {
    try {
      setLoading(true);
      const params = search ? `?search=${encodeURIComponent(search)}` : '';
      const [devRes, gfRes] = await Promise.all([
        fetch(`/api/devices${params}`),
        fetch('/api/geofences'),
      ]);
      if (!devRes.ok) throw new Error('Gagal memuat perangkat');
      const [devData, gfData] = await Promise.all([devRes.json(), gfRes.json()]);
      if (Array.isArray(devData)) setDevices(devData);
      if (Array.isArray(gfData)) {
        setAllGeofences(gfData);
        setStoreGeofences(gfData);
      }
    } catch {
      toast.error('Gagal memuat daftar perangkat');
    } finally {
      setLoading(false);
    }
  }, [search, setStoreGeofences]);

  useEffect(() => {
    fetchDevicesAndGeofences();
  }, [fetchDevicesAndGeofences]);

  // Keep local polygonDevice synced with latest devices data
  useEffect(() => {
    if (polygonDevice) {
      const updated = devices.find((d) => d.id === polygonDevice.id);
      if (updated) setPolygonDevice(updated);
    }
  }, [devices, polygonDevice]);

  // ── Client-side filter ───────────────────────────────────────────
  const filteredDevices = devices.filter((d) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      d.name.toLowerCase().includes(q) ||
      (d.imei && d.imei.toLowerCase().includes(q)) ||
      (d.phoneNumber && d.phoneNumber.toLowerCase().includes(q))
    );
  });

  // ── Toggle geofence active status directly ───────────────────────
  const handleToggleGeofenceActive = async (gf: Geofence, active: boolean) => {
    try {
      const res = await fetch(`/api/geofences/${gf.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (!res.ok) throw new Error('Gagal mengubah status geofence');
      const updated = await res.json();
      updateStoreGeofence(updated);
      toast.success(
        `${gf.shape === 'polygon' ? 'Poligon' : 'Lingkaran'} "${gf.name}" ${
          active ? 'diaktifkan' : 'dinonaktifkan'
        }`
      );
      fetchDevicesAndGeofences();
    } catch {
      toast.error('Gagal mengubah status aktifasi geofence');
    }
  };

  // ── Assign / Unassign existing geofence to a device ──────────────
  const handleAssignGeofenceToDevice = async (
    gf: Geofence,
    targetDeviceId: string | null,
    activate = true
  ) => {
    try {
      const res = await fetch(`/api/geofences/${gf.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: targetDeviceId,
          ...(activate ? { active: true } : {}),
        }),
      });
      if (!res.ok) throw new Error('Gagal menghubungkan geofence');
      const updated = await res.json();
      updateStoreGeofence(updated);
      toast.success(
        targetDeviceId
          ? `Zona "${gf.name}" diaktifkan pada perangkat`
          : `Zona "${gf.name}" dilepaskan dari perangkat`
      );
      fetchDevicesAndGeofences();
    } catch {
      toast.error('Gagal memperbarui penugasan geofence');
    }
  };

  // ── Open create dialog ───────────────────────────────────────────
  const openCreate = () => {
    setEditingDevice(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  // ── Open edit dialog ─────────────────────────────────────────────
  const openEdit = (device: Device) => {
    setEditingDevice(device);
    setForm({
      name: device.name,
      model: device.model || 'FMC920',
      type: device.type,
      iconColor: device.iconColor,
      phoneNumber: device.phoneNumber || '',
      imei: device.imei || '',
      notes: device.notes || '',
      userId: device.userId || NO_USER,
      geofenceIds: device.geofences?.map((g) => g.id) || [],
    });
    setDialogOpen(true);
  };

  const toggleFormGeofence = (gfId: string) => {
    setForm((prev) => ({
      ...prev,
      geofenceIds: prev.geofenceIds.includes(gfId)
        ? prev.geofenceIds.filter((id) => id !== gfId)
        : [...prev.geofenceIds, gfId],
    }));
  };

  // ── Submit (create or update) ────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Nama perangkat wajib diisi');
      return;
    }

    try {
      setSubmitting(true);

      if (editingDevice) {
        const res = await fetch(`/api/devices/${editingDevice.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            userId: form.userId === NO_USER ? null : form.userId,
            geofenceIds: form.geofenceIds,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Gagal mengupdate perangkat');
        }
        toast.success('Perangkat & aktifasi geofence berhasil diperbarui');
      } else {
        const res = await fetch('/api/devices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            userId: form.userId === NO_USER ? null : form.userId,
            geofenceIds: form.geofenceIds,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Gagal menambah perangkat');
        }
        toast.success('Perangkat berhasil ditambahkan');
      }

      setDialogOpen(false);
      fetchDevicesAndGeofences();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Delete ───────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/devices/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Gagal menghapus perangkat');
      }
      toast.success('Perangkat berhasil dihapus');
      setDeleteTarget(null);
      fetchDevicesAndGeofences();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setDeleting(false);
    }
  };

  // ── Render ───────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <MapPin className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Manajemen Perangkat</h2>
          <Badge variant="secondary" className="text-xs">
            {devices.length} perangkat
          </Badge>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Cari nama, IMEI, atau No. HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 border-violet-500/40 text-violet-600 hover:bg-violet-500/10"
            onClick={() => {
              setGfTargetDeviceId(null);
              setGfInitialShape('polygon');
              setGfDialogOpen(true);
            }}
          >
            <Hexagon className="w-4 h-4" />
            Buat Geofence Poligon
          </Button>
          <Button onClick={openCreate} size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            Tambah Perangkat
          </Button>
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="rounded-lg border bg-card">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4 border-b last:border-b-0">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && filteredDevices.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Truck className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm font-medium">Tidak ada perangkat ditemukan</p>
          <p className="text-xs mt-1">
            Coba ubah kata kunci pencarian atau tambahkan perangkat baru
          </p>
        </div>
      )}

      {/* Content */}
      {!loading && filteredDevices.length > 0 && (
        <>
          {/* Desktop: Table view */}
          <div className="hidden md:block rounded-lg border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-48">Nama Perangkat</TableHead>
                  <TableHead className="w-28">User</TableHead>
                  <TableHead className="w-24">Status</TableHead>
                  <TableHead className="w-64">Aktifasi Poligon & Geofence</TableHead>
                  <TableHead className="hidden xl:table-cell">IMEI</TableHead>
                  <TableHead className="w-36 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDevices.map((device) => {
                  const typeIcon = typeIcons[device.type] || <Package className="w-4 h-4" />;
                  const statusCfg = statusConfig[device.status] || statusConfig.offline;
                  const deviceGeofences = device.geofences || [];
                  const polygonZones = deviceGeofences.filter((g) => g.shape === 'polygon');
                  const circleZones = deviceGeofences.filter((g) => g.shape !== 'polygon');

                  return (
                    <TableRow key={device.id} className="group">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: device.iconColor + '18',
                              color: device.iconColor,
                            }}
                          >
                            {typeIcon}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-medium text-sm">{device.name}</p>
                              <Badge
                                variant="outline"
                                className="text-[10px] font-mono border-primary/30 text-primary px-1.5 py-0 h-4"
                              >
                                {device.model || 'FMC920'}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {typeLabels[device.type] || device.type}
                              {device.fleet ? ` · Armada: ${device.fleet.name}` : ''}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {device.user ? (
                          <span className="text-sm text-muted-foreground">{device.user.name}</span>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={`gap-1 ${statusCfg.className}`}>
                          {statusCfg.icon}
                          {statusCfg.label}
                        </Badge>
                      </TableCell>

                      {/* Aktifasi Poligon & Geofence Column */}
                      <TableCell>
                        <div className="flex flex-col gap-1.5">
                          {deviceGeofences.length === 0 ? (
                            <span className="text-xs text-muted-foreground/70">
                              Belum ada poligon/zona aktif
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {deviceGeofences.map((gf) => {
                                const isPoly = gf.shape === 'polygon';
                                return (
                                  <div
                                    key={gf.id}
                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] ${
                                      gf.active
                                        ? isPoly
                                          ? 'bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-300'
                                          : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                                        : 'bg-muted/40 border-border text-muted-foreground'
                                    }`}
                                  >
                                    {isPoly ? (
                                      <Hexagon className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <Circle className="w-3 h-3 shrink-0" />
                                    )}
                                    <span className="truncate max-w-[110px] font-medium">
                                      {gf.name}
                                    </span>
                                    <Switch
                                      checked={gf.active}
                                      onCheckedChange={(checked) =>
                                        handleToggleGeofenceActive(gf, checked)
                                      }
                                      className="scale-75"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 text-[10px] px-2 gap-1 border-violet-500/30 text-violet-600 hover:bg-violet-500/10"
                              onClick={() => setPolygonDevice(device)}
                            >
                              <Hexagon className="w-3 h-3" />
                              Aktifasi Poligon ({polygonZones.length} Poligon, {circleZones.length}{' '}
                              Lingkaran)
                            </Button>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="hidden xl:table-cell text-muted-foreground text-sm font-mono">
                        {device.imei || '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1 border-violet-500/30 text-violet-600 hover:bg-violet-500/10"
                            onClick={() => setPolygonDevice(device)}
                            title="Kelola & Aktifkan Poligon Geofence"
                          >
                            <Hexagon className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">Poligon</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEdit(device)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(device)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile: Card view */}
          <div className="md:hidden space-y-3">
            {filteredDevices.map((device) => {
              const typeIcon = typeIcons[device.type] || <Package className="w-4 h-4" />;
              const statusCfg = statusConfig[device.status] || statusConfig.offline;
              const deviceGeofences = device.geofences || [];

              return (
                <div key={device.id} className="rounded-lg border bg-card p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: device.iconColor + '18',
                          color: device.iconColor,
                        }}
                      >
                        {typeIcon}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-medium text-sm">{device.name}</p>
                          <Badge
                            variant="outline"
                            className="text-[9px] font-mono border-primary/30 text-primary px-1.5 py-0 h-3.5"
                          >
                            {device.model || 'FMC920'}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                          {typeIcon}
                          {typeLabels[device.type] || device.type}
                        </div>
                      </div>
                    </div>
                    <Badge
                      variant="secondary"
                      className={`gap-1 text-[11px] ${statusCfg.className}`}
                    >
                      {statusCfg.icon}
                      {statusCfg.label}
                    </Badge>
                  </div>

                  {/* Mobile Polygon & Geofence Activation Box */}
                  <div className="p-2.5 rounded-lg border bg-violet-500/5 border-violet-500/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                        <Hexagon className="w-3.5 h-3.5" />
                        Geofence & Poligon ({deviceGeofences.length})
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 text-[10px] px-2 border-violet-500/40 text-violet-600"
                        onClick={() => setPolygonDevice(device)}
                      >
                        Kelola / Aktifkan
                      </Button>
                    </div>
                    {deviceGeofences.length > 0 && (
                      <div className="space-y-1">
                        {deviceGeofences.map((gf) => (
                          <div
                            key={gf.id}
                            className="flex items-center justify-between text-xs bg-background/80 px-2 py-1 rounded border"
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              {gf.shape === 'polygon' ? (
                                <Hexagon className="w-3 h-3 text-violet-500 shrink-0" />
                              ) : (
                                <Circle className="w-3 h-3 text-rose-500 shrink-0" />
                              )}
                              <span className="truncate">{gf.name}</span>
                            </span>
                            <Switch
                              checked={gf.active}
                              onCheckedChange={(checked) =>
                                handleToggleGeofenceActive(gf, checked)
                              }
                              className="scale-75"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-1 border-t">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1 text-xs"
                      onClick={() => openEdit(device)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1 text-xs text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(device)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Dedicated Polygon & Geofence Activation Modal per Device */}
      <Dialog
        open={!!polygonDevice && !gfDialogOpen}
        onOpenChange={(open) => {
          if (!open && !gfDialogOpen) setPolygonDevice(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Hexagon className="w-5 h-5 text-violet-600" />
              <span>Aktifasi Poligon & Geofence — {polygonDevice?.name}</span>
            </DialogTitle>
          </DialogHeader>

          {polygonDevice && (
            <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto">
              {/* Quick Create New Polygon / Circle for this Device */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs"
                  onClick={() => {
                    setGfTargetDeviceId(polygonDevice.id);
                    setGfInitialShape('polygon');
                    setGfDialogOpen(true);
                  }}
                >
                  <Hexagon className="w-4 h-4" />
                  + Buat Poligon Baru
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-rose-500/40 text-rose-600 hover:bg-rose-500/10 text-xs"
                  onClick={() => {
                    setGfTargetDeviceId(polygonDevice.id);
                    setGfInitialShape('circle');
                    setGfDialogOpen(true);
                  }}
                >
                  <Circle className="w-4 h-4" />
                  + Buat Lingkaran Baru
                </Button>
              </div>

              {/* Assigned Geofences on this Device */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  Zona Geofence Terhubung pada {polygonDevice.name} (
                  {polygonDevice.geofences?.length || 0})
                </Label>
                {!polygonDevice.geofences || polygonDevice.geofences.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed text-center text-xs text-muted-foreground">
                    Belum ada zona Poligon atau Lingkaran pada perangkat ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {polygonDevice.geofences.map((gf) => {
                      const isPoly = gf.shape === 'polygon';
                      const vCount = Array.isArray(gf.coordinates) ? gf.coordinates.length : 0;
                      return (
                        <div
                          key={gf.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg border bg-card"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isPoly
                                  ? 'bg-violet-500/15 text-violet-600'
                                  : 'bg-rose-500/15 text-rose-600'
                              }`}
                            >
                              {isPoly ? (
                                <Hexagon className="w-4 h-4" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold truncate">{gf.name}</p>
                                <Badge variant="outline" className="text-[9px] h-4 px-1.5">
                                  {isPoly ? `Poligon (${vCount} titik)` : `Lingkaran (${gf.radius}m)`}
                                </Badge>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                Pemicu: {gf.type} · Status:{' '}
                                <span
                                  className={
                                    gf.active ? 'text-emerald-600 font-semibold' : 'text-gray-500'
                                  }
                                >
                                  {gf.active ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Lihat di Peta"
                              onClick={() => {
                                setFocusedGeofenceId(gf.id);
                                setPolygonDevice(null);
                                setActiveNavTab('monitor');
                              }}
                            >
                              <Eye className="w-3.5 h-3.5 text-primary" />
                            </Button>
                            <Switch
                              checked={gf.active}
                              onCheckedChange={(checked) =>
                                handleToggleGeofenceActive(gf, checked)
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Other Available Polygons & Circles to Activate on this Device */}
              {(() => {
                const otherZones = allGeofences.filter((g) => g.deviceId !== polygonDevice.id);
                if (otherZones.length === 0) return null;
                return (
                  <div className="space-y-2 pt-2 border-t">
                    <Label className="text-xs font-semibold text-muted-foreground">
                      Hubungkan & Aktifkan dari Zona Poligon / Lingkaran Lainnya (
                      {otherZones.length})
                    </Label>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {otherZones.map((gf) => {
                        const isPoly = gf.shape === 'polygon';
                        return (
                          <div
                            key={gf.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg border bg-muted/20"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isPoly ? (
                                <Hexagon className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                              ) : (
                                <Circle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              )}
                              <span className="text-xs font-medium truncate">{gf.name}</span>
                              <Badge variant="secondary" className="text-[9px] h-4 px-1">
                                {isPoly ? 'Poligon' : 'Lingkaran'}
                              </Badge>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[10px] px-2.5 border-violet-500/40 text-violet-600 hover:bg-violet-500/10"
                              onClick={() =>
                                handleAssignGeofenceToDevice(gf, polygonDevice.id, true)
                              }
                            >
                              Aktifkan di Perangkat Ini
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPolygonDevice(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Device Dialog */}
      <Dialog open={dialogOpen && !gfDialogOpen} onOpenChange={(open) => {
        if (!open && !gfDialogOpen) setDialogOpen(false);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingDevice ? 'Edit Perangkat' : 'Tambah Perangkat Baru'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto">
            {/* Teltonika Hardware Model Dropdown */}
            {(() => {
              const selectedModelInfo = getTeltonikaModel(form.model);
              return (
                <div className="space-y-1.5 p-3 rounded-lg border bg-muted/20 border-primary/20">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="device-model"
                      className="text-xs font-semibold flex items-center gap-1.5 text-primary"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      Jenis / Tipe / Seri Teltonika *
                    </Label>
                    <Badge
                      variant="outline"
                      className="text-[9px] px-1.5 py-0 h-4 border-primary/40 text-primary"
                    >
                      {selectedModelInfo.recommendedCodec}
                    </Badge>
                  </div>

                  <Select
                    value={form.model}
                    onValueChange={(val) => {
                      const info = getTeltonikaModel(val);
                      setForm((f) => {
                        const isDefaultName =
                          !f.name ||
                          f.name === 'Teltonika FMC920' ||
                          TELTONIKA_DEVICE_MODELS.some(
                            (m) => m.fullName === f.name || m.label === f.name
                          );

                        return {
                          ...f,
                          model: val,
                          type: info.defaultType,
                          iconColor: info.defaultColor,
                          name: isDefaultName ? info.fullName : f.name,
                        };
                      });
                    }}
                  >
                    <SelectTrigger id="device-model" className="h-9 text-xs bg-background">
                      <SelectValue placeholder="Pilih jenis/seri perangkat Teltonika" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {Object.entries(getTeltonikaModelsGrouped()).map(([cat, models]) => (
                        <div key={cat} className="py-1">
                          <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider bg-muted/50 rounded-sm mb-1">
                            {cat}
                          </div>
                          {models.map((m) => (
                            <SelectItem key={m.model} value={m.model} className="text-xs">
                              <div className="flex items-center justify-between gap-2 w-full">
                                <span className="font-medium text-foreground">{m.label}</span>
                                <span className="text-[10px] text-muted-foreground shrink-0">
                                  {m.connectivity}
                                </span>
                              </div>
                            </SelectItem>
                          ))}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="pt-1 text-[11px] space-y-1 text-muted-foreground">
                    <p className="line-clamp-2 leading-tight">{selectedModelInfo.description}</p>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted text-[9px] font-medium text-foreground">
                        <Radio className="w-2.5 h-2.5 text-primary" />{' '}
                        {selectedModelInfo.connectivity}
                      </span>
                      {selectedModelInfo.hasBle && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted text-[9px] font-medium text-foreground">
                          BLE 4.0
                        </span>
                      )}
                      {selectedModelInfo.hasCanbus && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[9px] font-medium">
                          CAN-bus / OBD
                        </span>
                      )}
                      {selectedModelInfo.backupBattery && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-medium">
                          <ShieldCheck className="w-2.5 h-2.5" /> Baterai Cadangan
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              <Label htmlFor="device-name">Nama Perangkat</Label>
              <Input
                id="device-name"
                placeholder="Contoh: Mobil Avanza B 1234 XY"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            {/* Aktifasi Poligon & Geofence inside Device Form */}
            <div className="space-y-2 p-3 rounded-lg border bg-violet-500/5 border-violet-500/20">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                  <Hexagon className="w-3.5 h-3.5" />
                  Aktifasi Zona Poligon & Lingkaran ({form.geofenceIds.length} dipilih)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 text-[10px] px-2 border-violet-500/40 text-violet-600"
                  onClick={() => {
                    setGfTargetDeviceId(editingDevice?.id || null);
                    setGfInitialShape('polygon');
                    setGfDialogOpen(true);
                  }}
                >
                  + Poligon Baru
                </Button>
              </div>
              <div className="max-h-36 overflow-y-auto rounded-md border bg-background divide-y">
                {allGeofences.length === 0 ? (
                  <div className="p-3 text-center text-xs text-muted-foreground">
                    Belum ada zona geofence. Klik &ldquo;+ Poligon Baru&rdquo; untuk membuat.
                  </div>
                ) : (
                  allGeofences.map((gf) => {
                    const isSelected = form.geofenceIds.includes(gf.id);
                    const isPoly = gf.shape === 'polygon';
                    return (
                      <button
                        key={gf.id}
                        type="button"
                        onClick={() => toggleFormGeofence(gf.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-muted/50 transition-colors cursor-pointer ${
                          isSelected ? 'bg-violet-500/10' : ''
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-violet-600 border-violet-600 text-white'
                              : 'border-muted-foreground/40'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                        {isPoly ? (
                          <Hexagon className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="text-xs font-medium flex-1 truncate">{gf.name}</span>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5">
                          {isPoly ? 'Poligon' : 'Lingkaran'}
                        </Badge>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-user">Ditugaskan ke User</Label>
              <Select
                value={form.userId}
                onValueChange={(v) => setForm((f) => ({ ...f, userId: v }))}
              >
                <SelectTrigger id="device-user">
                  <SelectValue placeholder="Pilih user (opsional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Tanpa User</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-type">Tipe</Label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}
              >
                <SelectTrigger id="device-type">
                  <SelectValue placeholder="Pilih tipe perangkat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vehicle">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4" />
                      Kendaraan
                    </div>
                  </SelectItem>
                  <SelectItem value="person">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4" />
                      Orang
                    </div>
                  </SelectItem>
                  <SelectItem value="pet">
                    <div className="flex items-center gap-2">
                      <Dog className="w-4 h-4" />
                      Hewan
                    </div>
                  </SelectItem>
                  <SelectItem value="asset">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4" />
                      Aset
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Warna Ikon</Label>
              <div className="flex flex-wrap gap-2">
                {colorPresets.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="w-8 h-8 rounded-full border-2 transition-all hover:scale-110"
                    style={{
                      backgroundColor: color,
                      borderColor:
                        form.iconColor === color ? 'var(--foreground)' : 'transparent',
                      boxShadow:
                        form.iconColor === color
                          ? `0 0 0 2px var(--background), 0 0 0 4px ${color}`
                          : 'none',
                    }}
                    onClick={() => setForm((f) => ({ ...f, iconColor: color }))}
                    aria-label={`Pilih warna ${color}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-imei">IMEI</Label>
              <Input
                id="device-imei"
                placeholder="Masukkan nomor IMEI"
                value={form.imei}
                onChange={(e) => setForm((f) => ({ ...f, imei: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-phone">No. HP</Label>
              <Input
                id="device-phone"
                placeholder="Contoh: 08123456789"
                value={form.phoneNumber}
                onChange={(e) => setForm((f) => ({ ...f, phoneNumber: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-notes">Catatan</Label>
              <Textarea
                id="device-notes"
                placeholder="Catatan tambahan (opsional)"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting
                ? 'Menyimpan...'
                : editingDevice
                  ? 'Simpan Perubahan'
                  : 'Tambah Perangkat'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Geofence Creation Dialog triggered from Device Management */}
      <GeofenceDialog
        open={gfDialogOpen}
        onOpenChange={setGfDialogOpen}
        initialShape={gfInitialShape}
        defaultDeviceId={gfTargetDeviceId}
        onSuccess={(created) => {
          fetchDevicesAndGeofences();
          if (dialogOpen && created?.id) {
            setForm((prev) => ({
              ...prev,
              geofenceIds: prev.geofenceIds.includes(created.id)
                ? prev.geofenceIds
                : [...prev.geofenceIds, created.id],
            }));
          }
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Perangkat</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus perangkat{' '}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span>? Semua
              data lokasi, geofence, dan notifikasi terkait juga akan dihapus. Tindakan ini tidak
              dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
