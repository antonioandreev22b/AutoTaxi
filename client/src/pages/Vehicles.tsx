
import { useEffect, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";

import {
  CarFront,
  Plus,
  Pencil,
  Trash2,
  ImagePlus,
  X,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import VehicleImage from "../components/VehicleImage";

import {
  validateVehicleImage,
  uploadVehicleImage,
  deleteVehicleImage,
} from "../lib/vehicleImages";

type Vehicle = {
  id: string;
  company_id: string;
  driver_id: string | null;
  vehicle_type: string;
  brand: string;
  model: string;
  registration_number: string;
  status: string;
  image_path: string | null;
  production_year: number | null;
  powertrain_type: string | null;
  fuel_capacity_liters: number | null;
  fuel_consumption_per_100km: number | null;
  battery_capacity_kwh: number | null;
  energy_consumption_per_100km: number | null;
  max_speed_kmh: number | null;
  fuel_level_liters: number | null;
  battery_level_kwh: number | null;
  odometer_km: number;
};

type Company = {
  id: string;
  name: string;
};

type Driver = {
  id: string;
  full_name: string;
  company_id: string | null;
};

type VehiclesProps = {
  role: string;
};

const statusNames: Record<string, string> = {
  available: "Свободен",
  busy: "Зает",
  maintenance: "В сервиз",
  inactive: "Неактивен",
};

const powerNames: Record<string, string> = {
  petrol: "Бензин", diesel: "Дизел", hybrid: "Хибрид",
  plug_in_hybrid: "Plug-in хибрид", electric: "Електричество", lpg: "Газ",
};
const emptyTech = {production_year: "",powertrain_type: "",fuel_capacity_liters: "",fuel_consumption_per_100km: "",battery_capacity_kwh: "",energy_consumption_per_100km: "",max_speed_kmh: ""};
const formatNumber = (n: number) => n.toLocaleString("bg-BG", {maximumFractionDigits: 2});
function EnergyBar({label, level, capacity, unit}: {label:string;level:number|null;capacity:number|null;unit:string}) {
  if (level == null || capacity == null || capacity <= 0) return <small>{label}: няма зададено ниво</small>;
  const percent = Math.max(0, Math.min(100, level / capacity * 100));
  return <div className="vehicle-energy-bar"><strong>{label}: {formatNumber(percent)}%</strong>
    <div className="vehicle-energy-track" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div style={{width: `${percent}%`, background: percent < 20 ? "#dc2626" : percent < 50 ? "#ea580c" : "#16a34a"}} />
    </div><small>{formatNumber(level)} / {formatNumber(capacity)} {unit}</small></div>;
}
function VehicleEnergy({vehicle:v}: {vehicle:Vehicle}) {
  const fuel = v.powertrain_type && v.powertrain_type !== "electric";
  const battery = v.powertrain_type === "electric" || v.powertrain_type === "plug_in_hybrid";
  const fuelRange = v.fuel_level_liters != null && v.fuel_consumption_per_100km && v.fuel_consumption_per_100km > 0 ? v.fuel_level_liters / v.fuel_consumption_per_100km * 100 : null;
  const batteryRange = v.battery_level_kwh != null && v.energy_consumption_per_100km && v.energy_consumption_per_100km > 0 ? v.battery_level_kwh / v.energy_consumption_per_100km * 100 : null;
  return <div className="vehicle-energy-details">
    <strong>{v.production_year ?? "—"} · {powerNames[v.powertrain_type ?? ""] ?? "Незададено задвижване"}</strong>
    {fuel && <><EnergyBar label="Гориво" level={v.fuel_level_liters} capacity={v.fuel_capacity_liters} unit="л"/><small>Разход: {v.fuel_consumption_per_100km ?? "—"} л/100 км · Пробег: {fuelRange == null ? "—" : formatNumber(Math.round(fuelRange))} км</small></>}
    {battery && <><EnergyBar label="Батерия" level={v.battery_level_kwh} capacity={v.battery_capacity_kwh} unit="kWh"/><small>Разход: {v.energy_consumption_per_100km ?? "—"} kWh/100 км · Пробег: {batteryRange == null ? "—" : formatNumber(Math.round(batteryRange))} км</small></>}
    <small>Симулационен километраж: {formatNumber(v.odometer_km ?? 0)} км</small>
    <small>Техническа максимална скорост: {v.max_speed_kmh ?? "—"} км/ч</small>
  </div>;
}

export default function Vehicles({ role }: VehiclesProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  const [tech, setTech] = useState(emptyTech);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [registration, setRegistration] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [vehicleType, setVehicleType] = useState("conventional");
  const [status, setStatus] = useState("available");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [liveError, setLiveError] = useState(false);

  // Състояния за снимките

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [existingImagePath, setExistingImagePath] =
    useState<string | null>(null);

  const [removeImage, setRemoveImage] = useState(false);

  const canManage =
    role === "admin" || role === "company_owner";

  const editingVehicle = vehicles.find(
    (vehicle) => vehicle.id === editingId
  );

  // Зареждане на данните

  async function loadData() {
    setLoading(true);

    try {
      const [vehicleResult, companyResult, driverResult] =
        await Promise.all([
          supabase
            .from("vehicles")
            .select("*")
            .order("created_at", { ascending: false }),

          supabase
            .from("companies")
            .select("id, name")
            .order("name"),

          supabase
            .from("profiles")
            .select("id, full_name, company_id")
            .eq("role", "driver")
            .order("full_name"),
        ]);

      const loadError =
        vehicleResult.error ||
        companyResult.error ||
        driverResult.error;

      if (loadError) {
        throw new Error(loadError.message);
      }

      setVehicles(vehicleResult.data || []);
      setCompanies(companyResult.data || []);
      setDrivers(driverResult.data || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Грешка при зареждане на данните."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  // Обновяване на списъка без презареждане на формата.
  useEffect(() => {
    let active = true;
    let running = false;
    let pending = false;

    async function refreshVehicles() {
      if (!active) return;
      if (running) {
        pending = true;
        return;
      }
      running = true;
      try {
        const { data, error } = await supabase
          .from("vehicles")
          .select("*")
          .order("created_at", { ascending: false });
        if (!active) return;
        if (error) throw error;
        setVehicles(data || []);
        setLiveError(false);
      } catch {
        if (active) setLiveError(true);
      } finally {
        running = false;
        if (active && pending) {
          pending = false;
          void refreshVehicles();
        }
      }
    }

    const channel = supabase
      .channel("autotaxi-vehicles-live")
      .on("postgres_changes", {
        event: "*", schema: "public", table: "vehicles",
      }, () => { void refreshVehicles(); })
      .subscribe((status) => {
        if (!active) return;
        setRealtimeConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void refreshVehicles();
      });

    const timer = window.setInterval(() => {
      void refreshVehicles();
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, []);

  // Предварителен преглед на избраната снимка

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(imageFile);

    setImagePreview(previewUrl);

    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [imageFile]);

  function handleImageChange(
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];

    e.target.value = "";

    if (!file) return;

    try {
      validateVehicleImage(file);

      setImageFile(file);
      setRemoveImage(false);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Невалидна снимка."
      );
    }
  }

  function handleRemoveImage() {
    setImageFile(null);
    setImagePreview(null);
    setRemoveImage(true);
  }

  function restoreImage() {
    setImageFile(null);
    setImagePreview(null);
    setRemoveImage(false);
  }

  // Нулиране на формата

  function resetForm() {
    setTech({...emptyTech});
    setBrand("");
    setModel("");
    setRegistration("");
    setCompanyId("");
    setDriverId("");
    setVehicleType("conventional");
    setStatus("available");

    setEditingId(null);
    setFormOpen(false);

    setImageFile(null);
    setImagePreview(null);
    setExistingImagePath(null);
    setRemoveImage(false);
  }

  function openForm() {
    resetForm();

    setError("");
    setSuccess("");
    setFormOpen(true);

    if (companies.length === 1) {
      setCompanyId(companies[0].id);
    }
  }

  // Записване на автомобил

  async function saveVehicle(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!canManage || saving) return;

    setError("");
    setSuccess("");

    if (
      !brand.trim() ||
      !model.trim() ||
      !registration.trim() ||
      !companyId
    ) {
      setError("Попълни всички задължителни полета.");
      return;
    }

    if (
      vehicleType === "conventional" &&
      driverId &&
      !drivers.some(
        (driver) =>
          driver.id === driverId &&
          driver.company_id === companyId
      )
    ) {
      setError("Избраният шофьор не е от тази компания.");
      return;
    }

    if (
      editingVehicle?.image_path &&
      editingVehicle.company_id !== companyId
    ) {
      setError(
        "Първо премахни снимката, преди да смениш компанията."
      );
      return;
    }

    if (editingVehicle?.status === "busy") {
      setError(
        "Не може да редактираш автомобил с активен курс."
      );
      return;
    }

    if (status === "busy") {
      setError(
        "Статусът „Зает“ се задава автоматично при назначаване на курс."
      );
      return;
    }

    setSaving(true);

    let vehicleSaved = false;
    let newImagePath: string | null = null;
    let imageLinked = false;

    try {
      if (imageFile) {
        validateVehicleImage(imageFile);
      }

      const usesFuel = tech.powertrain_type !== "electric";
      const usesBattery = ["electric", "plug_in_hybrid"].includes(tech.powertrain_type);
      if (!powerNames[tech.powertrain_type]) throw new Error("Избери задвижване.");
      const numeric = (key: keyof typeof emptyTech, min: number, max: number) => {
        const value = Number(tech[key]);
        if (!tech[key].trim() || !Number.isFinite(value) || value < min || value > max) throw new Error("Провери техническите характеристики.");
        return value;
      };
      const year = numeric("production_year", 1900, 2100);
      if (!Number.isInteger(year)) throw new Error("Годината трябва да е цяло число.");
      const fuelCapacity = usesFuel ? numeric("fuel_capacity_liters", 0.01, 999999.99) : null;
      const batteryCapacity = usesBattery ? numeric("battery_capacity_kwh", 0.01, 999999.99) : null;
      if (editingVehicle && ((editingVehicle.fuel_level_liters != null && (fuelCapacity == null || fuelCapacity < editingVehicle.fuel_level_liters)) || (editingVehicle.battery_level_kwh != null && (batteryCapacity == null || batteryCapacity < editingVehicle.battery_level_kwh)))) throw new Error("Новият капацитет е несъвместим с наличното енергийно ниво.");
      const vehicleData = {
        production_year: year,
        powertrain_type: tech.powertrain_type,
        fuel_capacity_liters: fuelCapacity,
        fuel_consumption_per_100km: usesFuel ? numeric("fuel_consumption_per_100km", 0.01, 9999.99) : null,
        battery_capacity_kwh: batteryCapacity,
        energy_consumption_per_100km: usesBattery ? numeric("energy_consumption_per_100km", 0.01, 9999.99) : null,
        max_speed_kmh: numeric("max_speed_kmh", 0.01, 400),
        brand: brand.trim(),
        model: model.trim(),
        registration_number: registration.trim().toUpperCase(),
        company_id: companyId,
        driver_id:
          vehicleType === "autonomous"
            ? null
            : driverId || null,
        vehicle_type: vehicleType,
        status,
      };

      // Първо записваме автомобила.
      // Storage изисква той вече да съществува.

      const result = editingId
        ? await supabase
            .from("vehicles")
            .update(vehicleData)
            .eq("id", editingId)
            .neq("status", "busy")
            .select("id, company_id, image_path")
            .single()
        : await supabase
            .from("vehicles")
            .insert(vehicleData)
            .select("id, company_id, image_path")
            .single();

      if (result.error) {
        throw new Error(result.error.message);
      }

      vehicleSaved = true;

      const vehicleId = result.data.id;

      // Начално енергийно ниво само за нов автомобил.
      if (!editingId) {
        const { error: energyError } = await supabase.rpc(
          "initialize_vehicle_energy",
          {
            p_vehicle_id: vehicleId,
            p_initial_percentage: 80,
          }
        );

        if (energyError) {
          resetForm();
          await loadData();
          setError(
            "Автомобилът е създаден, но началното " +
            "енергийно ниво не е зададено. " +
            energyError.message
          );
          return;
        }
      }

      const savedCompanyId = result.data.company_id;
      const oldImagePath = result.data.image_path;

      let finalImagePath = oldImagePath;

      // Качване на нова снимка

      if (imageFile) {
        newImagePath = await uploadVehicleImage(
          imageFile,
          savedCompanyId,
          vehicleId
        );

        finalImagePath = newImagePath;
      } else if (removeImage) {
        finalImagePath = null;
      }

      // Обновяване на image_path

      if (finalImagePath !== oldImagePath) {
        let imageUpdate = supabase
          .from("vehicles")
          .update({
            image_path: finalImagePath,
          })
          .eq("id", vehicleId)
          .eq("company_id", savedCompanyId);

        // Проверка за едновременна редакция

        imageUpdate = oldImagePath
          ? imageUpdate.eq("image_path", oldImagePath)
          : imageUpdate.is("image_path", null);

        const imageResult = await imageUpdate
          .select("id")
          .single();

        if (imageResult.error) {
          throw new Error(imageResult.error.message);
        }

        imageLinked = true;
      }

      // Изтриваме старата снимка само след
      // успешно записване на новия път.

      let cleanupWarning = "";

      if (
        oldImagePath &&
        oldImagePath !== finalImagePath
      ) {
        try {
          await deleteVehicleImage(oldImagePath);
        } catch {
          cleanupWarning =
            " Старата снимка не можа да бъде изтрита от Storage.";
        }
      }

      setSuccess(
        (editingId
          ? "Автомобилът е редактиран успешно."
          : "Автомобилът е добавен успешно.") +
          cleanupWarning
      );

      resetForm();
      await loadData();
    } catch (err) {
      let cleanupWarning = "";

      // Почистваме новия файл, ако не е записан
      // успешно като снимка на автомобила.

      if (newImagePath && !imageLinked) {
        try {
          const { data, error: checkError } =
            await supabase
              .from("vehicles")
              .select("id")
              .eq("image_path", newImagePath);

          if (!checkError && data?.length === 0) {
            await deleteVehicleImage(newImagePath);
          } else {
            cleanupWarning =
              " Провери новия файл в Storage.";
          }
        } catch {
          cleanupWarning =
            " Неуспешно почистване на новия файл.";
        }
      }

      const message =
        err instanceof Error
          ? err.message
          : "Възникна грешка при записването.";

      if (vehicleSaved) {
        resetForm();
        await loadData();

        setError(
          "Данните на автомобила са записани, " +
          "но възникна проблем със снимката. " +
          message +
          cleanupWarning +
          " Отвори автомобила за редакция и опитай отново."
        );
      } else {
        setError(message + cleanupWarning);
      }
    } finally {
      setSaving(false);
    }
  }

  // Редактиране

  function editVehicle(vehicle: Vehicle) {
    if (saving || vehicle.status === "busy") return;

    setEditingId(vehicle.id);
    setTech({production_year: String(vehicle.production_year ?? ""),powertrain_type: String(vehicle.powertrain_type ?? ""),fuel_capacity_liters: String(vehicle.fuel_capacity_liters ?? ""),fuel_consumption_per_100km: String(vehicle.fuel_consumption_per_100km ?? ""),battery_capacity_kwh: String(vehicle.battery_capacity_kwh ?? ""),energy_consumption_per_100km: String(vehicle.energy_consumption_per_100km ?? ""),max_speed_kmh: String(vehicle.max_speed_kmh ?? "")});

    setBrand(vehicle.brand);
    setModel(vehicle.model);
    setRegistration(vehicle.registration_number);
    setCompanyId(vehicle.company_id);
    setDriverId(vehicle.driver_id || "");
    setVehicleType(vehicle.vehicle_type);
    setStatus(vehicle.status);

    setExistingImagePath(vehicle.image_path);
    setImageFile(null);
    setImagePreview(null);
    setRemoveImage(false);

    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  // Изтриване на автомобил

  async function deleteVehicle(vehicle: Vehicle) {
    if (!canManage || saving) return;

    setError("");
    setSuccess("");

    if (vehicle.status === "busy") {
      setError(
        "Не може да изтриеш автомобил с активен курс."
      );
      return;
    }

    // Storage политиките изискват автомобилът
    // да съществува при изтриване на снимката.

    if (vehicle.image_path) {
      setError(
        "Първо редактирай автомобила, премахни снимката " +
        "и запази промените."
      );
      return;
    }

    if (
      !window.confirm(
        `Да изтрия ли ${vehicle.brand} ${vehicle.model}? ` +
        "Свързаните данни могат да бъдат засегнати."
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const { error: deleteError } = await supabase
        .from("vehicles")
        .delete()
        .eq("id", vehicle.id)
        .neq("status", "busy")
        .is("image_path", null)
        .select("id")
        .single();

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      if (editingId === vehicle.id) {
        resetForm();
      }

      setSuccess("Автомобилът е изтрит успешно.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Грешка при изтриване на автомобила."
      );
    } finally {
      setSaving(false);
    }
  }

  // Статистики

  const available = vehicles.filter(
    (v) => v.status === "available"
  ).length;

  const busy = vehicles.filter(
    (v) => v.status === "busy"
  ).length;

  const maintenance = vehicles.filter(
    (v) => v.status === "maintenance"
  ).length;

  const companyDrivers = drivers.filter(
    (driver) => driver.company_id === companyId
  );

  return (
    <section className="vehicles-page">
      <div className="vehicles-heading">
        <div>
          <h1>Управление на автомобили</h1>
          <p>
            Управлявай стандартните и автономните таксита.
          </p>
        </div>

        {canManage && (
          <button
            className="vehicle-primary"
            onClick={openForm}
            disabled={saving || loading}
          >
            <Plus size={18} />
            Добави автомобил
          </button>
        )}
      </div>

      {/* Статистики */}

      <div className="vehicles-stats">
        <div className="vehicle-stat">
          <span>Общо автомобили</span>
          <h2>{vehicles.length}</h2>
        </div>

        <div className="vehicle-stat">
          <span>Свободни</span>
          <h2 style={{ color: "#16a34a" }}>
            {available}
          </h2>
        </div>

        <div className="vehicle-stat">
          <span>Заети</span>
          <h2 style={{ color: "#ea580c" }}>
            {busy}
          </h2>
        </div>

        <div className="vehicle-stat">
          <span>В сервиз</span>
          <h2>{maintenance}</h2>
        </div>
      </div>

      {error && (
        <div className="vehicle-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="vehicle-success" role="status">
          {success}
        </div>
      )}

      {/* Форма за добавяне и редактиране */}

      {formOpen && canManage && (
        <div className="vehicle-card">
          <h2>
            {editingId
              ? "Редактиране на автомобил"
              : "Добавяне на автомобил"}
          </h2>

          <form onSubmit={saveVehicle}>
            <fieldset
              className="vehicle-fieldset"
              disabled={saving}
            >
              {/* Снимка на автомобила */}

              <div className="vehicle-photo-section">
                <label className="vehicle-photo-title">
                  Снимка на автомобила
                </label>

                <div className="vehicle-photo-preview">
                  {imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Предварителен преглед"
                    />
                  ) : existingImagePath && !removeImage ? (
                    <VehicleImage
                      imagePath={existingImagePath}
                      brand={brand}
                      model={model}
                      height={220}
                    />
                  ) : (
                    <div className="vehicle-upload-placeholder">
                      <ImagePlus
                        size={42}
                        strokeWidth={1.5}
                      />

                      <strong>
                        Добави снимка на автомобила
                      </strong>

                      <span>
                        JPG, PNG или WEBP · До 5 MB
                      </span>
                    </div>
                  )}
                </div>

                <div className="vehicle-photo-actions">
                  <label className="vehicle-upload-button">
                    <ImagePlus size={17} />

                    {imageFile ||
                    (existingImagePath && !removeImage)
                      ? "Смени снимката"
                      : "Избери снимка"}

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageChange}
                      disabled={saving}
                      className="vehicle-file-input"
                    />
                  </label>

                  {(imageFile ||
                    (existingImagePath && !removeImage)) && (
                    <button
                      type="button"
                      className="vehicle-remove-photo"
                      onClick={handleRemoveImage}
                      disabled={saving}
                    >
                      <Trash2 size={17} />
                      Премахни
                    </button>
                  )}

                  {(imageFile || removeImage) && (
                    <button
                      type="button"
                      className="vehicle-cancel"
                      onClick={restoreImage}
                      disabled={saving}
                    >
                      <X size={16} />
                      Отмени промяната
                    </button>
                  )}
                </div>

                {imageFile && (
                  <p className="vehicle-file-info">
                    {imageFile.name} ·{" "}
                    {(imageFile.size / 1024 / 1024).toFixed(2)}
                    {" MB"}
                  </p>
                )}

                {removeImage && existingImagePath && (
                  <p className="vehicle-file-info">
                    Снимката ще бъде премахната при записване.
                  </p>
                )}
              </div>

              {/* Основни данни */}

              <div className="vehicle-form-grid">
                <div className="vehicle-field">
                  <label>Марка</label>
                  <input
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Toyota"
                    required
                  />
                </div>

                <div className="vehicle-field">
                  <label>Модел</label>
                  <input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Corolla"
                    required
                  />
                </div>

                <div className="vehicle-field">
                  <label>Регистрационен номер</label>
                  <input
                    value={registration}
                    onChange={(e) =>
                      setRegistration(e.target.value)
                    }
                    placeholder="PB 1234 AB"
                    required
                  />
                </div>

                <div className="vehicle-field">
                  <label>Компания</label>

                  <select
                    value={companyId}
                    disabled={Boolean(existingImagePath)}
                    onChange={(e) => {
                      setCompanyId(e.target.value);
                      setDriverId("");
                    }}
                    required
                  >
                    <option value="">
                      Избери компания
                    </option>

                    {companies.map((company) => (
                      <option
                        key={company.id}
                        value={company.id}
                      >
                        {company.name}
                      </option>
                    ))}
                  </select>

                  {existingImagePath && (
                    <small className="vehicle-file-info">
                      За смяна на компанията първо
                      премахни снимката и запази.
                    </small>
                  )}
                </div>

                <div className="vehicle-field">
                  <label>Вид автомобил</label>

                  <select
                    value={vehicleType}
                    onChange={(e) => {
                      setVehicleType(e.target.value);

                      if (
                        e.target.value === "autonomous"
                      ) {
                        setDriverId("");
                      }
                    }}
                  >
                    <option value="conventional">
                      Стандартно такси
                    </option>

                    <option value="autonomous">
                      Автономно такси
                    </option>
                  </select>
                </div>

                <div className="vehicle-field">
                  <label>Статус</label>

                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value)
                    }
                  >
                    <option value="available">
                      Свободен
                    </option>

                    <option value="maintenance">
                      В сервиз
                    </option>

                    <option value="inactive">
                      Неактивен
                    </option>
                  </select>
                </div>

                {vehicleType === "conventional" && (
                  <div className="vehicle-field">
                    <label>Назначен шофьор</label>

                    <select
                      value={driverId}
                      disabled={!companyId}
                      onChange={(e) =>
                        setDriverId(e.target.value)
                      }
                    >
                      <option value="">
                        Без назначен шофьор
                      </option>

                      {companyDrivers.map((driver) => (
                        <option
                          key={driver.id}
                          value={driver.id}
                        >
                          {driver.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <h3>Технически характеристики</h3>
              <div className="vehicle-form-grid">
                <div className="vehicle-field"><label>Задвижване</label><select required value={tech.powertrain_type} onChange={e => setTech({...tech, powertrain_type:e.target.value})}><option value="">Избери</option>{Object.entries(powerNames).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</select></div>
                {([ ["production_year","Година",1900,2100,1], ["max_speed_kmh","Техническа максимална скорост (км/ч)",0.01,400,0.01], ...(tech.powertrain_type && tech.powertrain_type !== "electric" ? [["fuel_capacity_liters","Резервоар (л)",0.01,999999.99,0.01],["fuel_consumption_per_100km","Разход (л/100 км)",0.01,9999.99,0.01]] : []), ...(["electric","plug_in_hybrid"].includes(tech.powertrain_type) ? [["battery_capacity_kwh","Батерия (kWh)",0.01,999999.99,0.01],["energy_consumption_per_100km","Разход (kWh/100 км)",0.01,9999.99,0.01]] : []) ] as [keyof typeof emptyTech,string,number,number,number][]).map(([key,label,min,max,step]) => <div className="vehicle-field" key={key}><label htmlFor={`tech-${key}`}>{label}</label><input id={`tech-${key}`} type="number" required min={min} max={max} step={step} value={tech[key]} onChange={e=>setTech({...tech,[key]:e.target.value})}/></div>)}
              </div>
              <p className="vehicle-file-info">Енергийните нива се управляват отделно. Новите автомобили нямат начално ниво до защитеното му задаване.</p>
              <div className="vehicle-form-actions">
                <button
                  type="submit"
                  className="vehicle-primary"
                  disabled={saving}
                >
                  {saving
                    ? "Записване..."
                    : "Запази"}
                </button>

                <button
                  type="button"
                  className="vehicle-cancel"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Отказ
                </button>
              </div>
            </fieldset>
          </form>
        </div>
      )}

      {/* Списък с автомобили */}

      <div className="vehicle-card">
        <h2>Регистрирани автомобили</h2>
        <p className="vehicle-live-status" role="status">
          <span style={{ background: realtimeConnected && !liveError ? "#16a34a" : "#ea580c" }} />
          {liveError ? "Временно неуспешно обновяване" : realtimeConnected ? "Realtime свързан" : "Периодично обновяване на всеки 5 сек."}
        </p>

        {loading ? (
          <p>Зареждане...</p>
        ) : vehicles.length === 0 ? (
          <div className="vehicle-empty">
            <CarFront size={45} />
            <p>Все още няма автомобили.</p>
          </div>
        ) : (
          <div className="vehicle-list">
            {vehicles.map((vehicle) => (
              <div
                className="vehicle-item"
                key={vehicle.id}
              >
                <div className="vehicle-thumbnail">
                  <VehicleImage
                    imagePath={vehicle.image_path}
                    brand={vehicle.brand}
                    model={vehicle.model}
                    height={110}
                  />
                </div>

                <div className="vehicle-info">
                  <h3>
                    {vehicle.brand} {vehicle.model}
                  </h3>

                  <p>
                    {vehicle.registration_number}
                  </p>

                  <small>
                    {companies.find(
                      (company) =>
                        company.id === vehicle.company_id
                    )?.name || "—"}
                  </small>

                  <small>
                    {vehicle.vehicle_type === "autonomous"
                      ? "Автономно такси"
                      : "Стандартно такси"}
                  </small>

                  {vehicle.vehicle_type === "conventional" && (
                    <small>
                      Шофьор:{" "}
                      {drivers.find(
                        (driver) =>
                          driver.id === vehicle.driver_id
                      )?.full_name ||
                        "Няма назначен или видим шофьор"}
                    </small>
                  )}
                </div>

                <span
                  className={
                    `vehicle-status status-${vehicle.status}`
                  }
                >
                  {statusNames[vehicle.status] ||
                    vehicle.status}
                </span>

                <VehicleEnergy vehicle={vehicle} />
                {canManage && (
                  <div className="vehicle-actions">
                    <button
                      className="vehicle-edit"
                      title={
                        vehicle.status === "busy"
                          ? "Автомобилът изпълнява курс"
                          : "Редактирай"
                      }
                      aria-label="Редактирай автомобил"
                      disabled={
                        saving || vehicle.status === "busy"
                      }
                      onClick={() => editVehicle(vehicle)}
                    >
                      <Pencil size={17} />
                    </button>

                    <button
                      className="vehicle-delete"
                      title="Изтрий"
                      aria-label="Изтрий автомобил"
                      disabled={
                        saving || vehicle.status === "busy"
                      }
                      onClick={() => deleteVehicle(vehicle)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        .vehicles-page {
          padding-top: 25px;
          color: #172033;
        }

        .vehicles-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          margin-bottom: 25px;
        }

        .vehicles-heading h1 {
          margin: 0 0 8px;
          font-size: 26px;
          color: #172033;
        }

        .vehicles-heading p {
          margin: 0;
          color: #64748b;
          font-size: 14px;
        }

        .vehicles-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 24px;
        }

        .vehicle-stat,
        .vehicle-card {
          background: #ffffff;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
          padding: 24px;
        }

        .vehicle-stat span {
          font-size: 13px;
          color: #64748b;
        }

        .vehicle-stat h2 {
          font-size: 28px;
          margin: 10px 0 0;
          color: #172033;
        }

        .vehicle-card {
          margin-bottom: 24px;
        }

        .vehicle-card h2 {
          font-size: 18px;
          margin: 0 0 20px;
          color: #172033;
        }

        .vehicle-primary,
        .vehicle-cancel {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 18px;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          cursor: pointer;
        }

        .vehicle-primary {
          background: #2563eb;
          color: #ffffff;
        }

        .vehicle-primary:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .vehicle-cancel {
          background: #e2e8f0;
          color: #334155;
        }

        .vehicle-fieldset {
          border: none;
          padding: 0;
          margin: 0;
          min-width: 0;
        }

        .vehicle-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }

        .vehicle-field {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .vehicle-field label {
          font-size: 13px;
          font-weight: 600;
          color: #475569;
        }

        .vehicle-field input,
        .vehicle-field select {
          width: 100%;
          box-sizing: border-box;
          padding: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          background: #ffffff;
          color: #172033;
          font-size: 14px;
        }

        .vehicle-field select:disabled {
          background: #f1f5f9;
          color: #64748b;
        }

        .vehicle-form-actions {
          display: flex;
          gap: 10px;
          margin-top: 24px;
        }

        .vehicle-photo-section {
          margin-bottom: 26px;
          padding-bottom: 24px;
          border-bottom: 1px solid #e2e8f0;
        }

        .vehicle-photo-title {
          display: block;
          font-size: 14px;
          font-weight: 600;
          color: #475569;
          margin-bottom: 12px;
        }

        .vehicle-photo-preview {
          width: 100%;
          max-width: 440px;
          height: 220px;
          border-radius: 12px;
          overflow: hidden;
          background: #f8fafc;
        }

        .vehicle-photo-preview > img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .vehicle-upload-placeholder {
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          border: 2px dashed #cbd5e1;
          border-radius: 12px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          color: #64748b;
          text-align: center;
          padding: 16px;
        }

        .vehicle-upload-placeholder strong {
          font-size: 14px;
          color: #334155;
        }

        .vehicle-upload-placeholder span {
          font-size: 12px;
        }

        .vehicle-photo-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 14px;
        }

        .vehicle-upload-button {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 11px 16px;
          border-radius: 8px;
          background: #dbeafe;
          color: #2563eb;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .vehicle-upload-button:hover {
          background: #bfdbfe;
        }

        .vehicle-upload-button:focus-within {
          outline: 2px solid #2563eb;
          outline-offset: 3px;
        }

        .vehicle-file-input {
          position: absolute;
          width: 1px;
          height: 1px;
          opacity: 0;
          overflow: hidden;
        }

        .vehicle-fieldset:disabled
        .vehicle-upload-button {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .vehicle-remove-photo {
          display: flex;
          align-items: center;
          gap: 8px;
          border: none;
          border-radius: 8px;
          padding: 11px 16px;
          background: #fee2e2;
          color: #dc2626;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .vehicle-file-info {
          color: #64748b;
          font-size: 12px;
          margin: 10px 0 0;
          overflow-wrap: anywhere;
        }

        .vehicle-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .vehicle-item {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 18px;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          transition: border-color 0.2s;
        }

        .vehicle-item:hover {
          border-color: #bfdbfe;
        }

        .vehicle-thumbnail {
          width: 160px;
          flex-shrink: 0;
        }

        .vehicle-info {
          flex: 1;
          min-width: 0;
          overflow-wrap: anywhere;
        }

        .vehicle-info h3 {
          font-size: 16px;
          margin: 0 0 6px;
          color: #172033;
        }

        .vehicle-info p {
          font-size: 13px;
          color: #475569;
          margin: 0 0 5px;
        }

        .vehicle-info small {
          display: block;
          color: #64748b;
          margin-top: 4px;
        }

        .vehicle-energy-details { flex: 1 1 220px; min-width: 0; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
        .vehicle-energy-details small { color: #64748b; }
        .vehicle-energy-bar { display: flex; flex-direction: column; gap: 5px; }
        .vehicle-energy-track { height: 8px; border-radius: 8px; background: #e2e8f0; overflow: hidden; }
        .vehicle-energy-track > div { height: 100%; border-radius: 8px; transition: width 0.6s linear, background 0.3s; }
        .vehicle-live-status { display: flex; align-items: center; gap: 8px; color: #64748b; font-size: 13px; margin: 0 0 16px; }
        .vehicle-live-status > span { width: 9px; height: 9px; border-radius: 50%; }
        .vehicle-status {
          padding: 7px 12px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
        }

        .status-available {
          background: #dcfce7;
          color: #166534;
        }

        .status-busy {
          background: #ffedd5;
          color: #c2410c;
        }

        .status-maintenance {
          background: #fef3c7;
          color: #92400e;
        }

        .status-inactive {
          background: #e2e8f0;
          color: #475569;
        }

        .vehicle-actions {
          display: flex;
          gap: 8px;
        }

        .vehicle-edit,
        .vehicle-delete {
          display: grid;
          place-items: center;
          width: 36px;
          height: 36px;
          border: none;
          border-radius: 8px;
          padding: 0;
          cursor: pointer;
        }

        .vehicle-edit {
          background: #dbeafe;
          color: #2563eb;
        }

        .vehicle-delete {
          background: #fee2e2;
          color: #dc2626;
        }

        .vehicle-error,
        .vehicle-success {
          padding: 14px;
          margin-bottom: 20px;
          border-radius: 8px;
        }

        .vehicle-error {
          background: #fee2e2;
          color: #b91c1c;
        }

        .vehicle-success {
          background: #dcfce7;
          color: #166534;
        }

        .vehicle-empty {
          padding: 35px;
          text-align: center;
          color: #94a3b8;
        }

        .vehicles-page button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        @media (max-width: 1000px) {
          .vehicles-stats {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

          .vehicle-item {
            flex-wrap: wrap;
          }
        }

        @media (max-width: 650px) {
          .vehicles-heading {
            flex-direction: column;
            align-items: flex-start;
          }

          .vehicle-form-grid {
            grid-template-columns: 1fr;
          }

          .vehicle-item {
            flex-wrap: wrap;
            padding: 14px;
          }

          .vehicle-thumbnail {
            width: 100%;
          }

          .vehicle-info {
            flex-basis: 100%;
          }

          .vehicle-card {
            padding: 16px;
          }

          .vehicle-stat {
            padding: 16px;
          }

          .vehicle-photo-preview {
            max-width: 100%;
          }
        }
      `}</style>
    </section>
  );
}
