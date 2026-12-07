'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useGPSStore } from '@/store/gps-store';
import { toast } from 'sonner';
import {
  LayoutGrid,
  UserCheck,
  Car,
  ClipboardCheck,
  Route as RouteIcon,
  FileBarChart2,
  Search,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  User as UserIcon,
  Plus,
  Pencil,
  Trash2,
  MapPin,
  RefreshCw,
  BarChart3,
  Hourglass,
  Fuel,
  Building2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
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
import FleetVehicleModal, {
  type FleetVehicleModalItem,
} from '@/components/gps/fleet-vehicle-modal';
import type { VehicleDetailsData } from '@/lib/device-vehicle-db';

const FleetManagementPanel = dynamic(
  () => import('@/components/gps/fleet-management-panel'),
  {
    loading: () => (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    ),
  }
);

const FleetCreateRoute = dynamic(
  () => import('@/components/gps/fleet-create-route'),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    ),
  }
);

type FleetSubTab = 'dashboard' | 'driver' | 'vehicle' | 'checkin' | 'route' | 'report';

interface AccountNode {
  id: string;
  username: string;
  name: string;
  accountType: string;
  parentId: string | null;
  isVirtual: boolean;
  deviceCount: number;
}

interface FleetItem {
  id: string;
  name: string;
  color: string;
}

interface VehicleRow {
  id: string;
  name: string;
  model: string | null;
  type: string;
  status: string;
  imei: string | null;
  phoneNumber: string | null;
  lastSpeed: number;
  batteryLevel: number;
  userId: string | null;
  fleetId: string | null;
  policeNumber?: string | null;
  vehicleGroup?: string | null;
  merk?: string | null;
  vehicleType?: string | null;
  stnkDate?: string | null;
  kirDate?: string | null;
  sensors?: string[] | null;
  notes?: string | null;
  vehicleDetails?: VehicleDetailsData | null;
  updatedAt: string;
  fleet?: { id: string; name: string; color: string } | null;
}

interface DriverRow {
  id: string;
  driverNo: string;
  name: string;
  licenseNo: string | null;
  rfidCardNo: string | null;
  kc208: string | null;
  registerPlace: string | null;
  registerDate: string | null;
  expiredDate: string | null;
  phone: string | null;
  status: string;
  fleetId: string | null;
  userId: string | null;
  fleetName: string | null;
}

interface SavedRouteRow {
  id: string;
  name: string;
  originName: string;
  destName: string;
  distanceKm: number;
  durationMinutes: number;
  waypoints: Array<{ id: string; name: string }>;
  deviceId: string | null;
  device?: { id: string; name: string } | null;
  createdAt: string;
}

interface AlertRow {
  id: string;
  deviceId: string;
  type: string;
  message: string;
  createdAt: string;
  device?: { name: string } | null;
}

const RAIL_ITEMS: Array<{
  key: FleetSubTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { key: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutGrid },
  { key: 'driver', label: 'Driver', shortLabel: 'Driver', icon: UserCheck },
  { key: 'vehicle', label: 'Vehicle', shortLabel: 'Vehicle', icon: Car },
  { key: 'checkin', label: 'Check in & Armada', shortLabel: 'Check in...', icon: ClipboardCheck },
  { key: 'route', label: 'Route Planning', shortLabel: 'Route Pla...', icon: RouteIcon },
  { key: 'report', label: 'Fleet Report', shortLabel: 'Fleet Rep...', icon: FileBarChart2 },
];

function getExpiryStatus(dateStr: string | null | undefined): {
  status: 'normal' | 'expiring' | 'expired' | 'none';
  label: string;
  daysLeft: number | null;
} {
  if (!dateStr) return { status: 'none', label: '-', daysLeft: null };
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return { status: 'none', label: '-', daysLeft: null };
  const diffDays = Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { status: 'expired', label: 'Expired', daysLeft: diffDays };
  }
  if (diffDays <= 30) {
    return { status: 'expiring', label: 'Expiring soon', daysLeft: diffDays };
  }
  return { status: 'normal', label: 'Normal', daysLeft: diffDays };
}

