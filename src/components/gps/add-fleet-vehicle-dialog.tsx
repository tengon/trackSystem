'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { X, ChevronDown, Check } from 'lucide-react';
import { useGPSStore } from '@/store/gps-store';
import { TELTONIKA_DEVICE_MODELS } from '@/lib/teltonika-models';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';

const VEHICLE_MERK_TYPES: Record<string, string[]> = {
  MITSUBISHI: ['Colt Diesel FE 74', 'Colt Diesel FE 71', 'Fuso Fighter', 'L300', 'T120SS', 'Triton', 'Xpander', 'Pajero Sport'],
  TOYOTA: ['Avanza', 'Innova', 'HiAce', 'Hilux', 'Dyna', 'Fortuner', 'Calya', 'Rush'],
  ISUZU: ['Elf NMR 71', 'Elf NLR 55', 'Giga FVR', 'Giga FVZ', 'Traga', 'Panther', 'D-Max'],
  HINO: ['Dutro 110', 'Dutro 130', 'Ranger FG', 'Ranger FL', 'Ranger FM', 'Bus RK8'],
  SUZUKI: ['Carry Pick Up', 'APV', 'Ertiga', 'XL7', 'Grand Vitara'],
  DAIHATSU: ['Gran Max Pick Up', 'Gran Max Blind Van', 'Luxio', 'Xenia', 'Terios', 'Sigra'],
  HONDA: ['Brio', 'HR-V', 'CR-V', 'Mobilio', 'BR-V', 'Vario', 'PCX', 'Beat'],
  'MERCEDES-BENZ': ['Axor', 'Actros', 'Sprinter', 'OH 1526 Bus', 'OH 1626 Bus'],
  'UD TRUCKS': ['Quester CWE', 'Quester GWE', 'Kuzer RKE'],
  WULING: ['Formo', 'Confero', 'Almaz', 'Air EV'],
  HYUNDAI: ['Stargazer', 'H-1', 'Creta', 'Ioniq 5'],
  YAMAHA: ['NMAX', 'Aerox', 'Mio', 'XMAX'],
  LAINNYA: ['Truk Box', 'Truk Tangki', 'Wingbox', 'Dump Truck', 'Trailer', 'Minibus', 'Bus', 'Sedan', 'SUV', 'Motor'],
};

const SENSOR_OPTIONS = [
  { key: 'acc', label: 'ACC / Ignition' },
  { key: 'fuel', label: 'Fuel Sensor (BBM)' },
  { key: 'temperature', label: 'Temperature Sensor (Suhu)' },
  { key: 'door', label: 'Door Sensor (Pintu)' },
  { key: 'immobilizer', label: 'Immobilizer / Engine Cut-Off' },
  { key: 'sos', label: 'SOS / Panic Button' },
  { key: 'ibutton', label: 'iButton / RFID Driver ID' },
  { key: 'obd', label: 'OBD-II / CAN Bus' },
  { key: 'pto', label: 'PTO Sensor' },
  { key: 'weight', label: 'Load / Weight Sensor' },
  { key: 'camera', label: 'Dashcam / MDVR' },
];

export interface FleetVehicleEditable {
  id: string;
  name: string;
  imei?: string | null;
  phoneNumber?: string | null;
  policeNumber?: string | null;
  vehicleGroup?: string | null;
  merk?: string | null;
  vehicleType?: string | null;
  model?: string | null;
  stnkDate?: string | null;
  kirDate?: string | null;
  sensors?: string[] | null;
  fleetId?: string | null;
}

interface AddFleetVehicleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingGroups?: Array<{ id: string; name: string }>;
  defaultGroupName?: string;
  editingVehicle?: FleetVehicleEditable | null;
  onSaved?: () => void;
}

