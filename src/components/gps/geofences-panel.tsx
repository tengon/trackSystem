'use client';

import { useState, useMemo } from 'react';
import { useGPSStore, type Geofence } from '@/store/gps-store';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import {
  Circle,
  Hexagon,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Truck,
  Building2,
  Search,
  Crosshair,
} from 'lucide-react';
import { toast } from 'sonner';
import GeofenceDialog from '@/components/gps/geofence-dialog';

export default function GeofencesPanel() {
  const {
    geofences,
    updateGeofence,
    deleteGeofence,
    setFocusedGeofenceId,
    setGeofenceDrawMode,
  } = useGPSStore();

  const [filterShape, setFilterShape] = useState<'all' | 'polygon' | 'circle'>('all');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [initialShape, setInitialShape] = useState<'polygon' | 'circle'>('polygon');
  const [editingGeofence, setEditingGeofence] = useState<Geofence | null>(null);

  const filteredGeofences = useMemo(() => {
    return geofences.filter((g) => {
      const gShape = g.shape === 'polygon' ? 'polygon' : 'circle';
      if (filterShape !== 'all' && gShape !== filterShape) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = g.name.toLowerCase().includes(q);
        const matchDev = g.device?.name.toLowerCase().includes(q);
        const matchFleet = g.fleet?.name.toLowerCase().includes(q);
        return matchName || matchDev || matchFleet;
      }
      return true;
    });
  }, [geofences, filterShape, search]);

  const polygonCount = geofences.filter((g) => g.shape === 'polygon').length;
  const circleCount = geofences.filter((g) => g.shape !== 'polygon').length;

  const handleToggleActive = async (g: Geofence, checked: boolean) => {
    try {
      const res = await fetch(`/api/geofences/${g.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: checked }),
      });
      if (!res.ok) throw new Error('Gagal mengubah status geofence');
      const updated = await res.json();
      updateGeofence(updated);
      toast.success(
        `Geofence "${g.name}" ${checked ? 'diaktifkan' : 'dinonaktifkan'}`
      );
    } catch {
      toast.error('Gagal mengubah status aktifasi geofence');
    }
  };

  const handleDelete = async (g: Geofence) => {
    if (!confirm(`Hapus zona geofence "${g.name}"?`)) return;
    try {
      const res = await fetch(`/api/geofences/${g.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus geofence');
      deleteGeofence(g.id);
      toast.success(`Geofence "${g.name}" berhasil dihapus`);
    } catch {
      toast.error('Gagal menghapus geofence');
    }
  };

  const triggerLabels: Record<string, string> = {
    both: 'Masuk & Keluar',
    enter: 'Masuk',
    exit: 'Keluar',
  };

  return (
    <div className="flex flex-col h-full gap-2.5 text-xs">
      {/* Header & Action Buttons */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-bold">Geofence</h3>
          <Badge variant="secondary" className="text-[10px] h-5 px-1.5 font-bold">
            {geofences.length}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="default"
            className="h-7 text-[11px] px-2 gap-1 bg-violet-600 hover:bg-violet-700 text-white"
            onClick={() => {
              setEditingGeofence(null);
              setInitialShape('polygon');
              setDialogOpen(true);
            }}
          >
            <Hexagon className="w-3 h-3" />
            + Poligon
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] px-2 gap-1 border-rose-500/40 text-rose-600 hover:bg-rose-500/10"
            onClick={() => {
              setEditingGeofence(null);
              setInitialShape('circle');
              setDialogOpen(true);
            }}
          >
            <Circle className="w-3 h-3" />
            + Lingkaran
          </Button>
        </div>
      </div>

      {/* Quick Draw directly on MapView buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setGeofenceDrawMode({ active: true, shape: 'polygon' });
            toast.info('Mode Gambar Poligon Aktif: Klik titik-titik sudut di peta utama');
          }}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-dashed border-violet-500/50 bg-violet-500/5 hover:bg-violet-500/15 text-violet-600 dark:text-violet-400 text-[10px] font-semibold transition-colors cursor-pointer"
        >
          <Crosshair className="w-3 h-3" />
          Gambar Poligon di Peta
        </button>
        <button
          type="button"
          onClick={() => {
            setGeofenceDrawMode({ active: true, shape: 'circle' });
            toast.info('Mode Gambar Lingkaran Aktif: Klik titik pusat di peta utama');
          }}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-dashed border-rose-500/50 bg-rose-500/5 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-semibold transition-colors cursor-pointer"
        >
          <Crosshair className="w-3 h-3" />
          Gambar Lingkaran di Peta
        </button>
      </div>

      {/* Filter Tabs: Semua | Poligon | Lingkaran */}
      <div className="grid grid-cols-3 gap-1 bg-muted/50 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setFilterShape('all')}
          className={`py-1 rounded text-[10px] font-medium transition-colors cursor-pointer ${
            filterShape === 'all'
              ? 'bg-background text-foreground shadow-2xs font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Semua ({geofences.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterShape('polygon')}
          className={`py-1 rounded text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            filterShape === 'polygon'
              ? 'bg-background text-violet-600 shadow-2xs font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Hexagon className="w-2.5 h-2.5" />
          Poligon ({polygonCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterShape('circle')}
          className={`py-1 rounded text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            filterShape === 'circle'
              ? 'bg-background text-rose-600 shadow-2xs font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Circle className="w-2.5 h-2.5" />
          Lingkaran ({circleCount})
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari zona, perangkat, atau armada..."
          className="h-7 text-xs pl-8"
        />
      </div>

      {/* Geofence List */}
      <ScrollArea className="flex-1 -mx-1 px-1">
        <div className="space-y-2 pb-2">
          {filteredGeofences.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-xs flex flex-col items-center gap-2">
              <Hexagon className="w-8 h-8 text-muted-foreground/40" />
              <p>Belum ada zona geofence</p>
              <p className="text-[10px] text-muted-foreground/70 max-w-[200px]">
                Tambahkan zona Poligon atau Lingkaran untuk memantau area perangkat & armada.
              </p>
            </div>
          )}

          {filteredGeofences.map((geofence) => {
            const isPolygon = geofence.shape === 'polygon';
            const zoneColor = geofence.color || (isPolygon ? '#8b5cf6' : '#ef4444');
            const vertexCount = Array.isArray(geofence.coordinates)
              ? geofence.coordinates.length
              : 0;

            return (
              <div
                key={geofence.id}
                onClick={() => setFocusedGeofenceId(geofence.id)}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer hover:shadow-xs ${
                  geofence.active
                    ? 'bg-card border-border/80'
                    : 'bg-muted/20 border-border/40 opacity-75'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: geofence.active ? `${zoneColor}18` : '#9ca3af20',
                      color: geofence.active ? zoneColor : '#9ca3af',
                    }}
                  >
                    {isPolygon ? (
                      <Hexagon className="w-4 h-4" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold truncate">{geofence.name}</span>
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Switch
                          checked={geofence.active}
                          onCheckedChange={(checked) => handleToggleActive(geofence, checked)}
                          className="scale-75"
                        />
                      </div>
                    </div>

                    {/* Shape & Dimension Badge Row */}
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <Badge
                        variant="outline"
                        className="text-[9px] h-4 px-1.5 font-semibold"
                        style={{
                          borderColor: `${zoneColor}50`,
                          color: zoneColor,
                          backgroundColor: `${zoneColor}10`,
                        }}
                      >
                        {isPolygon
                          ? `Poligon (${vertexCount} titik)`
                          : `Lingkaran (${geofence.radius}m)`}
                      </Badge>
                      <Badge variant="secondary" className="text-[9px] h-4 px-1.5">
                        {triggerLabels[geofence.type] || geofence.type}
                      </Badge>
                    </div>

                    {/* Assigned Device & Fleet Badges */}
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      {geofence.device && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Truck className="w-2.5 h-2.5" />
                          {geofence.device.name}
                        </span>
                      )}
                      {geofence.fleet && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
                          <Building2 className="w-2.5 h-2.5" />
                          Armada: {geofence.fleet.name}
                        </span>
                      )}
                      {!geofence.device && !geofence.fleet && (
                        <span className="text-[10px] text-muted-foreground">
                          Semua Perangkat (Global)
                        </span>
                      )}
                    </div>

                    {/* Footer: Coords & Edit/Delete */}
                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-border/40 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1 font-mono text-[9px]">
                        <MapPin className="w-2.5 h-2.5" />
                        {geofence.latitude.toFixed(4)}, {geofence.longitude.toFixed(4)}
                      </span>
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGeofence(geofence);
                            setDialogOpen(true);
                          }}
                          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          title="Edit Geofence"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(geofence)}
                          className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-600 transition-colors cursor-pointer"
                          title="Hapus Geofence"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <GeofenceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingGeofence={editingGeofence}
        initialShape={initialShape}
      />
    </div>
  );
}
