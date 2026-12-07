'use client';

import { useEffect, useState, useCallback } from 'react';
import { useGPSStore } from '@/store/gps-store';
import { toast } from 'sonner';
import {
  ShieldCheck,
  ShieldAlert,
  Shield,
  Plus,
  Pencil,
  Trash2,
  Search,
  Lock,
  Users,
  Check,
  Sparkles,
} from 'lucide-react';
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface UserRoleItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  color: string;
  permissions: string[];
  isSystem: boolean;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

const PERMISSION_OPTIONS = [
  { key: 'monitor', label: 'Monitor Peta', desc: 'Pelacakan realtime & status perangkat' },
  { key: 'report', label: 'Riwayat', desc: 'Riwayat perjalanan & pemutar rute' },
  { key: 'route', label: 'Rute', desc: 'Perencanaan, simulasi & simpan rute' },
  { key: 'geofence', label: 'Geofence', desc: 'Zona poligon & lingkaran' },
  { key: 'device', label: 'Perangkat', desc: 'Kelola perangkat GPS' },
  { key: 'fleet', label: 'Armada', desc: 'Kelola grup armada' },
  { key: 'server_logs', label: 'Data Masuk', desc: 'Log telemetri & paket server' },
  { key: 'account', label: 'Akun', desc: 'Kelola daftar akun pengguna' },
  { key: 'roles', label: 'User Role', desc: 'Kelola role & hak akses (Super Admin)' },
] as const;

