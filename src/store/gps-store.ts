import { create } from 'zustand';

export interface DeviceUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Device {
  id: string;
  name: string;
  model?: string | null;
  type: string;
  status: string;
  iconColor: string;
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastSpeed: number;
  lastHeading: number;
  batteryLevel: number;
  phoneNumber: string | null;
  imei: string | null;
  notes: string | null;
  userId: string | null;
  fleetId?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: DeviceUser;
  fleet?: { id: string; name: string; color: string } | null;
  geofences?: Geofence[];
  _count?: { alerts: number; geofences?: number };
}

export interface LocationRecord {
  id: string;
  deviceId: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  altitude: number;
  batteryLevel: number;
  accuracy: number;
  timestamp: string;
}

export interface Geofence {
  id: string;
  name: string;
  shape: 'circle' | 'polygon';
  deviceId: string | null;
  fleetId?: string | null;
  latitude: number;
  longitude: number;
  radius: number;
  coordinates?: Array<[number, number]> | null;
  color: string;
  type: string;
  active: boolean;
  createdAt: string;
  device?: { id: string; name: string; type: string } | null;
  fleet?: { id: string; name: string; color: string } | null;
}

export interface MapMarkerItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  latitude: number;
  longitude: number;
  color: string;
  icon: string;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; role: string };
}

export interface Alert {
  id: string;
  deviceId: string;
  geofenceId: string | null;
  type: string;
  message: string;
  read: boolean;
  createdAt: string;
  device?: { name: string; type: string; iconColor: string };
}

export interface DashboardStats {
  totalDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  idleDevices: number;
  totalAlerts: number;
  unreadAlerts: number;
  devicesByType: Record<string, number>;
  recentAlerts: Alert[];
  avgSpeed: number;
}

export interface RealtimePosition {
  deviceId: string;
  imei?: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  batteryLevel: number;
  timestamp?: string | Date;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface GeofenceDrawMode {
  active: boolean;
  shape: 'circle' | 'polygon';
  defaultDeviceId?: string | null;
  defaultFleetId?: string | null;
}

interface GPSStore {
  // Auth
  isAuthenticated: boolean;
  setIsAuthenticated: (auth: boolean) => void;
  currentUser: CurrentUser | null;
  setCurrentUser: (user: CurrentUser | null) => void;
  logout: () => void;

  // Navigation
  activeNavTab: 'monitor' | 'report' | 'route' | 'device' | 'account' | 'roles' | 'fleet' | 'server-logs';
  setActiveNavTab: (tab: 'monitor' | 'report' | 'route' | 'device' | 'account' | 'roles' | 'fleet' | 'server-logs') => void;

  // Devices
  devices: Device[];
  selectedDeviceId: string | null;
  setDevices: (devices: Device[]) => void;
  selectDevice: (id: string | null) => void;
  updateDevicePosition: (update: RealtimePosition) => void;

  // Dashboard
  stats: DashboardStats | null;
  setStats: (stats: DashboardStats) => void;

  // Alerts
  alerts: Alert[];
  unreadCount: number;
  setAlerts: (alerts: Alert[], unreadCount: number) => void;

  // Location History
  locationHistory: LocationRecord[];
  setLocationHistory: (history: LocationRecord[]) => void;

  // Geofences
  geofences: Geofence[];
  setGeofences: (geofences: Geofence[]) => void;
  addGeofence: (geofence: Geofence) => void;
  updateGeofence: (geofence: Geofence) => void;
  deleteGeofence: (id: string) => void;
  focusedGeofenceId: string | null;
  setFocusedGeofenceId: (id: string | null) => void;
  geofenceDrawMode: GeofenceDrawMode | null;
  setGeofenceDrawMode: (mode: GeofenceDrawMode | null) => void;

  // Map Markers
  markers: MapMarkerItem[];
  setMarkers: (markers: MapMarkerItem[]) => void;
  addMarker: (marker: MapMarkerItem) => void;
  deleteMarker: (id: string) => void;

