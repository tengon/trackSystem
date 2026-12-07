'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Building2,
  Car,
  Smartphone,
  Dog,
  Package,
  Wifi,
  WifiOff,
  Clock,
  ChevronDown,
  ChevronRight,
  Check,
  Hexagon,
  Circle,
  Eye,
} from 'lucide-react';
import { useGPSStore, type Geofence } from '@/store/gps-store';
import GeofenceDialog from '@/components/gps/geofence-dialog';
import AddFleetVehicleDialog from '@/components/gps/add-fleet-vehicle-dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
interface FleetDevice {
  id: string;
  name: string;
  type: string;
  status: string;
  iconColor: string;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastSpeed: number;
  batteryLevel: number;
  user?: { id: string; name: string };
}

interface Fleet {
  id: string;
  name: string;
  description: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
  _count?: { devices: number; geofences?: number };
  devices?: FleetDevice[];
  geofences?: Geofence[];
}

interface DeviceOption {
  id: string;
  name: string;
  type: string;
  status: string;
  iconColor: string;
  fleetId: string | null;
}

interface FleetFormData {
  name: string;
  description: string;
  color: string;
  deviceIds: string[];
  geofenceIds: string[];
}

const emptyForm: FleetFormData = {
  name: '',
  description: '',
  color: '#22c55e',
  deviceIds: [],
  geofenceIds: [],
};

// ── Constants ───────────────────────────────────────────────────────
const typeIcons: Record<string, React.ReactNode> = {
  vehicle: <Car className="w-4 h-4" />,
  person: <Smartphone className="w-4 h-4" />,
  pet: <Dog className="w-4 h-4" />,
  asset: <Package className="w-4 h-4" />,
};

const typeLabels: Record<string, string> = {
  vehicle: 'Kendaraan',
  person: 'Orang',
  pet: 'Hewan',
  asset: 'Aset',
};

