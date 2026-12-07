'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { useGPSStore } from '@/store/gps-store';
import type { VehicleDetailsData } from '@/lib/device-vehicle-db';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

const VEHICLE_BRAND_MODELS: Record<string, string[]> = {
  MITSUBISHI: [
    'Colt Diesel FE 74',
    'Colt Diesel FE 71',
    'Fuso Fighter',
    'L300',
    'T120SS',
    'Triton',
    'Xpander',
    'Pajero Sport',
  ],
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
  LAINNYA: [
    'Truk Box',
    'Truk Tangki',
    'Wingbox',
    'Dump Truck',
    'Trailer',
    'Minibus',
    'Bus',
    'Sedan',
    'SUV',
    'Motor',
  ],
};

export interface FleetVehicleModalItem {
  id: string;
  name: string;
  imei?: string | null;
  policeNumber?: string | null;
  merk?: string | null;
  vehicleType?: string | null;
  model?: string | null;
  stnkDate?: string | null;
  kirDate?: string | null;
  notes?: string | null;
  vehicleDetails?: VehicleDetailsData | null;
}

interface FleetVehicleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableDevices: Array<{ id: string; name: string; imei?: string | null }>;
  availableDrivers?: Array<{ id: string; name: string }>;
  editingVehicle?: FleetVehicleModalItem | null;
  onSaved?: () => void;
}