  // Pending target for routing navigation
  pendingRouteTarget: { name: string; lat: number; lng: number } | null;
  setPendingRouteTarget: (target: { name: string; lat: number; lng: number } | null) => void;

  // UI state
  sidebarTab: 'devices' | 'alerts' | 'geofences' | 'markers' | 'add-device';
  setSidebarTab: (tab: 'devices' | 'alerts' | 'geofences' | 'markers' | 'add-device') => void;
  showDeviceDetail: boolean;
  setShowDeviceDetail: (show: boolean) => void;
  simulationEnabled: boolean;
  setSimulationEnabled: (enabled: boolean) => void;
}

export const useGPSStore = create<GPSStore>((set) => ({
  // Auth
  isAuthenticated: false,
  setIsAuthenticated: (auth) => set({ isAuthenticated: auth }),
  currentUser: null,
  setCurrentUser: (user) => set({ currentUser: user }),
  logout: () => set({
    isAuthenticated: false,
    currentUser: null,
    activeNavTab: 'monitor',
    devices: [],
    selectedDeviceId: null,
    stats: null,
    alerts: [],
    unreadCount: 0,
    locationHistory: [],
    geofences: [],
    focusedGeofenceId: null,
    geofenceDrawMode: null,
    markers: [],
    pendingRouteTarget: null,
    sidebarTab: 'devices',
    showDeviceDetail: false,
  }),

  // Navigation
  activeNavTab: 'monitor',
  setActiveNavTab: (tab) => set({ activeNavTab: tab }),

  // Devices
  devices: [],
  selectedDeviceId: null,
  setDevices: (devices) => set({ devices }),
  selectDevice: (id) => set({ selectedDeviceId: id, showDeviceDetail: false }),
  updateDevicePosition: (update) =>
    set((state) => ({
      devices: state.devices.map((d) =>
        d.id === update.deviceId || (update.imei && d.imei === update.imei)
          ? {
              ...d,
              lastLatitude: update.latitude,
              lastLongitude: update.longitude,
              lastSpeed: update.speed,
              lastHeading: update.heading,
              batteryLevel: update.batteryLevel,
              status: update.speed > 2 ? 'online' : 'idle',
              updatedAt: update.timestamp
                ? new Date(update.timestamp).toISOString()
                : new Date().toISOString(),
            }
          : d
      ),
    })),

  // Dashboard
  stats: null,
  setStats: (stats) => set({ stats }),

  // Alerts
  alerts: [],
  unreadCount: 0,
  setAlerts: (alerts, unreadCount) => set({ alerts, unreadCount }),

  // Location History
  locationHistory: [],
  setLocationHistory: (history) => set({ locationHistory: history }),

  // Geofences
  geofences: [],
  setGeofences: (geofences) => set({ geofences }),
  addGeofence: (geofence) => set((state) => ({ geofences: [geofence, ...state.geofences] })),
  updateGeofence: (geofence) =>
    set((state) => ({
      geofences: state.geofences.map((g) => (g.id === geofence.id ? geofence : g)),
    })),
  deleteGeofence: (id) =>
    set((state) => ({
      geofences: state.geofences.filter((g) => g.id !== id),
    })),
  focusedGeofenceId: null,
  setFocusedGeofenceId: (id) => set({ focusedGeofenceId: id }),
  geofenceDrawMode: null,
  setGeofenceDrawMode: (mode) => set({ geofenceDrawMode: mode }),

  // Map Markers
  markers: [],
  setMarkers: (markers) => set({ markers }),
  addMarker: (marker) => set((state) => ({ markers: [marker, ...state.markers] })),
  deleteMarker: (id) => set((state) => ({ markers: state.markers.filter((m) => m.id !== id) })),

  // Pending target for routing navigation
  pendingRouteTarget: null,
  setPendingRouteTarget: (target) => set({ pendingRouteTarget: target }),

  // UI state
  sidebarTab: 'devices',
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  showDeviceDetail: false,
  setShowDeviceDetail: (show) => set({ showDeviceDetail: show }),
  simulationEnabled: true,
  setSimulationEnabled: (enabled) => set({ simulationEnabled: enabled }),
}));