const ROLE_COLORS = [
  { value: '#ef4444', label: 'Merah' },
  { value: '#3b82f6', label: 'Biru' },
  { value: '#10b981', label: 'Hijau' },
  { value: '#8b5cf6', label: 'Ungu' },
  { value: '#f59e0b', label: 'Kuning' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#06b6d4', label: 'Cyan' },
  { value: '#64748b', label: 'Abu-abu' },
];

interface RoleFormState {
  name: string;
  code: string;
  description: string;
  color: string;
  permissions: string[];
}

const emptyForm: RoleFormState = {
  name: '',
  code: '',
  description: '',
  color: '#10b981',
  permissions: ['monitor', 'report', 'route'],
};

function slugifyCode(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export default function RoleManagementPanel() {
  const currentUser = useGPSStore((s) => s.currentUser);
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [roles, setRoles] = useState<UserRoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<UserRoleItem | null>(null);
  const [form, setForm] = useState<RoleFormState>(emptyForm);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<UserRoleItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-user-id': currentUser?.id || '',
      'x-user-role': currentUser?.role || '',
    }),
    [currentUser?.id, currentUser?.role]
  );

  const fetchRoles = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch('/api/roles', {
        headers: {
          'x-user-id': currentUser?.id || '',
          'x-user-role': currentUser?.role || '',
        },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Gagal memuat daftar role');
      }
      const data = await res.json();
      setRoles(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar role');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, currentUser?.id, currentUser?.role]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  // Hard UI guard: only super_admin may view or interact with this panel
  if (!isSuperAdmin) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border bg-card p-8 text-center shadow-sm space-y-3">
          <div className="w-14 h-14 rounded-full bg-red-500/10 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold">Akses Ditolak</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Halaman <strong>Manajemen User Role</strong> hanya dapat diakses oleh pengguna dengan tipe{' '}
            <Badge variant="destructive" className="text-[11px]">Super Admin</Badge>.
          </p>
        </div>
      </div>
    );
  }

  const filteredRoles = roles.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      r.code.toLowerCase().includes(q) ||
      (r.description && r.description.toLowerCase().includes(q))
    );
  });

  const openCreate = () => {
    setEditingRole(null);
    setForm(emptyForm);
    setCodeManuallyEdited(false);
    setDialogOpen(true);
  };

  const openEdit = (role: UserRoleItem) => {
    setEditingRole(role);
    setForm({
      name: role.name,
      code: role.code,
      description: role.description || '',
      color: role.color || '#3b82f6',
      permissions: Array.isArray(role.permissions) ? [...role.permissions] : [],
    });
    setCodeManuallyEdited(true);
    setDialogOpen(true);
  };

  const togglePermission = (key: string) => {
    setForm((prev) => {
      const exists = prev.permissions.includes(key);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== key)
          : [...prev.permissions, key],
      };
    });
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Nama role wajib diisi');
      return;
    }
    const finalCode = slugifyCode(form.code || form.name);
    if (!editingRole && !finalCode) {
      toast.error('Kode role tidak valid');
      return;
    }

    try {
      setSubmitting(true);
      if (editingRole) {
        const res = await fetch(`/api/roles/${editingRole.id}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            name: form.name.trim(),
            description: form.description.trim() || null,
            color: form.color,
            permissions: form.permissions,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memperbarui User Role');
        toast.success(`Role "${data.name}" berhasil diperbarui`);
      } else {
        const res = await fetch('/api/roles', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            name: form.name.trim(),
            code: finalCode,
            description: form.description.trim() || null,
            color: form.color,
            permissions: form.permissions,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal membuat User Role');
        toast.success(`Role "${data.name}" berhasil ditambahkan`);
      }
      setDialogOpen(false);
      fetchRoles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/roles/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus User Role');
      toast.success(`Role "${deleteTarget.name}" berhasil dihapus`);
      setDeleteTarget(null);
      fetchRoles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setDeleting(false);
    }
  };

  const totalSystemRoles = roles.filter((r) => r.isSystem).length;
  const totalCustomRoles = roles.filter((r) => !r.isSystem).length;
  const totalAssignedUsers = roles.reduce((acc, r) => acc + (r.userCount || 0), 0);

  const permissionLabelMap: Record<string, string> = Object.fromEntries(
    PERMISSION_OPTIONS.map((p) => [p.key, p.label])
  );

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold leading-tight">Manajemen User Role</h2>
              <Badge className="text-[10px] bg-red-600 hover:bg-red-600 text-white">
                Khusus Super Admin
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Kelola tipe role pengguna dan hak akses fitur pada platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Cari nama atau kode role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Button onClick={openCreate} size="sm" className="gap-1.5 shrink-0">
            <Plus className="w-4 h-4" />
            Tambah Role
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border bg-card p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <p className="text-lg font-bold leading-none">{roles.length}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Total Role</p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-lg font-bold leading-none">{totalSystemRoles}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Role Sistem</p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="text-lg font-bold leading-none">{totalCustomRoles}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Role Kustom</p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <p className="text-lg font-bold leading-none">{totalAssignedUsers}</p>
            <p className="text-[11px] text-muted-foreground mt-1">Pengguna Terkait</p>
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-lg border bg-card">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4 border-b last:border-b-0">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-64" />
              </div>
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && filteredRoles.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground rounded-xl border border-dashed">
          <Shield className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm font-medium">Tidak ada User Role ditemukan</p>
          <p className="text-xs mt-1">Coba ubah kata kunci pencarian atau tambahkan role baru</p>
        </div>
      )}

      {/* Desktop Table */}
      {!loading && filteredRoles.length > 0 && (
        <>
          <div className="hidden md:block rounded-lg border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-56">Role</TableHead>
                  <TableHead>Deskripsi</TableHead>
                  <TableHead>Hak Akses</TableHead>
                  <TableHead className="w-28 text-center">Pengguna</TableHead>
                  <TableHead className="w-28 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRoles.map((role) => (
                  <TableRow key={role.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white shadow-xs"
                          style={{ backgroundColor: role.color }}
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm">{role.name}</span>
                            {role.isSystem && (
                              <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4">
                                Sistem
                              </Badge>
                            )}
                          </div>
                          <code className="text-[10px] text-muted-foreground font-mono">
                            {role.code}
                          </code>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs">
                      {role.description || <span className="italic opacity-60">Tanpa deskripsi</span>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-md">
                        {role.permissions.map((perm) => (
                          <Badge
                            key={perm}
                            variant="secondary"
                            className="text-[10px] font-medium px-1.5 py-0 h-5"
                          >
                            {permissionLabelMap[perm] || perm}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="font-semibold text-xs">
                        {role.userCount} user
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(role)}
                          title="Edit Role"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        {!role.isSystem ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(role)}
                            title="Hapus Role"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 opacity-40 cursor-not-allowed"
                            disabled
                            title="Role sistem tidak dapat dihapus"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredRoles.map((role) => (
              <div key={role.id} className="rounded-xl border bg-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                      style={{ backgroundColor: role.color }}
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-sm truncate">{role.name}</p>
                        {role.isSystem && (
                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4">
                            Sistem
                          </Badge>
                        )}
                      </div>
                      <code className="text-[10px] text-muted-foreground font-mono">
                        {role.code}
                      </code>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[11px] shrink-0">
                    {role.userCount} user
                  </Badge>
                </div>

                {role.description && (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {role.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-1">
                  {role.permissions.map((perm) => (
                    <Badge
                      key={perm}
                      variant="secondary"
                      className="text-[10px] px-1.5 py-0 h-5"
                    >
                      {permissionLabelMap[perm] || perm}
                    </Badge>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => openEdit(role)}
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </Button>
                  {!role.isSystem && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1 text-destructive hover:text-destructive border-destructive/30"
                      onClick={() => setDeleteTarget(role)}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" />
              {editingRole ? `Edit Role: ${editingRole.name}` : 'Tambah User Role Baru'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="role-name">Nama Role *</Label>
                <Input
                  id="role-name"
                  placeholder="Contoh: Operator Armada"
                  value={form.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: val,
                      code: !editingRole && !codeManuallyEdited ? slugifyCode(val) : prev.code,
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="role-code">Kode Role *</Label>
                <Input
                  id="role-code"
                  placeholder="operator_armada"
                  value={form.code}
                  disabled={!!editingRole}
                  onChange={(e) => {
                    setCodeManuallyEdited(true);
                    setForm((prev) => ({ ...prev, code: slugifyCode(e.target.value) }));
                  }}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role-desc">Deskripsi</Label>
              <Input
                id="role-desc"
                placeholder="Jelaskan tanggung jawab & batasan role ini..."
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Warna Badge Role</Label>
              <div className="flex items-center gap-2 flex-wrap">
                {ROLE_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, color: c.value }))}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                      form.color === c.value
                        ? 'scale-110 border-foreground shadow-sm'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.value }}
                    title={c.label}
                  >
                    {form.color === c.value && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Hak Akses Menu &amp; Fitur ({form.permissions.length})</Label>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        permissions: PERMISSION_OPTIONS.map((p) => p.key),
                      }))
                    }
                    className="text-primary hover:underline font-medium"
                  >
                    Pilih Semua
                  </button>
                  <span className="text-muted-foreground">·</span>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, permissions: ['monitor'] }))}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border p-3 bg-muted/20">
                {PERMISSION_OPTIONS.map((perm) => {
                  const checked = form.permissions.includes(perm.key);
                  const locked = editingRole?.code === 'super_admin' && perm.key === 'roles';
                  return (
                    <label
                      key={perm.key}
                      className={`flex items-start gap-2.5 p-2 rounded-md border transition-colors ${
                        checked
                          ? 'bg-background border-primary/40 shadow-2xs'
                          : 'bg-background/50 border-transparent hover:border-border'
                      } ${locked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={locked}
                        onCheckedChange={() => !locked && togglePermission(perm.key)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-tight">{perm.label}</p>
                        <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                          {perm.desc}
                        </p>
                      </div>
                    </label>
                  );
                })}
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
                : editingRole
                  ? 'Simpan Perubahan'
                  : 'Simpan Role'}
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
            <AlertDialogTitle>Hapus User Role</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus role{' '}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span> (
              <code>{deleteTarget?.code}</code>)? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Menghapus...' : 'Hapus Role'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
