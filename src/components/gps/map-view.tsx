'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import L from 'leaflet';
import { isMapAlive, safeFitBounds, safeFlyTo, safeSetView, safeInvalidateSize, safeRemoveMap } from '@/lib/leaflet-safe';
import { useGPSStore } from '@/store/gps-store';
import type { RealtimePosition } from '@/store/gps-store';
import {
  ShieldAlert,
  MapPin,
  Eye,
  EyeOff,
  Hexagon,
  Circle as CircleIcon,
  Check,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import AddMarkerDialog from '@/components/gps/add-marker-dialog';
import GeofenceDialog from '@/components/gps/geofence-dialog';

const JAKARTA_CENTER: [number, number] = [-6.2088, 106.8456];
const JAKARTA_ZOOM = 11;

// Fix leaflet default marker icons
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

function getDeviceIcon(type: string, status: string, color: string, name: string): L.DivIcon {
  const iconMap: Record<string, string> = {
    vehicle: '🚗',
    person: '👤',
    pet: '🐾',
    asset: '📦',
  };
  const emoji = iconMap[type] || '📍';
  const statusBgColor =
    status === 'online' ? '#16a34a' : status === 'idle' ? '#d97706' : '#64748b';

  return L.divIcon({
    className: 'custom-device-marker',
    html: `
      <div style="
        display: flex;
        flex-direction: column;
        align-items: center;
        cursor: pointer;
        transform: translate(-50%, -100%);
        user-select: none;
      ">
        <div style="
          background: ${statusBgColor};
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          font-family: system-ui, -apple-system, sans-serif;
          padding: 2.5px 8px;
          border-radius: 6px;
          white-space: nowrap;
          box-shadow: 0 2px 6px rgba(0,0,0,0.35);
          border: 1px solid rgba(255,255,255,0.4);
          display: inline-flex;
          align-items: center;
          gap: 5px;
          letter-spacing: 0.2px;
          max-width: 150px;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-bottom: 2px;
        ">
          <span style="
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #ffffff;
            display: inline-block;
            flex-shrink: 0;
          "></span>
          <span style="overflow: hidden; text-overflow: ellipsis;">${name}</span>
        </div>

        <div style="
          font-size: 26px;
          line-height: 1;
          filter: drop-shadow(0 2px 4px rgba(0,0,0,0.45));
          margin-top: 1px;
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          ${emoji}
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -50],
  });
}

export default function MapView() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const polylinesRef = useRef<Map<string, L.Polyline>>(new Map());
  const historyMarkersRef = useRef<L.Marker[]>([]);
  const geofenceLayersRef = useRef<Map<string, L.Circle | L.Polygon>>(new Map());
  const drawPreviewGroupRef = useRef<L.LayerGroup | null>(null);
  const initialFitDoneRef = useRef(false);

  const devices = useGPSStore((s) => s.devices);
  const selectedDeviceId = useGPSStore((s) => s.selectedDeviceId);
  const selectDevice = useGPSStore((s) => s.selectDevice);
  const geofences = useGPSStore((s) => s.geofences);
  const updateGeofence = useGPSStore((s) => s.updateGeofence);
  const deleteGeofence = useGPSStore((s) => s.deleteGeofence);
  const focusedGeofenceId = useGPSStore((s) => s.focusedGeofenceId);
  const setFocusedGeofenceId = useGPSStore((s) => s.setFocusedGeofenceId);
  const geofenceDrawMode = useGPSStore((s) => s.geofenceDrawMode);
  const setGeofenceDrawMode = useGPSStore((s) => s.setGeofenceDrawMode);
  const locationHistory = useGPSStore((s) => s.locationHistory);
  const currentUser = useGPSStore((s) => s.currentUser);
  const setActiveNavTab = useGPSStore((s) => s.setActiveNavTab);
  const markers = useGPSStore((s) => s.markers);
  const deleteMarker = useGPSStore((s) => s.deleteMarker);
  const setPendingRouteTarget = useGPSStore((s) => s.setPendingRouteTarget);

  // Map marking mode & custom markers layer state
  const [isMarkingMode, setIsMarkingMode] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [showGeofences, setShowGeofences] = useState(true);

  // Geofence drawing & creation dialog state
  const [drawnPolygonPts, setDrawnPolygonPts] = useState<Array<[number, number]>>([]);
  const [gfDialogOpen, setGfDialogOpen] = useState(false);
  const [gfInitialShape, setGfInitialShape] = useState<'circle' | 'polygon'>('polygon');
  const [gfInitialCenter, setGfInitialCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [gfInitialPolygon, setGfInitialPolygon] = useState<Array<[number, number]> | null>(null);
  const [gfDefaultDeviceId, setGfDefaultDeviceId] = useState<string | null>(null);
  const [gfDefaultFleetId, setGfDefaultFleetId] = useState<string | null>(null);

  const customMapMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const tempPinRef = useRef<L.Marker | null>(null);
  const isMarkingModeRef = useRef(isMarkingMode);
  isMarkingModeRef.current = isMarkingMode;
  const geofenceDrawModeRef = useRef(geofenceDrawMode);
  geofenceDrawModeRef.current = geofenceDrawMode;

  // Reset temporary polygon points when draw mode changes
  useEffect(() => {
    if (!geofenceDrawMode?.active) {
      setDrawnPolygonPts([]);
    }
  }, [geofenceDrawMode]);

  // Open marker modal handler
  const handleOpenMarkerDialog = useCallback((lat: number, lng: number) => {
    setSelectedCoords({ lat, lng });
    setDialogOpen(true);
    if (tempPinRef.current && mapRef.current) {
      mapRef.current.removeLayer(tempPinRef.current);
      tempPinRef.current = null;
    }
  }, []);

  // Update cursor when marking mode or geofence draw mode toggles
  useEffect(() => {
    if (!mapRef.current) return;
    const container = mapRef.current.getContainer();
    if (container) {
      container.style.cursor =
        isMarkingMode || geofenceDrawMode?.active ? 'crosshair' : '';
    }
  }, [isMarkingMode, geofenceDrawMode]);

  // Initialize map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: JAKARTA_CENTER,
      zoom: JAKARTA_ZOOM,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const drawGroup = L.layerGroup().addTo(map);
    drawPreviewGroupRef.current = drawGroup;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;

      // 1. Check if in Geofence Draw Mode
      const gfMode = geofenceDrawModeRef.current;
      if (gfMode?.active) {
        if (gfMode.shape === 'circle') {
          setGfInitialShape('circle');
          setGfInitialCenter({ lat, lng });
          setGfInitialPolygon(null);
          setGfDefaultDeviceId(gfMode.defaultDeviceId || null);
          setGfDefaultFleetId(gfMode.defaultFleetId || null);
          setGfDialogOpen(true);
          setGeofenceDrawMode(null);
        } else {
          setDrawnPolygonPts((prev) => [...prev, [lat, lng]]);
        }
        return;
      }

      // 2. Check if in Map Marking Mode
      if (isMarkingModeRef.current) {
        setIsMarkingMode(false);
        handleOpenMarkerDialog(lat, lng);
        return;
      }

      // 3. Default click: drop temporary pin with quick actions
      if (tempPinRef.current) {
        map.removeLayer(tempPinRef.current);
      }

      const tempIcon = L.divIcon({
        className: 'temp-click-pin',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%); pointer-events:none;">
            <div style="background:#0284c7; color:#fff; font-size:9px; font-weight:700; padding:1px 6px; border-radius:10px; white-space:nowrap; box-shadow:0 1px 4px rgba(0,0,0,0.3); border:1px solid #fff;">
              Titik Terpilih
            </div>
            <div style="font-size:22px; line-height:1; filter:drop-shadow(0 2px 4px rgba(0,0,0,0.4));">📍</div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -28],
      });

      const pin = L.marker([lat, lng], { icon: tempIcon }).addTo(map);
      tempPinRef.current = pin;

      const container = document.createElement('div');
      container.style.cssText = 'font-family:system-ui; min-width:195px; padding:2px;';

      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-weight:700; font-size:12px; margin-bottom:2px; color:#0f172a;';
      titleEl.textContent = '📍 Titik di Peta';
      container.appendChild(titleEl);

      const addrEl = document.createElement('div');
      addrEl.style.cssText = 'font-size:10px; color:#64748b; margin-bottom:4px; line-height:1.3;';
      addrEl.textContent = 'Mencari alamat...';
      container.appendChild(addrEl);

      const coordEl = document.createElement('div');
      coordEl.style.cssText = 'font-size:9px; color:#94a3b8; font-family:monospace; margin-bottom:8px;';
      coordEl.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      container.appendChild(coordEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText =
        'width:100%; font-size:11px; color:#ffffff; background:#0284c7; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; font-weight:700; box-shadow:0 1px 3px rgba(0,0,0,0.25); display:flex; align-items:center; justify-content:center; gap:6px; margin-bottom:5px;';
      btn.innerHTML = '<span>💾</span><span>Simpan Penanda Lokasi</span>';
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.on(btn, 'click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        handleOpenMarkerDialog(lat, lng);
      });
      container.appendChild(btn);

      // Quick Geofence Circle button in popup
      const gfBtn = document.createElement('button');
      gfBtn.type = 'button';
      gfBtn.style.cssText =
        'width:100%; font-size:10px; color:#7c3aed; background:#f5f3ff; border:1px solid #ddd6fe; border-radius:6px; padding:5px 8px; cursor:pointer; font-weight:600; display:flex; align-items:center; justify-content:center; gap:5px;';
      gfBtn.innerHTML = '<span>🛡️</span><span>Buat Geofence di Titik Ini</span>';
      L.DomEvent.disableClickPropagation(gfBtn);
      L.DomEvent.on(gfBtn, 'click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (tempPinRef.current) {
          map.removeLayer(tempPinRef.current);
          tempPinRef.current = null;
        }
        setGfInitialShape('circle');
        setGfInitialCenter({ lat, lng });
        setGfInitialPolygon(null);
        setGfDialogOpen(true);
      });
      container.appendChild(gfBtn);

      pin.bindPopup(container).openPopup();

      fetch(`/api/geocode?lat=${lat}&lng=${lng}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && (data.name || data.display_name)) {
            addrEl.textContent = data.name || data.display_name.split(',')[0];
          } else {
            addrEl.textContent = 'Alamat koordinat peta';
          }
        })
        .catch(() => {
          addrEl.textContent = 'Alamat koordinat peta';
        });
    });

    map.on('contextmenu', (e: L.LeafletMouseEvent) => {
      e.originalEvent.preventDefault();
      handleOpenMarkerDialog(e.latlng.lat, e.latlng.lng);
      toast.info('Menandai lokasi pada titik yang diklik...');
    });

    mapRef.current = map;

    // Ensure Leaflet recalculates container size after initial mount & layout shifts (e.g. DashboardStats)
    const t1 = setTimeout(() => safeInvalidateSize(map), 100);
    const t2 = setTimeout(() => safeInvalidateSize(map), 350);
    const resizeObserver = new ResizeObserver(() => {
      safeInvalidateSize(map);
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      resizeObserver.disconnect();
      safeRemoveMap(map);
      mapRef.current = null;
      // Layers belonged to the removed map; reset so they are re-created on the new map
      markersRef.current.clear();
      polylinesRef.current.clear();
      historyMarkersRef.current = [];
      geofenceLayersRef.current.clear();
      customMapMarkersRef.current.clear();
      drawPreviewGroupRef.current = null;
      tempPinRef.current = null;
      initialFitDoneRef.current = false;
    };
  }, [handleOpenMarkerDialog, setGeofenceDrawMode]);

  // Render live polygon drawing preview on main map
  useEffect(() => {
    const lg = drawPreviewGroupRef.current;
    if (!lg) return;
    lg.clearLayers();

    if (!geofenceDrawMode?.active || geofenceDrawMode.shape !== 'polygon') return;

    if (drawnPolygonPts.length >= 3) {
      L.polygon(drawnPolygonPts, {
        color: '#8b5cf6',
        fillColor: '#8b5cf6',
        fillOpacity: 0.25,
        weight: 2.5,
      }).addTo(lg);
    } else if (drawnPolygonPts.length === 2) {
      L.polyline(drawnPolygonPts, {
        color: '#8b5cf6',
        weight: 2.5,
        dashArray: '5, 5',
      }).addTo(lg);
    }

    drawnPolygonPts.forEach((pt, idx) => {
      const vIcon = L.divIcon({
        className: 'main-map-polygon-vertex',
        html: `<div style="width:22px;height:22px;border-radius:50%;background:#8b5cf6;color:#fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);transform:translate(-50%,-50%);">${
          idx + 1
        }</div>`,
        iconSize: [0, 0],
      });
      L.marker(pt, { icon: vIcon }).addTo(lg);
    });
  }, [drawnPolygonPts, geofenceDrawMode]);

  // Auto-center or fitBounds on initial load
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map) || initialFitDoneRef.current) return;

    const devicesWithCoords = devices.filter(
      (d) => d.lastLatitude !== null && d.lastLongitude !== null
    );

    if (devicesWithCoords.length > 0) {
      if (devicesWithCoords.length === 1) {
        safeSetView(
          map,
          [devicesWithCoords[0].lastLatitude!, devicesWithCoords[0].lastLongitude!],
          13,
          { animate: false }
        );
      } else {
        const bounds = L.latLngBounds(
          devicesWithCoords.map((d) => [d.lastLatitude!, d.lastLongitude!])
        );
        safeFitBounds(map, bounds, { padding: [50, 50], maxZoom: 15, animate: false });
      }
      initialFitDoneRef.current = true;
    }
  }, [devices]);

  // Update markers when devices change
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;

    const currentMarkerIds = new Set<string>();

    devices.forEach((device) => {
      if (device.lastLatitude === null || device.lastLongitude === null) return;

      currentMarkerIds.add(device.id);

      const icon = getDeviceIcon(device.type, device.status, device.iconColor, device.name);
      const position: L.LatLngExpression = [device.lastLatitude, device.lastLongitude];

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

      const popupContent = `
        <div style="min-width: 185px; font-family: system-ui;">
          <div style="font-weight: 600; font-size: 14px; margin-bottom: 4px;">${device.name}</div>
          <div style="font-size: 12px; color: #666;">Kecepatan: ${Math.round(device.lastSpeed)} km/h</div>
          <div style="font-size: 12px; color: #666;">Baterai: ${device.batteryLevel}%</div>
          <div style="font-size: 12px; color: #666;">Status: ${device.status}</div>
          <div style="font-size: 11px; color: #888; margin-top: 4px; padding-top: 4px; border-top: 1px solid #e5e7eb;">
            Last Update: <span style="color: #334155; font-weight: 500;">${lastUpdateStr}</span>
          </div>
        </div>
      `;

      if (markersRef.current.has(device.id)) {
        const marker = markersRef.current.get(device.id)!;
        marker.setLatLng(position);
        marker.setIcon(icon);
        marker.setPopupContent(popupContent);
      } else {
        const marker = L.marker(position, { icon }).addTo(map);
        marker.bindPopup(popupContent);
        marker.on('click', () => selectDevice(device.id));
        markersRef.current.set(device.id, marker);
      }
    });

    markersRef.current.forEach((marker, id) => {
      if (!currentMarkerIds.has(id)) {
        map.removeLayer(marker);
        markersRef.current.delete(id);
      }
    });
  }, [devices, selectDevice]);

  // Handle selected device - fly to it
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map) || !selectedDeviceId) return;

    const device = devices.find((d) => d.id === selectedDeviceId);
    if (device && device.lastLatitude !== null && device.lastLongitude !== null) {
      safeFlyTo(map, [device.lastLatitude, device.lastLongitude], 14, { duration: 1 });
    }
  }, [selectedDeviceId, devices]);

  // Draw location history trail for selected device
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;

    polylinesRef.current.forEach((polyline) => map.removeLayer(polyline));
    polylinesRef.current.clear();
    historyMarkersRef.current.forEach((marker) => map.removeLayer(marker));
    historyMarkersRef.current = [];

    if (!selectedDeviceId || locationHistory.length === 0) return;

    const sortedHistory = [...locationHistory].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const latlngs: [number, number][] = sortedHistory.map((loc) => [
      loc.latitude,
      loc.longitude,
    ]);

    if (latlngs.length > 1) {
      const glowPolyline = L.polyline(latlngs, {
        color: '#60a5fa',
        weight: 8,
        opacity: 0.35,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      const polyline = L.polyline(latlngs, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      polylinesRef.current.set(selectedDeviceId + '-glow', glowPolyline);
      polylinesRef.current.set(selectedDeviceId, polyline);

      const startPt = sortedHistory[0];
      const startIcon = L.divIcon({
        className: 'main-map-start-flag',
        html: `
          <div style="transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center;">
            <div style="background: #16a34a; color: #fff; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.35); white-space: nowrap;">
              START
            </div>
            <div style="font-size: 18px; line-height: 1;">🟢</div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      const startMarker = L.marker([startPt.latitude, startPt.longitude], { icon: startIcon })
        .addTo(map)
        .bindPopup(
          `<b>Titik Awal Rute</b><br/>Waktu: ${new Date(startPt.timestamp).toLocaleTimeString('id-ID')}`
        );
      historyMarkersRef.current.push(startMarker);

      const endPt = sortedHistory[sortedHistory.length - 1];
      const endIcon = L.divIcon({
        className: 'main-map-end-flag',
        html: `
          <div style="transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center;">
            <div style="background: #dc2626; color: #fff; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.35); white-space: nowrap;">
              FINISH
            </div>
            <div style="font-size: 18px; line-height: 1;">🏁</div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      const endMarker = L.marker([endPt.latitude, endPt.longitude], { icon: endIcon })
        .addTo(map)
        .bindPopup(
          `<b>Posisi Terkini Rute</b><br/>Waktu: ${new Date(endPt.timestamp).toLocaleTimeString('id-ID')}`
        );
      historyMarkersRef.current.push(endMarker);

      safeFitBounds(map, polyline.getBounds(), { padding: [60, 60], maxZoom: 16 });
    }
  }, [selectedDeviceId, locationHistory]);

  // Draw geofences (Both Poligon and Lingkaran!)
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;

    geofenceLayersRef.current.forEach((layer) => map.removeLayer(layer));
    geofenceLayersRef.current.clear();

    if (!showGeofences) return;

    geofences.forEach((geofence) => {
      const isPolygon =
        geofence.shape === 'polygon' &&
        Array.isArray(geofence.coordinates) &&
        geofence.coordinates.length >= 3;

      const baseColor = geofence.color || (isPolygon ? '#8b5cf6' : '#ef4444');
      const strokeColor = geofence.active ? baseColor : '#9ca3af';

      let layer: L.Circle | L.Polygon;

      if (isPolygon && geofence.coordinates) {
        layer = L.polygon(geofence.coordinates, {
          color: strokeColor,
          fillColor: strokeColor,
          fillOpacity: geofence.active ? 0.18 : 0.05,
          weight: 2.5,
          dashArray: geofence.active ? undefined : '6, 6',
        }).addTo(map);
      } else {
        layer = L.circle([geofence.latitude, geofence.longitude], {
          radius: geofence.radius,
          color: strokeColor,
          fillColor: strokeColor,
          fillOpacity: geofence.active ? 0.14 : 0.05,
          weight: 2.5,
          dashArray: geofence.active ? undefined : '6, 6',
        }).addTo(map);
      }

      // Build interactive popup for Geofence
      const popupEl = document.createElement('div');
      popupEl.style.cssText = 'font-family:system-ui; min-width:190px; padding:2px;';

      const badgeLabel = isPolygon
        ? `Poligon (${geofence.coordinates?.length || 0} titik)`
        : `Lingkaran (${geofence.radius}m)`;

      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
          <strong style="font-size:13px;color:#0f172a;">${geofence.name}</strong>
          <span style="font-size:10px;padding:1px 6px;border-radius:10px;font-weight:700;background:${
            geofence.active ? '#dcfce7' : '#f1f5f9'
          };color:${geofence.active ? '#15803d' : '#64748b'};">
            ${geofence.active ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>
        <div style="font-size:11px;color:#475569;margin-bottom:2px;">Bentuk: <b>${badgeLabel}</b></div>
        <div style="font-size:11px;color:#475569;margin-bottom:2px;">Pemicu: <b>${geofence.type}</b></div>
        ${
          geofence.device
            ? `<div style="font-size:11px;color:#059669;margin-bottom:2px;">🚗 Perangkat: <b>${geofence.device.name}</b></div>`
            : ''
        }
        ${
          geofence.fleet
            ? `<div style="font-size:11px;color:#2563eb;margin-bottom:4px;">🏢 Armada: <b>${geofence.fleet.name}</b></div>`
            : ''
        }
      `;

      const actionRow = document.createElement('div');
      actionRow.style.cssText =
        'display:flex;gap:6px;margin-top:6px;padding-top:6px;border-top:1px solid #e2e8f0;';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.style.cssText = `flex:1;font-size:10px;padding:4px 8px;border-radius:5px;border:1px solid #cbd5e1;background:#f8fafc;cursor:pointer;font-weight:600;color:#334155;`;
      toggleBtn.textContent = geofence.active ? 'Nonaktifkan' : 'Aktifkan';
      L.DomEvent.disableClickPropagation(toggleBtn);
      L.DomEvent.on(toggleBtn, 'click', async (ev) => {
        L.DomEvent.stopPropagation(ev);
        try {
          const res = await fetch(`/api/geofences/${geofence.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active: !geofence.active }),
          });
          if (res.ok) {
            const updated = await res.json();
            updateGeofence(updated);
            toast.success(
              `Geofence "${geofence.name}" ${!geofence.active ? 'diaktifkan' : 'dinonaktifkan'}`
            );
          }
        } catch {
          toast.error('Gagal mengubah status geofence');
        }
      });
      actionRow.appendChild(toggleBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.style.cssText =
        'font-size:10px;padding:4px 8px;border-radius:5px;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;cursor:pointer;font-weight:600;';
      delBtn.textContent = 'Hapus';
      L.DomEvent.disableClickPropagation(delBtn);
      L.DomEvent.on(delBtn, 'click', async (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (!confirm(`Hapus geofence "${geofence.name}"?`)) return;
        try {
          const res = await fetch(`/api/geofences/${geofence.id}`, { method: 'DELETE' });
          if (res.ok) {
            deleteGeofence(geofence.id);
            toast.success(`Geofence "${geofence.name}" dihapus`);
          }
        } catch {
          toast.error('Gagal menghapus geofence');
        }
      });
      actionRow.appendChild(delBtn);

      popupEl.appendChild(actionRow);
      layer.bindPopup(popupEl);

      geofenceLayersRef.current.set(geofence.id, layer);
    });
  }, [geofences, showGeofences, updateGeofence, deleteGeofence]);

  // Focus/flyTo when focusedGeofenceId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map) || !focusedGeofenceId) return;

    const layer = geofenceLayersRef.current.get(focusedGeofenceId);
    if (layer) {
      const bounds = layer.getBounds();
      safeFitBounds(map, bounds, { padding: [60, 60], maxZoom: 15 });
      layer.openPopup();
    } else {
      const g = geofences.find((item) => item.id === focusedGeofenceId);
      if (g) {
        safeFlyTo(map, [g.latitude, g.longitude], 14, { duration: 0.8 });
      }
    }
    setFocusedGeofenceId(null);
  }, [focusedGeofenceId, geofences, setFocusedGeofenceId]);

  const handleRealtimeUpdate = useCallback((updates: RealtimePosition[]) => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;

    updates.forEach((update) => {
      const marker = markersRef.current.get(update.deviceId);
      if (marker && (marker as unknown as { _map?: L.Map | null })._map === map) {
        marker.setLatLng([update.latitude, update.longitude]);
      }
    });
  }, []);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__mapRealtimeHandler = handleRealtimeUpdate;
    return () => {
      delete (window as unknown as Record<string, unknown>).__mapRealtimeHandler;
    };
  }, [handleRealtimeUpdate]);

  // Render Saved Database Markers on the Map
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;

    customMapMarkersRef.current.forEach((marker) => map.removeLayer(marker));
    customMapMarkersRef.current.clear();

    if (!showMarkers) return;

    markers.forEach((m) => {
      const markerIcon = L.divIcon({
        className: 'custom-saved-map-marker',
        html: `
          <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%); cursor:pointer;">
            <div style="background:${m.color}; color:#fff; font-size:10px; font-weight:700; padding:2px 8px; border-radius:12px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.35); border:1px solid #fff; margin-bottom:2px;">
              ${m.name}
            </div>
            <div style="width:30px; height:30px; background:#ffffff; border:3px solid ${m.color}; border-radius:50%; box-shadow:0 3px 10px rgba(0,0,0,0.3); display:flex; align-items:center; justify-content:center; font-size:16px;">
              ${m.icon || '📍'}
            </div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -36],
      });

      const marker = L.marker([m.latitude, m.longitude], { icon: markerIcon }).addTo(map);

      const popupContainer = document.createElement('div');
      popupContainer.style.cssText = 'font-family:system-ui; min-width:185px; padding:2px;';

      const header = document.createElement('div');
      header.style.cssText = 'display:flex; align-items:center; gap:6px; margin-bottom:4px;';
      header.innerHTML = `<span style="font-size:18px;">${m.icon || '📍'}</span><strong style="font-size:13px; color:#0f172a;">${m.name}</strong>`;
      popupContainer.appendChild(header);

      if (m.description) {
        const desc = document.createElement('p');
        desc.style.cssText =
          'font-size:11px; color:#475569; margin:2px 0 6px 0; line-height:1.3;';
        desc.textContent = m.description;
        popupContainer.appendChild(desc);
      }

      const coordEl = document.createElement('div');
      coordEl.style.cssText =
        'font-size:10px; color:#94a3b8; font-family:monospace; margin-bottom:8px;';
      coordEl.textContent = `${m.latitude.toFixed(5)}, ${m.longitude.toFixed(5)}`;
      popupContainer.appendChild(coordEl);

      const btnRow = document.createElement('div');
      btnRow.style.cssText =
        'display:flex; justify-content:space-between; gap:6px; border-top:1px solid #e2e8f0; padding-top:6px;';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.style.cssText =
        'font-size:11px; color:#ef4444; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; padding:4px 8px; cursor:pointer; font-weight:600;';
      delBtn.innerHTML = '🗑️ Hapus';
      L.DomEvent.disableClickPropagation(delBtn);
      L.DomEvent.disableScrollPropagation(delBtn);
      L.DomEvent.on(delBtn, 'click', async (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (!confirm(`Hapus penanda "${m.name}"?`)) return;
        try {
          const res = await fetch(`/api/markers/${m.id}`, { method: 'DELETE' });
          if (res.ok) {
            deleteMarker(m.id);
            toast.success(`Penanda "${m.name}" berhasil dihapus`);
          }
        } catch {
          toast.error('Gagal menghapus penanda');
        }
      });
      btnRow.appendChild(delBtn);

      const routeBtn = document.createElement('button');
      routeBtn.type = 'button';
      routeBtn.style.cssText =
        'font-size:11px; color:#0284c7; background:#f0f9ff; border:1px solid #bae6fd; border-radius:4px; padding:4px 8px; cursor:pointer; font-weight:600;';
      routeBtn.innerHTML = '🧭 Buat Rute';
      L.DomEvent.disableClickPropagation(routeBtn);
      L.DomEvent.disableScrollPropagation(routeBtn);
      L.DomEvent.on(routeBtn, 'click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPendingRouteTarget({ name: m.name, lat: m.latitude, lng: m.longitude });
        setActiveNavTab('route');
        toast.info(`Membuka rute ke ${m.name}`);
      });
      btnRow.appendChild(routeBtn);

      popupContainer.appendChild(btnRow);
      marker.bindPopup(popupContainer);

      customMapMarkersRef.current.set(m.id, marker);
    });
  }, [markers, showMarkers, deleteMarker, setActiveNavTab, setPendingRouteTarget]);

  const isRegularUser = currentUser?.role === 'user';

  return (
    <div className="relative w-full h-full isolate z-0 overflow-hidden">
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Map overlay info */}
      <div className="absolute top-3 left-3 z-[400] bg-background/90 backdrop-blur-sm rounded-lg px-3 py-2 shadow-md border">
        <p className="text-xs text-muted-foreground font-medium">
          🗺️ Monitoring Realtime — {devices.filter((d) => d.lastLatitude !== null).length}{' '}
          Perangkat · {geofences.filter((g) => g.active).length} Geofence Aktif
        </p>
      </div>

      {/* Floating Toolbar: Bottom on mobile, Top-Right on desktop */}
      <div className="absolute bottom-3 left-2 right-14 md:bottom-auto md:left-auto md:top-3 md:right-3 z-[400] flex items-center gap-1.5 overflow-x-auto md:flex-wrap justify-start md:justify-end bg-background/90 md:bg-transparent backdrop-blur-md md:backdrop-blur-none p-1.5 md:p-0 rounded-xl md:rounded-none border md:border-0 shadow-lg md:shadow-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:shrink-0">
        <Button
          size="sm"
          variant={
            geofenceDrawMode?.active && geofenceDrawMode.shape === 'polygon'
              ? 'default'
              : 'outline'
          }
          onClick={() => {
            if (geofenceDrawMode?.active && geofenceDrawMode.shape === 'polygon') {
              setGeofenceDrawMode(null);
            } else {
              setIsMarkingMode(false);
              setGeofenceDrawMode({ active: true, shape: 'polygon' });
              toast.info('Klik minimal 3 titik di peta untuk menggambar Geofence Poligon');
            }
          }}
          className={`h-8 text-xs font-semibold gap-1.5 shadow-md backdrop-blur-sm ${
            geofenceDrawMode?.active && geofenceDrawMode.shape === 'polygon'
              ? 'bg-violet-600 hover:bg-violet-700 text-white'
              : 'bg-background/90 text-foreground hover:bg-background'
          }`}
        >
          <Hexagon className="w-3.5 h-3.5 text-violet-500" />
          <span>Poligon</span>
        </Button>

        <Button
          size="sm"
          variant={
            geofenceDrawMode?.active && geofenceDrawMode.shape === 'circle'
              ? 'default'
              : 'outline'
          }
          onClick={() => {
            if (geofenceDrawMode?.active && geofenceDrawMode.shape === 'circle') {
              setGeofenceDrawMode(null);
            } else {
              setIsMarkingMode(false);
              setGeofenceDrawMode({ active: true, shape: 'circle' });
              toast.info('Klik titik pusat di peta untuk membuat Geofence Lingkaran');
            }
          }}
          className={`h-8 text-xs font-semibold gap-1.5 shadow-md backdrop-blur-sm ${
            geofenceDrawMode?.active && geofenceDrawMode.shape === 'circle'
              ? 'bg-rose-600 hover:bg-rose-700 text-white'
              : 'bg-background/90 text-foreground hover:bg-background'
          }`}
        >
          <CircleIcon className="w-3.5 h-3.5 text-rose-500" />
          <span>Lingkaran</span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowGeofences(!showGeofences)}
          className={`h-8 text-xs gap-1.5 shadow-md bg-background/90 backdrop-blur-sm ${
            !showGeofences ? 'text-muted-foreground opacity-60' : 'text-foreground'
          }`}
          title={showGeofences ? 'Sembunyikan Zona Geofence' : 'Tampilkan Zona Geofence'}
        >
          {showGeofences ? (
            <Eye className="w-3.5 h-3.5 text-violet-500" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Geofence ({geofences.length})</span>
        </Button>

        <Button
          size="sm"
          variant={isMarkingMode ? 'default' : 'outline'}
          onClick={() => {
            setGeofenceDrawMode(null);
            setIsMarkingMode(!isMarkingMode);
            if (!isMarkingMode) {
              toast.info('Mode Penanda Aktif: Klik pada titik peta mana saja');
            }
          }}
          className={`h-8 text-xs font-semibold gap-1.5 shadow-md backdrop-blur-sm transition-all ${
            isMarkingMode
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white animate-pulse'
              : 'bg-background/90 text-foreground hover:bg-background'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 text-emerald-500" />
          <span className="hidden sm:inline">
            {isMarkingMode ? 'Batalkan Tandai' : 'Tandai Peta'}
          </span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowMarkers(!showMarkers)}
          className={`h-8 text-xs gap-1.5 shadow-md bg-background/90 backdrop-blur-sm ${
            !showMarkers ? 'text-muted-foreground opacity-60' : 'text-foreground'
          }`}
          title={showMarkers ? 'Sembunyikan Penanda' : 'Tampilkan Penanda'}
        >
          {showMarkers ? (
            <Eye className="w-3.5 h-3.5 text-sky-500" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Penanda ({markers.length})</span>
        </Button>
      </div>

      {/* Geofence Polygon / Circle Drawing Banner */}
      {geofenceDrawMode?.active && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[400] bg-violet-700 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-xl flex items-center gap-2.5 flex-wrap justify-center">
          {geofenceDrawMode.shape === 'polygon' ? (
            <>
              <Hexagon className="w-4 h-4 shrink-0" />
              <span>
                Gambar Poligon: {drawnPolygonPts.length} titik dipilih (min. 3 titik)
              </span>
              {drawnPolygonPts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDrawnPolygonPts((prev) => prev.slice(0, -1))}
                  className="bg-violet-800 hover:bg-violet-900 rounded-full px-2.5 py-0.5 text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Undo
                </button>
              )}
              {drawnPolygonPts.length >= 3 && (
                <button
                  type="button"
                  onClick={() => {
                    const pts = [...drawnPolygonPts];
                    const defDev = geofenceDrawMode.defaultDeviceId || null;
                    const defFleet = geofenceDrawMode.defaultFleetId || null;
                    setGfInitialShape('polygon');
                    setGfInitialPolygon(pts);
                    setGfInitialCenter({ lat: pts[0][0], lng: pts[0][1] });
                    setGfDefaultDeviceId(defDev);
                    setGfDefaultFleetId(defFleet);
                    setGfDialogOpen(true);
                    setGeofenceDrawMode(null);
                  }}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-full px-3 py-0.5 text-[11px] font-bold flex items-center gap-1 shadow-sm cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Selesai & Simpan
                </button>
              )}
            </>
          ) : (
            <>
              <CircleIcon className="w-4 h-4 shrink-0" />
              <span>Klik pada titik peta untuk menentukan pusat Geofence Lingkaran</span>
            </>
          )}
          <button
            type="button"
            onClick={() => setGeofenceDrawMode(null)}
            className="bg-violet-900/80 hover:bg-violet-950 rounded-full px-2 py-0.5 text-[10px] cursor-pointer"
          >
            ✕ Batal
          </button>
        </div>
      )}

      {/* Marking mode guidance banner */}
      {isMarkingMode && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[400] bg-emerald-600 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-xl flex items-center gap-2 animate-bounce">
          <MapPin className="w-4 h-4" />
          <span>Klik pada area peta untuk menandai lokasi</span>
          <button
            onClick={() => setIsMarkingMode(false)}
            className="ml-2 bg-emerald-700 hover:bg-emerald-800 rounded-full px-2 py-0.5 text-[10px]"
          >
            ✕ Batal
          </button>
        </div>
      )}

      {/* Add Marker Dialog */}
      <AddMarkerDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialCoords={selectedCoords}
      />

      {/* Create / Edit Geofence Dialog */}
      <GeofenceDialog
        open={gfDialogOpen}
        onOpenChange={setGfDialogOpen}
        initialShape={gfInitialShape}
        initialCenter={gfInitialCenter}
        initialPolygonCoords={gfInitialPolygon}
        defaultDeviceId={gfDefaultDeviceId}
        defaultFleetId={gfDefaultFleetId}
      />

      {/* Notice for regular users with no assigned devices */}
      {isRegularUser && devices.length === 0 && (
        <div className="absolute inset-0 z-[1000] flex items-center justify-center p-4 bg-background/40 backdrop-blur-[2px] pointer-events-none">
          <div className="bg-background/95 border shadow-xl rounded-2xl p-6 max-w-sm text-center pointer-events-auto space-y-3">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">Tidak Ada Perangkat Aktif</h3>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                Secara default semua perangkat GPS adalah milik{' '}
                <strong>Superuser / Admin</strong>. Peta pelacakan akan menampilkan kendaraan
                setelah administrator menugaskan perangkat ke akun Anda.
              </p>
            </div>
            <div className="text-[11px] text-muted-foreground/80 bg-muted/40 rounded-lg py-2 px-3 border border-dashed">
              Silakan hubungi Administrator untuk menambahkan tugas / unit kendaraan.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