const statusConfig: Record<string, { label: string; className: string; icon: React.ReactNode }> = {
  online: {
    label: 'Aktif',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
    icon: <Wifi className="w-3 h-3" />,
  },
  offline: {
    label: 'Offline',
    className: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    icon: <WifiOff className="w-3 h-3" />,
  },
  idle: {
    label: 'Idle',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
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
export default function FleetManagementPanel() {
  const {
    setGeofences: setStoreGeofences,
    updateGeofence: updateStoreGeofence,
    setActiveNavTab,
    setFocusedGeofenceId,
  } = useGPSStore();

  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [allDevices, setAllDevices] = useState<DeviceOption[]>([]);
  const [allGeofences, setAllGeofences] = useState<Geofence[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedFleet, setExpandedFleet] = useState<string | null>(null);
  const [expandedFleetData, setExpandedFleetData] = useState<Fleet | null>(null);
  const [loadingExpanded, setLoadingExpanded] = useState(false);
  const [deviceSearch, setDeviceSearch] = useState('');

  // Create / Edit Fleet Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingFleet, setEditingFleet] = useState<Fleet | null>(null);
  const [form, setForm] = useState<FleetFormData>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  // Dedicated Add Armada / Vehicle Form Dialog
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);

  // Dedicated Polygon & Geofence Activation Modal per Armada
  const [polygonFleet, setPolygonFleet] = useState<Fleet | null>(null);
  const [gfDialogOpen, setGfDialogOpen] = useState(false);
  const [gfInitialShape, setGfInitialShape] = useState<'polygon' | 'circle'>('polygon');
  const [gfTargetFleetId, setGfTargetFleetId] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Fleet | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Fetch fleets, devices & geofences ─────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [fleetsRes, devicesRes, geofencesRes] = await Promise.all([
        fetch('/api/fleets'),
        fetch('/api/devices'),
        fetch('/api/geofences'),
      ]);
      const [fleetsData, devicesData, geofencesData] = await Promise.all([
        fleetsRes.json(),
        devicesRes.json(),
        geofencesRes.json(),
      ]);
      if (Array.isArray(fleetsData)) setFleets(fleetsData);
      if (Array.isArray(devicesData)) setAllDevices(devicesData);
      if (Array.isArray(geofencesData)) {
        setAllGeofences(geofencesData);
        setStoreGeofences(geofencesData);
      }
    } catch {
      toast.error('Gagal memuat data armada');
    } finally {
      setLoading(false);
    }
  }, [setStoreGeofences]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Keep polygonFleet synced with latest fleets data
  useEffect(() => {
    if (polygonFleet) {
      const updated = fleets.find((f) => f.id === polygonFleet.id);
      if (updated) setPolygonFleet(updated);
    }
  }, [fleets, polygonFleet]);

  // ── Toggle geofence active status directly ────────────────────────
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
        } pada armada`
      );
      fetchData();
    } catch {
      toast.error('Gagal mengubah status aktifasi geofence');
    }
  };

  // ── Assign / Activate existing geofence on an Armada ──────────────
  const handleAssignGeofenceToFleet = async (
    gf: Geofence,
    targetFleetId: string | null,
    activate = true
  ) => {
    try {
      const res = await fetch(`/api/geofences/${gf.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fleetId: targetFleetId,
          ...(activate ? { active: true } : {}),
        }),
      });
      if (!res.ok) throw new Error('Gagal menghubungkan geofence ke armada');
      const updated = await res.json();
      updateStoreGeofence(updated);
      toast.success(
        targetFleetId
          ? `Zona "${gf.name}" berhasil diaktifkan pada armada`
          : `Zona "${gf.name}" dilepaskan dari armada`
      );
      fetchData();
    } catch {
      toast.error('Gagal memperbarui penugasan geofence armada');
    }
  };

  // ── Filter ─────────────────────────────────────────────────────────
  const filteredFleets = fleets.filter((f) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      f.name.toLowerCase().includes(q) ||
      (f.description && f.description.toLowerCase().includes(q))
    );
  });

  // Available devices (not in any fleet, or in current editing fleet)
  const getAvailableDevices = useCallback(() => {
    return allDevices
      .filter((d) => {
        if (editingFleet && d.fleetId === editingFleet.id) return true;
        return !d.fleetId;
      })
      .filter((d) => {
        if (!deviceSearch) return true;
        return d.name.toLowerCase().includes(deviceSearch.toLowerCase());
      });
  }, [allDevices, editingFleet, deviceSearch]);

  // ── Open create dialog ───────────────────────────────────────────
  const openCreate = () => {
    setEditingFleet(null);
    setForm(emptyForm);
    setDeviceSearch('');
    setDialogOpen(true);
  };

  // ── Toggle fleet expansion (lazy-loads full devices) ──────────
  const handleToggleExpand = async (fleetId: string) => {
    if (expandedFleet === fleetId) {
      setExpandedFleet(null);
      setExpandedFleetData(null);
      return;
    }
    setExpandedFleet(fleetId);
    setExpandedFleetData(null);
    setLoadingExpanded(true);
    try {
      const res = await fetch(`/api/fleets/${fleetId}`);
      if (res.ok) {
        const data = await res.json();
        setExpandedFleetData(data);
        setFleets((prev) =>
          prev.map((f) =>
            f.id === fleetId
              ? { ...f, devices: data.devices, geofences: data.geofences }
              : f
          )
        );
      }
    } catch {
      toast.error('Gagal memuat perangkat armada');
    } finally {
      setLoadingExpanded(false);
    }
  };

  // ── Open edit dialog ─────────────────────────────────────────────
  const openEdit = async (fleet: Fleet) => {
    setEditingFleet(fleet);
    setForm({
      name: fleet.name,
      description: fleet.description || '',
      color: fleet.color,
      deviceIds: [],
      geofenceIds: fleet.geofences?.map((g) => g.id) || [],
    });
    setDialogOpen(true);

    try {
      const res = await fetch(`/api/fleets/${fleet.id}`);
      if (res.ok) {
        const data = await res.json();
        setForm((prev) => ({
          ...prev,
          deviceIds: data.devices?.map((d: FleetDevice) => d.id) || [],
          geofenceIds: data.geofences?.map((g: Geofence) => g.id) || [],
        }));
      }
    } catch {
      /* keep empty */
    }
  };

  const toggleDevice = (deviceId: string) => {
    setForm((prev) => ({
      ...prev,
      deviceIds: prev.deviceIds.includes(deviceId)
        ? prev.deviceIds.filter((id) => id !== deviceId)
        : [...prev.deviceIds, deviceId],
    }));
  };

  const toggleGeofenceInForm = (gfId: string) => {
    setForm((prev) => ({
      ...prev,
      geofenceIds: prev.geofenceIds.includes(gfId)
        ? prev.geofenceIds.filter((id) => id !== gfId)
        : [...prev.geofenceIds, gfId],
    }));
  };

  // ── Submit ───────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Nama armada wajib diisi');
      return;
    }

    try {
      setSubmitting(true);

      if (editingFleet) {
        const res = await fetch(`/api/fleets/${editingFleet.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            description: form.description || null,
            color: form.color,
            deviceIds: form.deviceIds,
            geofenceIds: form.geofenceIds,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Gagal mengupdate armada');
        }
        toast.success('Armada & aktifasi poligon berhasil diperbarui');
      } else {
        const res = await fetch('/api/fleets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            description: form.description || null,
            color: form.color,
            deviceIds: form.deviceIds,
            geofenceIds: form.geofenceIds,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Gagal menambah armada');
        }
        toast.success('Armada berhasil ditambahkan');
      }

      setDialogOpen(false);
      fetchData();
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
      const res = await fetch(`/api/fleets/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Gagal menghapus armada');
      }
      toast.success('Armada berhasil dihapus');
      setDeleteTarget(null);
      setExpandedFleet(null);
      fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setDeleting(false);
    }
  };

  const getFleetStatusCounts = (fleet: Fleet) => {
    if (!fleet.devices?.length) return { online: 0, idle: 0, offline: 0 };
    return {
      online: fleet.devices.filter((d) => d.status === 'online').length,
      idle: fleet.devices.filter((d) => d.status === 'idle').length,
      offline: fleet.devices.filter((d) => d.status === 'offline').length,
    };
  };

  const availableDevices = getAvailableDevices();

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Building2 className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Manajemen Armada</h2>
          <Badge variant="secondary" className="text-xs">
            {fleets.length} armada
          </Badge>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Cari armada..."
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
              setGfTargetFleetId(fleets[0]?.id || null);
              setGfInitialShape('polygon');
              setGfDialogOpen(true);
            }}
          >
            <Hexagon className="w-4 h-4" />
            Buat Poligon Armada
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={openCreate}
          >
            <Building2 className="w-4 h-4" />
            Grup Armada
          </Button>
          <Button
            onClick={() => setAddVehicleOpen(true)}
            size="sm"
            className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
          >
            <Plus className="w-4 h-4" />
            Tambah Armada
          </Button>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-lg border bg-card p-4">
              <Skeleton className="h-5 w-32 mb-3" />
              <Skeleton className="h-3 w-48 mb-4" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-14" />
                <Skeleton className="h-6 w-14" />
                <Skeleton className="h-6 w-14" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && filteredFleets.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Building2 className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm font-medium">Belum ada armada</p>
          <p className="text-xs mt-1">Buat armada pertama untuk mengelompokkan perangkat</p>
        </div>
      )}

      {/* Fleet Cards Grid */}
      {!loading && filteredFleets.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFleets.map((fleet) => {
            const isExpanded = expandedFleet === fleet.id;
            const counts = getFleetStatusCounts(fleet);
            const totalDevices = fleet._count?.devices ?? fleet.devices?.length ?? 0;
            const fleetGeofences = fleet.geofences || [];
            const polygonCount = fleetGeofences.filter((g) => g.shape === 'polygon').length;
            const circleCount = fleetGeofences.filter((g) => g.shape !== 'polygon').length;

            return (
              <div
                key={fleet.id}
                className="rounded-xl border bg-card overflow-hidden transition-shadow hover:shadow-md flex flex-col"
              >
                {/* Card Header */}
                <div className="p-4 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: fleet.color + '18', color: fleet.color }}
                      >
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm truncate">{fleet.name}</h3>
                        {fleet.description && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {fleet.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-[10px] px-2 gap-1 border-violet-500/40 text-violet-600 hover:bg-violet-500/10"
                        onClick={() => setPolygonFleet(fleet)}
                        title="Aktifasi Poligon & Geofence Armada"
                      >
                        <Hexagon className="w-3 h-3" />
                        Poligon
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(fleet)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(fleet)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Status badges */}
                  <div className="flex items-center gap-1.5 mt-3">
                    <Badge variant="secondary" className="text-[10px] gap-0.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {counts.online} aktif
                    </Badge>
                    <Badge variant="secondary" className="text-[10px] gap-0.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      {counts.idle} idle
                    </Badge>
                    <Badge variant="secondary" className="text-[10px] gap-0.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                      {counts.offline} offline
                    </Badge>
                    <span className="text-[10px] text-muted-foreground ml-auto">
                      {totalDevices} perangkat
                    </span>
                  </div>

                  {/* Aktifasi Poligon & Geofence Armada Section */}
                  <div className="mt-3 p-2.5 rounded-lg border bg-violet-500/5 border-violet-500/20 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                        <Hexagon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Aktifasi Poligon Armada ({polygonCount} Poligon, {circleCount}{' '}
                          Lingkaran)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPolygonFleet(fleet)}
                        className="text-[10px] font-semibold text-violet-600 hover:underline cursor-pointer shrink-0"
                      >
                        + Kelola
                      </button>
                    </div>

                    {fleetGeofences.length === 0 ? (
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                        <span>Belum ada poligon/geofence aktif</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 text-[10px] px-2 border-violet-500/30 text-violet-600 hover:bg-violet-500/10"
                          onClick={() => {
                            setGfTargetFleetId(fleet.id);
                            setGfInitialShape('polygon');
                            setGfDialogOpen(true);
                          }}
                        >
                          + Buat Poligon
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {fleetGeofences.map((gf) => {
                          const isPoly = gf.shape === 'polygon';
                          const vCount = Array.isArray(gf.coordinates)
                            ? gf.coordinates.length
                            : 0;
                          return (
                            <div
                              key={gf.id}
                              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border bg-background/90 text-xs"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isPoly ? (
                                  <Hexagon className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                )}
                                <span className="font-medium truncate text-[11px]">
                                  {gf.name}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="text-[9px] h-4 px-1 shrink-0"
                                >
                                  {isPoly ? `Poligon (${vCount})` : `${gf.radius}m`}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFocusedGeofenceId(gf.id);
                                    setActiveNavTab('monitor');
                                  }}
                                  className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-primary cursor-pointer"
                                  title="Lihat Poligon di Peta"
                                >
                                  <Eye className="w-3 h-3" />
                                </button>
                                <Switch
                                  checked={gf.active}
                                  onCheckedChange={(checked) =>
                                    handleToggleGeofenceActive(gf, checked)
                                  }
                                  className="scale-75"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Expand toggle */}
                <button
                  onClick={() => handleToggleExpand(fleet.id)}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2 border-t text-xs text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer mt-auto"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  {loadingExpanded && !expandedFleetData
                    ? 'Memuat...'
                    : isExpanded
                      ? 'Sembunyikan perangkat'
                      : `Lihat ${totalDevices} perangkat`}
                </button>

                {/* Expanded device list */}
                {isExpanded && (
                  <div className="border-t max-h-64 overflow-y-auto">
                    {loadingExpanded && !expandedFleetData ? (
                      <div className="p-4 space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <div key={i} className="flex items-center gap-2.5">
                            <Skeleton className="w-7 h-7 rounded-md" />
                            <div className="flex-1 space-y-1">
                              <Skeleton className="h-3 w-32" />
                              <Skeleton className="h-2 w-20" />
                            </div>
                            <Skeleton className="h-4 w-10" />
                          </div>
                        ))}
                      </div>
                    ) : expandedFleetData?.devices && expandedFleetData.devices.length > 0 ? (
                      expandedFleetData.devices.map((device) => {
                        const status = statusConfig[device.status] || statusConfig.offline;
                        const icon =
                          typeIcons[device.type] || <Package className="w-3.5 h-3.5" />;
                        return (
                          <div
                            key={device.id}
                            className="flex items-center gap-2.5 px-4 py-2.5 border-b last:border-b-0 hover:bg-muted/30 transition-colors"
                          >
                            <div
                              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: device.iconColor + '18',
                                color: device.iconColor,
                              }}
                            >
                              {icon}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium truncate">{device.name}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {typeLabels[device.type] || device.type}
                                {device.user ? ` · ${device.user.name}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {device.lastSpeed > 0 && (
                                <span className="text-[10px] text-muted-foreground">
                                  {Math.round(device.lastSpeed)} km/h
                                </span>
                              )}
                              <Badge
                                variant="secondary"
                                className={`text-[9px] h-4 px-1.5 gap-0.5 ${status.className}`}
                              >
                                {status.icon}
                                {status.label}
                              </Badge>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-xs text-muted-foreground">
                        Tidak ada perangkat dalam armada ini
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Dedicated Polygon & Geofence Activation Modal per Armada */}
      <Dialog
        open={!!polygonFleet && !gfDialogOpen}
        onOpenChange={(open) => {
          if (!open && !gfDialogOpen) setPolygonFleet(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Hexagon className="w-5 h-5 text-violet-600" />
              <span>Aktifasi Poligon & Geofence Armada — {polygonFleet?.name}</span>
            </DialogTitle>
          </DialogHeader>

          {polygonFleet && (
            <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs"
                  onClick={() => {
                    setGfTargetFleetId(polygonFleet.id);
                    setGfInitialShape('polygon');
                    setGfDialogOpen(true);
                  }}
                >
                  <Hexagon className="w-4 h-4" />
                  + Buat Poligon Armada
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-rose-500/40 text-rose-600 hover:bg-rose-500/10 text-xs"
                  onClick={() => {
                    setGfTargetFleetId(polygonFleet.id);
                    setGfInitialShape('circle');
                    setGfDialogOpen(true);
                  }}
                >
                  <Circle className="w-4 h-4" />
                  + Buat Lingkaran Armada
                </Button>
              </div>

              {/* Currently Assigned Geofences on this Armada */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  Zona Poligon & Lingkaran pada {polygonFleet.name} (
                  {polygonFleet.geofences?.length || 0})
                </Label>
                {!polygonFleet.geofences || polygonFleet.geofences.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed text-center text-xs text-muted-foreground">
                    Belum ada zona Poligon atau Lingkaran yang diaktifkan pada armada ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {polygonFleet.geofences.map((gf) => {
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
                                  {isPoly
                                    ? `Poligon (${vCount} titik)`
                                    : `Lingkaran (${gf.radius}m)`}
                                </Badge>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                Pemicu: {gf.type} · Status:{' '}
                                <span
                                  className={
                                    gf.active
                                      ? 'text-emerald-600 font-semibold'
                                      : 'text-gray-500'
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
                                setPolygonFleet(null);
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

              {/* Other Available Polygons & Circles to Activate on this Armada */}
              {(() => {
                const otherZones = allGeofences.filter((g) => g.fleetId !== polygonFleet.id);
                if (otherZones.length === 0) return null;
                return (
                  <div className="space-y-2 pt-2 border-t">
                    <Label className="text-xs font-semibold text-muted-foreground">
                      Pilih & Aktifkan dari Zona Poligon / Lingkaran Tersedia ({otherZones.length})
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
                                handleAssignGeofenceToFleet(gf, polygonFleet.id, true)
                              }
                            >
                              Aktifkan di Armada Ini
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
            <Button variant="outline" size="sm" onClick={() => setPolygonFleet(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Armada Dialog */}
      <Dialog open={dialogOpen && !gfDialogOpen} onOpenChange={(open) => {
        if (!open && !gfDialogOpen) setDialogOpen(false);
      }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingFleet ? 'Edit Armada' : 'Tambah Armada Baru'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto">
            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="fleet-name">Nama Armada *</Label>
              <Input
                id="fleet-name"
                placeholder="Contoh: Armada Pengiriman Jakarta"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="fleet-desc">Deskripsi</Label>
              <Textarea
                id="fleet-desc"
                placeholder="Deskripsi armada (opsional)"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>

            {/* Color */}
            <div className="space-y-2">
              <Label>Warna Armada</Label>
              <div className="flex flex-wrap gap-2">
                {colorPresets.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="w-8 h-8 rounded-full border-2 transition-all hover:scale-110"
                    style={{
                      backgroundColor: color,
                      borderColor: form.color === color ? 'var(--foreground)' : 'transparent',
                      boxShadow:
                        form.color === color
                          ? `0 0 0 2px var(--background), 0 0 0 4px ${color}`
                          : 'none',
                    }}
                    onClick={() => setForm((f) => ({ ...f, color }))}
                    aria-label={`Pilih warna ${color}`}
                  />
                ))}
              </div>
            </div>

            {/* Aktifasi Poligon & Geofence Armada inside Form */}
            <div className="space-y-2 p-3 rounded-lg border bg-violet-500/5 border-violet-500/20">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                  <Hexagon className="w-3.5 h-3.5" />
                  Aktifasi Poligon & Geofence Armada ({form.geofenceIds.length} dipilih)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 text-[10px] px-2 border-violet-500/40 text-violet-600"
                  onClick={() => {
                    setGfTargetFleetId(editingFleet?.id || null);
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
                    Belum ada zona poligon/geofence. Klik &ldquo;+ Poligon Baru&rdquo; untuk
                    membuat.
                  </div>
                ) : (
                  allGeofences.map((gf) => {
                    const isSelected = form.geofenceIds.includes(gf.id);
                    const isPoly = gf.shape === 'polygon';
                    return (
                      <button
                        key={gf.id}
                        type="button"
                        onClick={() => toggleGeofenceInForm(gf.id)}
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

            {/* Device selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Perangkat ({form.deviceIds.length} dipilih)</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[10px]"
                  onClick={() =>
                    setForm((f) => ({ ...f, deviceIds: availableDevices.map((d) => d.id) }))
                  }
                >
                  Pilih Semua
                </Button>
              </div>
              <Input
                placeholder="Cari perangkat..."
                value={deviceSearch}
                onChange={(e) => setDeviceSearch(e.target.value)}
                className="h-8 text-xs mb-2"
              />
              <div className="max-h-44 overflow-y-auto rounded-md border divide-y">
                {availableDevices.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Tidak ada perangkat tersedia
                  </div>
                ) : (
                  availableDevices.map((device) => {
                    const isSelected = form.deviceIds.includes(device.id);
                    const icon =
                      typeIcons[device.type] || <Package className="w-3.5 h-3.5" />;
                    return (
                      <button
                        key={device.id}
                        type="button"
                        onClick={() => toggleDevice(device.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-muted/50 transition-colors cursor-pointer ${
                          isSelected ? 'bg-primary/5' : ''
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-primary border-primary'
                              : 'border-muted-foreground/30'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                        </div>
                        <div
                          className="w-6 h-6 rounded flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: device.iconColor + '18',
                            color: device.iconColor,
                          }}
                        >
                          {icon}
                        </div>
                        <span className="text-xs font-medium flex-1 truncate">
                          {device.name}
                        </span>
                        <Badge variant="secondary" className="text-[9px] h-4 px-1 gap-0.5">
                          <div
                            className={`w-1.5 h-1.5 rounded-full ${
                              device.status === 'online'
                                ? 'bg-emerald-500'
                                : device.status === 'idle'
                                  ? 'bg-amber-500'
                                  : 'bg-gray-400'
                            }`}
                          />
                          {statusConfig[device.status]?.label || device.status}
                        </Badge>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting
                ? 'Menyimpan...'
                : editingFleet
                  ? 'Simpan Perubahan'
                  : 'Tambah Armada'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Geofence Creation Dialog triggered from Fleet Management */}
      <GeofenceDialog
        open={gfDialogOpen}
        onOpenChange={setGfDialogOpen}
        initialShape={gfInitialShape}
        defaultFleetId={gfTargetFleetId}
        onSuccess={(created) => {
          fetchData();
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

      {/* Add Armada / Vehicle Form Dialog */}
      <AddFleetVehicleDialog
        open={addVehicleOpen}
        onOpenChange={setAddVehicleOpen}
        existingGroups={fleets.map((f) => ({ id: f.id, name: f.name }))}
        onSaved={() => {
          fetchData();
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Armada</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus armada{' '}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span>?
              Perangkat di dalam armada tidak akan dihapus, hanya dilepaskan dari armada ini.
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
