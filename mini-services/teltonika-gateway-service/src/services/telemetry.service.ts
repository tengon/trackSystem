/**
 * Telemetry Persistence & Alert Event Service
 */

import { PrismaClient } from '@prisma/client';
import { Server as SocketServer } from 'socket.io';
import { NormalizedTelemetry } from '../normalizers/telemetry.normalizer';
import { ResolvedDevice } from './device.service';

const db = new PrismaClient();

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isPointInPolygon(lat: number, lng: number, polygon: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0],
      yi = polygon[i][1];
    const xj = polygon[j][0],
      yj = polygon[j][1];

    const intersect =
      yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export class TelemetryService {
  private lastZoneState = new Map<string, boolean>();

  /**
   * Persists normalized telemetry to DB & triggers realtime alerts / WebSocket broadcast
   */
  async processTelemetry(
    device: ResolvedDevice,
    telemetry: NormalizedTelemetry,
    ioServer: SocketServer
  ) {
    const status = telemetry.telemetry.movement ? 'online' : 'idle';
    const batteryLevel = telemetry.telemetry.backupBatteryPercent ?? 100;

    // Update current Device state
    const updatedDevice = await db.device.update({
      where: { id: device.id },
      data: {
        status,
        lastLatitude: telemetry.gps.latitude,
        lastLongitude: telemetry.gps.longitude,
        lastSpeed: telemetry.gps.speed,
        lastHeading: telemetry.gps.angle,
        batteryLevel,
        updatedAt: new Date(),
      },
    });

    // Insert LocationRecord history
    await db.locationRecord.create({
      data: {
        deviceId: device.id,
        latitude: telemetry.gps.latitude,
        longitude: telemetry.gps.longitude,
        speed: telemetry.gps.speed,
        heading: telemetry.gps.angle,
        altitude: telemetry.gps.altitude,
        batteryLevel,
        accuracy: telemetry.gps.accuracy,
        timestamp: telemetry.timestamp,
      },
    });

    // Evaluate active Circle & Polygon Geofences for this device or its fleet
    try {
      const activeGeofences = await db.$queryRawUnsafe<
        Array<{
          id: string;
          name: string;
          shape: string | null;
          latitude: number;
          longitude: number;
          radius: number;
          coordinates: unknown;
          type: string;
          active: boolean;
        }>
      >(
        updatedDevice.fleetId
          ? `SELECT "id", "name", "shape", "latitude", "longitude", "radius", "coordinates", "type", "active"
             FROM "Geofence"
             WHERE "active" = true AND ("deviceId" = $1 OR "fleetId" = $2)`
          : `SELECT "id", "name", "shape", "latitude", "longitude", "radius", "coordinates", "type", "active"
             FROM "Geofence"
             WHERE "active" = true AND "deviceId" = $1`,
        ...(updatedDevice.fleetId ? [device.id, updatedDevice.fleetId] : [device.id])
      );

      for (const gf of activeGeofences) {
        let isInside = false;
        if (
          gf.shape === 'polygon' &&
          Array.isArray(gf.coordinates) &&
          gf.coordinates.length >= 3
        ) {
          isInside = isPointInPolygon(
            telemetry.gps.latitude,
            telemetry.gps.longitude,
            gf.coordinates as Array<[number, number]>
          );
        } else {
          const dist = haversineMeters(
            telemetry.gps.latitude,
            telemetry.gps.longitude,
            gf.latitude,
            gf.longitude
          );
          isInside = dist <= gf.radius;
        }

        const stateKey = `${device.id}:${gf.id}`;
        const prevInside = this.lastZoneState.get(stateKey);
        this.lastZoneState.set(stateKey, isInside);

        if (prevInside !== undefined && prevInside !== isInside) {
          const shapeName = gf.shape === 'polygon' ? 'Poligon' : 'Lingkaran';
          if (isInside && (gf.type === 'enter' || gf.type === 'both')) {
            await db.alert.create({
              data: {
                deviceId: device.id,
                geofenceId: gf.id,
                type: 'geofence_enter',
                message: `[GEOFENCE ${shapeName.toUpperCase()}] ${updatedDevice.name} memasuki zona "${gf.name}"`,
                read: false,
              },
            });
          } else if (!isInside && (gf.type === 'exit' || gf.type === 'both')) {
            await db.alert.create({
              data: {
                deviceId: device.id,
                geofenceId: gf.id,
                type: 'geofence_exit',
                message: `[GEOFENCE ${shapeName.toUpperCase()}] ${updatedDevice.name} keluar dari zona "${gf.name}"`,
                read: false,
              },
            });
          }
        }
      }
    } catch (gfErr) {
      console.warn('[TelemetryService] Geofence evaluation warning:', gfErr);
    }

    // Check & Generate Alerts based on Teltonika priority and alarm events
    if (telemetry.priority === 2 || telemetry.alarmEvent?.type === 'sos') {
      await db.alert.create({
        data: {
          deviceId: device.id,
          type: 'sos',
          message: `[TELTONIKA SOS] Tombol Darurat ditekan pada ${updatedDevice.name} (${device.model || 'Teltonika'}) (IMEI: ${device.imei})`,
          read: false,
        },
      });
    } else if (telemetry.alarmEvent) {
      await db.alert.create({
        data: {
          deviceId: device.id,
          type: telemetry.alarmEvent.type,
          message: `[TELTONIKA EVENT] ${telemetry.alarmEvent.label} pada ${updatedDevice.name} (${device.model || 'Teltonika'})`,
          read: false,
        },
      });
    } else if (batteryLevel < 20) {
      await db.alert.create({
        data: {
          deviceId: device.id,
          type: 'low_battery',
          message: `[TELTONIKA ALERT] Baterai cadangan rendah (${batteryLevel}%) pada ${updatedDevice.name}`,
          read: false,
        },
      });
    }

    // Broadcast Internal Standard Format payload to frontend subscribers
    const broadcastPayload = {
      deviceId: device.id,
      imei: device.imei,
      name: updatedDevice.name,
      model: device.model,
      latitude: telemetry.gps.latitude,
      longitude: telemetry.gps.longitude,
      speed: telemetry.gps.speed,
      heading: telemetry.gps.angle,
      altitude: telemetry.gps.altitude,
      batteryLevel,
      ignition: telemetry.telemetry.ignition,
      movement: telemetry.telemetry.movement,
      gsmSignal: telemetry.telemetry.gsmSignal,
      odometer: telemetry.telemetry.totalOdometer,
      can: telemetry.can,
      ble: telemetry.ble,
      obd: telemetry.obd,
      timestamp: telemetry.timestamp,
    };

    const positionUpdate = {
      deviceId: device.id,
      latitude: telemetry.gps.latitude,
      longitude: telemetry.gps.longitude,
      speed: telemetry.gps.speed,
      heading: telemetry.gps.angle,
      batteryLevel,
      timestamp: telemetry.timestamp.toISOString(),
    };

    ioServer.emit('location_update', broadcastPayload);
    ioServer.emit('location-updates', [positionUpdate]);
    ioServer.emit('device_status_change', { deviceId: device.id, status, batteryLevel });

    console.log(
      `[TelemetryService] Telemetry saved for ${updatedDevice.name} [${device.model}] (${telemetry.gps.latitude.toFixed(5)}, ${telemetry.gps.longitude.toFixed(5)}) @ ${telemetry.gps.speed} km/h`
    );
  }
}

export const telemetryService = new TelemetryService();