export default function AddFleetVehicleDialog({
  open,
  onOpenChange,
  existingGroups = [],
  defaultGroupName = '',
  editingVehicle = null,
  onSaved,
}: AddFleetVehicleDialogProps) {
  const currentUser = useGPSStore((s) => s.currentUser);

  const [imei, setImei] = useState('');
  const [simCard, setSimCard] = useState('');
  const [vehicleName, setVehicleName] = useState('');
  const [policeNumber, setPoliceNumber] = useState('');
  const [groupName, setGroupName] = useState('');
  const [merk, setMerk] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [model, setModel] = useState('FMC920');
  const [stnkDate, setStnkDate] = useState('');
  const [kirEnabled, setKirEnabled] = useState(false);
  const [kirDate, setKirDate] = useState('');
  const [selectedSensors, setSelectedSensors] = useState<string[]>([]);
  const [sensorDropdownOpen, setSensorDropdownOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Initialize form whenever modal opens
  useEffect(() => {
    if (!open) return;
    if (editingVehicle) {
      setImei(editingVehicle.imei || '');
      setSimCard(editingVehicle.phoneNumber || '');
      setVehicleName(editingVehicle.name || '');
      setPoliceNumber(editingVehicle.policeNumber || '');
      setGroupName(editingVehicle.vehicleGroup || defaultGroupName || '');
      setMerk(editingVehicle.merk || '');
      setVehicleType(editingVehicle.vehicleType || '');
      setModel(editingVehicle.model || 'FMC920');
      setStnkDate(editingVehicle.stnkDate || '');
      setKirEnabled(Boolean(editingVehicle.kirDate));
      setKirDate(editingVehicle.kirDate || '');
      setSelectedSensors(Array.isArray(editingVehicle.sensors) ? editingVehicle.sensors : []);
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setImei('');
      setSimCard('');
      setVehicleName('');
      setPoliceNumber('');
      setGroupName(defaultGroupName || '');
      setMerk('');
      setVehicleType('');
      setModel('FMC920');
      setStnkDate(today);
      setKirEnabled(false);
      setKirDate('');
      setSelectedSensors([]);
    }
    setSensorDropdownOpen(false);
  }, [open, editingVehicle, defaultGroupName]);

  const availableTypes = merk
    ? VEHICLE_MERK_TYPES[merk] || VEHICLE_MERK_TYPES.LAINNYA
    : VEHICLE_MERK_TYPES.LAINNYA;

  const toggleSensor = (key: string) => {
    setSelectedSensors((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleName.trim()) {
      toast.error('Vehicle Name wajib diisi');
      return;
    }

    try {
      setSubmitting(true);
      const matchedFleet = existingGroups.find(
        (g) => g.name.toLowerCase() === groupName.trim().toLowerCase()
      );

      const payload = {
        name: vehicleName.trim(),
        imei: imei.trim() || null,
        phoneNumber: simCard.trim() || null,
        policeNumber: policeNumber.trim() || null,
        vehicleGroup: groupName.trim() || null,
        fleetId: matchedFleet ? matchedFleet.id : undefined,
        merk: merk || null,
        vehicleType: vehicleType || null,
        model: model || 'FMC920',
        type: 'vehicle',
        stnkDate: stnkDate || null,
        kirDate: kirEnabled && kirDate ? kirDate : null,
        sensors: selectedSensors,
        userId: currentUser?.id || null,
      };

      const url = editingVehicle ? `/api/devices/${editingVehicle.id}` : '/api/devices';
      const method = editingVehicle ? 'PUT' : 'POST';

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
        throw new Error(data.error || 'Gagal menyimpan data armada');
      }

      toast.success(
        editingVehicle
          ? `Armada "${vehicleName.trim()}" berhasil diperbarui`
          : `Armada "${vehicleName.trim()}" berhasil ditambahkan`
      );
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan armada');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Header matching reference */}
        <DialogHeader className="px-6 py-4 border-b shrink-0 flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-base font-bold text-foreground">
            {editingVehicle ? 'Edit Armada' : 'Add'}
          </DialogTitle>
        </DialogHeader>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5">
            {/* IMEI / Device */}
            <div className="space-y-1.5">
              <Label htmlFor="fv-imei" className="text-xs font-medium text-muted-foreground">
                IMEI / Device
              </Label>
              <Input
                id="fv-imei"
                value={imei}
                onChange={(e) => setImei(e.target.value)}
                placeholder="Masukkan 15 digit IMEI perangkat GPS"
                className="h-10 font-mono text-sm"
              />
            </div>

            {/* SIM Card */}
            <div className="space-y-1.5">
              <Label htmlFor="fv-sim" className="text-xs font-medium text-muted-foreground">
                SIM Card
              </Label>
              <Input
                id="fv-sim"
                value={simCard}
                onChange={(e) => setSimCard(e.target.value)}
                placeholder="Nomor kartu SIM / GSM perangkat"
                className="h-10 text-sm"
              />
            </div>

            {/* Vehicle Name */}
            <div className="space-y-1.5">
              <Label htmlFor="fv-name" className="text-xs font-medium text-muted-foreground">
                Vehicle Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="fv-name"
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                placeholder="Contoh: Truk Tangki #01"
                className="h-10 text-sm"
                required
              />
            </div>

            {/* Police Number */}
            <div className="space-y-1.5">
              <Label htmlFor="fv-nopol" className="text-xs font-medium text-muted-foreground">
                Police Number
              </Label>
              <Input
                id="fv-nopol"
                value={policeNumber}
                onChange={(e) => setPoliceNumber(e.target.value.toUpperCase())}
                placeholder="Contoh: B 1234 XYZ"
                className="h-10 text-sm uppercase"
              />
            </div>

            {/* Group */}
            <div className="space-y-1.5">
              <Label htmlFor="fv-group" className="text-xs font-medium text-muted-foreground">
                Group
              </Label>
              <Input
                id="fv-group"
                list="fleet-group-suggestions"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Ketik atau pilih grup armada..."
                className="h-10 text-sm"
              />
              <datalist id="fleet-group-suggestions">
                {existingGroups.map((g) => (
                  <option key={g.id} value={g.name} />
                ))}
              </datalist>
            </div>

            {/* Merk & Type (2 columns) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Merk</Label>
                <Select
                  value={merk || '__empty__'}
                  onValueChange={(v) => {
                    const nextMerk = v === '__empty__' ? '' : v;
                    setMerk(nextMerk);
                    setVehicleType('');
                  }}
                >
                  <SelectTrigger className="h-10 text-sm">
                    <SelectValue placeholder="Pilih Merk" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty__">— Pilih Merk —</SelectItem>
                    {Object.keys(VEHICLE_MERK_TYPES).map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Type</Label>
                <Select
                  value={vehicleType || '__empty__'}
                  onValueChange={(v) => setVehicleType(v === '__empty__' ? '' : v)}
                >
                  <SelectTrigger className="h-10 text-sm">
                    <SelectValue placeholder="Pilih Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty__">— Pilih Type —</SelectItem>
                    {availableTypes.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Model */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Model</Label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger className="h-10 text-sm">
                  <SelectValue placeholder="Pilih Model GPS" />
                </SelectTrigger>
                <SelectContent>
                  {TELTONIKA_DEVICE_MODELS.map((m) => (
                    <SelectItem key={m.model} value={m.model}>
                      {m.fullName} — {m.category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* STNK Date & KIR Date (with checkbox) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fv-stnk" className="text-xs font-medium text-muted-foreground">
                  STNK Date
                </Label>
                <Input
                  id="fv-stnk"
                  type="date"
                  value={stnkDate}
                  onChange={(e) => setStnkDate(e.target.value)}
                  className="h-10 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="fv-kir-check"
                    className="text-xs font-medium text-muted-foreground cursor-pointer"
                  >
                    KIR Date
                  </Label>
                  <Checkbox
                    id="fv-kir-check"
                    checked={kirEnabled}
                    onCheckedChange={(checked) => {
                      const isOn = Boolean(checked);
                      setKirEnabled(isOn);
                      if (isOn && !kirDate) {
                        setKirDate(new Date().toISOString().slice(0, 10));
                      }
                    }}
                  />
                </div>
                <Input
                  id="fv-kir"
                  type="date"
                  value={kirDate}
                  disabled={!kirEnabled}
                  onChange={(e) => setKirDate(e.target.value)}
                  className="h-10 text-sm disabled:opacity-50"
                />
              </div>
            </div>

            {/* Pilih Sensor (Multi-Select Dropdown + Chips) */}
            <div className="space-y-1.5 relative">
              <Label className="text-xs font-medium text-muted-foreground">
                Pilih Sensor
              </Label>
              <button
                type="button"
                onClick={() => setSensorDropdownOpen((prev) => !prev)}
                className="w-full min-h-10 px-3 py-2 rounded-md border border-input bg-background text-sm flex items-center justify-between gap-2 text-left hover:bg-muted/30 transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {selectedSensors.length === 0 ? (
                    <span className="text-muted-foreground text-xs">
                      Pilih sensor yang terpasang...
                    </span>
                  ) : (
                    selectedSensors.map((sKey) => {
                      const found = SENSOR_OPTIONS.find((o) => o.key === sKey);
                      return (
                        <Badge
                          key={sKey}
                          variant="secondary"
                          className="text-[11px] gap-1 pr-1"
                        >
                          {found?.label || sKey}
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleSensor(sKey);
                            }}
                            onKeyDown={(ev) => {
                              if (ev.key === 'Enter' || ev.key === ' ') {
                                ev.stopPropagation();
                                toggleSensor(sKey);
                              }
                            }}
                            className="hover:text-destructive cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </span>
                        </Badge>
                      );
                    })
                  )}
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
                    sensorDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {sensorDropdownOpen && (
                <div className="rounded-md border bg-popover shadow-md p-1.5 max-h-48 overflow-y-auto space-y-0.5">
                  {SENSOR_OPTIONS.map((sensor) => {
                    const active = selectedSensors.includes(sensor.key);
                    return (
                      <button
                        key={sensor.key}
                        type="button"
                        onClick={() => toggleSensor(sensor.key)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'hover:bg-muted text-foreground'
                        }`}
                      >
                        <span>{sensor.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer with Green SIMPAN Button matching reference */}
          <div className="px-6 py-3.5 border-t bg-background shrink-0 flex items-center justify-between gap-2">
            <Button
              type="submit"
              disabled={submitting}
              className="bg-green-600 hover:bg-green-700 text-white font-bold uppercase tracking-wider px-6 h-10"
            >
              {submitting ? 'MENYIMPAN...' : 'SIMPAN'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="text-xs text-muted-foreground"
            >
              Batal
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
