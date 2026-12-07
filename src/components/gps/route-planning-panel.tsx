'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { useGPSStore } from '@/store/gps-store';
import {
  Navigation,
  MapPin,
  Car,
  Truck,
  Bike,
  ArrowUpDown,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  Fuel,
  Compass,
  Milestone,
  CornerUpRight,
  CornerUpLeft,
  MoveUp,
  CircleDot,
  Search,
  Loader2,
  X,
  Trash2,
  Flag,
  Eye,
  EyeOff,
  Bookmark,
  BookmarkCheck,
  Save,
  FolderOpen,
  Edit2,
  Building2,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { toast } from 'sonner';
import {
  isMapAlive,
  safeFitBounds,
  safeFlyTo,
  safeInvalidateSize,
  safeRemoveMap,
} from '@/lib/leaflet-safe';

interface RoutePoint {
  lat: number;
  lng: number;
}

interface GeocodeItem {
  id: string;
  title: string;
  display_name: string;
  lat: number;
  lng: number;
  type: string;
}

interface RouteStep {
  instruction: string;
  distanceKm: number;
  durationSec: number;
  type: 'straight' | 'right' | 'left' | 'arrive' | 'depart';
}

interface WaypointItem {
  id: string;
  name: string;
  coord: RoutePoint;
}

interface RouteResult {
  points: RoutePoint[];
  distanceKm: number;
  durationMinutes: number;
  estimatedFuelLiters: number;
  steps: RouteStep[];
  originName: string;
  destName: string;
}

interface SavedRouteItem {
  id: string;
  name: string;
  notes: string | null;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
  waypoints: WaypointItem[];
  vehicleProfile: 'truck' | 'car' | 'bike';
  distanceKm: number;
  durationMinutes: number;
  estimatedFuelLiters: number;
  routePoints: RoutePoint[];
  color: string;
  deviceId: string | null;
  fleetId: string | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  device?: { id: string; name: string; type: string } | null;
  fleet?: { id: string; name: string; color: string } | null;
}

interface FleetOption {
  id: string;
  name: string;
  color: string;
}

const ROUTE_COLOR_OPTIONS = [
  { value: '#0ea5e9', label: 'Biru' },
  { value: '#8b5cf6', label: 'Ungu' },
  { value: '#10b981', label: 'Hijau' },
  { value: '#f97316', label: 'Oranye' },
  { value: '#ef4444', label: 'Merah' },
  { value: '#ec4899', label: 'Pink' },
];

// Preset locations in Jabodetabek area for quick testing
const PRESET_LOCATIONS = [
  { name: 'Gudang Pusat Cengkareng', lat: -6.1528, lng: 106.7231 },
  { name: 'Pelabuhan Tanjung Priok', lat: -6.1042, lng: 106.8827 },
  { name: 'Monas (Pusat Jakarta)', lat: -6.1754, lng: 106.8272 },
  { name: 'Bandara Soekarno-Hatta', lat: -6.1275, lng: 106.6537 },
  { name: 'Kawasan Industri Pulogadung', lat: -6.1952, lng: 106.9142 },
  { name: 'Depo Logistik Bekasi', lat: -6.2383, lng: 106.9756 },
  { name: 'Hub Distribusi Cibubur', lat: -6.3721, lng: 106.8962 },
  { name: 'Rest Area KM 19 Tol Cikampek', lat: -6.2625, lng: 107.0381 },
];

export default function RoutePlanningPanel() {
  const { devices, geofences, markers, currentUser, pendingRouteTarget, setPendingRouteTarget } = useGPSStore();

  // Sub-tab in sidebar: 'planner' | 'saved'
  const [sidebarView, setSidebarView] = useState<'planner' | 'saved'>('planner');

  // Origin & Destination state
  const [originText, setOriginText] = useState('Gudang Pusat Cengkareng');
  const [originCoord, setOriginCoord] = useState<RoutePoint>({ lat: -6.1528, lng: 106.7231 });
  const [originSuggestions, setOriginSuggestions] = useState<GeocodeItem[]>([]);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);
  const [showOriginDropdown, setShowOriginDropdown] = useState(false);

  // Waypoints (Titik-Titik Penanda Singgah)
  const [waypoints, setWaypoints] = useState<WaypointItem[]>([]);
  const waypointMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const savedMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const savedRoutesLayerRef = useRef<L.LayerGroup | null>(null);
  const [showSavedMarkers, setShowSavedMarkers] = useState(true);
  const [showAllSavedRoutesOnMap, setShowAllSavedRoutesOnMap] = useState(false);

  const [destText, setDestText] = useState('Pelabuhan Tanjung Priok');
  const [destCoord, setDestCoord] = useState<RoutePoint>({ lat: -6.1042, lng: 106.8827 });
  const [destSuggestions, setDestSuggestions] = useState<GeocodeItem[]>([]);
  const [isSearchingDest, setIsSearchingDest] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  // Map click selection mode
  const [clickMode, setClickMode] = useState<'none' | 'origin' | 'dest' | 'waypoint'>('none');

  // Vehicle transport profile & route color
  const [vehicleProfile, setVehicleProfile] = useState<'car' | 'truck' | 'bike'>('truck');
  const [routeColor, setRouteColor] = useState<string>('#0ea5e9');

  // Route calculation state
  const [isCalculating, setIsCalculating] = useState(false);
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);

  // Saved Routes state
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteItem[]>([]);
  const [loadingSavedRoutes, setLoadingSavedRoutes] = useState(false);
  const [activeSavedRouteId, setActiveSavedRouteId] = useState<string | null>(null);
  const [savedRouteSearch, setSavedRouteSearch] = useState('');
  const [fleets, setFleets] = useState<FleetOption[]>([]);

  // Save Route Form state
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [saveRouteName, setSaveRouteName] = useState('');
  const [saveRouteNotes, setSaveRouteNotes] = useState('');
  const [saveRouteColor, setSaveRouteColor] = useState('#0ea5e9');
  const [saveRouteDeviceId, setSaveRouteDeviceId] = useState<string>('none');
  const [saveRouteFleetId, setSaveRouteFleetId] = useState<string>('none');
  const [isSavingRoute, setIsSavingRoute] = useState(false);

  // Simulation state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simIndex, setSimIndex] = useState(0);
  const [simSpeed, setSimSpeed] = useState(1);
  const simRef = useRef<NodeJS.Timeout | null>(null);

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeShadowRef = useRef<L.Polyline | null>(null);
  const originMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const simMarkerRef = useRef<L.Marker | null>(null);
  const devicesLayerRef = useRef<L.LayerGroup | null>(null);

  // Tile layer style
  const [tileMode, setTileMode] = useState<'street' | 'satellite'>('street');
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // Fetch Saved Routes & Fleets
  const fetchSavedRoutes = useCallback(async () => {
    setLoadingSavedRoutes(true);
    try {
      const params = new URLSearchParams();
      if (currentUser?.id) params.set('currentUserId', currentUser.id);
      if (currentUser?.role) params.set('currentUserRole', currentUser.role);
      const qStr = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/routes${qStr}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSavedRoutes(data);
        }
      }
    } catch (err) {
      console.error('Failed to fetch saved routes:', err);
    } finally {
      setLoadingSavedRoutes(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    fetchSavedRoutes();
    fetch('/api/fleets')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setFleets(data);
      })
      .catch(() => {});
  }, [fetchSavedRoutes]);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-6.1754, 106.8272],
      zoom: 11,
      zoomControl: true,
    });

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    streetLayer.addTo(map);
    tileLayerRef.current = streetLayer;

    // Devices layer
    const devicesLayer = L.layerGroup().addTo(map);
    devicesLayerRef.current = devicesLayer;

    // Saved routes background layer
    const savedRoutesLayer = L.layerGroup().addTo(map);
    savedRoutesLayerRef.current = savedRoutesLayer;

    mapInstanceRef.current = map;

    // Ensure correct size once layout has settled
    const sizeTimer = setTimeout(() => safeInvalidateSize(map), 200);

    return () => {
      clearTimeout(sizeTimer);
      if (simRef.current) clearInterval(simRef.current);
      safeRemoveMap(map);
      mapInstanceRef.current = null;
      // Reset every layer ref bound to the removed map so they are never reused
      routePolylineRef.current = null;
      routeShadowRef.current = null;
      originMarkerRef.current = null;
      destMarkerRef.current = null;
      simMarkerRef.current = null;
      devicesLayerRef.current = null;
      savedRoutesLayerRef.current = null;
      savedMarkersLayerRef.current = null;
      tileLayerRef.current = null;
      waypointMarkersRef.current.clear();
    };
  }, []);

  // Update Tile Layer
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }
    const newLayer = tileMode === 'street'
      ? L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 })
      : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 });
    newLayer.addTo(mapInstanceRef.current);
    tileLayerRef.current = newLayer;
  }, [tileMode]);

  // Draw Polyline helper
  const drawRoutePolyline = useCallback((points: RoutePoint[], colorHex?: string, fitMap = true) => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map) || !points || points.length === 0) return;

    const activeColor = colorHex || routeColor || '#0ea5e9';
    if (routePolylineRef.current) map.removeLayer(routePolylineRef.current);
    if (routeShadowRef.current) map.removeLayer(routeShadowRef.current);

    const latLngs = points.map((p) => [p.lat, p.lng] as [number, number]);

    const shadow = L.polyline(latLngs, {
      color: activeColor,
      weight: 10,
      opacity: 0.3,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);
    routeShadowRef.current = shadow;

    const polyline = L.polyline(latLngs, {
      color: activeColor,
      weight: 5,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);
    routePolylineRef.current = polyline;

    if (fitMap) {
      safeFitBounds(map, polyline.getBounds(), { padding: [60, 60] });
    }
  }, [routeColor]);

  // Render All Saved Routes overlay on Map when toggled
  useEffect(() => {
    const layer = savedRoutesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showAllSavedRoutesOnMap) return;

    savedRoutes.forEach((sr) => {
      if (sr.id === activeSavedRouteId) return;
      const pts =
        Array.isArray(sr.routePoints) && sr.routePoints.length >= 2
          ? sr.routePoints.map((p) => [p.lat, p.lng] as [number, number])
          : [
              [sr.originLat, sr.originLng] as [number, number],
              ...(Array.isArray(sr.waypoints)
                ? sr.waypoints.map((w) => [w.coord.lat, w.coord.lng] as [number, number])
                : []),
              [sr.destLat, sr.destLng] as [number, number],
            ];

      const line = L.polyline(pts, {
        color: sr.color || '#0ea5e9',
        weight: 3.5,
        opacity: 0.7,
        dashArray: '6, 6',
      });

      line.bindPopup(`
        <div style="font-family:system-ui; min-width:170px; font-size:11px;">
          <div style="font-weight:700; font-size:12px; color:${sr.color || '#0ea5e9'}; margin-bottom:2px;">
            ${sr.name}
          </div>
          <div style="color:#475569; font-size:10px;">
            <b>Asal:</b> ${sr.originName}<br/>
            <b>Tujuan:</b> ${sr.destName}<br/>
            <b>Jarak:</b> ${sr.distanceKm} km (~${sr.durationMinutes} mnt)
          </div>
        </div>
      `);

      layer.addLayer(line);
    });
  }, [savedRoutes, showAllSavedRoutesOnMap, activeSavedRouteId]);

  // Sync with pendingRouteTarget from other panels (e.g. clicking Rute in MarkersPanel or MapView)
  useEffect(() => {
    if (pendingRouteTarget) {
      setDestText(pendingRouteTarget.name);
      const newDest = { lat: pendingRouteTarget.lat, lng: pendingRouteTarget.lng };
      setDestCoord(newDest);
      setPendingRouteTarget(null);
      if (mapInstanceRef.current) {
        safeFlyTo(mapInstanceRef.current, [newDest.lat, newDest.lng], 13, { duration: 1 });
      }
      toast.success(`Titik Tujuan diset ke: ${pendingRouteTarget.name}`);
      calculateRoute(undefined, newDest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRouteTarget, setPendingRouteTarget]);

  // Handle map click for choosing Origin, Destination, or intermediate Waypoint with Reverse Geocoding
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map)) return;

    const handleMapClick = async (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (clickMode === 'origin') {
        const newOrig = { lat, lng };
        setOriginCoord(newOrig);
        setClickMode('none');
        setOriginText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        toast.success('Titik Asal dipilih dari peta, mencari nama lokasi...');
        calculateRoute(newOrig, undefined);
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const data = await res.json();
            if (data.name || data.display_name) {
              setOriginText(data.name || data.display_name.split(',')[0]);
            }
          }
        } catch {
          // keep coords
        }
      } else if (clickMode === 'dest') {
        const newDest = { lat, lng };
        setDestCoord(newDest);
        setClickMode('none');
        setDestText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        toast.success('Titik Tujuan dipilih dari peta, mencari nama lokasi...');
        calculateRoute(undefined, newDest);
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const data = await res.json();
            if (data.name || data.display_name) {
              setDestText(data.name || data.display_name.split(',')[0]);
            }
          }
        } catch {
          // keep coords
        }
      } else if (clickMode === 'waypoint') {
        setClickMode('none');
        const wpIdx = waypoints.length + 1;
        const newWp: WaypointItem = {
          id: 'wp-' + Date.now(),
          name: `Titik Penanda #${wpIdx} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          coord: { lat, lng },
        };
        const updatedWps = [...waypoints, newWp];
        setWaypoints(updatedWps);
        toast.success(`Titik Penanda #${wpIdx} ditambahkan dari peta`);
        calculateRoute(undefined, undefined, updatedWps);
        fetch(`/api/geocode?lat=${lat}&lng=${lng}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && (data.name || data.display_name)) {
              const name = data.name || data.display_name.split(',')[0];
              setWaypoints((prev) => prev.map((w) => (w.id === newWp.id ? { ...w, name } : w)));
            }
          })
          .catch(() => {});
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clickMode, waypoints]);

  // Debounced search for Origin address via OpenStreetMap Nominatim
  const searchOrigin = useCallback((query: string) => {
    if (!query || query.trim().length < 3) {
      setOriginSuggestions([]);
      setShowOriginDropdown(false);
      return;
    }
    setIsSearchingOrigin(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const data = await res.json();
          setOriginSuggestions(Array.isArray(data) ? data : []);
          setShowOriginDropdown(true);
        }
      } catch {
        setOriginSuggestions([]);
      } finally {
        setIsSearchingOrigin(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  // Debounced search for Destination address via OpenStreetMap Nominatim
  const searchDest = useCallback((query: string) => {
    if (!query || query.trim().length < 3) {
      setDestSuggestions([]);
      setShowDestDropdown(false);
      return;
    }
    setIsSearchingDest(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const data = await res.json();
          setDestSuggestions(Array.isArray(data) ? data : []);
          setShowDestDropdown(true);
        }
      } catch {
        setDestSuggestions([]);
      } finally {
        setIsSearchingDest(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  // Render Origin and Destination markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map)) return;

    // Origin Marker
    if (originMarkerRef.current) map.removeLayer(originMarkerRef.current);
    if (originCoord) {
      const originIcon = L.divIcon({
        className: 'origin-marker',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%);">
            <div style="background:#10b981; color:#fff; font-size:10px; font-weight:700; padding:2px 8px; border-radius:12px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.3); border:1px solid #fff; margin-bottom:2px;">
              A (Asal)
            </div>
            <div style="width:24px; height:24px; background:#10b981; border:3px solid #fff; border-radius:50%; box-shadow:0 3px 8px rgba(16,185,129,0.5); display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:11px;">
              A
            </div>
          </div>
        `,
        iconSize: [30, 50],
        iconAnchor: [15, 50],
      });
      const marker = L.marker([originCoord.lat, originCoord.lng], { icon: originIcon }).addTo(map);
      marker.bindPopup(`<b>Titik Asal:</b><br/>${originText}`);
      originMarkerRef.current = marker;
    }

    // Destination Marker
    if (destMarkerRef.current) map.removeLayer(destMarkerRef.current);
    if (destCoord) {
      const destIcon = L.divIcon({
        className: 'dest-marker',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%);">
            <div style="background:#ef4444; color:#fff; font-size:10px; font-weight:700; padding:2px 8px; border-radius:12px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.3); border:1px solid #fff; margin-bottom:2px;">
              B (Tujuan)
            </div>
            <div style="width:24px; height:24px; background:#ef4444; border:3px solid #fff; border-radius:50%; box-shadow:0 3px 8px rgba(239,68,68,0.5); display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:11px;">
              B
            </div>
          </div>
        `,
        iconSize: [30, 50],
        iconAnchor: [15, 50],
      });
      const marker = L.marker([destCoord.lat, destCoord.lng], { icon: destIcon }).addTo(map);
      marker.bindPopup(`<b>Titik Tujuan:</b><br/>${destText}`);
      destMarkerRef.current = marker;
    }
  }, [originCoord, destCoord, originText, destText]);

  // Render Waypoint Markers on Route Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map)) return;

    waypointMarkersRef.current.forEach((m) => map.removeLayer(m));
    waypointMarkersRef.current.clear();

    waypoints.forEach((wp, idx) => {
      const wpIcon = L.divIcon({
        className: 'route-waypoint-marker',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%);">
            <div style="background:#f59e0b; color:#fff; font-size:10px; font-weight:700; padding:2px 8px; border-radius:12px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.3); border:1px solid #fff; margin-bottom:2px;">
              P${idx + 1}: ${wp.name}
            </div>
            <div style="width:24px; height:24px; background:#f59e0b; border:3px solid #fff; border-radius:50%; box-shadow:0 3px 8px rgba(245,158,11,0.5); display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:11px;">
              ${idx + 1}
            </div>
          </div>
        `,
        iconSize: [30, 50],
        iconAnchor: [15, 50],
      });
      const m = L.marker([wp.coord.lat, wp.coord.lng], { icon: wpIcon }).addTo(map);
      m.bindPopup(`<b>Titik Penanda #${idx + 1}:</b><br/>${wp.name}`);
      waypointMarkersRef.current.set(wp.id, m);
    });
  }, [waypoints]);

  // Render Saved Database Markers on Route Map with interactive actions
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map)) return;

    if (!savedMarkersLayerRef.current) {
      savedMarkersLayerRef.current = L.layerGroup().addTo(map);
    }
    savedMarkersLayerRef.current.clearLayers();

    if (!showSavedMarkers) return;

    markers.forEach((m) => {
      const markerIcon = L.divIcon({
        className: 'route-saved-map-marker',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%); cursor:pointer;">
            <div style="background:${m.color}; color:#fff; font-size:9px; font-weight:700; padding:1px 6px; border-radius:10px; white-space:nowrap; box-shadow:0 1px 4px rgba(0,0,0,0.3); border:1px solid #fff;">
              ${m.name}
            </div>
            <div style="width:26px; height:26px; background:#ffffff; border:2.5px solid ${m.color}; border-radius:50%; box-shadow:0 3px 8px rgba(0,0,0,0.25); display:flex; align-items:center; justify-content:center; font-size:14px;">
              ${m.icon || '📍'}
            </div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -30],
      });

      const leafletMarker = L.marker([m.latitude, m.longitude], { icon: markerIcon });
      leafletMarker.bindPopup(`
        <div style="font-family:system-ui; min-width:170px; font-size:11px; padding:2px;">
          <div style="font-weight:700; font-size:12px; margin-bottom:2px; display:flex; align-items:center; gap:4px;">
            <span>${m.icon || '📍'}</span> <span>${m.name}</span>
          </div>
          ${m.description ? `<p style="color:#64748b; font-size:10px; margin-bottom:6px;">${m.description}</p>` : ''}
          <div style="display:flex; flex-direction:column; gap:4px; margin-top:6px; border-top:1px solid #e2e8f0; padding-top:6px;">
            <button id="rt-set-orig-${m.id}" style="text-align:left; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; border-radius:4px; padding:3px 6px; font-size:10px; cursor:pointer; font-weight:600;">
              🟢 Jadikan Titik Asal
            </button>
            <button id="rt-add-wp-${m.id}" style="text-align:left; background:#fffbeb; color:#d97706; border:1px solid #fde68a; border-radius:4px; padding:3px 6px; font-size:10px; cursor:pointer; font-weight:600;">
              🚩 Tambah Titik Penanda (Singgah)
            </button>
            <button id="rt-set-dest-${m.id}" style="text-align:left; background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:4px; padding:3px 6px; font-size:10px; cursor:pointer; font-weight:600;">
              🔴 Jadikan Titik Tujuan
            </button>
          </div>
        </div>
      `);

      leafletMarker.on('popupopen', () => {
        const origBtn = document.getElementById(`rt-set-orig-${m.id}`);
        if (origBtn) origBtn.onclick = () => {
          setOriginCoord({ lat: m.latitude, lng: m.longitude });
          setOriginText(m.name);
          calculateRoute({ lat: m.latitude, lng: m.longitude }, undefined);
          toast.success(`Titik Asal diset ke: ${m.name}`);
        };
        const wpBtn = document.getElementById(`rt-add-wp-${m.id}`);
        if (wpBtn) wpBtn.onclick = () => {
          const newWp: WaypointItem = {
            id: 'wp-' + Date.now(),
            name: m.name,
            coord: { lat: m.latitude, lng: m.longitude },
          };
          const updatedWps = [...waypoints, newWp];
          setWaypoints(updatedWps);
          calculateRoute(undefined, undefined, updatedWps);
          toast.success(`Titik Penanda "${m.name}" ditambahkan`);
        };
        const destBtn = document.getElementById(`rt-set-dest-${m.id}`);
        if (destBtn) destBtn.onclick = () => {
          setDestCoord({ lat: m.latitude, lng: m.longitude });
          setDestText(m.name);
          calculateRoute(undefined, { lat: m.latitude, lng: m.longitude });
          toast.success(`Titik Tujuan diset ke: ${m.name}`);
        };
      });

      savedMarkersLayerRef.current?.addLayer(leafletMarker);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers, showSavedMarkers, waypoints]);

  // Render Fleet Devices on Map as context
  useEffect(() => {
    const layer = devicesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    devices.forEach((device) => {
      if (device.lastLatitude && device.lastLongitude) {
        const icon = L.divIcon({
          className: 'fleet-device-marker',
          html: `
            <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%); opacity:0.85;">
              <div style="background:#1e293b; color:#cbd5e1; font-size:9px; font-weight:600; padding:1px 6px; border-radius:4px; white-space:nowrap; box-shadow:0 1px 3px rgba(0,0,0,0.3);">
                ${device.name}
              </div>
              <div style="width:14px; height:14px; background:${device.status === 'online' ? '#10b981' : '#f59e0b'}; border:2px solid #fff; border-radius:50%; margin-top:1px;"></div>
            </div>
          `,
          iconSize: [20, 30],
          iconAnchor: [10, 30],
        });
        const m = L.marker([device.lastLatitude, device.lastLongitude], { icon });
        const lastUpdateStr = device.updatedAt
          ? new Date(device.updatedAt).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          : '-';
        m.bindPopup(`<b>${device.name}</b><br/>Status: ${device.status}<br/>Kecepatan: ${device.lastSpeed} km/h<br/><span style="font-size:11px;color:#64748b;">Last Update: ${lastUpdateStr}</span>`);
        layer.addLayer(m);
      }
    });
  }, [devices]);

  // Swap Origin and Destination
  const handleSwap = () => {
    const tempText = originText;
    const tempCoord = originCoord;
    setOriginText(destText);
    setOriginCoord(destCoord);
    setDestText(tempText);
    setDestCoord(tempCoord);
    setRouteResult(null);
  };

  // Select Device as Origin
  const handleSelectDeviceAsOrigin = (deviceId: string) => {
    const dev = devices.find((d) => d.id === deviceId);
    if (dev && dev.lastLatitude && dev.lastLongitude) {
      setOriginCoord({ lat: dev.lastLatitude, lng: dev.lastLongitude });
      setOriginText(`${dev.name} (Posisi Terkini)`);
      toast.success(`Titik Asal diset ke posisi ${dev.name}`);
    } else {
      toast.error('Perangkat belum memiliki koordinat GPS yang valid');
    }
  };

  // Select Geofence as Destination
  const handleSelectGeofenceAsDest = (geofenceId: string) => {
    const geo = geofences.find((g) => g.id === geofenceId);
    if (geo) {
      setDestCoord({ lat: geo.latitude, lng: geo.longitude });
      setDestText(`Geofence: ${geo.name}`);
      toast.success(`Titik Tujuan diset ke Geofence ${geo.name}`);
    }
  };

  // Calculate Route via OSRM with smart Fallback supporting multiple waypoints
  const calculateRoute = async (
    customOrigin?: RoutePoint,
    customDest?: RoutePoint,
    customWaypoints?: WaypointItem[],
    customProfile?: 'car' | 'truck' | 'bike',
    customColor?: string,
    customOriginName?: string,
    customDestName?: string
  ) => {
    const orig = customOrigin || originCoord;
    const dest = customDest || destCoord;
    const wps = customWaypoints !== undefined ? customWaypoints : waypoints;
    const prof = customProfile || vehicleProfile;
    const activeColor = customColor || routeColor;
    const oName = customOriginName || originText;
    const dName = customDestName || destText;

    if (!orig || !dest) {
      toast.error('Harap tentukan titik asal dan tujuan terlebih dahulu');
      return;
    }

    setIsCalculating(true);
    setIsSimulating(false);
    if (simRef.current) clearInterval(simRef.current);
    setSimIndex(0);

    try {
      const speedFactor = prof === 'truck' ? 0.8 : prof === 'bike' ? 1.1 : 1.0;
      const fuelRatePerKm = prof === 'truck' ? 0.28 : prof === 'car' ? 0.1 : 0.035;

      const allPoints: RoutePoint[] = [orig, ...wps.map((w) => w.coord), dest];
      const coordStr = allPoints.map((p) => `${p.lng},${p.lat}`).join(';');
      const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`;

      const res = await fetch(url);
      const data = await res.json();

      let points: RoutePoint[] = [];
      let distanceKm = 0;
      let durationMinutes = 0;
      let steps: RouteStep[] = [];

      if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        points = route.geometry.coordinates.map((coord: [number, number]) => ({
          lat: coord[1],
          lng: coord[0],
        }));
        distanceKm = Number((route.distance / 1000).toFixed(1));
        durationMinutes = Math.round((route.duration / 60) / speedFactor);

        if (route.legs && Array.isArray(route.legs)) {
          route.legs.forEach(
            (
              leg: {
                steps?: Array<{
                  maneuver?: { type?: string; modifier?: string };
                  name?: string;
                  distance: number;
                  duration: number;
                }>;
              },
              legIdx: number
            ) => {
              const targetName =
                legIdx < wps.length ? `Titik Penanda #${legIdx + 1} (${wps[legIdx].name})` : `Tujuan (${dName})`;

              if (leg.steps) {
                leg.steps.forEach((st) => {
                  const mod = st.maneuver?.modifier || '';
                  const type = st.maneuver?.type || '';
                  let stepType: RouteStep['type'] = 'straight';
                  if (mod.includes('right')) stepType = 'right';
                  else if (mod.includes('left')) stepType = 'left';
                  else if (type === 'arrive') stepType = 'arrive';
                  else if (type === 'depart') stepType = 'depart';

                  const roadName = st.name ? `ke ${st.name}` : 'terus di jalur';
                  let instruction = '';
                  if (stepType === 'depart') instruction = `Mulai perjalanan ${roadName}`;
                  else if (stepType === 'arrive') instruction = `Tiba di ${targetName}`;
                  else if (stepType === 'right') instruction = `Belok kanan ${roadName}`;
                  else if (stepType === 'left') instruction = `Belok kiri ${roadName}`;
                  else instruction = `Lurus ${roadName}`;

                  steps.push({
                    instruction,
                    distanceKm: Number((st.distance / 1000).toFixed(2)),
                    durationSec: Math.round(st.duration),
                    type: stepType,
                  });
                });
              }
            }
          );
        }
      } else {
        // Fallback: Generate realistic interpolated curve route through all points
        points = [];
        const segments = allPoints.length - 1;
        const countPerSeg = 20;

        for (let s = 0; s < segments; s++) {
          const p1 = allPoints[s];
          const p2 = allPoints[s + 1];
          for (let i = 0; i <= countPerSeg; i++) {
            if (s > 0 && i === 0) continue;
            const t = i / countPerSeg;
            const lat = p1.lat + (p2.lat - p1.lat) * t + Math.sin(t * Math.PI) * 0.01;
            const lng = p1.lng + (p2.lng - p1.lng) * t - Math.sin(t * Math.PI) * 0.008;
            points.push({ lat, lng });
          }
        }

        let totalD = 0;
        for (let s = 0; s < segments; s++) {
          const p1 = allPoints[s];
          const p2 = allPoints[s + 1];
          const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
          const dLon = ((p2.lng - p1.lng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos((p1.lat * Math.PI) / 180) * Math.cos((p2.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          totalD += 6371 * c * 1.35;
        }
        distanceKm = Number(totalD.toFixed(1));
        durationMinutes = Math.round(((distanceKm / 42) * 60) / speedFactor);

        steps = [
          { instruction: `Mulai perjalanan dari ${oName}`, distanceKm: 0.1, durationSec: 60, type: 'depart' },
          ...wps.map((w, i) => ({
            instruction: `Melewati Titik Penanda #${i + 1}: ${w.name}`,
            distanceKm: Number((distanceKm / (wps.length + 1)).toFixed(1)),
            durationSec: 500,
            type: 'straight' as const,
          })),
          { instruction: `Tiba di tujuan: ${dName}`, distanceKm: 0.05, durationSec: 30, type: 'arrive' },
        ];
      }

      const estimatedFuelLiters = Number((distanceKm * fuelRatePerKm).toFixed(1));

      const result: RouteResult = {
        points,
        distanceKm,
        durationMinutes,
        estimatedFuelLiters,
        steps,
        originName: oName,
        destName: dName,
      };

      setRouteResult(result);
      drawRoutePolyline(points, activeColor, true);

      toast.success(`Rute berhasil dihitung: ${distanceKm} km (~${durationMinutes} mnt)`);
    } catch (err) {
      console.error(err);
      toast.error('Gagal mengambil rute, silakan coba lagi');
    } finally {
      setIsCalculating(false);
    }
  };

  // Run Route on initial mount
  useEffect(() => {
    calculateRoute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open Save Route Form
  const handleOpenSaveForm = (routeToEdit?: SavedRouteItem) => {
    if (routeToEdit) {
      setEditingRouteId(routeToEdit.id);
      setSaveRouteName(routeToEdit.name);
      setSaveRouteNotes(routeToEdit.notes || '');
      setSaveRouteColor(routeToEdit.color || '#0ea5e9');
      setSaveRouteDeviceId(routeToEdit.deviceId || 'none');
      setSaveRouteFleetId(routeToEdit.fleetId || 'none');
    } else {
      setEditingRouteId(null);
      const defaultName = `${originText.split(',')[0]} → ${destText.split(',')[0]}`;
      setSaveRouteName(defaultName);
      setSaveRouteNotes('');
      setSaveRouteColor(routeColor || '#0ea5e9');
      setSaveRouteDeviceId('none');
      setSaveRouteFleetId('none');
    }
    setShowSaveForm(true);
    setSidebarView('planner');
  };

  // Submit Save Route (Create or Update)
  const handleSaveRouteSubmit = async (saveAsNew = false) => {
    if (!saveRouteName.trim()) {
      toast.error('Nama rute wajib diisi');
      return;
    }
    if (!originCoord || !destCoord) {
      toast.error('Titik asal dan tujuan belum lengkap');
      return;
    }

    setIsSavingRoute(true);
    try {
      const payload = {
        name: saveRouteName.trim(),
        notes: saveRouteNotes.trim() || null,
        originName: originText || 'Titik Asal',
        originLat: originCoord.lat,
        originLng: originCoord.lng,
        destName: destText || 'Titik Tujuan',
        destLat: destCoord.lat,
        destLng: destCoord.lng,
        waypoints,
        vehicleProfile,
        distanceKm: routeResult?.distanceKm || 0,
        durationMinutes: routeResult?.durationMinutes || 0,
        estimatedFuelLiters: routeResult?.estimatedFuelLiters || 0,
        routePoints: routeResult?.points || [],
        color: saveRouteColor || '#0ea5e9',
        deviceId: saveRouteDeviceId !== 'none' ? saveRouteDeviceId : null,
        fleetId: saveRouteFleetId !== 'none' ? saveRouteFleetId : null,
      };

      const isUpdate = editingRouteId && !saveAsNew;
      const url = isUpdate ? `/api/routes/${editingRouteId}` : '/api/routes';
      const method = isUpdate ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
          'x-user-role': currentUser?.role || '',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan rute');
      }

      if (isUpdate) {
        setSavedRoutes((prev) => prev.map((r) => (r.id === data.id ? data : r)));
        toast.success(`Rute "${data.name}" berhasil diperbarui!`);
      } else {
        setSavedRoutes((prev) => [data, ...prev]);
        toast.success(`Rute "${data.name}" berhasil disimpan!`);
      }

      setActiveSavedRouteId(data.id);
      setRouteColor(data.color || '#0ea5e9');
      if (routeResult?.points) {
        drawRoutePolyline(routeResult.points, data.color || '#0ea5e9', false);
      }
      setShowSaveForm(false);
      setEditingRouteId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan rute');
    } finally {
      setIsSavingRoute(false);
    }
  };

  // Load a Saved Route onto the Planner & Map
  const handleLoadSavedRoute = (sr: SavedRouteItem, startSimulation = false) => {
    const orig = { lat: sr.originLat, lng: sr.originLng };
    const dest = { lat: sr.destLat, lng: sr.destLng };
    const wps = Array.isArray(sr.waypoints) ? sr.waypoints : [];
    const prof = sr.vehicleProfile || 'truck';
    const col = sr.color || '#0ea5e9';

    setActiveSavedRouteId(sr.id);
    setOriginText(sr.originName);
    setOriginCoord(orig);
    setDestText(sr.destName);
    setDestCoord(dest);
    setWaypoints(wps);
    setVehicleProfile(prof);
    setRouteColor(col);

    // If saved route has cached polyline points, display immediately
    if (Array.isArray(sr.routePoints) && sr.routePoints.length >= 2) {
      const immediateResult: RouteResult = {
        points: sr.routePoints,
        distanceKm: sr.distanceKm,
        durationMinutes: sr.durationMinutes,
        estimatedFuelLiters: sr.estimatedFuelLiters,
        steps: [
          { instruction: `Mulai perjalanan dari ${sr.originName}`, distanceKm: 0.1, durationSec: 60, type: 'depart' },
          ...wps.map((w, i) => ({
            instruction: `Melewati Titik Penanda #${i + 1}: ${w.name}`,
            distanceKm: Number((sr.distanceKm / (wps.length + 1)).toFixed(1)),
            durationSec: 300,
            type: 'straight' as const,
          })),
          { instruction: `Tiba di tujuan: ${sr.destName}`, distanceKm: 0.05, durationSec: 30, type: 'arrive' },
        ],
        originName: sr.originName,
        destName: sr.destName,
      };
      setRouteResult(immediateResult);
      drawRoutePolyline(sr.routePoints, col, true);
      if (startSimulation) {
        setSimIndex(0);
        setIsSimulating(true);
      }
    }

    // Also calculate full turn-by-turn steps from OSRM
    calculateRoute(orig, dest, wps, prof, col, sr.originName, sr.destName).then(() => {
      if (startSimulation) {
        setSimIndex(0);
        setIsSimulating(true);
      }
    });

    toast.success(`Rute "${sr.name}" dimuat ke peta`);
  };

  // Delete a Saved Route
  const handleDeleteSavedRoute = async (sr: SavedRouteItem) => {
    try {
      const res = await fetch(`/api/routes/${sr.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus rute');
      setSavedRoutes((prev) => prev.filter((r) => r.id !== sr.id));
      if (activeSavedRouteId === sr.id) {
        setActiveSavedRouteId(null);
      }
      toast.success(`Rute "${sr.name}" telah dihapus`);
    } catch {
      toast.error('Gagal menghapus rute tersimpan');
    }
  };

  // Simulation Animation Loop
  useEffect(() => {
    if (!isSimulating || !routeResult || routeResult.points.length === 0) {
      if (simRef.current) clearInterval(simRef.current);
      return;
    }

    const intervalMs = Math.max(80, Math.floor(400 / simSpeed));
    simRef.current = setInterval(() => {
      setSimIndex((prev) => {
        const next = prev + 1;
        if (next >= routeResult.points.length) {
          setIsSimulating(false);
          toast.success('Simulasi perjalanan selesai! Kendaraan telah tiba di tujuan.');
          return prev;
        }
        return next;
      });
    }, intervalMs);

    return () => {
      if (simRef.current) clearInterval(simRef.current);
    };
  }, [isSimulating, routeResult, simSpeed]);

  // Update Simulation Marker on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isMapAlive(map) || !routeResult) return;

    const currentPoint = routeResult.points[simIndex];
    if (!currentPoint) return;

    // Drop a stale marker that belongs to a previously removed map instance
    if (
      simMarkerRef.current &&
      (simMarkerRef.current as unknown as { _map?: L.Map | null })._map !== map
    ) {
      simMarkerRef.current = null;
    }

    let heading = 0;
    if (simIndex < routeResult.points.length - 1) {
      const nextPoint = routeResult.points[simIndex + 1];
      const dLng = (nextPoint.lng - currentPoint.lng) * Math.PI / 180;
      const lat1 = currentPoint.lat * Math.PI / 180;
      const lat2 = nextPoint.lat * Math.PI / 180;
      const y = Math.sin(dLng) * Math.cos(lat2);
      const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
      heading = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    if (!simMarkerRef.current) {
      const simIcon = L.divIcon({
        className: 'sim-vehicle-marker',
        html: `
          <div id="sim-vehicle-icon" style="
            width: 38px;
            height: 38px;
            background: #0284c7;
            border: 3px solid #ffffff;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 4px 12px rgba(2,132,199,0.6);
            transform: rotate(${heading}deg);
            transition: transform 0.2s ease-out;
          ">
            <span style="font-size: 18px;">🚚</span>
          </div>
        `,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });
      simMarkerRef.current = L.marker([currentPoint.lat, currentPoint.lng], { icon: simIcon, zIndexOffset: 1000 }).addTo(map);
    } else {
      simMarkerRef.current.setLatLng([currentPoint.lat, currentPoint.lng]);
      const el = document.getElementById('sim-vehicle-icon');
      if (el) el.style.transform = `rotate(${heading}deg)`;
    }
  }, [simIndex, routeResult]);

  // Format step icons
  const renderStepIcon = (type: RouteStep['type']) => {
    switch (type) {
      case 'depart': return <CircleDot className="w-4 h-4 text-emerald-500 shrink-0" />;
      case 'arrive': return <CheckCircle2 className="w-4 h-4 text-red-500 shrink-0" />;
      case 'right': return <CornerUpRight className="w-4 h-4 text-sky-500 shrink-0" />;
      case 'left': return <CornerUpLeft className="w-4 h-4 text-sky-500 shrink-0" />;
      default: return <MoveUp className="w-4 h-4 text-muted-foreground shrink-0" />;
    }
  };

  const filteredSavedRoutes = savedRoutes.filter((sr) => {
    if (!savedRouteSearch.trim()) return true;
    const q = savedRouteSearch.toLowerCase();
    return (
      sr.name.toLowerCase().includes(q) ||
      sr.originName.toLowerCase().includes(q) ||
      sr.destName.toLowerCase().includes(q) ||
      (sr.notes && sr.notes.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full overflow-hidden relative">
      {/* Sidebar: Route Configuration, Save Route & Saved Routes */}
      <aside className="w-full md:w-96 bg-background border-r flex flex-col h-full z-10 shrink-0 shadow-sm">
        {/* Panel Header */}
        <div className="p-3.5 border-b bg-card space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-600 dark:text-sky-400">
                <Navigation className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">Pengarah &amp; Simpan Rute</h2>
                <p className="text-[10px] text-muted-foreground">Navigasi &amp; Manajemen Rute Jalur Armada</p>
              </div>
            </div>
            <Badge variant="outline" className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200">
              Routing Aktif
            </Badge>
          </div>

          {/* Sub-Tab Switcher: Perencana Rute vs Rute Tersimpan */}
          <div className="grid grid-cols-2 gap-1 bg-muted/60 p-1 rounded-lg border border-border/60">
            <button
              onClick={() => setSidebarView('planner')}
              className={`py-1.5 px-2.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                sidebarView === 'planner'
                  ? 'bg-background text-foreground shadow-xs border border-border/60'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 text-sky-500" />
              Perencana Rute
            </button>
            <button
              onClick={() => setSidebarView('saved')}
              className={`py-1.5 px-2.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                sidebarView === 'saved'
                  ? 'bg-background text-foreground shadow-xs border border-border/60'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-500" />
              Rute Tersimpan
              <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 font-bold">
                {savedRoutes.length}
              </Badge>
            </button>
          </div>
        </div>

        {/* Scrollable Form & Content */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {sidebarView === 'saved' ? (
            /* ==================== SAVED ROUTES VIEW ==================== */
            <div className="space-y-3">
              {/* Top Action Bar */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={savedRouteSearch}
                    onChange={(e) => setSavedRouteSearch(e.target.value)}
                    placeholder="Cari nama rute, asal, tujuan..."
                    className="h-8 text-xs pl-8 pr-7"
                  />
                  {savedRouteSearch && (
                    <button
                      onClick={() => setSavedRouteSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <Button
                  size="sm"
                  onClick={() => handleOpenSaveForm()}
                  className="h-8 text-[11px] gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Rute Aktif
                </Button>
              </div>

              {loadingSavedRoutes ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                  <p className="text-xs">Memuat daftar rute tersimpan...</p>
                </div>
              ) : filteredSavedRoutes.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="p-6 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
                      <Bookmark className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-foreground">Belum Ada Rute Tersimpan</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Buat jalur perjalanan di tab Perencana Rute lalu klik tombol &ldquo;Simpan Rute&rdquo; untuk menyimpannya.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSidebarView('planner')}
                      className="h-7 text-[11px] gap-1"
                    >
                      <Navigation className="w-3 h-3" /> Ke Perencana Rute
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {filteredSavedRoutes.map((sr) => {
                    const isActive = activeSavedRouteId === sr.id;
                    return (
                      <Card
                        key={sr.id}
                        className={`transition-all border ${
                          isActive
                            ? 'border-sky-500 bg-sky-500/5 shadow-sm'
                            : 'border-border/80 hover:border-primary/40'
                        }`}
                      >
                        <CardContent className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full mt-0.5 shrink-0 border border-white shadow-xs"
                                style={{ backgroundColor: sr.color || '#0ea5e9' }}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-xs font-bold text-foreground truncate">{sr.name}</h4>
                                  {isActive && (
                                    <Badge className="text-[9px] px-1.5 py-0 h-4 bg-sky-600 text-white">
                                      Aktif di Peta
                                    </Badge>
                                  )}
                                </div>
                                {sr.notes && (
                                  <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                                    {sr.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleOpenSaveForm(sr)}
                                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                                title="Edit Rute"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSavedRoute(sr)}
                                className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-500"
                                title="Hapus Rute"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Origin -> Waypoints -> Destination info */}
                          <div className="bg-muted/40 rounded-md p-2 space-y-1 text-[10px] border border-border/40">
                            <div className="flex items-center gap-1.5 truncate">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              <span className="text-muted-foreground">Asal:</span>
                              <span className="font-semibold text-foreground truncate">{sr.originName}</span>
                            </div>
                            {Array.isArray(sr.waypoints) && sr.waypoints.length > 0 && (
                              <div className="flex items-center gap-1.5 truncate pl-0.5">
                                <Flag className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  {sr.waypoints.length} titik singgah ({sr.waypoints.map((w) => w.name).join(', ')})
                                </span>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 truncate">
                              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                              <span className="text-muted-foreground">Tujuan:</span>
                              <span className="font-semibold text-foreground truncate">{sr.destName}</span>
                            </div>
                          </div>

                          {/* Metrics & Badges */}
                          <div className="flex items-center justify-between flex-wrap gap-1.5 pt-0.5">
                            <div className="flex items-center gap-2 text-[10px] font-semibold text-foreground">
                              <span className="flex items-center gap-0.5">
                                <Milestone className="w-3 h-3 text-sky-500" /> {sr.distanceKm} km
                              </span>
                              <span className="flex items-center gap-0.5">
                                <Clock className="w-3 h-3 text-amber-500" /> ~{sr.durationMinutes} mnt
                              </span>
                              <span className="flex items-center gap-0.5">
                                <Fuel className="w-3 h-3 text-emerald-500" /> {sr.estimatedFuelLiters} L
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 capitalize">
                                {sr.vehicleProfile === 'truck' ? '🚚 Truk' : sr.vehicleProfile === 'car' ? '🚗 Mobil' : '🏍️ Motor'}
                              </Badge>
                              {sr.device && (
                                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">
                                  {sr.device.name}
                                </Badge>
                              )}
                              {sr.fleet && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] px-1.5 py-0 h-4"
                                  style={{ borderColor: sr.fleet.color, color: sr.fleet.color }}
                                >
                                  {sr.fleet.name}
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-1.5 pt-1">
                            <Button
                              size="sm"
                              onClick={() => {
                                handleLoadSavedRoute(sr, false);
                                setSidebarView('planner');
                              }}
                              className="h-7 text-[10px] gap-1 flex-1 bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                            >
                              <FolderOpen className="w-3 h-3" />
                              Muat Rute ke Peta
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                handleLoadSavedRoute(sr, true);
                                setSidebarView('planner');
                              }}
                              className="h-7 text-[10px] gap-1 font-semibold"
                            >
                              <Play className="w-3 h-3 text-emerald-600" />
                              Simulasi
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ==================== ROUTE PLANNER VIEW ==================== */
            <>
              {/* Origin & Destination Card */}
              <Card className="shadow-xs border-border/80">
                <CardContent className="p-3 space-y-3">
                  {/* Origin Block with OpenStreetMap Autocomplete */}
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                        Titik Asal (Origin)
                      </label>
                      <button
                        onClick={() => setClickMode(clickMode === 'origin' ? 'none' : 'origin')}
                        className={`text-[10px] px-2 py-0.5 rounded font-medium border transition-colors ${
                          clickMode === 'origin'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-muted/60 hover:bg-muted text-muted-foreground border-border'
                        }`}
                      >
                        {clickMode === 'origin' ? 'Klik di Peta...' : 'Pilih di Peta'}
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        value={originText}
                        onChange={(e) => {
                          setOriginText(e.target.value);
                          searchOrigin(e.target.value);
                        }}
                        onFocus={() => {
                          if (originSuggestions.length > 0) setShowOriginDropdown(true);
                        }}
                        placeholder="Cari jalan, gedung, atau daerah..."
                        className="h-8 text-xs font-medium pl-8 pr-7"
                      />
                      <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      {isSearchingOrigin ? (
                        <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                      ) : originText ? (
                        <button
                          onClick={() => {
                            setOriginText('');
                            setOriginSuggestions([]);
                            setShowOriginDropdown(false);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>

                    {/* Suggestions Dropdown for Origin */}
                    {showOriginDropdown && originSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-popover border rounded-lg shadow-xl z-50 max-h-52 overflow-y-auto divide-y divide-border/40">
                        {originSuggestions.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setOriginCoord({ lat: item.lat, lng: item.lng });
                              setOriginText(item.title);
                              setShowOriginDropdown(false);
                              if (mapInstanceRef.current) {
                                safeFlyTo(mapInstanceRef.current, [item.lat, item.lng], 14, { duration: 1 });
                              }
                              toast.success(`Titik Asal diset: ${item.title}`);
                            }}
                            className="w-full text-left p-2 hover:bg-muted transition-colors flex items-start gap-2 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-bold text-foreground leading-tight truncate">{item.title}</p>
                              <p className="text-[10px] text-muted-foreground leading-tight truncate mt-0.5">{item.display_name}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick selector for Origin: Device GPS or Saved Marker */}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Select onValueChange={handleSelectDeviceAsOrigin}>
                        <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-muted/40">
                          <SelectValue placeholder="🚗 Dari GPS Armada..." />
                        </SelectTrigger>
                        <SelectContent>
                          {devices.map((d) => (
                            <SelectItem key={d.id} value={d.id} className="text-xs">
                              {d.name} ({d.status})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {markers.length > 0 && (
                        <Select
                          onValueChange={(markerId) => {
                            const m = markers.find((x) => x.id === markerId);
                            if (m) {
                              setOriginCoord({ lat: m.latitude, lng: m.longitude });
                              setOriginText(m.name);
                              calculateRoute({ lat: m.latitude, lng: m.longitude }, undefined);
                              toast.success(`Titik Asal diset ke penanda: ${m.name}`);
                            }
                          }}
                        >
                          <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-muted/40">
                            <SelectValue placeholder="📍 Dari Penanda..." />
                          </SelectTrigger>
                          <SelectContent>
                            {markers.map((m) => (
                              <SelectItem key={m.id} value={m.id} className="text-xs">
                                {m.icon || '📍'} {m.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>

                  {/* Waypoints Section (Titik Penanda Singgah) */}
                  <div className="p-2.5 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5 text-amber-500" />
                        Titik Penanda Singgah
                        <Badge variant="secondary" className="text-[9px] px-1 h-4 font-bold">
                          {waypoints.length}
                        </Badge>
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setClickMode(clickMode === 'waypoint' ? 'none' : 'waypoint')}
                          className={`text-[10px] px-2 py-0.5 rounded font-medium border transition-colors ${
                            clickMode === 'waypoint'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-background hover:bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          {clickMode === 'waypoint' ? 'Klik di Peta...' : '+ Klik di Peta'}
                        </button>
                      </div>
                    </div>

                    {/* Waypoints List */}
                    {waypoints.length > 0 ? (
                      <div className="space-y-1.5">
                        {waypoints.map((wp, idx) => (
                          <div
                            key={wp.id}
                            className="flex items-center justify-between gap-1.5 bg-background p-1.5 rounded border text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-4 h-4 rounded-full bg-amber-500 text-white font-bold text-[9px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="truncate font-medium">{wp.name}</span>
                            </div>
                            <button
                              onClick={() => {
                                const updated = waypoints.filter((w) => w.id !== wp.id);
                                setWaypoints(updated);
                                calculateRoute(undefined, undefined, updated);
                                toast.info(`Titik Penanda #${idx + 1} dihapus`);
                              }}
                              className="p-1 text-muted-foreground hover:text-red-500"
                              title="Hapus titik penanda ini"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-muted-foreground italic">
                        Belum ada titik penanda singgah. Tambahkan titik perhentian di antara Asal dan Tujuan jika diperlukan.
                      </p>
                    )}

                    {/* Quick Add Waypoint from Saved Markers */}
                    {markers.length > 0 && (
                      <Select
                        onValueChange={(markerId) => {
                          const m = markers.find((x) => x.id === markerId);
                          if (m) {
                            const newWp: WaypointItem = {
                              id: 'wp-' + Date.now(),
                              name: m.name,
                              coord: { lat: m.latitude, lng: m.longitude },
                            };
                            const updated = [...waypoints, newWp];
                            setWaypoints(updated);
                            calculateRoute(undefined, undefined, updated);
                            toast.success(`Titik Penanda "${m.name}" ditambahkan`);
                          }
                        }}
                      >
                        <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-background">
                          <SelectValue placeholder="➕ Tambah dari Penanda Tersimpan..." />
                        </SelectTrigger>
                        <SelectContent>
                          {markers.map((m) => (
                            <SelectItem key={m.id} value={m.id} className="text-xs">
                              {m.icon || '📍'} {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  {/* Swap Button */}
                  <div className="flex items-center justify-center my-0.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSwap}
                      className="h-7 px-3 text-[10px] gap-1 rounded-full border-dashed hover:border-primary text-muted-foreground hover:text-primary transition-all"
                    >
                      <ArrowUpDown className="w-3 h-3" /> Tukar Asal &amp; Tujuan
                    </Button>
                  </div>

                  {/* Destination Block with OpenStreetMap Autocomplete */}
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span>
                        Titik Tujuan (Destination)
                      </label>
                      <button
                        onClick={() => setClickMode(clickMode === 'dest' ? 'none' : 'dest')}
                        className={`text-[10px] px-2 py-0.5 rounded font-medium border transition-colors ${
                          clickMode === 'dest'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-muted/60 hover:bg-muted text-muted-foreground border-border'
                        }`}
                      >
                        {clickMode === 'dest' ? 'Klik di Peta...' : 'Pilih di Peta'}
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        value={destText}
                        onChange={(e) => {
                          setDestText(e.target.value);
                          searchDest(e.target.value);
                        }}
                        onFocus={() => {
                          if (destSuggestions.length > 0) setShowDestDropdown(true);
                        }}
                        placeholder="Cari jalan, gedung, atau daerah..."
                        className="h-8 text-xs font-medium pl-8 pr-7"
                      />
                      <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      {isSearchingDest ? (
                        <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                      ) : destText ? (
                        <button
                          onClick={() => {
                            setDestText('');
                            setDestSuggestions([]);
                            setShowDestDropdown(false);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>

                    {/* Suggestions Dropdown for Destination */}
                    {showDestDropdown && destSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-popover border rounded-lg shadow-xl z-50 max-h-52 overflow-y-auto divide-y divide-border/40">
                        {destSuggestions.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setDestCoord({ lat: item.lat, lng: item.lng });
                              setDestText(item.title);
                              setShowDestDropdown(false);
                              calculateRoute(undefined, { lat: item.lat, lng: item.lng });
                              if (mapInstanceRef.current) {
                                safeFlyTo(mapInstanceRef.current, [item.lat, item.lng], 14, { duration: 1 });
                              }
                              toast.success(`Titik Tujuan diset: ${item.title}`);
                            }}
                            className="w-full text-left p-2 hover:bg-muted transition-colors flex items-start gap-2 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-red-500 mt-0.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-bold text-foreground leading-tight truncate">{item.title}</p>
                              <p className="text-[10px] text-muted-foreground leading-tight truncate mt-0.5">{item.display_name}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {/* Quick selector for Destination: Geofence or Saved Marker */}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {geofences.length > 0 && (
                        <Select onValueChange={handleSelectGeofenceAsDest}>
                          <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-muted/40">
                            <SelectValue placeholder="🎯 Dari Geofence..." />
                          </SelectTrigger>
                          <SelectContent>
                            {geofences.map((g) => (
                              <SelectItem key={g.id} value={g.id} className="text-xs">
                                {g.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {markers.length > 0 && (
                        <Select
                          onValueChange={(markerId) => {
                            const m = markers.find((x) => x.id === markerId);
                            if (m) {
                              setDestCoord({ lat: m.latitude, lng: m.longitude });
                              setDestText(m.name);
                              calculateRoute(undefined, { lat: m.latitude, lng: m.longitude });
                              toast.success(`Titik Tujuan diset ke penanda: ${m.name}`);
                            }
                          }}
                        >
                          <SelectTrigger className="h-6 text-[10px] py-0 px-2 bg-muted/40">
                            <SelectValue placeholder="📍 Dari Penanda..." />
                          </SelectTrigger>
                          <SelectContent>
                            {markers.map((m) => (
                              <SelectItem key={m.id} value={m.id} className="text-xs">
                                {m.icon || '📍'} {m.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>

                  {/* Preset Destinations Chips */}
                  <div>
                    <p className="text-[10px] text-muted-foreground font-semibold mb-1">Lokasi Cepat / Gudang Hub:</p>
                    <div className="flex flex-wrap gap-1">
                      {PRESET_LOCATIONS.slice(0, 5).map((loc) => (
                        <button
                          key={loc.name}
                          onClick={() => {
                            setDestText(loc.name);
                            setDestCoord({ lat: loc.lat, lng: loc.lng });
                            calculateRoute(undefined, { lat: loc.lat, lng: loc.lng });
                          }}
                          className="text-[9px] bg-muted/70 hover:bg-muted text-foreground px-2 py-1 rounded border border-border/50 transition-colors"
                        >
                          {loc.name.split(' (')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Vehicle Profile Selection */}
                  <div>
                    <label className="text-[11px] font-bold text-foreground block mb-1">
                      Profil Jenis Kendaraan:
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        onClick={() => setVehicleProfile('truck')}
                        className={`py-1.5 px-2 rounded-md text-[11px] font-medium border flex items-center justify-center gap-1.5 transition-all ${
                          vehicleProfile === 'truck'
                            ? 'bg-primary text-primary-foreground border-primary font-semibold'
                            : 'bg-muted/40 text-muted-foreground border-border/60 hover:bg-muted'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5" /> Truk
                      </button>
                      <button
                        onClick={() => setVehicleProfile('car')}
                        className={`py-1.5 px-2 rounded-md text-[11px] font-medium border flex items-center justify-center gap-1.5 transition-all ${
                          vehicleProfile === 'car'
                            ? 'bg-primary text-primary-foreground border-primary font-semibold'
                            : 'bg-muted/40 text-muted-foreground border-border/60 hover:bg-muted'
                        }`}
                      >
                        <Car className="w-3.5 h-3.5" /> Mobil
                      </button>
                      <button
                        onClick={() => setVehicleProfile('bike')}
                        className={`py-1.5 px-2 rounded-md text-[11px] font-medium border flex items-center justify-center gap-1.5 transition-all ${
                          vehicleProfile === 'bike'
                            ? 'bg-primary text-primary-foreground border-primary font-semibold'
                            : 'bg-muted/40 text-muted-foreground border-border/60 hover:bg-muted'
                        }`}
                      >
                        <Bike className="w-3.5 h-3.5" /> Motor
                      </button>
                    </div>
                  </div>

                  {/* Action Buttons: Hitung Jalur & Simpan Rute */}
                  <div className="flex items-center gap-2 pt-0.5">
                    <Button
                      onClick={() => calculateRoute()}
                      disabled={isCalculating}
                      className="flex-1 h-8 text-xs font-semibold gap-1.5 bg-sky-600 hover:bg-sky-700 text-white"
                    >
                      {isCalculating ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Hitung Jalur
                    </Button>
                    <Button
                      type="button"
                      onClick={() => handleOpenSaveForm()}
                      className="h-8 px-3 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan Rute
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Inline Save Route Card Form */}
              {showSaveForm && (
                <Card className="shadow-sm border-emerald-500/50 bg-emerald-500/5">
                  <CardHeader className="p-3 pb-2 border-b border-emerald-500/20 flex flex-row items-center justify-between">
                    <CardTitle className="text-xs font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                      <BookmarkCheck className="w-4 h-4" />
                      {editingRouteId ? 'Edit / Perbarui Rute Tersimpan' : 'Simpan Rute Perjalanan'}
                    </CardTitle>
                    <button
                      onClick={() => {
                        setShowSaveForm(false);
                        setEditingRouteId(null);
                      }}
                      className="text-muted-foreground hover:text-foreground p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </CardHeader>
                  <CardContent className="p-3 space-y-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-foreground block mb-1">
                        Nama Rute <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={saveRouteName}
                        onChange={(e) => setSaveRouteName(e.target.value)}
                        placeholder="Contoh: Rute Distribusi Cengkareng - Priok"
                        className="h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-foreground block mb-1">
                        Warna Garis Jalur di Peta
                      </label>
                      <div className="flex items-center gap-1.5">
                        {ROUTE_COLOR_OPTIONS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => {
                              setSaveRouteColor(c.value);
                              setRouteColor(c.value);
                              if (routeResult?.points) {
                                drawRoutePolyline(routeResult.points, c.value, false);
                              }
                            }}
                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-transform ${
                              saveRouteColor === c.value ? 'scale-110 border-foreground shadow-sm' : 'border-transparent opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: c.value }}
                            title={c.label}
                          >
                            {saveRouteColor === c.value && <Check className="w-3 h-3 text-white" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-foreground block mb-1">
                          Kaitkan Perangkat (Opsional)
                        </label>
                        <Select value={saveRouteDeviceId} onValueChange={setSaveRouteDeviceId}>
                          <SelectTrigger className="h-7 text-[10px] bg-background">
                            <SelectValue placeholder="Pilih Perangkat..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" className="text-xs">Semua / Tanpa Perangkat</SelectItem>
                            {devices.map((d) => (
                              <SelectItem key={d.id} value={d.id} className="text-xs">
                                {d.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-foreground block mb-1">
                          Kaitkan Armada (Opsional)
                        </label>
                        <Select value={saveRouteFleetId} onValueChange={setSaveRouteFleetId}>
                          <SelectTrigger className="h-7 text-[10px] bg-background">
                            <SelectValue placeholder="Pilih Armada..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" className="text-xs">Semua / Tanpa Armada</SelectItem>
                            {fleets.map((f) => (
                              <SelectItem key={f.id} value={f.id} className="text-xs">
                                {f.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-foreground block mb-1">
                        Catatan Rute (Opsional)
                      </label>
                      <Input
                        value={saveRouteNotes}
                        onChange={(e) => setSaveRouteNotes(e.target.value)}
                        placeholder="Contoh: Jalur wajib armada logistik shift pagi"
                        className="h-7 text-[11px] bg-background"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <Button
                        size="sm"
                        disabled={isSavingRoute}
                        onClick={() => handleSaveRouteSubmit(false)}
                        className="flex-1 h-8 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        {isSavingRoute ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        {editingRouteId ? 'Perbarui Rute' : 'Simpan Rute Sekarang'}
                      </Button>
                      {editingRouteId && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSavingRoute}
                          onClick={() => handleSaveRouteSubmit(true)}
                          className="h-8 text-[11px] font-semibold"
                        >
                          Simpan Baru
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Quick Saved Routes List in Planner */}
              {savedRoutes.length > 0 && (
                <Card className="shadow-xs border-border/80">
                  <CardHeader className="p-2.5 pb-2 border-b flex flex-row items-center justify-between">
                    <CardTitle className="text-[11px] font-bold flex items-center gap-1.5">
                      <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                      Rute Tersimpan ({savedRoutes.length})
                    </CardTitle>
                    <button
                      onClick={() => setSidebarView('saved')}
                      className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                    >
                      Kelola Semua →
                    </button>
                  </CardHeader>
                  <CardContent className="p-2 space-y-1.5 max-h-48 overflow-y-auto">
                    {savedRoutes.slice(0, 5).map((sr) => {
                      const isActive = activeSavedRouteId === sr.id;
                      return (
                        <div
                          key={sr.id}
                          className={`flex items-center justify-between gap-2 p-2 rounded-md border text-[11px] transition-colors ${
                            isActive
                              ? 'bg-sky-500/10 border-sky-500/40'
                              : 'bg-muted/30 hover:bg-muted/60 border-border/50'
                          }`}
                        >
                          <button
                            onClick={() => handleLoadSavedRoute(sr)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: sr.color || '#0ea5e9' }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-foreground truncate leading-tight">{sr.name}</p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {sr.originName} → {sr.destName} ({sr.distanceKm} km)
                              </p>
                            </div>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant={isActive ? 'default' : 'outline'}
                              onClick={() => handleLoadSavedRoute(sr)}
                              className="h-6 px-2 text-[10px]"
                            >
                              Muat
                            </Button>
                            <button
                              onClick={() => handleDeleteSavedRoute(sr)}
                              className="p-1 text-muted-foreground hover:text-red-500"
                              title="Hapus Rute"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              {/* Route Summary Results */}
              {routeResult && (
                <Card className="shadow-xs border-sky-500/30 bg-sky-500/5">
                  <CardContent className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-sky-500/15 pb-2">
                      <span className="text-xs font-bold text-foreground">Ringkasan Rute</span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenSaveForm()}
                          className="h-6 px-2 text-[10px] gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <Save className="w-3 h-3" />
                          Simpan Rute
                        </Button>
                        <Badge variant="outline" className="text-[10px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border-sky-200">
                          Jalur Tercepat
                        </Badge>
                      </div>
                    </div>

                    {/* 3 Metric Stats */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-background/90 p-2 rounded-lg border border-border/60">
                        <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                          <Milestone className="w-3 h-3 text-sky-500" /> Jarak
                        </p>
                        <p className="text-base font-bold text-foreground mt-0.5">{routeResult.distanceKm} <span className="text-[10px] font-normal text-muted-foreground">km</span></p>
                      </div>
                      <div className="bg-background/90 p-2 rounded-lg border border-border/60">
                        <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                          <Clock className="w-3 h-3 text-amber-500" /> Estimasi
                        </p>
                        <p className="text-base font-bold text-foreground mt-0.5">{routeResult.durationMinutes} <span className="text-[10px] font-normal text-muted-foreground">mnt</span></p>
                      </div>
                      <div className="bg-background/90 p-2 rounded-lg border border-border/60">
                        <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                          <Fuel className="w-3 h-3 text-emerald-500" /> BBM
                        </p>
                        <p className="text-base font-bold text-foreground mt-0.5">{routeResult.estimatedFuelLiters} <span className="text-[10px] font-normal text-muted-foreground">L</span></p>
                      </div>
                    </div>

                    {/* Simulation Controller */}
                    <div className="bg-background/90 p-2.5 rounded-lg border border-border/60 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold flex items-center gap-1">
                          <Play className="w-3 h-3 text-sky-500" /> Simulasi Pergerakan:
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 5].map((spd) => (
                            <button
                              key={spd}
                              onClick={() => setSimSpeed(spd)}
                              className={`text-[9px] px-1.5 py-0.5 rounded font-medium border ${
                                simSpeed === spd
                                  ? 'bg-primary text-primary-foreground border-primary font-bold'
                                  : 'bg-muted/50 text-muted-foreground border-border'
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => setIsSimulating(!isSimulating)}
                          className={`h-7 px-3 text-[11px] gap-1 flex-1 font-semibold ${
                            isSimulating ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-primary text-primary-foreground'
                          }`}
                        >
                          {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          {isSimulating ? 'Jeda Simulasi' : 'Mulai Jalankan Simulasi'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsSimulating(false);
                            setSimIndex(0);
                          }}
                          className="h-7 px-2 text-[11px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </Button>
                      </div>

                      {/* Progress slider */}
                      <div className="pt-1">
                        <Slider
                          value={[simIndex]}
                          max={Math.max(1, routeResult.points.length - 1)}
                          step={1}
                          onValueChange={(val) => {
                            setIsSimulating(false);
                            setSimIndex(val[0]);
                          }}
                          className="cursor-pointer"
                        />
                        <div className="flex items-center justify-between text-[9px] text-muted-foreground mt-1 font-medium">
                          <span>Asal (0 km)</span>
                          <span>{((simIndex / Math.max(1, routeResult.points.length - 1)) * routeResult.distanceKm).toFixed(1)} km</span>
                          <span>Tujuan ({routeResult.distanceKm} km)</span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Turn by Turn Navigation Directions */}
              {routeResult && routeResult.steps.length > 0 && (
                <Card className="shadow-xs border-border/80">
                  <CardHeader className="p-3 pb-2 border-b">
                    <CardTitle className="text-xs font-bold flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-sky-500" />
                      Petunjuk Arah Jalur ({routeResult.steps.length} langkah)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-2 space-y-1">
                    {routeResult.steps.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 p-1.5 rounded hover:bg-muted/50 transition-colors border-b border-border/30 last:border-0"
                      >
                        <div className="mt-0.5">{renderStepIcon(st.type)}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-medium leading-tight text-foreground">{st.instruction}</p>
                          {st.distanceKm > 0 && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              {st.distanceKm >= 1 ? `${st.distanceKm} km` : `${Math.round(st.distanceKm * 1000)} m`}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Main Map View */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative isolate z-0 overflow-hidden">
        {/* Floating Map Controls Bar: Bottom on mobile, Top-Right on desktop */}
        <div className="absolute bottom-3 left-2 right-2 md:bottom-auto md:left-auto md:top-3 md:right-3 z-[400] flex items-center justify-center md:justify-end gap-1.5 overflow-x-auto bg-background/90 backdrop-blur border rounded-lg p-1.5 shadow-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {savedRoutes.length > 0 && (
            <Button
              size="sm"
              variant={showAllSavedRoutesOnMap ? 'default' : 'outline'}
              onClick={() => setShowAllSavedRoutesOnMap(!showAllSavedRoutesOnMap)}
              className="h-7 text-[10px] px-2.5 gap-1.5 font-semibold"
              title="Tampilkan / Sembunyikan Semua Jalur Rute Tersimpan di Peta"
            >
              <Bookmark className="w-3 h-3 text-amber-500" />
              Semua Rute ({savedRoutes.length})
            </Button>
          )}
          <Button
            size="sm"
            variant={showSavedMarkers ? 'default' : 'outline'}
            onClick={() => setShowSavedMarkers(!showSavedMarkers)}
            className="h-7 text-[10px] px-2.5 gap-1.5 font-semibold"
            title={showSavedMarkers ? 'Sembunyikan Penanda Tersimpan' : 'Tampilkan Penanda Tersimpan'}
          >
            {showSavedMarkers ? <Eye className="w-3 h-3 text-sky-500" /> : <EyeOff className="w-3 h-3 text-muted-foreground" />}
            Penanda ({markers.length})
          </Button>
          <Button
            size="sm"
            variant={tileMode === 'street' ? 'default' : 'outline'}
            onClick={() => setTileMode('street')}
            className="h-7 text-[10px] px-2.5"
          >
            Peta Jalan
          </Button>
          <Button
            size="sm"
            variant={tileMode === 'satellite' ? 'default' : 'outline'}
            onClick={() => setTileMode('satellite')}
            className="h-7 text-[10px] px-2.5"
          >
            Satelit
          </Button>
        </div>

        {/* Map Click Help Banner */}
        {clickMode !== 'none' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] bg-emerald-600 text-white text-xs px-4 py-2 rounded-full shadow-lg flex items-center gap-2 animate-bounce">
            <MapPin className="w-4 h-4" />
            <span>
              Klik pada area peta untuk menentukan{' '}
              <strong>
                {clickMode === 'origin'
                  ? 'Titik Asal (A)'
                  : clickMode === 'dest'
                  ? 'Titik Tujuan (B)'
                  : 'Titik Penanda Singgah (Waypoint)'}
              </strong>
            </span>
            <button
              onClick={() => setClickMode('none')}
              className="ml-2 text-white/80 hover:text-white font-bold bg-emerald-700 rounded-full px-2 py-0.5 text-[10px]"
            >
              ✕ Batal
            </button>
          </div>
        )}

        {/* Leaflet Map Canvas */}
        <div ref={mapContainerRef} className="w-full h-full bg-muted/20" />
      </div>
    </div>
  );
}