export default function FleetHubPanel() {
  const { currentUser, selectDevice, setActiveNavTab } = useGPSStore();

  const [subTab, setSubTab] = useState<FleetSubTab>('dashboard');
  const [treeCollapsed, setTreeCollapsed] = useState(false);

  // Shared Data
  const [accounts, setAccounts] = useState<AccountNode[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [fleets, setFleets] = useState<FleetItem[]>([]);
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Account Tree state
  const [treeSearch, setTreeSearch] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [includeSubAccount, setIncludeSubAccount] = useState(true);

  // Dashboard state
  const [reminderTab, setReminderTab] = useState<'license' | 'insurance'>('license');
  const [motionTab, setMotionTab] = useState<'exercise' | 'idling' | 'parked'>('exercise');
  const [alarmRankTab, setAlarmRankTab] = useState<'vehicle' | 'alarm'>('vehicle');

  // Driver Filters & CRUD
  const [driverSearch, setDriverSearch] = useState('');
  const [driverPlaceSearch, setDriverPlaceSearch] = useState('');
  const [onlyLicenseExpired, setOnlyLicenseExpired] = useState(false);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(new Set());
  const [driverDialogOpen, setDriverDialogOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DriverRow | null>(null);
  const [driverForm, setDriverForm] = useState({
    driverNo: '',
    name: '',
    licenseNo: '',
    rfidCardNo: '',
    kc208: '',
    registerPlace: '',
    registerDate: '',
    expiredDate: '',
    phone: '',
    status: 'active',
    fleetId: '__none__',
  });
  const [savingDriver, setSavingDriver] = useState(false);

  // Vehicle Filters & CRUD
  const [vehImeiSearch, setVehImeiSearch] = useState('');
  const [vehNoSearch, setVehNoSearch] = useState('');
  const [vehStatusFilter, setVehStatusFilter] = useState('all');
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<Set<string>>(new Set());
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<FleetVehicleModalItem | null>(null);

  // Check-in sub-tab
  const [checkinView, setCheckinView] = useState<'groups' | 'records'>('groups');

  // Route Planning Filters & Create Route mode
  const [creatingRoute, setCreatingRoute] = useState(false);
  const [routeNameSearch, setRouteNameSearch] = useState('');
  const [routeVehSearch, setRouteVehSearch] = useState('');
  const [routeImeiSearch, setRouteImeiSearch] = useState('');
  const [selectedRouteIds, setSelectedRouteIds] = useState<Set<string>>(new Set());

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-user-id': currentUser?.id || '',
      'x-user-role': currentUser?.role || '',
    }),
    [currentUser?.id, currentUser?.role]
  );

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (currentUser?.id) q.set('currentUserId', currentUser.id);
      if (currentUser?.role) q.set('currentUserRole', currentUser.role);
      const qStr = q.toString() ? `?${q.toString()}` : '';
      const headers = {
        'x-user-id': currentUser?.id || '',
        'x-user-role': currentUser?.role || '',
      };

      const [accRes, devRes, drvRes, fltRes, rtRes, altRes] = await Promise.all([
        fetch(`/api/users${qStr}`, { headers }),
        fetch(`/api/devices${qStr}`, { headers }),
        fetch(`/api/drivers${qStr}`, { headers }),
        fetch('/api/fleets', { headers }),
        fetch(`/api/routes${qStr}`, { headers }),
        fetch(`/api/alerts?limit=100&${q.toString()}`, { headers }),
      ]);

      const [accData, devData, drvData, fltData, rtData, altData] = await Promise.all([
        accRes.ok ? accRes.json() : [],
        devRes.ok ? devRes.json() : [],
        drvRes.ok ? drvRes.json() : [],
        fltRes.ok ? fltRes.json() : [],
        rtRes.ok ? rtRes.json() : [],
        altRes.ok ? altRes.json() : { alerts: [] },
      ]);

      setAccounts(Array.isArray(accData) ? accData : []);
      setVehicles(Array.isArray(devData) ? devData : []);
      setDrivers(Array.isArray(drvData) ? drvData : []);
      setFleets(Array.isArray(fltData) ? fltData : []);
      setSavedRoutes(Array.isArray(rtData) ? rtData : []);
      setAlerts(Array.isArray(altData?.alerts) ? altData.alerts : []);
    } catch (err) {
      console.error('FleetHub fetch error:', err);
      toast.error('Gagal memuat data Fleet');
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Account Tree helpers
  const regularAccounts = useMemo(
    () => accounts.filter((a) => !a.isVirtual),
    [accounts]
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string | null, AccountNode[]>();
    regularAccounts.forEach((acc) => {
      const pid =
        acc.parentId && regularAccounts.some((x) => x.id === acc.parentId)
          ? acc.parentId
          : null;
      const list = map.get(pid) || [];
      list.push(acc);
      map.set(pid, list);
    });
    return map;
  }, [regularAccounts]);

  const rootAccounts = useMemo(() => childrenMap.get(null) || [], [childrenMap]);

  useEffect(() => {
    if (rootAccounts.length > 0 && !selectedAccountId) {
      const pref =
        rootAccounts.find((r) => r.id === currentUser?.id) || rootAccounts[0];
      setSelectedAccountId(pref.id);
      setExpandedIds(new Set(rootAccounts.map((r) => r.id)));
    }
  }, [rootAccounts, selectedAccountId, currentUser?.id]);

  const getDescendantIds = useCallback(
    (parentId: string): Set<string> => {
      const set = new Set<string>([parentId]);
      const queue = [...(childrenMap.get(parentId) || [])];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (!set.has(curr.id)) {
          set.add(curr.id);
          queue.push(...(childrenMap.get(curr.id) || []));
        }
      }
      return set;
    },
    [childrenMap]
  );

  const getSubtreeDeviceCount = useCallback(
    (accountId: string, visited = new Set<string>()): number => {
      if (visited.has(accountId)) return 0;
      visited.add(accountId);
      const acc = regularAccounts.find((a) => a.id === accountId);
      let total = acc?.deviceCount || 0;
      for (const c of childrenMap.get(accountId) || []) {
        total += getSubtreeDeviceCount(c.id, visited);
      }
      return total;
    },
    [regularAccounts, childrenMap]
  );

  const activeAccountIds = useMemo(() => {
    if (!selectedAccountId) return null;
    if (includeSubAccount) return getDescendantIds(selectedAccountId);
    return new Set([selectedAccountId]);
  }, [selectedAccountId, includeSubAccount, getDescendantIds]);

  // Scoped vehicles & drivers
  const scopedVehicles = useMemo(() => {
    if (!activeAccountIds) return vehicles;
    const isRootSelected = rootAccounts.some((r) => r.id === selectedAccountId);
    return vehicles.filter((v) => {
      if (!v.userId) return isRootSelected && includeSubAccount;
      return activeAccountIds.has(v.userId);
    });
  }, [vehicles, activeAccountIds, rootAccounts, selectedAccountId, includeSubAccount]);

  const scopedDrivers = useMemo(() => {
    if (!activeAccountIds) return drivers;
    const isRootSelected = rootAccounts.some((r) => r.id === selectedAccountId);
    return drivers.filter((d) => {
      if (!d.userId) return isRootSelected && includeSubAccount;
      return activeAccountIds.has(d.userId);
    });
  }, [drivers, activeAccountIds, rootAccounts, selectedAccountId, includeSubAccount]);

  // Filtered Vehicles for Vehicle tab
  const filteredVehicles = useMemo(() => {
    return scopedVehicles.filter((v) => {
      if (vehStatusFilter !== 'all' && v.status !== vehStatusFilter) return false;
      if (vehImeiSearch.trim()) {
        const q = vehImeiSearch.trim().toLowerCase();
        if (!(v.imei || '').toLowerCase().includes(q)) return false;
      }
      if (vehNoSearch.trim()) {
        const q = vehNoSearch.trim().toLowerCase();
        const matchNo = (v.policeNumber || '').toLowerCase().includes(q);
        const matchName = v.name.toLowerCase().includes(q);
        if (!matchNo && !matchName) return false;
      }
      return true;
    });
  }, [scopedVehicles, vehStatusFilter, vehImeiSearch, vehNoSearch]);

  // Filtered Drivers for Driver tab
  const filteredDrivers = useMemo(() => {
    return scopedDrivers.filter((d) => {
      if (onlyLicenseExpired && getExpiryStatus(d.expiredDate).status !== 'expired') {
        return false;
      }
      if (driverSearch.trim()) {
        const q = driverSearch.trim().toLowerCase();
        if (
          !d.name.toLowerCase().includes(q) &&
          !d.driverNo.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (driverPlaceSearch.trim()) {
        const q = driverPlaceSearch.trim().toLowerCase();
        if (!(d.registerPlace || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [scopedDrivers, onlyLicenseExpired, driverSearch, driverPlaceSearch]);

  // Filtered Saved Routes for Route Planning tab
  const filteredRoutes = useMemo(() => {
    return savedRoutes.filter((r) => {
      if (routeNameSearch.trim()) {
        const q = routeNameSearch.trim().toLowerCase();
        if (!r.name.toLowerCase().includes(q)) return false;
      }
      if (routeVehSearch.trim()) {
        const q = routeVehSearch.trim().toLowerCase();
        const dev = vehicles.find((v) => v.id === r.deviceId);
        const matchName = (dev?.name || r.device?.name || '').toLowerCase().includes(q);
        const matchNopol = (dev?.policeNumber || '').toLowerCase().includes(q);
        if (!matchName && !matchNopol) return false;
      }
      if (routeImeiSearch.trim()) {
        const q = routeImeiSearch.trim().toLowerCase();
        const dev = vehicles.find((v) => v.id === r.deviceId);
        if (!(dev?.imei || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [savedRoutes, routeNameSearch, routeVehSearch, routeImeiSearch, vehicles]);

  // Dashboard Metrics
  const dashboardStats = useMemo(() => {
    const totalVehicles = scopedVehicles.length;
    const totalDrivers = scopedDrivers.length;
    const onlineCount = scopedVehicles.filter((v) => v.status === 'online').length;
    const idleCount = scopedVehicles.filter((v) => v.status === 'idle').length;
    const offlineCount = scopedVehicles.filter((v) => v.status === 'offline').length;

    const totalRouteKm = savedRoutes.reduce((s, r) => s + Number(r.distanceKm || 0), 0);
    const drivenDistance = Math.round(totalRouteKm + onlineCount * 42.5);
    const drivingHours = Number((onlineCount * 3.5 + idleCount * 0.8).toFixed(1));
    const fuelLiters = Number((drivenDistance * 0.14).toFixed(1));

    // Reminder pie data
    let normal = 0;
    let expired = 0;
    let expiring = 0;
    if (reminderTab === 'license') {
      scopedDrivers.forEach((d) => {
        const st = getExpiryStatus(d.expiredDate).status;
        if (st === 'expired') expired++;
        else if (st === 'expiring') expiring++;
        else normal++;
      });
    } else {
      scopedVehicles.forEach((v) => {
        const st = getExpiryStatus(v.stnkDate || v.kirDate).status;
        if (st === 'expired') expired++;
        else if (st === 'expiring') expiring++;
        else normal++;
      });
    }

    const reminderPie =
      normal + expired + expiring === 0
        ? [
            { name: 'Normal', value: 1, color: '#3b82f6' },
            { name: 'Expired', value: 1, color: '#60a5fa' },
            { name: 'Expiring soon', value: 1, color: '#dbeafe' },
          ]
        : [
            { name: 'Normal', value: normal, color: '#3b82f6' },
            { name: 'Expired', value: expired, color: '#60a5fa' },
            { name: 'Expiring soon', value: expiring, color: '#dbeafe' },
          ];

    // Last 7 days motion stats
    const motionData = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      const label = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const base =
        motionTab === 'exercise'
          ? onlineCount * (idx === 6 ? 2.4 : 1.2)
          : motionTab === 'idling'
            ? idleCount * (idx === 6 ? 1.1 : 0.6)
            : offlineCount * 1.5;
      return {
        day: label,
        hours: Number(base.toFixed(1)),
      };
    });

    // Alarm ranking
    const vehicleAlertCounts = new Map<string, { name: string; count: number }>();
    const typeAlertCounts = new Map<string, number>();
    alerts.forEach((a) => {
      const dev = vehicles.find((v) => v.id === a.deviceId);
      const plate = dev?.policeNumber || dev?.name || a.device?.name || a.deviceId;
      const cur = vehicleAlertCounts.get(a.deviceId) || { name: plate, count: 0 };
      cur.count += 1;
      vehicleAlertCounts.set(a.deviceId, cur);
      typeAlertCounts.set(a.type, (typeAlertCounts.get(a.type) || 0) + 1);
    });

    const vehicleRanking = Array.from(vehicleAlertCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const alarmTypeList = Array.from(typeAlertCounts.entries())
      .map(([type, count]) => ({ name: type, value: count }))
      .sort((a, b) => b.value - a.value);

    return {
      totalVehicles,
      totalDrivers,
      drivenDistance,
      drivingHours,
      fuelLiters,
      reminderPie,
      motionData,
      vehicleRanking,
      alarmTypeList,
    };
  }, [scopedVehicles, scopedDrivers, savedRoutes, alerts, vehicles, reminderTab, motionTab]);

  // Driver CRUD handlers
  const openCreateDriver = () => {
    setEditingDriver(null);
    setDriverForm({
      driverNo: `DRV-${String(drivers.length + 1).padStart(3, '0')}`,
      name: '',
      licenseNo: '',
      rfidCardNo: '',
      kc208: '',
      registerPlace: '',
      registerDate: new Date().toISOString().slice(0, 10),
      expiredDate: '',
      phone: '',
      status: 'active',
      fleetId: fleets[0]?.id || '__none__',
    });
    setDriverDialogOpen(true);
  };

  const openEditDriver = (d: DriverRow) => {
    setEditingDriver(d);
    setDriverForm({
      driverNo: d.driverNo,
      name: d.name,
      licenseNo: d.licenseNo || '',
      rfidCardNo: d.rfidCardNo || '',
      kc208: d.kc208 || '',
      registerPlace: d.registerPlace || '',
      registerDate: d.registerDate || '',
      expiredDate: d.expiredDate || '',
      phone: d.phone || '',
      status: d.status || 'active',
      fleetId: d.fleetId || '__none__',
    });
    setDriverDialogOpen(true);
  };

  const handleSaveDriver = async () => {
    if (!driverForm.name.trim()) {
      toast.error('Driver Name wajib diisi');
      return;
    }
    try {
      setSavingDriver(true);
      const payload = {
        ...driverForm,
        fleetId: driverForm.fleetId === '__none__' ? null : driverForm.fleetId,
        userId: selectedAccountId || currentUser?.id || null,
      };
      const url = editingDriver ? `/api/drivers/${editingDriver.id}` : '/api/drivers';
      const method = editingDriver ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan driver');
      toast.success(editingDriver ? 'Data driver diperbarui' : 'Driver berhasil ditambahkan');
      setDriverDialogOpen(false);
      fetchAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSavingDriver(false);
    }
  };

  const handleDeleteDriver = async (id: string) => {
    try {
      const res = await fetch(`/api/drivers/${id}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok) throw new Error('Gagal menghapus driver');
      toast.success('Driver dihapus');
      fetchAll();
    } catch {
      toast.error('Gagal menghapus driver');
    }
  };

  const handleBatchDeleteDrivers = async () => {
    if (selectedDriverIds.size === 0) {
      toast.error('Pilih minimal satu driver terlebih dahulu');
      return;
    }
    await Promise.all(
      Array.from(selectedDriverIds).map((id) =>
        fetch(`/api/drivers/${id}`, { method: 'DELETE', headers: authHeaders() })
      )
    );
    setSelectedDriverIds(new Set());
    toast.success('Driver terpilih telah dihapus');
    fetchAll();
  };

  const handleDeleteVehicle = async (id: string) => {
    try {
      const res = await fetch(`/api/devices/${id}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok) throw new Error('Gagal menghapus kendaraan');
      toast.success('Kendaraan berhasil dihapus');
      fetchAll();
    } catch {
      toast.error('Gagal menghapus kendaraan');
    }
  };

  const handleBatchDeleteVehicles = async () => {
    if (selectedVehicleIds.size === 0) {
      toast.error('Pilih minimal satu kendaraan terlebih dahulu');
      return;
    }
    await Promise.all(
      Array.from(selectedVehicleIds).map((id) =>
        fetch(`/api/devices/${id}`, { method: 'DELETE', headers: authHeaders() })
      )
    );
    setSelectedVehicleIds(new Set());
    toast.success('Kendaraan terpilih telah dihapus');
    fetchAll();
  };

  const handleDeleteSelectedRoutes = async () => {
    if (selectedRouteIds.size === 0) {
      toast.error('Pilih minimal satu rute untuk dihapus');
      return;
    }
    await Promise.all(
      Array.from(selectedRouteIds).map((id) => fetch(`/api/routes/${id}`, { method: 'DELETE' }))
    );
    setSelectedRouteIds(new Set());
    toast.success('Rute terpilih berhasil dihapus');
    fetchAll();
  };

  const exportCsv = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Berhasil mengekspor ${filename}.csv`);
  };

  // Account Tree renderer
  const renderAccountTree = (pid: string | null, depth = 0): React.ReactNode => {
    const nodes = childrenMap.get(pid) || [];
    const q = treeSearch.trim().toLowerCase();
    return nodes.map((node) => {
      const kids = childrenMap.get(node.id) || [];
      const hasKids = kids.length > 0;
      const isExp = expandedIds.has(node.id) || q.length > 0;
      const isSelected = selectedAccountId === node.id;

      if (q) {
        const selfMatch =
          node.name.toLowerCase().includes(q) || node.username.toLowerCase().includes(q);
        const descIds = getDescendantIds(node.id);
        const childMatch = Array.from(descIds).some((id) => {
          const d = regularAccounts.find((a) => a.id === id);
          return d && (d.name.toLowerCase().includes(q) || d.username.toLowerCase().includes(q));
        });
        if (!selfMatch && !childMatch) return null;
      }

      const totalSub = getSubtreeDeviceCount(node.id);
      const countText =
        depth === 0
          ? `(Stock ${node.deviceCount}/Total ${totalSub})`
          : `(${node.deviceCount}/${totalSub})`;

      return (
        <div key={node.id}>
          <div
            onClick={() => setSelectedAccountId(node.id)}
            style={{ paddingLeft: `${depth * 14 + 4}px` }}
            className={`flex items-center gap-1.5 py-1.5 pr-2 rounded text-xs cursor-pointer transition-colors select-none ${
              isSelected
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                : 'hover:bg-muted text-foreground/90'
            }`}
          >
            {hasKids ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(node.id)) next.delete(node.id);
                    else next.add(node.id);
                    return next;
                  });
                }}
                className="p-0.5 text-muted-foreground hover:text-foreground shrink-0"
              >
                {isExp ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <UserIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                node.accountType === 'distributor' || node.accountType === 'enterprise_user'
                  ? 'text-amber-500'
                  : 'text-sky-500'
              }`}
            />
            <span className="truncate">{node.name}</span>
            <span className="text-[10px] text-muted-foreground shrink-0">{countText}</span>
          </div>
          {hasKids && isExp && <div>{renderAccountTree(node.id, depth + 1)}</div>}
        </div>
      );
    });
  };

  const showAccountTree = subTab !== 'route';

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden bg-muted/20">
      {/* Left Vertical Sub-Menu Rail (Horizontal bar on mobile) */}
      <nav className="md:w-20 bg-background border-b md:border-b-0 md:border-r flex md:flex-col items-center gap-1 p-1.5 md:py-3 overflow-x-auto md:overflow-y-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setSubTab(item.key);
                if (item.key !== 'route') setCreatingRoute(false);
              }}
              className={`flex flex-col items-center justify-center gap-1 px-2.5 py-2 md:w-16 md:h-16 rounded-xl text-[10px] font-medium transition-all shrink-0 cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white shadow-sm font-semibold'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
              title={item.label}
            >
              <Icon className="w-4 h-4 md:w-5 md:h-5" />
              <span className="leading-tight truncate max-w-[60px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Collapsible Account List Tree Panel */}
      {showAccountTree && (
        <div className="hidden lg:flex relative shrink-0 h-full">
          <aside
            className={`bg-background border-r flex flex-col transition-all duration-200 overflow-hidden ${
              treeCollapsed ? 'w-0 border-r-0' : 'w-60'
            }`}
          >
            <div className="px-3 pt-3 pb-2 text-xs font-bold text-foreground shrink-0">
              Account List
            </div>
            <div className="px-2.5 pb-2.5 border-b flex items-center gap-1.5 shrink-0">
              <div className="relative flex-1">
                <Input
                  value={treeSearch}
                  onChange={(e) => setTreeSearch(e.target.value)}
                  placeholder="Please enter the customer name"
                  className="h-8 text-xs pr-7"
                />
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <Button
                size="icon"
                onClick={() =>
                  exportCsv(
                    'fleet-vehicles',
                    ['Vehicle No', 'Device Name', 'IMEI', 'Status'],
                    filteredVehicles.map((v) => [
                      v.policeNumber || '-',
                      v.name,
                      v.imei || '-',
                      v.status,
                    ])
                  )
                }
                className="h-8 w-8 shrink-0 bg-blue-600 hover:bg-blue-700 text-white"
                title="Ekspor CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {loading ? (
                <div className="space-y-2 p-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-6 w-full" />
                  ))}
                </div>
              ) : (
                renderAccountTree(null, 0)
              )}
            </div>
          </aside>

          {/* Collapse/Expand edge tab */}
          <button
            type="button"
            onClick={() => setTreeCollapsed((v) => !v)}
            className="absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-3.5 h-10 bg-background border border-l-0 rounded-r-md flex items-center justify-center text-muted-foreground hover:text-foreground shadow-xs cursor-pointer"
            title={treeCollapsed ? 'Buka Account List' : 'Sembunyikan Account List'}
          >
            {treeCollapsed ? (
              <ChevronRight className="w-3 h-3" />
            ) : (
              <ChevronLeft className="w-3 h-3" />
            )}
          </button>
        </div>
      )}

      {/* Right Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto p-3 sm:p-4 gap-3">
        {/* ==================== 1. DASHBOARD ==================== */}
        {subTab === 'dashboard' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold text-foreground">Dashboard</h2>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                  <Checkbox
                    checked={includeSubAccount}
                    onCheckedChange={(c) => setIncludeSubAccount(Boolean(c))}
                  />
                  <span>Include sub-account</span>
                </label>
              </div>
              <Button variant="ghost" size="sm" onClick={fetchAll} className="h-7 text-xs gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </Button>
            </div>

            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {/* Blue Hero Card: Total Drivers & Total Vehicles */}
              <div className="rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-sky-500 text-white p-4 shadow-sm flex flex-col justify-between min-h-[118px]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-white/85 font-medium">Total Drivers</p>
                    <p className="text-2xl font-bold mt-1.5 flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-white/80" />
                      {dashboardStats.totalDrivers}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-white/85 font-medium">Total Vehicles</p>
                    <p className="text-2xl font-bold mt-1.5 flex items-center gap-2">
                      <Car className="w-5 h-5 text-white/80" />
                      {dashboardStats.totalVehicles}
                    </p>
                  </div>
                </div>
                <p className="text-[10px] text-white/80 mt-3">
                  Updated to {new Date().toISOString().slice(0, 10)}
                </p>
              </div>

              {/* Driven Distance */}
              <div className="rounded-xl border bg-background p-4 shadow-2xs flex flex-col justify-between min-h-[118px]">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">
                    Driven distance (km)
                  </span>
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-foreground my-1">
                  {dashboardStats.drivenDistance}
                </p>
                <Badge
                  variant="secondary"
                  className="w-fit text-[10px] bg-blue-50 text-blue-700 border-blue-100"
                >
                  This week
                </Badge>
              </div>

              {/* Total Driving Time */}
              <div className="rounded-xl border bg-background p-4 shadow-2xs flex flex-col justify-between min-h-[118px]">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">
                    Total driving time (H)
                  </span>
                  <Hourglass className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-foreground my-1">
                  {dashboardStats.drivingHours}
                </p>
                <Badge
                  variant="secondary"
                  className="w-fit text-[10px] bg-blue-50 text-blue-700 border-blue-100"
                >
                  This week
                </Badge>
              </div>

              {/* Total Fuel Consumption */}
              <div className="rounded-xl border bg-background p-4 shadow-2xs flex flex-col justify-between min-h-[118px]">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">
                    Total Fuel Consumption (L)
                  </span>
                  <Fuel className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-foreground my-1">
                  {dashboardStats.fuelLiters}
                </p>
                <Badge
                  variant="secondary"
                  className="w-fit text-[10px] bg-blue-50 text-blue-700 border-blue-100"
                >
                  This week
                </Badge>
              </div>
            </div>

            {/* Middle Row: Reminder Pie + Motion Statistics Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Reminder Card */}
              <div className="lg:col-span-4 rounded-xl border bg-background p-4 shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-foreground">Reminder</h3>
                </div>
                <div className="flex items-center gap-1.5 mb-3">
                  <button
                    type="button"
                    onClick={() => setReminderTab('license')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      reminderTab === 'license'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Driving license reminder
                  </button>
                  <button
                    type="button"
                    onClick={() => setReminderTab('insurance')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      reminderTab === 'insurance'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Insurance reminder
                  </button>
                </div>

                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dashboardStats.reminderPie}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={68}
                        strokeWidth={1}
                      >
                        {dashboardStats.reminderPie.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex items-center justify-center gap-4 text-[11px] text-muted-foreground mt-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-2 rounded-xs bg-blue-500 inline-block" /> Normal
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-2 rounded-xs bg-blue-400 inline-block" /> Expired
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-2 rounded-xs bg-blue-100 inline-block" /> Expiring soon
                  </span>
                </div>
              </div>

              {/* Motion Statistics Card */}
              <div className="lg:col-span-8 rounded-xl border bg-background p-4 shadow-2xs flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-foreground">Motion Statistics (H)</h3>
                  <span className="text-[11px] text-muted-foreground">Last 7 days</span>
                </div>
                <div className="flex items-center gap-2 mb-3">
                  {(
                    [
                      ['exercise', 'Exercise duration'],
                      ['idling', 'Idling duration'],
                      ['parked', 'Parked duration'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMotionTab(k)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        motionTab === k
                          ? 'bg-blue-50 text-blue-600 font-semibold'
                          : 'text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboardStats.motionData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Bar dataKey="hours" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Bottom Row: Alarm Type Ratio + Alarm Statistics Ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-4 rounded-xl border bg-background p-4 shadow-2xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold text-foreground">Alarm type ratio</h3>
                  <span className="text-[11px] text-muted-foreground">Last 7 days</span>
                </div>
                {dashboardStats.alarmTypeList.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">
                    Belum ada alarm dalam 7 hari terakhir
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dashboardStats.alarmTypeList.slice(0, 5).map((item) => (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <span className="capitalize text-foreground/90">
                          {item.name.replace(/_/g, ' ')}
                        </span>
                        <Badge variant="secondary" className="text-[11px]">
                          {item.value}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-8 rounded-xl border bg-background p-4 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-foreground">Alarm statistics ranking</h3>
                  <span className="text-[11px] text-muted-foreground">Last 7 days</span>
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setAlarmRankTab('vehicle')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      alarmRankTab === 'vehicle'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Vehicle
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlarmRankTab('alarm')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      alarmRankTab === 'alarm'
                        ? 'bg-blue-50 text-blue-600 font-semibold'
                        : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Alarm
                  </button>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow className="text-xs bg-muted/40">
                      <TableHead className="w-24">Ranking</TableHead>
                      <TableHead>{alarmRankTab === 'vehicle' ? 'Number plate' : 'Alarm Type'}</TableHead>
                      <TableHead className="text-right">Alert Times</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(alarmRankTab === 'vehicle'
                      ? dashboardStats.vehicleRanking
                      : dashboardStats.alarmTypeList.map((a) => ({
                          name: a.name.replace(/_/g, ' '),
                          count: a.value,
                        }))
                    ).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-xs text-muted-foreground py-6">
                          No data
                        </TableCell>
                      </TableRow>
                    ) : (
                      (alarmRankTab === 'vehicle'
                        ? dashboardStats.vehicleRanking
                        : dashboardStats.alarmTypeList.map((a) => ({
                            name: a.name.replace(/_/g, ' '),
                            count: a.value,
                          }))
                      ).map((row, idx) => (
                        <TableRow key={row.name} className="text-xs">
                          <TableCell className="font-semibold">#{idx + 1}</TableCell>
                          <TableCell className="capitalize">{row.name}</TableCell>
                          <TableCell className="text-right font-semibold">{row.count}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. DRIVER ==================== */}
        {subTab === 'driver' && (
          <div className="space-y-3 bg-background rounded-xl border p-4 flex-1 flex flex-col min-h-0">
            <div className="border-b pb-2">
              <h2 className="text-sm font-bold text-foreground">Driver</h2>
              <div className="mt-2 flex items-center gap-4">
                <span className="text-xs font-semibold text-blue-600 border-b-2 border-blue-600 pb-1.5">
                  Driver information
                </span>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Input
                value={driverSearch}
                onChange={(e) => setDriverSearch(e.target.value)}
                placeholder="Driver No./Driver Name"
                className="h-8 w-44 text-xs"
              />
              <Input
                value={driverPlaceSearch}
                onChange={(e) => setDriverPlaceSearch(e.target.value)}
                placeholder="Register Place"
                className="h-8 w-40 text-xs"
              />
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={onlyLicenseExpired}
                  onCheckedChange={(c) => setOnlyLicenseExpired(Boolean(c))}
                />
                <span>License Expired</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={includeSubAccount}
                  onCheckedChange={(c) => setIncludeSubAccount(Boolean(c))}
                />
                <span>Include sub-account</span>
              </label>
              <Button size="sm" onClick={fetchAll} className="h-8 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white">
                Search
              </Button>
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  onClick={openCreateDriver}
                  className="h-8 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleBatchDeleteDrivers}
                  className="h-8 px-3 text-xs text-blue-600 border-blue-300"
                >
                  Batch delete ({selectedDriverIds.size})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSubTab('checkin');
                    setCheckinView('groups');
                  }}
                  className="h-8 px-3 text-xs text-blue-600 border-blue-300"
                >
                  Fleet Management
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCsv(
                    'drivers',
                    ['Driver No', 'Driver Name', 'License No', 'RFID', 'Register Place', 'Expired Date', 'Status', 'Fleet'],
                    filteredDrivers.map((d) => [
                      d.driverNo,
                      d.name,
                      d.licenseNo || '',
                      d.rfidCardNo || '',
                      d.registerPlace || '',
                      d.expiredDate || '',
                      d.status,
                      d.fleetName || '',
                    ])
                  )
                }
                className="h-8 text-xs gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </Button>
            </div>

            {/* Driver Table */}
            <div className="rounded-lg border overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead className="w-10 text-center">
                      <Checkbox
                        checked={
                          filteredDrivers.length > 0 &&
                          filteredDrivers.every((d) => selectedDriverIds.has(d.id))
                        }
                        onCheckedChange={(c) => {
                          if (c) setSelectedDriverIds(new Set(filteredDrivers.map((d) => d.id)));
                          else setSelectedDriverIds(new Set());
                        }}
                      />
                    </TableHead>
                    <TableHead className="w-12 text-center">No.</TableHead>
                    <TableHead>Driver No.</TableHead>
                    <TableHead>Driver Name</TableHead>
                    <TableHead>License No.</TableHead>
                    <TableHead>RFID Card No.</TableHead>
                    <TableHead>KC208</TableHead>
                    <TableHead>Register Place</TableHead>
                    <TableHead>Register Date</TableHead>
                    <TableHead>Expired Date</TableHead>
                    <TableHead>License Status</TableHead>
                    <TableHead>Driving license reminder</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Fleet Name</TableHead>
                    <TableHead className="text-center">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDrivers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={15} className="text-center text-xs text-muted-foreground py-10">
                        No data
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredDrivers.map((d, idx) => {
                      const exp = getExpiryStatus(d.expiredDate);
                      return (
                        <TableRow key={d.id} className="text-xs">
                          <TableCell className="text-center">
                            <Checkbox
                              checked={selectedDriverIds.has(d.id)}
                              onCheckedChange={() => {
                                setSelectedDriverIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(d.id)) next.delete(d.id);
                                  else next.add(d.id);
                                  return next;
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-center text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-mono">{d.driverNo}</TableCell>
                          <TableCell className="font-semibold">{d.name}</TableCell>
                          <TableCell>{d.licenseNo || '-'}</TableCell>
                          <TableCell>{d.rfidCardNo || '-'}</TableCell>
                          <TableCell>{d.kc208 || '-'}</TableCell>
                          <TableCell>{d.registerPlace || '-'}</TableCell>
                          <TableCell>{d.registerDate || '-'}</TableCell>
                          <TableCell>{d.expiredDate || '-'}</TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                exp.status === 'expired'
                                  ? 'text-red-700 bg-red-50 border-red-200 text-[10px]'
                                  : exp.status === 'expiring'
                                    ? 'text-amber-700 bg-amber-50 border-amber-200 text-[10px]'
                                    : 'text-emerald-700 bg-emerald-50 border-emerald-200 text-[10px]'
                              }
                            >
                              {exp.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {exp.daysLeft !== null
                              ? exp.daysLeft < 0
                                ? `Lewat ${Math.abs(exp.daysLeft)} hari`
                                : `${exp.daysLeft} hari lagi`
                              : '-'}
                          </TableCell>
                          <TableCell className="capitalize">{d.status}</TableCell>
                          <TableCell>{d.fleetName || '-'}</TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDriver(d)}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit Driver"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDriver(d.id)}
                                className="p-1 text-blue-600 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Driver"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* ==================== 3. VEHICLE ==================== */}
        {subTab === 'vehicle' && (
          <div className="space-y-3 bg-background rounded-xl border p-4 flex-1 flex flex-col min-h-0">
            <h2 className="text-sm font-bold text-foreground">Vehicle</h2>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Input
                value={vehImeiSearch}
                onChange={(e) => setVehImeiSearch(e.target.value)}
                placeholder="IMEI"
                className="h-8 w-40 text-xs"
              />
              <Input
                value={vehNoSearch}
                onChange={(e) => setVehNoSearch(e.target.value)}
                placeholder="Vehicle No."
                className="h-8 w-40 text-xs"
              />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Status :</span>
                <Select value={vehStatusFilter} onValueChange={setVehStatusFilter}>
                  <SelectTrigger className="h-8 w-32 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="idle">Idle</SelectItem>
                    <SelectItem value="offline">Offline</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={includeSubAccount}
                  onCheckedChange={(c) => setIncludeSubAccount(Boolean(c))}
                />
                <span>Include sub-account</span>
              </label>
              <Button size="sm" onClick={fetchAll} className="h-8 px-3.5 text-xs gap-1 bg-blue-600 hover:bg-blue-700 text-white">
                <Search className="w-3.5 h-3.5" /> Search
              </Button>
            </div>

            {/* Action Toolbar */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingVehicle(null);
                    setAddVehicleOpen(true);
                  }}
                  className="h-8 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Add
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleBatchDeleteVehicles}
                  className="h-8 px-3 text-xs text-blue-600 border-blue-300"
                >
                  Batch delete ({selectedVehicleIds.size})
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCsv(
                    'vehicles',
                    ['Vehicle No', 'Vehicle Type', 'Device Name', 'Device IMEI', 'Status', 'STNK Date'],
                    filteredVehicles.map((v) => [
                      v.policeNumber || '-',
                      v.vehicleType || v.type,
                      v.name,
                      v.imei || '-',
                      v.status,
                      v.stnkDate || '-',
                    ])
                  )
                }
                className="h-8 text-xs gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </Button>
            </div>

            {/* Vehicle Table */}
            <div className="rounded-lg border overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead className="w-10 text-center">
                      <Checkbox
                        checked={
                          filteredVehicles.length > 0 &&
                          filteredVehicles.every((v) => selectedVehicleIds.has(v.id))
                        }
                        onCheckedChange={(c) => {
                          if (c) setSelectedVehicleIds(new Set(filteredVehicles.map((v) => v.id)));
                          else setSelectedVehicleIds(new Set());
                        }}
                      />
                    </TableHead>
                    <TableHead className="w-12 text-center">No.</TableHead>
                    <TableHead>Vehicle No.</TableHead>
                    <TableHead>Vehicle Type</TableHead>
                    <TableHead>Max Speed</TableHead>
                    <TableHead>Device Name</TableHead>
                    <TableHead>Device IMEI</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Insurance status</TableHead>
                    <TableHead>Insurance reminder</TableHead>
                    <TableHead className="text-center">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVehicles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="text-center text-xs text-muted-foreground py-10">
                        No data
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredVehicles.map((v, idx) => {
                      const ins = getExpiryStatus(
                        v.vehicleDetails?.insuranceExpiredDate || v.stnkDate || v.kirDate
                      );
                      const displayMaxSpeed =
                        v.vehicleDetails?.maxSpeed !== undefined &&
                        v.vehicleDetails?.maxSpeed !== ''
                          ? `${v.vehicleDetails.maxSpeed} km/h`
                          : `${Math.round(v.lastSpeed || 0)} km/h`;
                      return (
                        <TableRow key={v.id} className="text-xs">
                          <TableCell className="text-center">
                            <Checkbox
                              checked={selectedVehicleIds.has(v.id)}
                              onCheckedChange={() => {
                                setSelectedVehicleIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(v.id)) next.delete(v.id);
                                  else next.add(v.id);
                                  return next;
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-center text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-semibold">
                            {v.policeNumber || '-'}
                          </TableCell>
                          <TableCell>
                            {v.vehicleType || (v.merk ? `${v.merk} ${v.type}` : v.type)}
                          </TableCell>
                          <TableCell>{displayMaxSpeed}</TableCell>
                          <TableCell className="font-medium">{v.name}</TableCell>
                          <TableCell className="font-mono text-muted-foreground">
                            {v.imei || '-'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                v.status === 'online'
                                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200 text-[10px]'
                                  : v.status === 'idle'
                                    ? 'text-amber-700 bg-amber-50 border-amber-200 text-[10px]'
                                    : 'text-gray-600 bg-gray-100 border-gray-200 text-[10px]'
                              }
                            >
                              {v.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                ins.status === 'expired'
                                  ? 'text-red-700 bg-red-50 border-red-200 text-[10px]'
                                  : ins.status === 'expiring'
                                    ? 'text-amber-700 bg-amber-50 border-amber-200 text-[10px]'
                                    : 'text-emerald-700 bg-emerald-50 border-emerald-200 text-[10px]'
                              }
                            >
                              {ins.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {ins.daysLeft !== null
                              ? ins.daysLeft < 0
                                ? `Lewat ${Math.abs(ins.daysLeft)} hari`
                                : `${ins.daysLeft} hari lagi`
                              : '-'}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  selectDevice(v.id);
                                  setActiveNavTab('monitor');
                                }}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                title="Monitor Peta"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVehicle(v);
                                  setAddVehicleOpen(true);
                                }}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                title="Edit Vehicle"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVehicle(v.id)}
                                className="p-1 text-blue-600 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Vehicle"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* ==================== 4. CHECK IN & GRUP ARMADA ==================== */}
        {subTab === 'checkin' && (
          <div className="flex-1 flex flex-col min-h-0 bg-background rounded-xl border overflow-hidden">
            <div className="px-4 pt-3 border-b flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => setCheckinView('groups')}
                className={`pb-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  checkinView === 'groups'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-muted-foreground'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 inline mr-1" />
                Grup Armada &amp; Poligon
              </button>
              <button
                type="button"
                onClick={() => setCheckinView('records')}
                className={`pb-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  checkinView === 'records'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-muted-foreground'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5 inline mr-1" />
                Check-in Records
              </button>
            </div>

            {checkinView === 'groups' ? (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <FleetManagementPanel />
              </div>
            ) : (
              <div className="p-4 flex-1 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 text-xs">
                      <TableHead className="w-12 text-center">No.</TableHead>
                      <TableHead>Driver</TableHead>
                      <TableHead>Fleet</TableHead>
                      <TableHead>RFID Card</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last Update</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scopedDrivers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-10">
                          Belum ada data Check-in Driver
                        </TableCell>
                      </TableRow>
                    ) : (
                      scopedDrivers.map((d, idx) => (
                        <TableRow key={d.id} className="text-xs">
                          <TableCell className="text-center">{idx + 1}</TableCell>
                          <TableCell className="font-semibold">{d.name}</TableCell>
                          <TableCell>{d.fleetName || '-'}</TableCell>
                          <TableCell className="font-mono">{d.rfidCardNo || '-'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {d.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {d.registerDate || '-'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}

        {/* ==================== 5. ROUTE PLANNING ==================== */}
        {subTab === 'route' &&
          (creatingRoute ? (
            <FleetCreateRoute
              vehicles={vehicles.map((v) => ({
                id: v.id,
                name: v.name,
                policeNumber: v.policeNumber,
                imei: v.imei,
              }))}
              fleets={fleets}
              onCancel={() => setCreatingRoute(false)}
              onSaved={() => {
                setCreatingRoute(false);
                fetchAll();
              }}
            />
          ) : (
            <div className="space-y-3 bg-background rounded-xl border p-4 flex-1 flex flex-col min-h-0">
              <h2 className="text-sm font-bold text-foreground">Route Planning</h2>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Input
                  value={routeNameSearch}
                  onChange={(e) => setRouteNameSearch(e.target.value)}
                  placeholder="Please enter the route name"
                  className="h-8 w-48 text-xs"
                />
                <Input
                  value={routeVehSearch}
                  onChange={(e) => setRouteVehSearch(e.target.value)}
                  placeholder="Vehicle No."
                  className="h-8 w-40 text-xs"
                />
                <Input
                  value={routeImeiSearch}
                  onChange={(e) => setRouteImeiSearch(e.target.value)}
                  placeholder="IMEI"
                  className="h-8 w-40 text-xs"
                />
                <Button size="sm" onClick={fetchAll} className="h-8 px-3.5 text-xs gap-1 bg-blue-600 hover:bg-blue-700 text-white">
                  <Search className="w-3.5 h-3.5" /> Search
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => setCreatingRoute(true)}
                  className="h-8 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Add
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDeleteSelectedRoutes}
                  className="h-8 px-3.5 text-xs text-red-600 border-red-300 hover:bg-red-50"
                >
                  Delete
                </Button>
              </div>

              <div className="rounded-lg border overflow-x-auto flex-1">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 text-xs">
                      <TableHead className="w-10 text-center">
                        <Checkbox
                          checked={
                            filteredRoutes.length > 0 &&
                            filteredRoutes.every((r) => selectedRouteIds.has(r.id))
                          }
                          onCheckedChange={(c) => {
                            if (c) setSelectedRouteIds(new Set(filteredRoutes.map((r) => r.id)));
                            else setSelectedRouteIds(new Set());
                          }}
                        />
                      </TableHead>
                      <TableHead className="w-12 text-center">No.</TableHead>
                      <TableHead>Route name</TableHead>
                      <TableHead>Start location</TableHead>
                      <TableHead>End location</TableHead>
                      <TableHead className="text-center">Total Mileage(km)</TableHead>
                      <TableHead className="text-center">Stop</TableHead>
                      <TableHead className="text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRoutes.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-xs text-muted-foreground py-10">
                          No data
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRoutes.map((r, idx) => (
                        <TableRow key={r.id} className="text-xs">
                          <TableCell className="text-center">
                            <Checkbox
                              checked={selectedRouteIds.has(r.id)}
                              onCheckedChange={() => {
                                setSelectedRouteIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(r.id)) next.delete(r.id);
                                  else next.add(r.id);
                                  return next;
                                });
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-center text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-semibold">{r.name}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{r.originName}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{r.destName}</TableCell>
                          <TableCell className="text-center font-medium">{r.distanceKm} km</TableCell>
                          <TableCell className="text-center">
                            {Array.isArray(r.waypoints) ? r.waypoints.length : 0}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setActiveNavTab('route')}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                title="Buka di Peta Rute"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/routes/${r.id}`, { method: 'DELETE' });
                                  toast.success(`Rute "${r.name}" dihapus`);
                                  fetchAll();
                                }}
                                className="p-1 text-blue-600 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Hapus Rute"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}

        {/* ==================== 6. FLEET REPORT ==================== */}
        {subTab === 'report' && (
          <div className="space-y-3 bg-background rounded-xl border p-4 flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">Fleet Report</h2>
                <p className="text-xs text-muted-foreground">
                  Ringkasan operasional armada, status GPS, baterai, dan masa berlaku dokumen
                </p>
              </div>
              <Button
                size="sm"
                onClick={() =>
                  exportCsv(
                    'fleet-report',
                    ['No', 'Vehicle No', 'Device Name', 'IMEI', 'Group', 'Status', 'Speed (km/h)', 'Battery (%)', 'STNK Date', 'KIR Date'],
                    scopedVehicles.map((v, i) => [
                      i + 1,
                      v.policeNumber || '-',
                      v.name,
                      v.imei || '-',
                      v.vehicleGroup || v.fleet?.name || '-',
                      v.status,
                      Math.round(v.lastSpeed || 0),
                      v.batteryLevel,
                      v.stnkDate || '-',
                      v.kirDate || '-',
                    ])
                  )
                }
                className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Download className="w-3.5 h-3.5" /> Export Report CSV
              </Button>
            </div>

            <div className="rounded-lg border overflow-x-auto flex-1">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead className="w-12 text-center">No.</TableHead>
                    <TableHead>Vehicle No.</TableHead>
                    <TableHead>Device Name</TableHead>
                    <TableHead>Group</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Speed</TableHead>
                    <TableHead className="text-right">Battery</TableHead>
                    <TableHead>STNK Date</TableHead>
                    <TableHead>KIR Date</TableHead>
                    <TableHead>Last Update</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scopedVehicles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-xs text-muted-foreground py-10">
                        No data
                      </TableCell>
                    </TableRow>
                  ) : (
                    scopedVehicles.map((v, idx) => (
                      <TableRow key={v.id} className="text-xs">
                        <TableCell className="text-center text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="font-semibold">{v.policeNumber || '-'}</TableCell>
                        <TableCell>{v.name}</TableCell>
                        <TableCell>{v.vehicleGroup || v.fleet?.name || '-'}</TableCell>
                        <TableCell className="capitalize">{v.status}</TableCell>
                        <TableCell className="text-right">{Math.round(v.lastSpeed || 0)} km/h</TableCell>
                        <TableCell className="text-right">{v.batteryLevel}%</TableCell>
                        <TableCell>{v.stnkDate || '-'}</TableCell>
                        <TableCell>{v.kirDate || '-'}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(v.updatedAt).toLocaleString('id-ID')}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Vehicle Modal (Basic + Insurance information) */}
      <FleetVehicleModal
        open={addVehicleOpen}
        onOpenChange={setAddVehicleOpen}
        availableDevices={vehicles.map((v) => ({
          id: v.id,
          name: v.name,
          imei: v.imei,
        }))}
        availableDrivers={drivers.map((d) => ({
          id: d.id,
          name: d.name,
        }))}
        editingVehicle={editingVehicle}
        onSaved={fetchAll}
      />

      {/* Add / Edit Driver Dialog */}
      <Dialog open={driverDialogOpen} onOpenChange={setDriverDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingDriver ? `Edit Driver: ${editingDriver.name}` : 'Add Driver'}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Driver No.</Label>
              <Input
                value={driverForm.driverNo}
                onChange={(e) => setDriverForm((f) => ({ ...f, driverNo: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Driver Name *</Label>
              <Input
                value={driverForm.name}
                onChange={(e) => setDriverForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Nama lengkap pengemudi"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">License No. (SIM)</Label>
              <Input
                value={driverForm.licenseNo}
                onChange={(e) => setDriverForm((f) => ({ ...f, licenseNo: e.target.value }))}
                placeholder="Nomor SIM"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">RFID Card No.</Label>
              <Input
                value={driverForm.rfidCardNo}
                onChange={(e) => setDriverForm((f) => ({ ...f, rfidCardNo: e.target.value }))}
                placeholder="Nomor Kartu RFID / iButton"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">KC208</Label>
              <Input
                value={driverForm.kc208}
                onChange={(e) => setDriverForm((f) => ({ ...f, kc208: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Register Place</Label>
              <Input
                value={driverForm.registerPlace}
                onChange={(e) => setDriverForm((f) => ({ ...f, registerPlace: e.target.value }))}
                placeholder="Kota / Wilayah"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Register Date</Label>
              <Input
                type="date"
                value={driverForm.registerDate}
                onChange={(e) => setDriverForm((f) => ({ ...f, registerDate: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Expired Date (SIM)</Label>
              <Input
                type="date"
                value={driverForm.expiredDate}
                onChange={(e) => setDriverForm((f) => ({ ...f, expiredDate: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fleet Name</Label>
              <Select
                value={driverForm.fleetId}
                onValueChange={(v) => setDriverForm((f) => ({ ...f, fleetId: v }))}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih Armada" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Tanpa Armada —</SelectItem>
                  {fleets.map((fl) => (
                    <SelectItem key={fl.id} value={fl.id}>
                      {fl.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select
                value={driverForm.status}
                onValueChange={(v) => setDriverForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDriverDialogOpen(false)}>
              Batal
            </Button>
            <Button
              onClick={handleSaveDriver}
              disabled={savingDriver}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {savingDriver ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
