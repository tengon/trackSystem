'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useGPSStore } from '@/store/gps-store';
import { toast } from 'sonner';
import {
  Search,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  User as UserIcon,
  UserPlus,
  Users,
  MapPin,
  Pencil,
  Trash2,
  KeyRound,
  UserCog,
  Ban,
  CheckCircle2,
  FolderTree,
  ArrowRightLeft,
  Eye,
  EyeOff,
  HelpCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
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

type AccountType = 'distributor' | 'enterprise_user' | 'end_user' | 'virtual';

interface AccountUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  accountType: AccountType;
  parentId: string | null;
  phone: string | null;
  contacts: string | null;
  countryRegion?: string | null;
  companyName?: string | null;
  permissions?: string[];
  isVirtual: boolean;
  active: boolean;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

interface RoleOption {
  id: string;
  code: string;
  name: string;
  color: string;
}

interface AccountFormData {
  username: string;
  name: string;
  email: string;
  accountType: AccountType;
  role: string;
  parentId: string;
  phone: string;
  contacts: string;
  countryRegion: string;
  companyName: string;
  permissions: string[];
  password: string;
  isVirtual: boolean;
  active: boolean;
}

const COUNTRY_REGIONS = [
  'Indonesia | 62',
  'Singapore | 65',
  'Malaysia | 60',
  'United Kingdom | 44',
  'United States | 1',
  'Australia | 61',
  'Japan | 81',
  'China | 86',
  'Thailand | 66',
  'Philippines | 63',
  'Vietnam | 84',
];

const DEFAULT_FORM_PERMISSIONS = [
  'web_login',
  'app_login',
  'send_command',
  'edit_by_web',
  'edit_by_app',
  'video',
  'video_event',
  'video_live',
  'video_history',
  'video_setting',
];

const ACCOUNT_PERMISSION_ITEMS = [
  { key: 'web_login', label: 'Web Login' },
  { key: 'app_login', label: 'App Login' },
  { key: 'send_command', label: 'Send Command' },
  { key: 'edit_by_web', label: 'Edit by Web' },
  { key: 'edit_by_app', label: 'Edit by App' },
  { key: 'purchase_credit', label: 'Purchase Credit' },
  { key: 'api_settings', label: 'API Settings' },
] as const;

const VIDEO_CHILD_PERMISSIONS = [
  { key: 'video_event', label: 'Event' },
  { key: 'video_live', label: 'Live' },
  { key: 'video_history', label: 'History' },
  { key: 'video_setting', label: 'Setting' },
] as const;

const DEFAULT_ROLE_OPTIONS: RoleOption[] = [
  { id: 'role_super_admin', code: 'super_admin', name: 'Super Admin', color: '#ef4444' },
  { id: 'role_admin', code: 'admin', name: 'Admin', color: '#3b82f6' },
  { id: 'role_user', code: 'user', name: 'Pengguna', color: '#64748b' },
];

const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; iconColor: string; badgeClass: string }
> = {
  distributor: {
    label: 'Distributor',
    iconColor: 'text-amber-500',
    badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  enterprise_user: {
    label: 'Enterprise User',
    iconColor: 'text-orange-500',
    badgeClass: 'text-orange-700 bg-orange-50 border-orange-200',
  },
  end_user: {
    label: 'End User',
    iconColor: 'text-sky-500',
    badgeClass: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  virtual: {
    label: 'Virtual Account',
    iconColor: 'text-violet-500',
    badgeClass: 'text-violet-700 bg-violet-50 border-violet-200',
  },
};

const ACCOUNT_TYPE_LEVEL: Record<AccountType, number> = {
  distributor: 3,
  enterprise_user: 2,
  end_user: 1,
  virtual: 0,
};

const ALL_ACCOUNT_TYPES: AccountType[] = [
  'distributor',
  'enterprise_user',
  'end_user',
  'virtual',
];

export default function UserManagementPanel() {
  const currentUser = useGPSStore((s) => s.currentUser);
  const devices = useGPSStore((s) => s.devices);
  const selectDevice = useGPSStore((s) => s.selectDevice);
  const setActiveNavTab = useGPSStore((s) => s.setActiveNavTab);

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const canManage = isSuperAdmin || currentUser?.role === 'admin';

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-user-id': currentUser?.id || '',
      'x-user-role': currentUser?.role || '',
    }),
    [currentUser?.id, currentUser?.role]
  );

  // Top sub-tabs: Sub Account vs Virtual Account
  const [accountTab, setAccountTab] = useState<'sub' | 'virtual'>('sub');

  // Data
  const [accounts, setAccounts] = useState<AccountUser[]>([]);
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>(DEFAULT_ROLE_OPTIONS);
  const [loading, setLoading] = useState(true);

  // Left tree state
  const [treeSearch, setTreeSearch] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showMobileTree, setShowMobileTree] = useState(false);

  // Right filter bar state
  const [customerSearchInput, setCustomerSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState<string>('all');
  const [includeSubAccounts, setIncludeSubAccounts] = useState(false);

  // Selection & pagination
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [goPageInput, setGoPageInput] = useState<string>('1');

  // Create / Edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountUser | null>(null);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [modalTreeSearch, setModalTreeSearch] = useState('');
  const [form, setForm] = useState<AccountFormData>({
    username: '',
    name: '',
    email: '',
    accountType: 'end_user',
    role: 'user',
    parentId: '__none__',
    phone: '',
    contacts: '',
    countryRegion: 'Indonesia | 62',
    companyName: '',
    permissions: DEFAULT_FORM_PERMISSIONS,
    password: '',
    isVirtual: false,
    active: true,
  });
  const [submitting, setSubmitting] = useState(false);

  // Move Account dialog
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveTargetIds, setMoveTargetIds] = useState<string[]>([]);
  const [moveDestinationId, setMoveDestinationId] = useState<string>('__none__');
  const [moving, setMoving] = useState(false);

  // Reset Password dialog
  const [resetTarget, setResetTarget] = useState<AccountUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AccountUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAccounts = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (currentUser?.id) params.set('currentUserId', currentUser.id);
      if (currentUser?.role) params.set('currentUserRole', currentUser.role);
      const qStr = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/users${qStr}`, {
        headers: {
          'x-user-id': currentUser?.id || '',
          'x-user-role': currentUser?.role || '',
        },
      });
      if (!res.ok) throw new Error('Gagal memuat daftar akun');
      const data: AccountUser[] = await res.json();
      setAccounts(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Gagal memuat daftar akun');
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  // Fetch dynamic roles when super_admin
  useEffect(() => {
    if (currentUser?.role !== 'super_admin') return;
    fetch('/api/roles', {
      headers: {
        'x-user-id': currentUser.id,
        'x-user-role': currentUser.role,
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setRoleOptions(data);
        }
      })
      .catch(() => {});
  }, [currentUser?.id, currentUser?.role]);

  // Non-virtual accounts for hierarchy tree
  const regularAccounts = useMemo(
    () => accounts.filter((a) => !a.isVirtual),
    [accounts]
  );

  // Logged-in user's account record & level-based allowed options
  const currentUserAccount = useMemo(
    () => accounts.find((a) => a.id === currentUser?.id) || null,
    [accounts, currentUser?.id]
  );

  const callerLevel = useMemo(() => {
    if (isSuperAdmin) return 3;
    if (currentUserAccount) {
      return ACCOUNT_TYPE_LEVEL[currentUserAccount.accountType] ?? 1;
    }
    return currentUser?.role === 'admin' ? 2 : 1;
  }, [isSuperAdmin, currentUserAccount, currentUser?.role]);

  const allowedAccountTypes = useMemo(
    () => ALL_ACCOUNT_TYPES.filter((t) => ACCOUNT_TYPE_LEVEL[t] <= callerLevel),
    [callerLevel]
  );

  const allowedRoleOptions = useMemo(() => {
    if (isSuperAdmin) return roleOptions;
    if (currentUser?.role === 'admin') {
      return roleOptions.filter((r) => r.code !== 'super_admin');
    }
    return roleOptions.filter((r) => r.code === 'user');
  }, [isSuperAdmin, currentUser?.role, roleOptions]);

  // Build parent -> children map
  const childrenMap = useMemo(() => {
    const map = new Map<string | null, AccountUser[]>();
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

  // Root accounts (no parent)
  const rootAccounts = useMemo(() => childrenMap.get(null) || [], [childrenMap]);

  // Auto-select first root account & expand roots when accounts load
  useEffect(() => {
    if (rootAccounts.length > 0 && !selectedParentId) {
      const preferred =
        rootAccounts.find((r) => r.id === currentUser?.id) || rootAccounts[0];
      setSelectedParentId(preferred.id);
      setExpandedIds(new Set(rootAccounts.map((r) => r.id)));
    }
  }, [rootAccounts, selectedParentId, currentUser?.id]);

  // Recursive subtree device count helper
  const getSubtreeDeviceCount = useCallback(
    (accountId: string, visited = new Set<string>()): number => {
      if (visited.has(accountId)) return 0;
      visited.add(accountId);
      const acc = regularAccounts.find((a) => a.id === accountId);
      let total = acc?.deviceCount || 0;
      const children = childrenMap.get(accountId) || [];
      for (const child of children) {
        total += getSubtreeDeviceCount(child.id, visited);
      }
      return total;
    },
    [regularAccounts, childrenMap]
  );

  // Get all descendant IDs of a parent
  const getDescendantIds = useCallback(
    (parentId: string): Set<string> => {
      const result = new Set<string>();
      const queue = [...(childrenMap.get(parentId) || [])];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (!result.has(curr.id)) {
          result.add(curr.id);
          const kids = childrenMap.get(curr.id) || [];
          queue.push(...kids);
        }
      }
      return result;
    },
    [childrenMap]
  );

  const selectedParent = useMemo(
    () =>
      accounts.find((a) => a.id === selectedParentId) ||
      rootAccounts[0] ||
      null,
    [accounts, selectedParentId, rootAccounts]
  );

  // Filtered table rows
  const filteredRows = useMemo(() => {
    let list: AccountUser[] = [];

    if (accountTab === 'virtual') {
      list = accounts.filter((a) => a.isVirtual);
      if (selectedParent && !includeSubAccounts) {
        list = list.filter(
          (a) => a.parentId === selectedParent.id || a.parentId === null
        );
      }
    } else {
      if (selectedParent) {
        if (includeSubAccounts) {
          const descIds = getDescendantIds(selectedParent.id);
          list = regularAccounts.filter((a) => descIds.has(a.id));
        } else {
          list = childrenMap.get(selectedParent.id) || [];
        }
      } else {
        list = regularAccounts;
      }
    }

    if (accountTypeFilter !== 'all') {
      list = list.filter((a) => a.accountType === accountTypeFilter);
    }

    if (appliedSearch.trim()) {
      const q = appliedSearch.toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.username.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (a.phone && a.phone.toLowerCase().includes(q)) ||
          (a.contacts && a.contacts.toLowerCase().includes(q))
      );
    }

    return list;
  }, [
    accountTab,
    accounts,
    regularAccounts,
    selectedParent,
    includeSubAccounts,
    getDescendantIds,
    childrenMap,
    accountTypeFilter,
    appliedSearch,
  ]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
    setGoPageInput('1');
    setSelectedRowIds(new Set());
  }, [selectedParentId, accountTab, appliedSearch, accountTypeFilter, includeSubAccounts, pageSize]);

  // Toggle tree expand
  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Monitor button handler
  const handleMonitorAccount = (acc: AccountUser) => {
    const dev = devices.find((d) => d.userId === acc.id);
    if (dev) {
      selectDevice(dev.id);
      toast.success(`Membuka Monitor untuk perangkat milik ${acc.name}`);
    } else {
      toast.info(`Membuka Monitor Peta (${acc.name})`);
    }
    setActiveNavTab('monitor');
  };

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'No',
      'Account',
      'Account Type',
      'Customer Name',
      'Email',
      'Cell Phone',
      'Contacts',
      'Device Quantity',
      'State',
    ];
    const rows = filteredRows.map((acc, idx) => [
      idx + 1,
      acc.username,
      ACCOUNT_TYPE_META[acc.accountType]?.label || acc.accountType,
      acc.name,
      acc.email,
      acc.phone || '',
      acc.contacts || '',
      acc.deviceCount,
      acc.active ? 'Enable' : 'Disable',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `accounts-${accountTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Daftar akun berhasil diekspor ke CSV');
  };

  // Open Create dialog
  const openCreateDialog = () => {
    setEditingAccount(null);
    setShowFormPassword(false);
    setModalTreeSearch('');
    const isVirt = accountTab === 'virtual';
    const defaultType: AccountType = isVirt
      ? 'virtual'
      : allowedAccountTypes.includes('end_user')
        ? 'end_user'
        : allowedAccountTypes[0] || 'end_user';
    setForm({
      username: '',
      name: '',
      email: '',
      accountType: defaultType,
      role: 'user',
      parentId: selectedParent?.id || currentUser?.id || '__none__',
      phone: '',
      contacts: '',
      countryRegion: 'Indonesia | 62',
      companyName: '',
      permissions: [...DEFAULT_FORM_PERMISSIONS],
      password: '888888',
      isVirtual: isVirt,
      active: true,
    });
    setDialogOpen(true);
  };

  // Open Edit dialog
  const openEditDialog = (acc: AccountUser) => {
    setEditingAccount(acc);
    setShowFormPassword(false);
    setModalTreeSearch('');
    setForm({
      username: acc.username,
      name: acc.name,
      email: acc.email,
      accountType: acc.accountType,
      role: acc.role,
      parentId: acc.parentId || '__none__',
      phone: acc.phone || '',
      contacts: acc.contacts || '',
      countryRegion: acc.countryRegion || 'Indonesia | 62',
      companyName: acc.companyName || '',
      permissions:
        Array.isArray(acc.permissions) && acc.permissions.length > 0
          ? [...acc.permissions]
          : [...DEFAULT_FORM_PERMISSIONS],
      password: '',
      isVirtual: acc.isVirtual,
      active: acc.active,
    });
    setDialogOpen(true);
  };

  const toggleAccountPermission = (key: string) => {
    setForm((prev) => {
      const has = prev.permissions.includes(key);
      if (key === 'video') {
        const videoKeys = ['video', ...VIDEO_CHILD_PERMISSIONS.map((v) => v.key)];
        return {
          ...prev,
          permissions: has
            ? prev.permissions.filter((p) => !videoKeys.includes(p))
            : Array.from(new Set([...prev.permissions, ...videoKeys])),
        };
      }
      let next = has
        ? prev.permissions.filter((p) => p !== key)
        : [...prev.permissions, key];
      // Sync parent 'video' checkbox with child video permissions
      const videoChildKeys = VIDEO_CHILD_PERMISSIONS.map((v) => v.key);
      if (videoChildKeys.includes(key as (typeof videoChildKeys)[number])) {
        const anyChildChecked = videoChildKeys.some((ck) => next.includes(ck));
        if (anyChildChecked && !next.includes('video')) {
          next = [...next, 'video'];
        } else if (!anyChildChecked) {
          next = next.filter((p) => p !== 'video');
        }
      }
      return { ...prev, permissions: next };
    });
  };

  // Submit Create / Edit
  const handleSaveAccount = async () => {
    if (!form.name.trim()) {
      toast.error('Customer Name wajib diisi');
      return;
    }
    if (!form.username.trim() && !form.email.trim()) {
      toast.error('Login Account wajib diisi');
      return;
    }
    if (!editingAccount && !form.password.trim()) {
      toast.error('Password wajib diisi untuk akun baru');
      return;
    }

    try {
      setSubmitting(true);
      const payload: Record<string, unknown> = {
        username: form.username.trim() || form.email.split('@')[0],
        name: form.name.trim(),
        email:
          form.email.trim() ||
          `${(form.username.trim() || form.name.trim()).toLowerCase().replace(/\s+/g, '_')}@tracker.local`,
        accountType: form.isVirtual ? 'virtual' : form.accountType,
        role: form.role,
        parentId: form.parentId === '__none__' ? null : form.parentId,
        phone: form.phone.trim() || null,
        contacts: form.contacts.trim() || null,
        countryRegion: form.countryRegion || 'Indonesia | 62',
        companyName: form.companyName.trim() || null,
        permissions: form.permissions,
        isVirtual: form.isVirtual || form.accountType === 'virtual',
        active: form.active,
      };
      if (form.password.trim()) {
        payload.password = form.password;
      }

      if (editingAccount) {
        payload.id = editingAccount.id;
        const res = await fetch('/api/users', {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Gagal memperbarui akun');
        toast.success(`Akun "${data.name}" berhasil diperbarui`);
      } else {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Gagal membuat akun');
        toast.success(`Akun "${data.name}" berhasil ditambahkan`);
      }

      setDialogOpen(false);
      fetchAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Enable / Disable quickly
  const handleToggleState = async (acc: AccountUser) => {
    try {
      const res = await fetch('/api/users', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ id: acc.id, active: !acc.active }),
      });
      if (!res.ok) throw new Error('Gagal mengubah status akun');
      toast.success(
        `Akun "${acc.name}" berhasil di-${!acc.active ? 'aktifkan (Enable)' : 'nonaktifkan (Disable)'}`
      );
      fetchAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status');
    }
  };

  // Open Move Account dialog
  const openMoveDialog = (ids: string[]) => {
    if (ids.length === 0) {
      toast.error('Pilih minimal satu akun pada tabel terlebih dahulu');
      return;
    }
    setMoveTargetIds(ids);
    setMoveDestinationId(selectedParent?.id || '__none__');
    setMoveDialogOpen(true);
  };

  const handleConfirmMove = async () => {
    if (moveTargetIds.length === 0) return;
    try {
      setMoving(true);
      const res = await fetch('/api/users', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          moveIds: moveTargetIds,
          targetParentId: moveDestinationId === '__none__' ? null : moveDestinationId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal memindahkan akun');
      toast.success(data.message || 'Akun berhasil dipindahkan');
      setMoveDialogOpen(false);
      setSelectedRowIds(new Set());
      fetchAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memindahkan akun');
    } finally {
      setMoving(false);
    }
  };

  // Reset password submit
  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword.trim()) {
      toast.error('Masukkan kata sandi baru');
      return;
    }
    try {
      setResetting(true);
      const res = await fetch('/api/users', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ id: resetTarget.id, password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal mereset kata sandi');
      toast.success(`Kata sandi untuk "${resetTarget.name}" berhasil direset`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mereset kata sandi');
    } finally {
      setResetting(false);
    }
  };

  // Delete account
  const handleDeleteAccount = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/users?id=${deleteTarget.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal menghapus akun');
      toast.success(`Akun "${deleteTarget.name}" berhasil dihapus`);
      setDeleteTarget(null);
      fetchAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus akun');
    } finally {
      setDeleting(false);
    }
  };

  // Recursive Tree Renderer
  const renderTreeNodes = (parentId: string | null, depth = 0) => {
    const nodes = childrenMap.get(parentId) || [];
    const q = treeSearch.trim().toLowerCase();

    return nodes.map((node) => {
      const children = childrenMap.get(node.id) || [];
      const hasChildren = children.length > 0;
      const isExpanded = expandedIds.has(node.id) || q.length > 0;
      const isSelected = selectedParent?.id === node.id;

      // Tree search matching: show if self or any descendant matches
      if (q) {
        const selfMatch =
          node.name.toLowerCase().includes(q) ||
          node.username.toLowerCase().includes(q);
        const descIds = getDescendantIds(node.id);
        const childMatch = Array.from(descIds).some((id) => {
          const d = regularAccounts.find((a) => a.id === id);
          return (
            d &&
            (d.name.toLowerCase().includes(q) ||
              d.username.toLowerCase().includes(q))
          );
        });
        if (!selfMatch && !childMatch) return null;
      }

      const totalSub = getSubtreeDeviceCount(node.id);
      const meta = ACCOUNT_TYPE_META[node.accountType] || ACCOUNT_TYPE_META.end_user;
      const countText =
        depth === 0
          ? `(Stock ${node.deviceCount}/Total ${totalSub})`
          : `(${node.deviceCount}/${totalSub})`;

      return (
        <div key={node.id}>
          <div
            onClick={() => {
              setSelectedParentId(node.id);
              setShowMobileTree(false);
            }}
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
            className={`flex items-center gap-1.5 py-1.5 pr-2 rounded-md text-xs cursor-pointer transition-colors select-none ${
              isSelected
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                : 'hover:bg-muted text-foreground/90'
            }`}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(node.id);
                }}
                className="p-0.5 text-muted-foreground hover:text-foreground shrink-0"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <UserIcon className={`w-3.5 h-3.5 shrink-0 ${meta.iconColor}`} />
            <span className="truncate">{node.name}</span>
            <span className="text-[10px] text-muted-foreground shrink-0">
              {countText}
            </span>
          </div>
          {hasChildren && isExpanded && (
            <div>{renderTreeNodes(node.id, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  const allPageChecked =
    paginatedRows.length > 0 &&
    paginatedRows.every((r) => selectedRowIds.has(r.id));

  const toggleAllOnPage = () => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (allPageChecked) {
        paginatedRows.forEach((r) => next.delete(r.id));
      } else {
        paginatedRows.forEach((r) => next.add(r.id));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-muted/20">
      {/* Top Sub-Tabs: Sub Account | Virtual Account */}
      <div className="bg-background border-b px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setAccountTab('sub')}
            className={`py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              accountTab === 'sub'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Sub Account
          </button>
          <button
            type="button"
            onClick={() => setAccountTab('virtual')}
            className={`py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              accountTab === 'virtual'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Virtual Account
          </button>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowMobileTree(!showMobileTree)}
          className="md:hidden h-7 text-xs gap-1.5"
        >
          <FolderTree className="w-3.5 h-3.5 text-blue-600" />
          Struktur Akun
        </Button>
      </div>

      {/* Main Split Layout: Left Account Tree + Right Table Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Account Hierarchy Tree Panel */}
        <aside
          className={`${
            showMobileTree ? 'flex absolute inset-y-0 left-0 z-30 shadow-xl' : 'hidden'
          } md:flex md:relative w-64 lg:w-72 bg-background border-r flex-col shrink-0 h-full`}
        >
          <div className="p-2.5 border-b flex items-center gap-1.5 shrink-0">
            <div className="relative flex-1">
              <Input
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                placeholder="Cari nama pelanggan..."
                className="h-8 text-xs pr-7"
              />
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <Button
              size="icon"
              onClick={handleExportCsv}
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
            ) : rootAccounts.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                Belum ada struktur akun
              </p>
            ) : (
              renderTreeNodes(null, 0)
            )}
          </div>
        </aside>

        {/* Right Main Account Panel */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto p-3 sm:p-4 gap-3 bg-background">
          {/* Selected Parent Account Header Bar */}
          {selectedParent && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-3 border-b text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <UserIcon
                  className={`w-4 h-4 ${
                    ACCOUNT_TYPE_META[selectedParent.accountType]?.iconColor ||
                    'text-amber-500'
                  }`}
                />
                <span>{selectedParent.name}</span>
              </div>
              <div className="text-muted-foreground">
                Account:{' '}
                <span className="font-medium text-foreground">
                  {selectedParent.username}
                </span>
              </div>
              <div className="text-muted-foreground">
                Account Type:{' '}
                <span className="font-medium text-foreground">
                  {ACCOUNT_TYPE_META[selectedParent.accountType]?.label ||
                    selectedParent.accountType}
                </span>
              </div>
              <div className="text-muted-foreground">
                Cell Phone:{' '}
                <span className="font-medium text-foreground">
                  {selectedParent.phone || '-'}
                </span>
              </div>
              <Button
                size="sm"
                onClick={() => handleMonitorAccount(selectedParent)}
                className="h-7 px-3 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <MapPin className="w-3.5 h-3.5" />
                Monitor
              </Button>
            </div>
          )}

          {/* Filter Row */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground whitespace-nowrap">
                Customer Name:
              </span>
              <Input
                value={customerSearchInput}
                onChange={(e) => setCustomerSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setAppliedSearch(customerSearchInput);
                }}
                placeholder="Masukkan nama pelanggan"
                className="h-8 w-44 sm:w-52 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground whitespace-nowrap">
                Account Type:
              </span>
              <Select
                value={accountTypeFilter}
                onValueChange={setAccountTypeFilter}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {allowedAccountTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {ACCOUNT_TYPE_META[t].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <Checkbox
                checked={includeSubAccounts}
                onCheckedChange={(checked) =>
                  setIncludeSubAccounts(Boolean(checked))
                }
              />
              <span className="text-xs text-foreground">Include Sub-account</span>
            </label>

            <Button
              size="sm"
              onClick={() => setAppliedSearch(customerSearchInput)}
              className="h-8 px-3.5 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Search className="w-3.5 h-3.5" />
              Search
            </Button>
          </div>

          {/* Action Toolbar: + New Account & Move Account */}
          {canManage && (
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                onClick={openCreateDialog}
                className="h-8 px-3 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <UserPlus className="w-3.5 h-3.5" />
                New Account
              </Button>
              <Button
                size="sm"
                onClick={() => openMoveDialog(Array.from(selectedRowIds))}
                className="h-8 px-3 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Move Account
                {selectedRowIds.size > 0 && ` (${selectedRowIds.size})`}
              </Button>
            </div>
          )}

          {/* Data Table */}
          <div className="rounded-lg border bg-card overflow-x-auto flex-1 min-h-[240px]">
            {loading ? (
              <div className="p-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : paginatedRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
                <Users className="w-10 h-10 mb-2 opacity-30" />
                <p className="text-xs font-medium">
                  Tidak ada {accountTab === 'virtual' ? 'Virtual Account' : 'Sub Account'} ditemukan
                </p>
                <p className="text-[11px] mt-0.5">
                  Klik &ldquo;New Account&rdquo; untuk menambahkan akun baru di bawah{' '}
                  {selectedParent?.name || 'root'}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead className="w-10 text-center">
                      <Checkbox
                        checked={allPageChecked}
                        onCheckedChange={toggleAllOnPage}
                      />
                    </TableHead>
                    <TableHead className="w-12 text-center font-semibold">NO.</TableHead>
                    <TableHead className="font-semibold">Account</TableHead>
                    <TableHead className="font-semibold">Account Type</TableHead>
                    <TableHead className="font-semibold">Customer Name</TableHead>
                    <TableHead className="font-semibold">Cell Phone</TableHead>
                    <TableHead className="font-semibold">Contacts</TableHead>
                    <TableHead className="text-center font-semibold">
                      Device Quantity
                    </TableHead>
                    <TableHead className="text-center font-semibold">State</TableHead>
                    <TableHead className="text-center font-semibold w-44">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRows.map((acc, idx) => {
                    const meta =
                      ACCOUNT_TYPE_META[acc.accountType] ||
                      ACCOUNT_TYPE_META.end_user;
                    const rowNo = (safePage - 1) * pageSize + idx + 1;
                    return (
                      <TableRow key={acc.id} className="text-xs hover:bg-muted/30">
                        <TableCell className="text-center">
                          <Checkbox
                            checked={selectedRowIds.has(acc.id)}
                            onCheckedChange={() => toggleRow(acc.id)}
                          />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">
                          {rowNo}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {acc.username}
                        </TableCell>
                        <TableCell>
                          <div className="inline-flex items-center gap-1.5">
                            <UserIcon className={`w-3.5 h-3.5 ${meta.iconColor}`} />
                            <span>{meta.label}</span>
                          </div>
                        </TableCell>
                        <TableCell>{acc.name}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {acc.phone || ''}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {acc.contacts || ''}
                        </TableCell>
                        <TableCell className="text-center font-medium">
                          {acc.deviceCount > 0 ? acc.deviceCount : ''}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={acc.active ? 'outline' : 'secondary'}
                            className={
                              acc.active
                                ? 'text-emerald-700 border-emerald-200 bg-emerald-50 text-[11px]'
                                : 'text-red-700 border-red-200 bg-red-50 text-[11px]'
                            }
                          >
                            {acc.active ? 'Enable' : 'Disable'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMonitorAccount(acc)}
                              className="p-1 rounded hover:bg-blue-50 text-blue-600 transition-colors cursor-pointer"
                              title="Monitor Peta"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditDialog(acc)}
                                  className="p-1 rounded hover:bg-blue-50 text-blue-600 transition-colors cursor-pointer"
                                  title="Edit Akun"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(acc)}
                                  className="p-1 rounded hover:bg-red-50 text-blue-600 hover:text-red-600 transition-colors cursor-pointer"
                                  title="Hapus Akun"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTarget(acc);
                                    setNewPassword('');
                                  }}
                                  className="p-1 rounded hover:bg-blue-50 text-blue-600 transition-colors cursor-pointer"
                                  title="Reset Kata Sandi"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openMoveDialog([acc.id])}
                                  className="p-1 rounded hover:bg-blue-50 text-blue-600 transition-colors cursor-pointer"
                                  title="Pindah Akun"
                                >
                                  <UserCog className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleState(acc)}
                                  className={`p-1 rounded transition-colors cursor-pointer ${
                                    acc.active
                                      ? 'hover:bg-red-50 text-blue-600 hover:text-red-600'
                                      : 'hover:bg-emerald-50 text-emerald-600'
                                  }`}
                                  title={
                                    acc.active
                                      ? 'Nonaktifkan Akun (Disable)'
                                      : 'Aktifkan Akun (Enable)'
                                  }
                                >
                                  {acc.active ? (
                                    <Ban className="w-3.5 h-3.5" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1 text-xs text-muted-foreground shrink-0">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => setPageSize(Number(v))}
            >
              <SelectTrigger className="h-7 w-24 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10 / Page</SelectItem>
                <SelectItem value="20">20 / Page</SelectItem>
                <SelectItem value="50">50 / Page</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={safePage <= 1}
                onClick={() => {
                  const p = Math.max(1, safePage - 1);
                  setCurrentPage(p);
                  setGoPageInput(String(p));
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                className="h-7 min-w-7 px-2 bg-blue-600 hover:bg-blue-700 text-white text-xs"
              >
                {safePage}
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={safePage >= totalPages}
                onClick={() => {
                  const p = Math.min(totalPages, safePage + 1);
                  setCurrentPage(p);
                  setGoPageInput(String(p));
                }}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              <span>Go</span>
              <Input
                value={goPageInput}
                onChange={(e) => setGoPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const num = Number(goPageInput);
                    if (!Number.isNaN(num) && num >= 1 && num <= totalPages) {
                      setCurrentPage(num);
                    }
                  }
                }}
                className="h-7 w-12 text-center text-xs px-1"
              />
              <span>page ({totalPages})</span>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Account Dialog (2-column split matching reference) */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[920px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b shrink-0">
            <DialogTitle className="text-base font-bold">
              {editingAccount
                ? `Edit Account: ${editingAccount.name}`
                : accountTab === 'virtual'
                  ? 'New Virtual Account'
                  : 'New Account'}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Left Column: Form Fields */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {/* Superior Account */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label className="text-xs text-muted-foreground sm:text-right">
                  <span className="text-red-500 mr-0.5">*</span> Superior Account:
                </Label>
                <Input
                  readOnly
                  value={
                    form.parentId === '__none__'
                      ? 'Root (Tanpa Parent)'
                      : regularAccounts.find((a) => a.id === form.parentId)?.name ||
                        selectedParent?.name ||
                        ''
                  }
                  placeholder="Pilih Superior Account di panel kanan"
                  className="h-9 text-xs bg-muted/30 cursor-default"
                />
              </div>

              {/* Account Type */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label className="text-xs text-muted-foreground sm:text-right flex items-center sm:justify-end gap-1">
                  <span className="text-red-500">*</span> Account Type:
                  <HelpCircle
                    className="w-3.5 h-3.5 text-slate-400"
                    aria-label="Hanya menampilkan tipe akun sesuai atau di bawah level Anda"
                  />
                </Label>
                <Select
                  value={form.accountType}
                  onValueChange={(v) => {
                    const nextType = v as AccountType;
                    setForm((f) => ({
                      ...f,
                      accountType: nextType,
                      isVirtual: nextType === 'virtual',
                      role:
                        nextType === 'distributor'
                          ? 'super_admin'
                          : nextType === 'enterprise_user'
                            ? 'admin'
                            : 'user',
                    }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Please select" />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedAccountTypes.map((t) => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {ACCOUNT_TYPE_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Customer Name */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-name" className="text-xs text-muted-foreground sm:text-right">
                  <span className="text-red-500 mr-0.5">*</span> Customer Name:
                </Label>
                <Input
                  id="acc-name"
                  placeholder="Enter Customer Name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* Login Account */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-username" className="text-xs text-muted-foreground sm:text-right">
                  <span className="text-red-500 mr-0.5">*</span> Login Account:
                </Label>
                <Input
                  id="acc-username"
                  placeholder="Enter Login Account"
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* Password */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-start gap-2 sm:gap-3">
                <Label htmlFor="acc-password" className="text-xs text-muted-foreground sm:text-right sm:pt-2.5">
                  {!editingAccount && <span className="text-red-500 mr-0.5">*</span>} password:
                </Label>
                <div className="space-y-1">
                  <div className="relative">
                    <Input
                      id="acc-password"
                      type={showFormPassword ? 'text' : 'password'}
                      placeholder={
                        editingAccount
                          ? 'Kosongkan jika tidak diubah'
                          : 'Masukkan password'
                      }
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      className="h-9 text-xs pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      tabIndex={-1}
                    >
                      {showFormPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {!editingAccount && (
                    <p className="text-[11px] text-muted-foreground">
                      Initial password: <span className="font-mono">888888</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Cell Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-phone" className="text-xs text-muted-foreground sm:text-right">
                  Cell Phone:
                </Label>
                <Input
                  id="acc-phone"
                  placeholder="Enter Telephone"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* Email */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-email" className="text-xs text-muted-foreground sm:text-right flex items-center sm:justify-end gap-1">
                  Email:
                  <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                </Label>
                <Input
                  id="acc-email"
                  type="email"
                  placeholder="Enter Email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* Country / Region */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label className="text-xs text-muted-foreground sm:text-right">
                  <span className="text-red-500 mr-0.5">*</span> Country / Region:
                </Label>
                <Select
                  value={form.countryRegion}
                  onValueChange={(v) => setForm((f) => ({ ...f, countryRegion: v }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRY_REGIONS.map((cr) => (
                      <SelectItem key={cr} value={cr} className="text-xs">
                        {cr}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Contacts */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-contacts" className="text-xs text-muted-foreground sm:text-right">
                  Contacts:
                </Label>
                <Input
                  id="acc-contacts"
                  placeholder="Enter Contact Person"
                  value={form.contacts}
                  onChange={(e) => setForm((f) => ({ ...f, contacts: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* Company Name */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label htmlFor="acc-company" className="text-xs text-muted-foreground sm:text-right">
                  Company Name:
                </Label>
                <Input
                  id="acc-company"
                  placeholder="Enter Company Name"
                  value={form.companyName}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>

              {/* User Role */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3">
                <Label className="text-xs text-muted-foreground sm:text-right">
                  User Role:
                </Label>
                <Select
                  value={form.role}
                  onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedRoleOptions.map((r) => (
                      <SelectItem key={r.code} value={r.code} className="text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: r.color || '#64748b' }}
                          />
                          <span>{r.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Permissions Checklist */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-start gap-2 sm:gap-3 pt-1">
                <Label className="text-xs text-muted-foreground sm:text-right sm:pt-0.5">
                  Permissions:
                </Label>
                <div className="space-y-2 text-xs">
                  {ACCOUNT_PERMISSION_ITEMS.map((perm) => (
                    <label
                      key={perm.key}
                      className="flex items-center gap-2 cursor-pointer select-none"
                    >
                      <Checkbox
                        checked={form.permissions.includes(perm.key)}
                        onCheckedChange={() => toggleAccountPermission(perm.key)}
                      />
                      <span className="text-foreground">{perm.label}</span>
                    </label>
                  ))}

                  {/* Video parent permission + nested sub-permissions */}
                  <div className="space-y-2 pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <Checkbox
                        checked={form.permissions.includes('video')}
                        onCheckedChange={() => toggleAccountPermission('video')}
                      />
                      <span className="text-foreground font-medium">Video</span>
                    </label>
                    <div className="pl-6 space-y-2">
                      {VIDEO_CHILD_PERMISSIONS.map((vp) => (
                        <label
                          key={vp.key}
                          className="flex items-center gap-2 cursor-pointer select-none"
                        >
                          <Checkbox
                            checked={form.permissions.includes(vp.key)}
                            onCheckedChange={() => toggleAccountPermission(vp.key)}
                          />
                          <span className="text-foreground">{vp.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* State (Active Switch) */}
              {editingAccount && (
                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] items-center gap-2 sm:gap-3 pt-1">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    State:
                  </Label>
                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={form.active}
                      onCheckedChange={(checked) =>
                        setForm((f) => ({ ...f, active: checked }))
                      }
                    />
                    <span className="text-xs font-medium">
                      {form.active ? 'Enable' : 'Disable'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Interactive Superior Account Tree Picker */}
            <div className="w-full md:w-72 border-t md:border-t-0 md:border-l bg-muted/10 p-3 flex flex-col shrink-0 max-h-60 md:max-h-none">
              <div className="rounded-lg border bg-background flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="p-2 border-b flex items-center gap-1.5 shrink-0">
                  <div className="relative flex-1">
                    <Input
                      value={modalTreeSearch}
                      onChange={(e) => setModalTreeSearch(e.target.value)}
                      placeholder="Please enter the customer name"
                      className="h-8 text-xs pr-7"
                    />
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    onClick={handleExportCsv}
                    className="h-8 w-8 shrink-0 bg-blue-600 hover:bg-blue-700 text-white"
                    title="Ekspor CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                  {isSuperAdmin && (
                    <div
                      onClick={() => setForm((f) => ({ ...f, parentId: '__none__' }))}
                      className={`flex items-center gap-1.5 py-1.5 px-2 rounded text-xs cursor-pointer transition-colors ${
                        form.parentId === '__none__'
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                          : 'hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      <FolderTree className="w-3.5 h-3.5 shrink-0" />
                      <span>Root (Tanpa Parent)</span>
                    </div>
                  )}
                  {(() => {
                    const renderPickerNodes = (pid: string | null, depth = 0): React.ReactNode => {
                      const nodes = childrenMap.get(pid) || [];
                      const mq = modalTreeSearch.trim().toLowerCase();
                      return nodes.map((node) => {
                        if (node.id === editingAccount?.id) return null;
                        const kids = childrenMap.get(node.id) || [];
                        const hasKids = kids.length > 0;
                        const isExp = expandedIds.has(node.id) || mq.length > 0;
                        const isPicked = form.parentId === node.id;

                        if (mq) {
                          const selfMatch =
                            node.name.toLowerCase().includes(mq) ||
                            node.username.toLowerCase().includes(mq);
                          const descIds = getDescendantIds(node.id);
                          const childMatch = Array.from(descIds).some((id) => {
                            const d = regularAccounts.find((a) => a.id === id);
                            return (
                              d &&
                              (d.name.toLowerCase().includes(mq) ||
                                d.username.toLowerCase().includes(mq))
                            );
                          });
                          if (!selfMatch && !childMatch) return null;
                        }

                        const totalSub = getSubtreeDeviceCount(node.id);
                        const meta =
                          ACCOUNT_TYPE_META[node.accountType] || ACCOUNT_TYPE_META.end_user;
                        const countText =
                          depth === 0
                            ? `(Stock ${node.deviceCount}/Total ${totalSub})`
                            : `(${node.deviceCount}/${totalSub})`;

                        return (
                          <div key={node.id}>
                            <div
                              onClick={() => setForm((f) => ({ ...f, parentId: node.id }))}
                              style={{ paddingLeft: `${depth * 14 + 4}px` }}
                              className={`flex items-center gap-1.5 py-1.5 pr-2 rounded text-xs cursor-pointer transition-colors select-none ${
                                isPicked
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                                  : 'hover:bg-muted text-foreground/90'
                              }`}
                            >
                              {hasKids ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExpand(node.id);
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
                              <UserIcon className={`w-3.5 h-3.5 shrink-0 ${meta.iconColor}`} />
                              <span className="truncate">{node.name}</span>
                              <span className="text-[10px] text-muted-foreground shrink-0">
                                {countText}
                              </span>
                            </div>
                            {hasKids && isExp && <div>{renderPickerNodes(node.id, depth + 1)}</div>}
                          </div>
                        );
                      });
                    };
                    return renderPickerNodes(null, 0);
                  })()}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3.5 border-t bg-background shrink-0">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button
              onClick={handleSaveAccount}
              disabled={submitting}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {submitting
                ? 'Menyimpan...'
                : editingAccount
                  ? 'Simpan Perubahan'
                  : 'Simpan Akun'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move Account Dialog */}
      <Dialog open={moveDialogOpen} onOpenChange={setMoveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move Account ({moveTargetIds.length} akun)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">
              Pilih akun induk (Parent Account) tujuan untuk memindahkan akun yang dipilih:
            </p>
            <Select
              value={moveDestinationId}
              onValueChange={setMoveDestinationId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih Parent Account tujuan" />
              </SelectTrigger>
              <SelectContent>
                {isSuperAdmin && (
                  <SelectItem value="__none__">— Root (Tanpa Parent) —</SelectItem>
                )}
                {regularAccounts
                  .filter((a) => !moveTargetIds.includes(a.id))
                  .map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name} ({a.username}) —{' '}
                      {ACCOUNT_TYPE_META[a.accountType]?.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveDialogOpen(false)}>
              Batal
            </Button>
            <Button
              onClick={handleConfirmMove}
              disabled={moving}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {moving ? 'Memindahkan...' : 'Pindahkan Akun'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={!!resetTarget}
        onOpenChange={(open) => !open && setResetTarget(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset Kata Sandi</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">
              Masukkan kata sandi baru untuk akun{' '}
              <strong className="text-foreground">{resetTarget?.name}</strong> (
              {resetTarget?.username}):
            </p>
            <Input
              type="password"
              placeholder="Kata sandi baru..."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetTarget(null)}>
              Batal
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={resetting}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {resetting ? 'Menyimpan...' : 'Reset Password'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Akun</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus akun{' '}
              <span className="font-semibold text-foreground">
                {deleteTarget?.name}
              </span>{' '}
              ({deleteTarget?.username})? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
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
