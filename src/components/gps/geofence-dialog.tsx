'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  isMapAlive,
  safeFitBounds,
  safeInvalidateSize,
  safeRemoveMap,
  safeSetView,
} from '@/lib/leaflet-safe';
import {
  Circle as CircleIcon,
  Hexagon,
  MapPin,
  RotateCcw,
  Trash2,
  Sparkles,
  Truck,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { useGPSStore, type Geofence } from '@/store/gps-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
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

let L: typeof import('leaflet') | null = null;
if (typeof window !== 'undefined') {
  L = require('leaflet');
}

const DEFAULT_CENTER: [number, number] = [-6.2088, 106.8456];

const COLOR_PRESETS = [
  '#8b5cf6',
  '#ef4444',
  '#22c55e',
  '#3b82f6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#f97316',
];

interface FleetOption {
  id: string;
  name: string;
  color: string;
}

interface GeofenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGeofence?: Geofence | null;
  initialShape?: 'circle' | 'polygon';
  initialCenter?: { lat: number; lng: number } | null;
  initialPolygonCoords?: Array<[number, number]> | null;
  defaultDeviceId?: string | null;
  defaultFleetId?: string | null;
  onSuccess?: (geofence: Geofence) => void;
}

export default function GeofenceDialog({
  open,
  onOpenChange,
  editingGeofence = null,
  initialShape = 'polygon',
  initialCenter = null,
  initialPolygonCoords = null,
  defaultDeviceId = null,
  defaultFleetId = null,
  onSuccess,
}: GeofenceDialogProps) {
  const { devices, currentUser, addGeofence, updateGeofence } = useGPSStore();
  const [fleets, setFleets] = useState<FleetOption[]>([]);

  const [name, setName] = useState('');
  const [shape, setShape] = useState<'circle' | 'polygon'>('polygon');
  const [latInput, setLatInput] = useState<string>(String(DEFAULT_CENTER[0]));
  const [lngInput, setLngInput] = useState<string>(String(DEFAULT_CENTER[1]));
  const [radiusInput, setRadiusInput] = useState<string>('500');
  const [polygonCoords, setPolygonCoords] = useState<Array<[number, number]>>([]);
  const [color, setColor] = useState<string>('#8b5cf6');
  const [triggerType, setTriggerType] = useState<string>('both');
  const [active, setActive] = useState<boolean>(true);
  const [deviceId, setDeviceId] = useState<string>('__none__');
  const [fleetId, setFleetId] = useState<string>('__none__');
  const [submitting, setSubmitting] = useState(false);

  // Parsed numeric values for live map preview & submission
  const latitude = Number.isFinite(parseFloat(latInput))
    ? parseFloat(latInput)
    : DEFAULT_CENTER[0];
  const longitude = Number.isFinite(parseFloat(lngInput))
    ? parseFloat(lngInput)
    : DEFAULT_CENTER[1];
  const radius = Math.max(10, Number(radiusInput) || 500);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Keep latest state in refs so background store updates never reset the form while typing
  const shapeRef = useRef(shape);
  shapeRef.current = shape;
  const devicesRef = useRef(devices);
  devicesRef.current = devices;
  const wasOpenRef = useRef(false);

  // Fetch fleets list for assignment dropdown when dialog opens
  useEffect(() => {
    if (!open) return;
    fetch('/api/fleets')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setFleets(data);
      })
      .catch(() => {});
  }, [open]);

  // Populate form ONLY when dialog transitions from closed -> open (or editingGeofence.id changes)
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const currentDevices = devicesRef.current;

    if (editingGeofence) {
      setName(editingGeofence.name);
      setShape(editingGeofence.shape === 'polygon' ? 'polygon' : 'circle');
      setLatInput(String(editingGeofence.latitude));
      setLngInput(String(editingGeofence.longitude));
      setRadiusInput(String(editingGeofence.radius || 500));
      setPolygonCoords(
        Array.isArray(editingGeofence.coordinates) ? editingGeofence.coordinates : []
      );
      setColor(
        editingGeofence.color ||
          (editingGeofence.shape === 'polygon' ? '#8b5cf6' : '#ef4444')
      );
      setTriggerType(editingGeofence.type || 'both');
      setActive(editingGeofence.active);
      setDeviceId(editingGeofence.deviceId || '__none__');
      setFleetId(editingGeofence.fleetId || '__none__');
    } else {
      const targetDev = defaultDeviceId
        ? currentDevices.find((d) => d.id === defaultDeviceId)
        : currentDevices.find((d) => d.lastLatitude && d.lastLongitude);

      const startLat =
        initialCenter?.lat ??
        (initialPolygonCoords && initialPolygonCoords.length > 0
          ? initialPolygonCoords[0][0]
          : targetDev?.lastLatitude ?? DEFAULT_CENTER[0]);
      const startLng =
        initialCenter?.lng ??
        (initialPolygonCoords && initialPolygonCoords.length > 0
          ? initialPolygonCoords[0][1]
          : targetDev?.lastLongitude ?? DEFAULT_CENTER[1]);

      setName('');
      setShape(initialShape);
      setLatInput(startLat.toFixed(5));
      setLngInput(startLng.toFixed(5));
      setRadiusInput('500');
      if (initialPolygonCoords && initialPolygonCoords.length >= 3) {
        setPolygonCoords(initialPolygonCoords);
      } else {
        setPolygonCoords([]);
      }
      setColor(initialShape === 'polygon' ? '#8b5cf6' : '#ef4444');
      setTriggerType('both');
      setActive(true);
      setDeviceId(defaultDeviceId || '__none__');
      setFleetId(defaultFleetId || '__none__');
    }
  }, [
    open,
    editingGeofence,
    initialShape,
    initialCenter,
    initialPolygonCoords,
    defaultDeviceId,
    defaultFleetId,
  ]);

  // Initialize interactive mini-map inside dialog
  useEffect(() => {
    if (!open || !L) return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      if (mapRef.current) {
        safeRemoveMap(mapRef.current);
        mapRef.current = null;
      }

      const map = L!.map(mapContainerRef.current, {
        center: [latitude, longitude],
        zoom: 13,
        zoomControl: false,
        keyboard: false,
      });

      L!.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      L!.control.zoom({ position: 'bottomright' }).addTo(map);

      const lg = L!.layerGroup().addTo(map);
      layerGroupRef.current = lg;

      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (shapeRef.current === 'circle') {
          setLatInput(lat.toFixed(5));
          setLngInput(lng.toFixed(5));
        } else {
          setPolygonCoords((prev) => [...prev, [lat, lng]]);
        }
      });

      mapRef.current = map;

      // Fit bounds if editing polygon
      if (shapeRef.current === 'polygon' && polygonCoords.length >= 3) {
        const bounds = L!.latLngBounds(polygonCoords);
        safeFitBounds(map, bounds, { padding: [30, 30], maxZoom: 15 });
      }
      // Dialog opens with a zoom animation; recalculate size once it settles
      setTimeout(() => safeInvalidateSize(map), 250);
    }, 150);

    return () => {
      clearTimeout(timer);
      if (mapRef.current) {
        safeRemoveMap(mapRef.current);
        mapRef.current = null;
      }
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Re-render circle or polygon on mini-map when state changes
  useEffect(() => {
    if (!L || !isMapAlive(mapRef.current) || !layerGroupRef.current) return;
    const lg = layerGroupRef.current;
    lg.clearLayers();

    if (shape === 'circle') {
      L.circle([latitude, longitude], {
        radius,
        color,
        fillColor: color,
        fillOpacity: 0.2,
        weight: 2.5,
      }).addTo(lg);

      const centerIcon = L.divIcon({
        className: 'geofence-center-pin',
        html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.4);transform:translate(-50%,-50%);"></div>`,
        iconSize: [0, 0],
      });
      L.marker([latitude, longitude], { icon: centerIcon }).addTo(lg);
    } else {
      if (polygonCoords.length > 0) {
        if (polygonCoords.length >= 3) {
          L.polygon(polygonCoords, {
            color,
            fillColor: color,
            fillOpacity: 0.22,
            weight: 2.5,
          }).addTo(lg);
        } else if (polygonCoords.length === 2) {
          L.polyline(polygonCoords, {
            color,
            weight: 2.5,
            dashArray: '5, 5',
          }).addTo(lg);
        }

        polygonCoords.forEach((pt, idx) => {
          const vertexIcon = L!.divIcon({
            className: 'polygon-vertex-pin',
            html: `<div style="width:20px;height:20px;border-radius:50%;background:${color};color:#fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.35);transform:translate(-50%,-50%);">${
              idx + 1
            }</div>`,
            iconSize: [0, 0],
          });
          L!.marker(pt, { icon: vertexIcon }).addTo(lg);
        });
      }
    }
  }, [shape, latitude, longitude, radius, polygonCoords, color, open]);

  // Quick helper to generate a 4-point polygon around current center
  const handleGeneratePresetPolygon = () => {
    const center = mapRef.current
      ? mapRef.current.getCenter()
      : { lat: latitude, lng: longitude };
    const dLat = 0.0045;
    const dLng = 0.0055;
    const preset: Array<[number, number]> = [
      [center.lat + dLat, center.lng - dLng],
      [center.lat + dLat, center.lng + dLng],
      [center.lat - dLat, center.lng + dLng],
      [center.lat - dLat, center.lng - dLng],
    ];
    setPolygonCoords(preset);
    if (L) {
      safeFitBounds(mapRef.current, L.latLngBounds(preset), { padding: [35, 35] });
    }
  };

  // When user selects a device, pan map to that device if no vertices yet
  const handleDeviceChange = (val: string) => {
    setDeviceId(val);
    if (val !== '__none__') {
      const dev = devices.find((d) => d.id === val);
      if (dev?.lastLatitude && dev?.lastLongitude) {
        setLatInput(dev.lastLatitude.toFixed(5));
        setLngInput(dev.lastLongitude.toFixed(5));
        if (shape === 'circle' || polygonCoords.length === 0) {
          safeSetView(mapRef.current, [dev.lastLatitude, dev.lastLongitude], 14);
        }
      }
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error('Nama zona geofence wajib diisi');
      return;
    }

    if (shape === 'polygon' && polygonCoords.length < 3) {
      toast.error('Geofence Poligon membutuhkan minimal 3 titik sudut di peta');
      return;
    }

    const finalRadius = Math.max(10, Number(radiusInput) || 500);

    try {
      setSubmitting(true);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-user-id': currentUser?.id || '',
        'x-user-role': currentUser?.role || '',
      };

      const payload = {
        name: name.trim(),
        shape,
        deviceId: deviceId === '__none__' ? null : deviceId,
        fleetId: fleetId === '__none__' ? null : fleetId,
        latitude,
        longitude,
        radius: finalRadius,
        coordinates: shape === 'polygon' ? polygonCoords : null,
        color,
        type: triggerType,
        active,
      };

      if (editingGeofence) {
        const res = await fetch(`/api/geofences/${editingGeofence.id}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memperbarui geofence');
        updateGeofence(data);
        toast.success(`Geofence "${data.name}" berhasil diperbarui`);
        onSuccess?.(data);
      } else {
        const res = await fetch('/api/geofences', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal membuat geofence');
        addGeofence(data);
        toast.success(
          `Geofence ${shape === 'polygon' ? 'Poligon' : 'Lingkaran'} "${data.name}" berhasil dibuat`
        );
        onSuccess?.(data);
      }

      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            {shape === 'polygon' ? (
              <Hexagon className="w-5 h-5 text-violet-500" />
            ) : (
              <CircleIcon className="w-5 h-5 text-rose-500" />
            )}
            <span>
              {editingGeofence
                ? `Edit Geofence (${shape === 'polygon' ? 'Poligon' : 'Lingkaran'})`
                : 'Buat & Aktifkan Zona Geofence Baru'}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Shape Selector: 1. Poligon | 2. Lingkaran */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Pilih Bentuk Geofence *</Label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShape('polygon');
                  if (color === '#ef4444') setColor('#8b5cf6');
                }}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  shape === 'polygon'
                    ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/30'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    shape === 'polygon'
                      ? 'bg-violet-500 text-white'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Hexagon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold">1. Poligon (Area Bebas)</p>
                  <p className="text-[10px] text-muted-foreground">
                    Klik beberapa titik sudut di peta (min. 3 titik)
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShape('circle');
                  if (color === '#8b5cf6') setColor('#ef4444');
                }}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  shape === 'circle'
                    ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/30'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    shape === 'circle'
                      ? 'bg-rose-500 text-white'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <CircleIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold">2. Lingkaran (Radius)</p>
                  <p className="text-[10px] text-muted-foreground">
                    Klik titik pusat & atur jarak radius (meter)
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Interactive Drawing Map */}
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold">
                  {shape === 'polygon'
                    ? 'Gambar Poligon di Peta (Klik titik sudut)'
                    : 'Pilih Titik Pusat Lingkaran di Peta'}
                </Label>
                {shape === 'polygon' && (
                  <Badge
                    variant={polygonCoords.length >= 3 ? 'default' : 'secondary'}
                    className="text-[10px] h-5"
                  >
                    {polygonCoords.length} Titik Sudut
                  </Badge>
                )}
              </div>

              {shape === 'polygon' && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1"
                    onClick={handleGeneratePresetPolygon}
                  >
                    <Sparkles className="w-3 h-3 text-violet-500" />
                    Buat Area Otomatis
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1"
                    disabled={polygonCoords.length === 0}
                    onClick={() => setPolygonCoords((prev) => prev.slice(0, -1))}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Undo
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] gap-1 text-destructive hover:text-destructive"
                    disabled={polygonCoords.length === 0}
                    onClick={() => setPolygonCoords([])}
                  >
                    <Trash2 className="w-3 h-3" />
                    Reset
                  </Button>
                </div>
              )}
            </div>

            <div className="relative rounded-xl overflow-hidden border h-60 w-full bg-muted">
              <div ref={mapContainerRef} className="w-full h-full z-0" />
              <div className="absolute top-2 left-2 z-[400] bg-background/90 backdrop-blur-sm px-2.5 py-1 rounded-md text-[10px] font-medium border shadow-xs flex items-center gap-1.5 pointer-events-none">
                <MapPin className="w-3 h-3 text-primary" />
                {shape === 'polygon' ? (
                  <span>Klik pada peta untuk menambahkan titik sudut poligon</span>
                ) : (
                  <span>Klik pada peta untuk memindahkan titik pusat lingkaran</span>
                )}
              </div>
            </div>

            {/* Circle Radius / Coordinates Controls */}
            {shape === 'circle' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg border bg-muted/20">
                <div className="space-y-1">
                  <Label htmlFor="gf-lat" className="text-[11px]">
                    Latitude Pusat
                  </Label>
                  <Input
                    id="gf-lat"
                    type="text"
                    inputMode="decimal"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    placeholder="-6.2088"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gf-lng" className="text-[11px]">
                    Longitude Pusat
                  </Label>
                  <Input
                    id="gf-lng"
                    type="text"
                    inputMode="decimal"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    placeholder="106.8456"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gf-radius" className="text-[11px]">
                    Radius Lingkaran (Meter)
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="gf-radius"
                      type="text"
                      inputMode="numeric"
                      value={radiusInput}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                        setRadiusInput(cleaned);
                      }}
                      placeholder="500"
                      className="h-8 text-xs font-mono"
                    />
                    <span className="text-xs text-muted-foreground">m</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg border bg-muted/20 text-[11px] text-muted-foreground flex items-center justify-between">
                <span>
                  {polygonCoords.length < 3
                    ? `Tambahkan minimal ${3 - polygonCoords.length} titik lagi di peta untuk membentuk poligon tertutup.`
                    : `Poligon siap dengan ${polygonCoords.length} titik koordinat sudut.`}
                </span>
                {polygonCoords.length >= 3 && (
                  <span className="text-emerald-600 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Poligon Valid
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Name & Trigger Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="gf-name" className="text-xs">
                Nama Zona Geofence *
              </Label>
              <Input
                id="gf-name"
                type="text"
                autoComplete="off"
                placeholder="Contoh: Zona Operasional Gudang Utama"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gf-type" className="text-xs">
                Aturan Pemicu Notifikasi
              </Label>
              <Select value={triggerType} onValueChange={setTriggerType}>
                <SelectTrigger id="gf-type" className="h-9 text-xs">
                  <SelectValue placeholder="Pilih tipe pemicu" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both" className="text-xs">
                    Masuk & Keluar Zona (Both)
                  </SelectItem>
                  <SelectItem value="enter" className="text-xs">
                    Saat Masuk Zona (Enter)
                  </SelectItem>
                  <SelectItem value="exit" className="text-xs">
                    Saat Keluar Zona (Exit)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Assignment: Device & Armada (Fleet) */}
          <div className="p-3.5 rounded-xl border bg-primary/5 border-primary/20 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-primary flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Aktifasi Zona pada Perangkat & Armada
              </Label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Status Zona:
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
                <Badge variant={active ? 'default' : 'secondary'} className="text-[10px] h-5">
                  {active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-600" />
                  Aktifkan pada Perangkat (Device)
                </Label>
                <Select value={deviceId} onValueChange={handleDeviceChange}>
                  <SelectTrigger className="h-9 text-xs bg-background">
                    <SelectValue placeholder="Pilih perangkat" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">
                      -- Semua / Tidak Spesifik Perangkat --
                    </SelectItem>
                    {devices.map((d) => (
                      <SelectItem key={d.id} value={d.id} className="text-xs">
                        {d.name} ({d.model || 'FMC920'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  Aktifkan pada Armada (Fleet)
                </Label>
                <Select value={fleetId} onValueChange={setFleetId}>
                  <SelectTrigger className="h-9 text-xs bg-background">
                    <SelectValue placeholder="Pilih armada" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">
                      -- Tanpa Armada Spesifik --
                    </SelectItem>
                    {fleets.map((f) => (
                      <SelectItem key={f.id} value={f.id} className="text-xs">
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Color Picker */}
          <div className="space-y-1.5">
            <Label className="text-xs">Warna Zona di Peta</Label>
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer"
                  style={{
                    backgroundColor: c,
                    borderColor: color === c ? 'var(--foreground)' : 'transparent',
                    boxShadow:
                      color === c ? `0 0 0 2px var(--background), 0 0 0 4px ${c}` : 'none',
                  }}
                />
              ))}
              <Input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-7 w-14 p-0.5 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t bg-muted/20 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={handleSubmit} disabled={submitting} className="gap-1.5">
            {submitting
              ? 'Menyimpan...'
              : editingGeofence
                ? 'Simpan Perubahan'
                : `Simpan & Aktifkan ${shape === 'polygon' ? 'Poligon' : 'Lingkaran'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
