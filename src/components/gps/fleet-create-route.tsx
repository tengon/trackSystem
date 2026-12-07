'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { toast } from 'sonner';
import {
  MapPin,
  Search,
  Trash2,
  PlusCircle,
  XCircle,
  GripVertical,
  Layers,
  Maximize2,
  Plus,
  Minus,
  Loader2,
  Check,
  Milestone,
  Clock,
} from 'lucide-react';
import { useGPSStore } from '@/store/gps-store';
import {
  isMapAlive,
  safeFitBounds,
  safeFlyTo,
  safeInvalidateSize,
  safeRemoveMap,
} from '@/lib/leaflet-safe';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';

interface StopItem {
  id: string;
  address: string;
  lat: number | null;
  lng: number | null;
}

interface GeocodeSuggestion {
  id: string;
  title: string;
  display_name: string;
  lat: number;
  lng: number;
}

interface FleetCreateRouteProps {
  vehicles: Array<{ id: string; name: string; policeNumber?: string | null; imei?: string | null }>;
  fleets: Array<{ id: string; name: string }>;
  onCancel: () => void;
  onSaved: () => void;
}

const ROUTE_COLORS = ['#3b82f6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

function makeStop(idx: number): StopItem {
  return {
    id: `stop_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    address: '',
    lat: null,
    lng: null,
  };
}

export default function FleetCreateRoute({
  vehicles,
  fleets,
  onCancel,
  onSaved,
}: FleetCreateRouteProps) {
  const currentUser = useGPSStore((s) => s.currentUser);

  const [activeTab, setActiveTab] = useState<'info' | 'rules'>('info');
  const [routeName, setRouteName] = useState('');
  const [stops, setStops] = useState<StopItem[]>(() => [makeStop(0), makeStop(1)]);
  const [activeStopId, setActiveStopId] = useState<string>('');

  // Search suggestions per stop
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [searchingStopId, setSearchingStopId] = useState<string | null>(null);
  const [openDropdownStopId, setOpenDropdownStopId] = useState<string | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Route calculation result
  const [routePoints, setRoutePoints] = useState<Array<{ lat: number; lng: number }>>([]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [calculating, setCalculating] = useState(false);

  // Route rules tab state
  const [deviceId, setDeviceId] = useState('__none__');
  const [fleetId, setFleetId] = useState('__none__');
  const [vehicleProfile, setVehicleProfile] = useState<'truck' | 'car' | 'bike'>('truck');
  const [deviationMeters, setDeviationMeters] = useState('200');
  const [speedLimitKmh, setSpeedLimitKmh] = useState('80');
  const [routeColor, setRouteColor] = useState('#3b82f6');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const [tileMode, setTileMode] = useState<'street' | 'satellite'>('street');

  const stopsRef = useRef(stops);
  stopsRef.current = stops;
  const activeStopIdRef = useRef(activeStopId);
  activeStopIdRef.current = activeStopId;

  // Set default active stop to first stop
  useEffect(() => {
    if (!activeStopId && stops.length > 0) {
      setActiveStopId(stops[0].id);
    }
  }, [activeStopId, stops]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-6.2088, 106.8456],
      zoom: 11,
      zoomControl: false,
    });

    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = street;

    const ml = L.layerGroup().addTo(map);
    markersLayerRef.current = ml;

    map.on('click', async (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const curStops = stopsRef.current;

      // Determine target stop: activeStopId if valid, else first empty stop, else last stop
      let targetId = activeStopIdRef.current;
      const activeObj = curStops.find((s) => s.id === targetId);
      if (!activeObj || (activeObj.lat !== null && activeObj.lng !== null)) {
        const firstEmpty = curStops.find((s) => s.lat === null || s.lng === null);
        if (firstEmpty) {
          targetId = firstEmpty.id;
        } else if (!activeObj && curStops.length > 0) {
          targetId = curStops[curStops.length - 1].id;
        }
      }

      if (!targetId) return;

      const coordText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      setStops((prev) =>
        prev.map((s) => (s.id === targetId ? { ...s, lat, lng, address: coordText } : s))
      );

      // Advance focus to next empty stop automatically
      const nextEmpty = curStops.find(
        (s) => s.id !== targetId && (s.lat === null || s.lng === null)
      );
      if (nextEmpty) {
        setActiveStopId(nextEmpty.id);
      }

      // Reverse geocode address
      try {
        const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
        if (res.ok) {
          const data = await res.json();
          const resolvedName = data?.name || (data?.display_name ? String(data.display_name).split(',')[0] : '');
          if (resolvedName) {
            setStops((prev) =>
              prev.map((s) => (s.id === targetId ? { ...s, address: resolvedName } : s))
            );
          }
        }
      } catch {
        // keep coord text
      }
    });

    mapRef.current = map;
    const t1 = setTimeout(() => safeInvalidateSize(map), 150);
    const resizeObserver = new ResizeObserver(() => safeInvalidateSize(map));
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      clearTimeout(t1);
      resizeObserver.disconnect();
      safeRemoveMap(map);
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      polylineRef.current = null;
    };
  }, []);

  // Switch tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextLayer =
      tileMode === 'street'
        ? L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 })
        : L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 18 }
          );
    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
  }, [tileMode]);

  // Render Stop Markers & Calculate OSRM Route when stops with coords change
  const validStopsKey = stops
    .filter((s) => s.lat !== null && s.lng !== null)
    .map((s) => `${s.id}:${s.lat?.toFixed(5)},${s.lng?.toFixed(5)}`)
    .join('|');

  useEffect(() => {
    const map = mapRef.current;
    const ml = markersLayerRef.current;
    if (!isMapAlive(map) || !ml) return;

    ml.clearLayers();
    const validStops = stops.filter((s) => s.lat !== null && s.lng !== null);

    validStops.forEach((s, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === validStops.length - 1 && validStops.length > 1;
      const bg = isFirst ? '#10b981' : isLast ? '#ef4444' : '#f59e0b';
      const label = isFirst ? 'S' : isLast ? 'E' : String(idx + 1);

      const icon = L.divIcon({
        className: 'fleet-route-stop-pin',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
            <div style="width:24px;height:24px;border-radius:50%;background:${bg};border:2.5px solid #fff;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">
              ${label}
            </div>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 24],
      });
      L.marker([s.lat!, s.lng!], { icon })
        .addTo(ml)
        .bindPopup(`<b>Stop #${idx + 1}</b><br/>${s.address || `${s.lat}, ${s.lng}`}`);
    });

    if (validStops.length < 2) {
      if (polylineRef.current) {
        map.removeLayer(polylineRef.current);
        polylineRef.current = null;
      }
      setRoutePoints([]);
      setDistanceKm(0);
      setDurationMinutes(0);
      return;
    }

    let aborted = false;
    const calc = async () => {
      setCalculating(true);
      try {
        const coordStr = validStops.map((s) => `${s.lng},${s.lat}`).join(';');
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
        );
        const data = await res.json();
        if (aborted || !isMapAlive(mapRef.current)) return;

        let pts: Array<{ lat: number; lng: number }> = [];
        let distKm = 0;
        let durMin = 0;

        if (data?.code === 'Ok' && data.routes?.[0]) {
          const rt = data.routes[0];
          pts = rt.geometry.coordinates.map((c: [number, number]) => ({
            lat: c[1],
            lng: c[0],
          }));
          distKm = Number((rt.distance / 1000).toFixed(1));
          durMin = Math.round(rt.duration / 60);
        } else {
          pts = validStops.map((s) => ({ lat: s.lat!, lng: s.lng! }));
          distKm = 0;
          durMin = 0;
        }

        setRoutePoints(pts);
        setDistanceKm(distKm);
        setDurationMinutes(durMin);

        if (polylineRef.current) {
          mapRef.current.removeLayer(polylineRef.current);
        }
        const line = L.polyline(
          pts.map((p) => [p.lat, p.lng] as [number, number]),
          { color: routeColor, weight: 5, opacity: 0.9 }
        ).addTo(mapRef.current);
        polylineRef.current = line;
        safeFitBounds(mapRef.current, line.getBounds(), { padding: [50, 50] });
      } catch {
        // fallback straight line
      } finally {
        if (!aborted) setCalculating(false);
      }
    };

    calc();
    return () => {
      aborted = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validStopsKey, routeColor]);

  // Debounced address search
  const handleStopAddressChange = useCallback((stopId: string, val: string) => {
    setStops((prev) => prev.map((s) => (s.id === stopId ? { ...s, address: val } : s)));
    setActiveStopId(stopId);

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (val.trim().length < 3) {
      setSuggestions([]);
      setOpenDropdownStopId(null);
      return;
    }

    setSearchingStopId(stopId);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(val.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(Array.isArray(data) ? data : []);
          setOpenDropdownStopId(stopId);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setSearchingStopId(null);
      }
    }, 350);
  }, []);

  const handleSelectSuggestion = (stopId: string, item: GeocodeSuggestion) => {
    setStops((prev) =>
      prev.map((s) =>
        s.id === stopId ? { ...s, address: item.title, lat: item.lat, lng: item.lng } : s
      )
    );
    setOpenDropdownStopId(null);
    setSuggestions([]);
    safeFlyTo(mapRef.current, [item.lat, item.lng], 14, { duration: 0.8 });
  };

  const handleAddStop = () => {
    if (stops.length >= 20) {
      toast.error('Maksimal 20 titik stop per rute');
      return;
    }
    const newStop = makeStop(stops.length);
    setStops((prev) => [...prev, newStop]);
    setActiveStopId(newStop.id);
  };

  const handleRemoveStop = (stopId: string) => {
    if (stops.length <= 2) {
      setStops((prev) =>
        prev.map((s) => (s.id === stopId ? { ...s, address: '', lat: null, lng: null } : s))
      );
      return;
    }
    setStops((prev) => prev.filter((s) => s.id !== stopId));
  };

  const handleClearAllStops = () => {
    const fresh = [makeStop(0), makeStop(1)];
    setStops(fresh);
    setActiveStopId(fresh[0].id);
  };

  const handleSaveRoute = async () => {
    if (!routeName.trim()) {
      toast.error('Route name wajib diisi');
      setActiveTab('info');
      return;
    }

    const validStops = stops.filter((s) => s.lat !== null && s.lng !== null);
    if (validStops.length < 2) {
      toast.error('Tentukan minimal 2 titik Stop (Asal & Tujuan) pada peta atau kolom alamat');
      setActiveTab('info');
      return;
    }

    const origin = validStops[0];
    const dest = validStops[validStops.length - 1];
    const middleWaypoints = validStops.slice(1, -1).map((s, idx) => ({
      id: s.id,
      name: s.address || `Stop #${idx + 2}`,
      coord: { lat: s.lat!, lng: s.lng! },
    }));

    const fuelRate = vehicleProfile === 'truck' ? 0.28 : vehicleProfile === 'car' ? 0.1 : 0.035;
    const ruleSummary = [
      notes.trim(),
      deviationMeters ? `Deviation: ${deviationMeters}m` : '',
      speedLimitKmh ? `Max Speed: ${speedLimitKmh} km/h` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      setSaving(true);
      const res = await fetch('/api/routes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
          'x-user-role': currentUser?.role || '',
        },
        body: JSON.stringify({
          name: routeName.trim(),
          notes: ruleSummary || null,
          originName: origin.address || `${origin.lat?.toFixed(4)}, ${origin.lng?.toFixed(4)}`,
          originLat: origin.lat,
          originLng: origin.lng,
          destName: dest.address || `${dest.lat?.toFixed(4)}, ${dest.lng?.toFixed(4)}`,
          destLat: dest.lat,
          destLng: dest.lng,
          waypoints: middleWaypoints,
          vehicleProfile,
          distanceKm,
          durationMinutes,
          estimatedFuelLiters: Number((distanceKm * fuelRate).toFixed(1)),
          routePoints,
          color: routeColor,
          deviceId: deviceId !== '__none__' ? deviceId : null,
          fleetId: fleetId !== '__none__' ? fleetId : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan rute');

      toast.success(`Rute "${data.name}" berhasil disimpan!`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan rute');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden bg-background rounded-xl border">
      {/* Left Configuration Panel */}
      <div className="w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r flex flex-col shrink-0 max-h-[55%] md:max-h-none">
        {/* Breadcrumb */}
        <div className="px-4 py-2.5 bg-muted/30 border-b text-xs flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Route Planning
          </button>
          <span className="text-muted-foreground">/</span>
          <span className="font-bold text-foreground">Create route</span>
        </div>

        {/* Sub-Tabs: Route information | Route rules */}
        <div className="px-4 border-b flex items-center gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Route information
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'rules'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Route rules
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'info' ? (
            <>
              {/* Route name */}
              <div className="space-y-1.5">
                <Label htmlFor="cr-name" className="text-xs font-semibold">
                  <span className="text-red-500 mr-0.5">*</span> Route name
                </Label>
                <Input
                  id="cr-name"
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="Please enter"
                  className="h-9 text-xs"
                />
              </div>

              {/* Stop Header + Save route + Trash */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">
                    <span className="text-red-500 mr-0.5">*</span> Stop
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      onClick={handleSaveRoute}
                      className="h-7 px-2.5 text-[11px] text-blue-600 border-blue-400 hover:bg-blue-50"
                    >
                      Save route
                    </Button>
                    <button
                      type="button"
                      onClick={handleClearAllStops}
                      className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                      title="Bersihkan semua titik stop"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Stops List */}
                <div className="space-y-2">
                  {stops.map((stop, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === stops.length - 1;
                    const isActive = activeStopId === stop.id;
                    return (
                      <div key={stop.id} className="relative flex items-center gap-1.5">
                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
                        <MapPin
                          className={`w-4 h-4 shrink-0 ${
                            isFirst
                              ? 'text-emerald-500'
                              : isLast
                                ? 'text-red-500'
                                : 'text-amber-500'
                          }`}
                        />
                        <div className="relative flex-1">
                          <Input
                            value={stop.address}
                            onFocus={() => setActiveStopId(stop.id)}
                            onChange={(e) => handleStopAddressChange(stop.id, e.target.value)}
                            placeholder="Type in an address or click on the map"
                            className={`h-8 text-xs pr-7 ${
                              isActive ? 'ring-1 ring-blue-500 border-blue-500' : ''
                            }`}
                          />
                          {searchingStopId === stop.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500 absolute right-2 top-1/2 -translate-y-1/2" />
                          ) : (
                            <Search className="w-3.5 h-3.5 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          )}

                          {/* Geocode Dropdown */}
                          {openDropdownStopId === stop.id && suggestions.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 bg-popover border rounded-md shadow-lg z-50 max-h-44 overflow-y-auto divide-y">
                              {suggestions.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleSelectSuggestion(stop.id, item)}
                                  className="w-full text-left p-2 hover:bg-muted text-xs cursor-pointer"
                                >
                                  <p className="font-semibold truncate">{item.title}</p>
                                  <p className="text-[10px] text-muted-foreground truncate">
                                    {item.display_name}
                                  </p>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStop(stop.id)}
                          className="text-muted-foreground/70 hover:text-red-500 shrink-0 cursor-pointer"
                          title="Hapus stop"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* + Add stop (N/20) */}
                <button
                  type="button"
                  onClick={handleAddStop}
                  className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium pt-1 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Add stop ({stops.length}/20)</span>
                </button>
              </div>

              {/* Calculated Route Summary */}
              {(calculating || distanceKm > 0) && (
                <div className="rounded-lg border bg-blue-50/60 dark:bg-blue-950/20 p-3 flex items-center justify-between text-xs">
                  {calculating ? (
                    <span className="flex items-center gap-2 text-blue-600">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menghitung jalur rute...
                    </span>
                  ) : (
                    <>
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Milestone className="w-3.5 h-3.5 text-blue-600" />
                        {distanceKm} km
                      </span>
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />~{durationMinutes} mnt
                      </span>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            /* ==================== ROUTE RULES TAB ==================== */
            <div className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Assign Vehicle (Optional)</Label>
                <Select value={deviceId} onValueChange={setDeviceId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih kendaraan" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Semua Kendaraan —</SelectItem>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.policeNumber ? `${v.policeNumber} — ${v.name}` : v.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Assign Fleet (Optional)</Label>
                <Select value={fleetId} onValueChange={setFleetId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih armada" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Semua Armada —</SelectItem>
                    {fleets.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Deviation Alert (m)</Label>
                  <Input
                    type="number"
                    value={deviationMeters}
                    onChange={(e) => setDeviationMeters(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Speed Limit (km/h)</Label>
                  <Input
                    type="number"
                    value={speedLimitKmh}
                    onChange={(e) => setSpeedLimitKmh(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Vehicle Profile</Label>
                <Select
                  value={vehicleProfile}
                  onValueChange={(v) => setVehicleProfile(v as 'truck' | 'car' | 'bike')}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="truck">Truck</SelectItem>
                    <SelectItem value="car">Car</SelectItem>
                    <SelectItem value="bike">Motorcycle</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Route Color</Label>
                <div className="flex items-center gap-2">
                  {ROUTE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setRouteColor(c)}
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                        routeColor === c ? 'border-foreground scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {routeColor === c && <Check className="w-3 h-3 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Notes</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan aturan rute..."
                  className="h-9 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Footer: Cancel | Next Step / Save route */}
        <div className="px-4 py-3 border-t bg-background flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="h-8 px-4 text-xs">
            Cancel
          </Button>
          {activeTab === 'info' ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setActiveTab('rules')}
              className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              Next Step
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={handleSaveRoute}
              className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              {saving ? 'Saving...' : 'Save route'}
            </Button>
          )}
        </div>
      </div>

      {/* Right Interactive Map */}
      <div className="flex-1 relative min-h-[260px] isolate z-0 overflow-hidden">
        <div ref={mapContainerRef} className="w-full h-full bg-muted/20" />

        {/* Right Vertical Floating Map Controls matching screenshot */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setTileMode((m) => (m === 'street' ? 'satellite' : 'street'))}
            className="w-8 h-8 rounded bg-background/95 border shadow-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer"
            title={tileMode === 'street' ? 'Ganti ke Satelit' : 'Ganti ke Peta Jalan'}
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (polylineRef.current) {
                safeFitBounds(mapRef.current, polylineRef.current.getBounds(), {
                  padding: [50, 50],
                });
              }
            }}
            className="w-8 h-8 rounded bg-background/95 border shadow-md flex items-center justify-center text-foreground hover:bg-muted cursor-pointer"
            title="Pusatkan Rute"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <div className="flex flex-col rounded bg-background/95 border shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => isMapAlive(mapRef.current) && mapRef.current.zoomIn()}
              className="w-8 h-8 flex items-center justify-center text-foreground hover:bg-muted border-b cursor-pointer"
              title="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => isMapAlive(mapRef.current) && mapRef.current.zoomOut()}
              className="w-8 h-8 flex items-center justify-center text-foreground hover:bg-muted cursor-pointer"
              title="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