export default function FleetVehicleModal({
  open,
  onOpenChange,
  availableDevices,
  availableDrivers = [],
  editingVehicle = null,
  onSaved,
}: FleetVehicleModalProps) {
  const currentUser = useGPSStore((s) => s.currentUser);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'basic' | 'insurance'>('basic');
  const [submitting, setSubmitting] = useState(false);

  // Basic Tab fields
  const [vehicleNo, setVehicleNo] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [primaryDeviceId, setPrimaryDeviceId] = useState<string>('__new__');
  const [engineNumber, setEngineNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [vehicleStatus, setVehicleStatus] = useState<'using' | 'vacant' | 'rent_out'>('using');
  const [vin, setVin] = useState('');
  const [maxSpeed, setMaxSpeed] = useState('');
  const [fuelPer100km, setFuelPer100km] = useState('');
  const [brand, setBrand] = useState('');
  const [color, setColor] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [productionYear, setProductionYear] = useState('');
  const [numberOfWheels, setNumberOfWheels] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [typeOfVehicle, setTypeOfVehicle] = useState('');
  const [registrationType, setRegistrationType] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [typeOfCargo, setTypeOfCargo] = useState('');
  const [numberOfSeats, setNumberOfSeats] = useState('');
  const [passenger, setPassenger] = useState('');
  const [tonnage, setTonnage] = useState('');
  const [salesPerson, setSalesPerson] = useState('');
  const [remark, setRemark] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  // Insurance Tab fields
  const [insuranceCompany, setInsuranceCompany] = useState('');
  const [insurancePolicyNo, setInsurancePolicyNo] = useState('');
  const [insuranceType, setInsuranceType] = useState('');
  const [insuranceStartDate, setInsuranceStartDate] = useState('');
  const [insuranceExpiredDate, setInsuranceExpiredDate] = useState('');
  const [stnkDate, setStnkDate] = useState('');
  const [kirDate, setKirDate] = useState('');
  const [insuranceAmount, setInsuranceAmount] = useState('');
  const [insuranceRemark, setInsuranceRemark] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab('basic');
    if (editingVehicle) {
      const vd = editingVehicle.vehicleDetails || {};
      setVehicleNo(editingVehicle.policeNumber || editingVehicle.name || '');
      setVehicleType(editingVehicle.vehicleType || '');
      setPrimaryDeviceId(editingVehicle.id);
      setEngineNumber(vd.engineNumber || '');
      setDriverName(vd.driverName || '');
      setVehicleStatus(vd.vehicleStatus || 'using');
      setVin(vd.vin || '');
      setMaxSpeed(vd.maxSpeed !== undefined ? String(vd.maxSpeed) : '');
      setFuelPer100km(vd.fuelPer100km !== undefined ? String(vd.fuelPer100km) : '');
      setBrand(editingVehicle.merk || '');
      setColor(vd.color || '');
      setVehicleModel(vd.vehicleModel || editingVehicle.model || '');
      setProductionYear(vd.productionYear || '');
      setNumberOfWheels(vd.numberOfWheels || '');
      setChassisNumber(vd.chassisNumber || '');
      setTypeOfVehicle(vd.typeOfVehicle || '');
      setRegistrationType(vd.registrationType || '');
      setFuelType(vd.fuelType || '');
      setTypeOfCargo(vd.typeOfCargo || '');
      setNumberOfSeats(vd.numberOfSeats || '');
      setPassenger(vd.passenger || '');
      setTonnage(vd.tonnage || '');
      setSalesPerson(vd.salesPerson || '');
      setRemark(vd.remark || editingVehicle.notes || '');
      setPhotoDataUrl(vd.photoDataUrl || '');

      setInsuranceCompany(vd.insuranceCompany || '');
      setInsurancePolicyNo(vd.insurancePolicyNo || '');
      setInsuranceType(vd.insuranceType || '');
      setInsuranceStartDate(vd.insuranceStartDate || '');
      setInsuranceExpiredDate(vd.insuranceExpiredDate || '');
      setStnkDate(editingVehicle.stnkDate || '');
      setKirDate(editingVehicle.kirDate || '');
      setInsuranceAmount(vd.insuranceAmount || '');
      setInsuranceRemark(vd.insuranceRemark || '');
    } else {
      setVehicleNo('');
      setVehicleType('');
      setPrimaryDeviceId('__new__');
      setEngineNumber('');
      setDriverName('');
      setVehicleStatus('using');
      setVin('');
      setMaxSpeed('');
      setFuelPer100km('');
      setBrand('');
      setColor('');
      setVehicleModel('');
      setProductionYear('');
      setNumberOfWheels('');
      setChassisNumber('');
      setTypeOfVehicle('');
      setRegistrationType('');
      setFuelType('');
      setTypeOfCargo('');
      setNumberOfSeats('');
      setPassenger('');
      setTonnage('');
      setSalesPerson('');
      setRemark('');
      setPhotoDataUrl('');

      setInsuranceCompany('');
      setInsurancePolicyNo('');
      setInsuranceType('');
      setInsuranceStartDate('');
      setInsuranceExpiredDate('');
      setStnkDate('');
      setKirDate('');
      setInsuranceAmount('');
      setInsuranceRemark('');
    }
  }, [open, editingVehicle]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      toast.error('Hanya mendukung file format jpg/png');
      return;
    }
    if (file.size > 2048 * 1024) {
      toast.error('Ukuran file tidak boleh lebih besar dari 2048kb');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleNo.trim()) {
      toast.error('Vehicle No. wajib diisi');
      setActiveTab('basic');
      return;
    }
    if (!vehicleType.trim()) {
      toast.error('Vehicle Type wajib diisi');
      setActiveTab('basic');
      return;
    }

    try {
      setSubmitting(true);

      const details: VehicleDetailsData = {
        engineNumber: engineNumber.trim() || undefined,
        driverName: driverName.trim() || undefined,
        vehicleStatus,
        vin: vin.trim() || undefined,
        maxSpeed: maxSpeed.trim() ? Number(maxSpeed) : undefined,
        fuelPer100km: fuelPer100km.trim() ? Number(fuelPer100km) : undefined,
        color: color.trim() || undefined,
        vehicleModel: vehicleModel.trim() || undefined,
        productionYear: productionYear.trim() || undefined,
        numberOfWheels: numberOfWheels.trim() || undefined,
        chassisNumber: chassisNumber.trim() || undefined,
        typeOfVehicle: typeOfVehicle.trim() || undefined,
        registrationType: registrationType.trim() || undefined,
        fuelType: fuelType.trim() || undefined,
        typeOfCargo: typeOfCargo.trim() || undefined,
        numberOfSeats: numberOfSeats.trim() || undefined,
        passenger: passenger.trim() || undefined,
        tonnage: tonnage.trim() || undefined,
        salesPerson: salesPerson.trim() || undefined,
        remark: remark.trim() || undefined,
        photoDataUrl: photoDataUrl || undefined,
        insuranceCompany: insuranceCompany.trim() || undefined,
        insurancePolicyNo: insurancePolicyNo.trim() || undefined,
        insuranceType: insuranceType.trim() || undefined,
        insuranceStartDate: insuranceStartDate || undefined,
        insuranceExpiredDate: insuranceExpiredDate || undefined,
        insuranceAmount: insuranceAmount.trim() || undefined,
        insuranceRemark: insuranceRemark.trim() || undefined,
      };

      const targetDeviceId =
        editingVehicle?.id || (primaryDeviceId !== '__new__' ? primaryDeviceId : null);

      const payload: Record<string, unknown> = {
        policeNumber: vehicleNo.trim().toUpperCase(),
        vehicleType: vehicleType.trim(),
        merk: brand.trim() || null,
        stnkDate: stnkDate || insuranceExpiredDate || null,
        kirDate: kirDate || null,
        notes: remark.trim() || null,
        vehicleDetails: details,
      };

      if (!targetDeviceId) {
        payload.name = `${brand ? `${brand.trim()} ` : ''}${vehicleNo.trim().toUpperCase()}`;
        payload.type = 'vehicle';
        payload.model = vehicleModel.trim() || 'FMC920';
        payload.userId = currentUser?.id || null;
      }

      const url = targetDeviceId ? `/api/devices/${targetDeviceId}` : '/api/devices';
      const method = targetDeviceId ? 'PUT' : 'POST';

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
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan data kendaraan');

      toast.success(
        editingVehicle
          ? `Kendaraan "${vehicleNo.trim()}" berhasil diperbarui`
          : `Kendaraan "${vehicleNo.trim()}" berhasil ditambahkan`
      );
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan kendaraan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[920px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="px-6 py-3.5 border-b shrink-0">
          <DialogTitle className="text-sm font-bold text-foreground">
            Vehicle
          </DialogTitle>
        </DialogHeader>

        {/* Sub-Tabs: Basic | Insurance information */}
        <div className="px-6 border-b bg-background flex items-center gap-6 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('basic')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'basic'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Basic
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('insurance')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'insurance'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Insurance information
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {activeTab === 'basic' ? (
              <>
                {/* Top Split Section: Left (Vehicle No, Vehicle Type, Primary Device) & Right (Vehicle Photo Upload) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                  {/* Left 3 rows */}
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                      <Label htmlFor="vm-vehno" className="text-xs text-muted-foreground sm:text-right">
                        <span className="text-red-500 mr-0.5">*</span> Vehicle No.:
                      </Label>
                      <Input
                        id="vm-vehno"
                        value={vehicleNo}
                        onChange={(e) => setVehicleNo(e.target.value)}
                        placeholder="Vehicle No."
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                      <Label htmlFor="vm-vehtype" className="text-xs text-muted-foreground sm:text-right">
                        <span className="text-red-500 mr-0.5">*</span> Vehicle Type:
                      </Label>
                      <Input
                        id="vm-vehtype"
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value)}
                        placeholder="Vehicle Type"
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                      <Label className="text-xs text-muted-foreground sm:text-right">
                        Primary device:
                      </Label>
                      <Select
                        value={primaryDeviceId}
                        onValueChange={setPrimaryDeviceId}
                        disabled={!!editingVehicle}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Select device" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__new__" className="text-xs">
                            — Buat Device Baru —
                          </SelectItem>
                          {availableDevices.map((d) => (
                            <SelectItem key={d.id} value={d.id} className="text-xs">
                              {d.name} {d.imei ? `(${d.imei})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Right Photo Upload */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-start gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right sm:pt-2">
                      Vehicle:
                    </Label>
                    <div className="space-y-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                      {photoDataUrl ? (
                        <div className="relative w-28 h-28 rounded-md border overflow-hidden group">
                          <img
                            src={photoDataUrl}
                            alt="Vehicle"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setPhotoDataUrl('')}
                            className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Hapus foto"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-28 h-28 rounded-md border border-dashed border-muted-foreground/40 hover:border-blue-500 flex items-center justify-center text-muted-foreground hover:text-blue-600 transition-colors cursor-pointer bg-muted/10"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        Only support jpg/png, file size should not large than 2048kb.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2-Column Paired Fields Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                  {/* Engine Number | Driver Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Engine Number:
                    </Label>
                    <Input
                      value={engineNumber}
                      onChange={(e) => setEngineNumber(e.target.value)}
                      placeholder="Engine Number"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Driver Name:
                    </Label>
                    <Input
                      list="fleet-driver-list"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Driver Name"
                      className="h-9 text-xs"
                    />
                    <datalist id="fleet-driver-list">
                      {availableDrivers.map((dr) => (
                        <option key={dr.id} value={dr.name} />
                      ))}
                    </datalist>
                  </div>

                  {/* Status (Radio) | VIN */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Status:
                    </Label>
                    <div className="flex items-center gap-4 text-xs">
                      {(
                        [
                          ['using', 'Using'],
                          ['vacant', 'Vacant'],
                          ['rent_out', 'Rent Out'],
                        ] as const
                      ).map(([val, lbl]) => (
                        <label
                          key={val}
                          className="flex items-center gap-1.5 cursor-pointer select-none"
                        >
                          <input
                            type="radio"
                            name="vm-status"
                            checked={vehicleStatus === val}
                            onChange={() => setVehicleStatus(val)}
                            className="accent-blue-600 w-3.5 h-3.5 cursor-pointer"
                          />
                          <span>{lbl}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      VIN:
                    </Label>
                    <Input
                      value={vin}
                      onChange={(e) => setVin(e.target.value)}
                      placeholder="VIN"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Max Speed (km/h) | Fuel / 100km (L) */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Max Speed:
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        value={maxSpeed}
                        onChange={(e) => setMaxSpeed(e.target.value)}
                        placeholder="Max Speed"
                        className="h-9 text-xs pr-12"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                        km/h
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Fuel / 100km:
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.1"
                        value={fuelPer100km}
                        onChange={(e) => setFuelPer100km(e.target.value)}
                        placeholder="Fuel / 100km"
                        className="h-9 text-xs pr-8"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                        L
                      </span>
                    </div>
                  </div>

                  {/* Brand | Color */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Brand:
                    </Label>
                    <Select
                      value={brand || '__empty__'}
                      onValueChange={(v) => {
                        const nextBrand = v === '__empty__' ? '' : v;
                        setBrand(nextBrand);
                        setVehicleModel('');
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Pilih Brand" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__empty__" className="text-xs">
                          — Pilih Brand —
                        </SelectItem>
                        {brand && !VEHICLE_BRAND_MODELS[brand] && (
                          <SelectItem value={brand} className="text-xs">
                            {brand}
                          </SelectItem>
                        )}
                        {Object.keys(VEHICLE_BRAND_MODELS).map((b) => (
                          <SelectItem key={b} value={b} className="text-xs">
                            {b}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Color:
                    </Label>
                    <Input
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="Color"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Model | Production Year */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Model:
                    </Label>
                    {(() => {
                      const modelsForBrand = brand
                        ? VEHICLE_BRAND_MODELS[brand] || VEHICLE_BRAND_MODELS.LAINNYA
                        : VEHICLE_BRAND_MODELS.LAINNYA;
                      return (
                        <Select
                          value={vehicleModel || '__empty__'}
                          onValueChange={(v) =>
                            setVehicleModel(v === '__empty__' ? '' : v)
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Pilih Model" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__empty__" className="text-xs">
                              — Pilih Model —
                            </SelectItem>
                            {vehicleModel && !modelsForBrand.includes(vehicleModel) && (
                              <SelectItem value={vehicleModel} className="text-xs">
                                {vehicleModel}
                              </SelectItem>
                            )}
                            {modelsForBrand.map((m) => (
                              <SelectItem key={m} value={m} className="text-xs">
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      );
                    })()}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Production Year:
                    </Label>
                    <Input
                      value={productionYear}
                      onChange={(e) => setProductionYear(e.target.value)}
                      placeholder="Production Year"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Number Of Wheels | Chassis Number */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right leading-tight">
                      Number Of Wheels:
                    </Label>
                    <Input
                      value={numberOfWheels}
                      onChange={(e) => setNumberOfWheels(e.target.value)}
                      placeholder="Number Of Wheels"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Chassis Number:
                    </Label>
                    <Input
                      value={chassisNumber}
                      onChange={(e) => setChassisNumber(e.target.value)}
                      placeholder="Chassis Number"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Type Of Vehicle | Registration Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Type Of Vehicle:
                    </Label>
                    <Input
                      value={typeOfVehicle}
                      onChange={(e) => setTypeOfVehicle(e.target.value)}
                      placeholder="Type Of Vehicle"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Registration Type:
                    </Label>
                    <Input
                      value={registrationType}
                      onChange={(e) => setRegistrationType(e.target.value)}
                      placeholder="Registration Type"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Fuel Type | Type Of Cargo */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Fuel Type:
                    </Label>
                    <Input
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value)}
                      placeholder="Fuel Type"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Type Of Cargo:
                    </Label>
                    <Input
                      value={typeOfCargo}
                      onChange={(e) => setTypeOfCargo(e.target.value)}
                      placeholder="Type Of Cargo"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Number Of Seats | Passenger */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Number Of Seats:
                    </Label>
                    <Input
                      value={numberOfSeats}
                      onChange={(e) => setNumberOfSeats(e.target.value)}
                      placeholder="Number Of Seats"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Passenger:
                    </Label>
                    <Input
                      value={passenger}
                      onChange={(e) => setPassenger(e.target.value)}
                      placeholder="Passenger"
                      className="h-9 text-xs"
                    />
                  </div>

                  {/* Tonnage | Sales Person */}
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Tonnage:
                    </Label>
                    <Input
                      value={tonnage}
                      onChange={(e) => setTonnage(e.target.value)}
                      placeholder="Tonnage"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-1.5 sm:gap-3">
                    <Label className="text-xs text-muted-foreground sm:text-right">
                      Sales Person:
                    </Label>
                    <Input
                      value={salesPerson}
                      onChange={(e) => setSalesPerson(e.target.value)}
                      placeholder="Sales Person"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                {/* Remark Full Width */}
                <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-start gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right sm:pt-2">
                    Remark:
                  </Label>
                  <Textarea
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="Remark"
                    rows={3}
                    className="text-xs resize-none"
                  />
                </div>
              </>
            ) : (
              /* ==================== INSURANCE INFORMATION TAB ==================== */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Insurance Company:
                  </Label>
                  <Input
                    value={insuranceCompany}
                    onChange={(e) => setInsuranceCompany(e.target.value)}
                    placeholder="Nama perusahaan asuransi"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Policy No.:
                  </Label>
                  <Input
                    value={insurancePolicyNo}
                    onChange={(e) => setInsurancePolicyNo(e.target.value)}
                    placeholder="Nomor polis asuransi"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Insurance Type:
                  </Label>
                  <Select
                    value={insuranceType || '__empty__'}
                    onValueChange={(v) => setInsuranceType(v === '__empty__' ? '' : v)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Pilih tipe asuransi" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__empty__">— Pilih Tipe —</SelectItem>
                      <SelectItem value="All Risk">All Risk (Comprehensive)</SelectItem>
                      <SelectItem value="TLO">TLO (Total Loss Only)</SelectItem>
                      <SelectItem value="Third Party">Third Party Liability</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Premium Amount:
                  </Label>
                  <Input
                    value={insuranceAmount}
                    onChange={(e) => setInsuranceAmount(e.target.value)}
                    placeholder="Contoh: Rp 5.000.000"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Insurance Start Date:
                  </Label>
                  <Input
                    type="date"
                    value={insuranceStartDate}
                    onChange={(e) => setInsuranceStartDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    Insurance Expired:
                  </Label>
                  <Input
                    type="date"
                    value={insuranceExpiredDate}
                    onChange={(e) => setInsuranceExpiredDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    STNK Date:
                  </Label>
                  <Input
                    type="date"
                    value={stnkDate}
                    onChange={(e) => setStnkDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[135px_1fr] items-center gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right">
                    KIR Date:
                  </Label>
                  <Input
                    type="date"
                    value={kirDate}
                    onChange={(e) => setKirDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-[135px_1fr] items-start gap-1.5 sm:gap-3">
                  <Label className="text-xs text-muted-foreground sm:text-right sm:pt-2">
                    Insurance Notes:
                  </Label>
                  <Textarea
                    value={insuranceRemark}
                    onChange={(e) => setInsuranceRemark(e.target.value)}
                    placeholder="Catatan polis / agen asuransi..."
                    rows={3}
                    className="text-xs resize-none"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3.5 border-t bg-background shrink-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6"
            >
              {submitting ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
