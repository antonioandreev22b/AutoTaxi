
import {
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import {
  CarFront,
  MapPin,
  Route,
  CheckCircle2,
  RefreshCw,
  Search,
  Cpu,
  Gauge,
  Clock,
  Navigation,
  AlertCircle,
  Loader2,
} from "lucide-react";

import { supabase } from "../lib/supabase";

import GPSMap from "../components/GPSMap";
import type { GPSVehicle } from "../components/GPSMap";

import VehicleImage from "../components/VehicleImage";

// ==========================================
// Помощни функции
// ==========================================

function hasLocation(vehicle: GPSVehicle) {
  return (
    vehicle.latitude !== null &&
    vehicle.longitude !== null &&
    Number.isFinite(vehicle.latitude) &&
    Number.isFinite(vehicle.longitude) &&
    Math.abs(vehicle.latitude) <= 90 &&
    Math.abs(vehicle.longitude) <= 180
  );
}

function getStatusName(status: string) {
  switch (status) {
    case "available":
      return "Свободен";

    case "busy":
      return "Зает";

    case "maintenance":
      return "В сервиз";

    case "inactive":
      return "Неактивен";

    default:
      return "Неизвестен";
  }
}

function getStatusColor(status: string) {
  switch (status) {
    case "available":
      return "#16a34a";

    case "busy":
      return "#ea580c";

    default:
      return "#64748b";
  }
}

function formatDate(value: string | null) {
  if (!value) return "Няма данни";

  return new Date(value).toLocaleString("bg-BG");
}

function GPSEnergy({ vehicle: v }: { vehicle: GPSVehicle }) {
  if (!v.powertrain_type) return null;
  const fmt = (n: number | null) => n == null ? "—" : n.toLocaleString("bg-BG", { maximumFractionDigits: 2 });
  const levels = [
    ...(v.powertrain_type !== "electric" ? [{ label: "Гориво", level: v.fuel_level_liters, capacity: v.fuel_capacity_liters, consumption: v.fuel_consumption_per_100km, unit: "л" }] : []),
    ...(["electric", "plug_in_hybrid"].includes(v.powertrain_type) ? [{ label: "Батерия", level: v.battery_level_kwh, capacity: v.battery_capacity_kwh, consumption: v.energy_consumption_per_100km, unit: "kWh" }] : []),
  ];
  return <div className="gps-energy">
    <strong>Енергийно състояние</strong>
    {levels.map(({ label, level, capacity, consumption, unit }) => {
      const percent = level != null && capacity != null && capacity > 0 ? Math.max(0, Math.min(100, level / capacity * 100)) : null;
      const range = level != null && consumption != null && consumption > 0 ? level / consumption * 100 : null;
      const color = percent == null ? "#64748b" : percent < 10 ? "#991b1b" : percent < 20 ? "#dc2626" : percent < 50 ? "#ea580c" : "#16a34a";
      return <div key={label}>
        <div className="gps-energy-label"><span>{label}</span><strong style={{ color }}>{percent == null ? "—" : fmt(percent) + "%"}</strong></div>
        {percent != null && <div className="gps-energy-track" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${percent}%`, background: color }} /></div>}
        <small>{fmt(level)} / {fmt(capacity)} {unit}</small>
        <small>Разход: {fmt(consumption)} {unit}/100 км · Пробег: {fmt(range == null ? null : Math.round(range))} км</small>
        {percent != null && percent < 20 && <strong style={{ color }}>{percent < 10 ? "Критично ниво" : "Ниско ниво"}</strong>}
      </div>;
    })}
    <small>Симулационен километраж: {fmt(v.odometer_km)} км</small>
    <small>Техническа максимална скорост: {fmt(v.max_speed_kmh)} км/ч</small>
  </div>;
}

const filters = [
  { value: "all", label: "Всички" },
  { value: "available", label: "Свободни" },
  { value: "busy", label: "Заети" },
  { value: "autonomous", label: "Автономни" },
  { value: "conventional", label: "Стандартни" },
];

// ==========================================
// Основен компонент
// ==========================================

export default function GPS() {

  const [vehicles, setVehicles] =
    useState<GPSVehicle[]>([]);

  const [selectedVehicleId, setSelectedVehicleId] =
    useState<string | null>(null);

  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] =
    useState<string | null>(null);

  const loadingRef = useRef(false);

const [realtimeConnected, setRealtimeConnected] =
  useState(false);

  // ========================================
  // Зареждане от Supabase
  // ========================================

  const loadVehicles = useCallback(async () => {

    if (loadingRef.current) return;

    loadingRef.current = true;
    setRefreshing(true);

    try {

      const { data, error } = await supabase.rpc(
        "get_gps_vehicles"
      );

      if (error) {
        throw new Error(error.message);
      }

      const newVehicles: GPSVehicle[] = data || [];

      setVehicles(newVehicles);

      setSelectedVehicleId((previous) => {

        if (
          previous &&
          newVehicles.some(
            (v) => v.vehicle_id === previous
          )
        ) {
          return previous;
        }

        return null;
      });

      setLastUpdated(new Date().toISOString());
      setError("");

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "GPS данните не могат да бъдат заредени."
      );

      // При грешка не показваме стари
      // потенциално неразрешени GPS данни.

      setVehicles([]);
      setSelectedVehicleId(null);

    } finally {

      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;

    }

  }, []);

  // ========================================
  // Автоматично обновяване
  // ========================================

  useEffect(() => {

  let active = true;

  void loadVehicles();

  const channel = supabase
    .channel("autotaxi-gps-realtime")

    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "vehicle_locations",
      },
      () => {
        if (active) {
          void loadVehicles();
        }
      }
    )

    .subscribe((status) => {

      if (!active) return;

      setRealtimeConnected(
        status === "SUBSCRIBED"
      );

      if (status === "SUBSCRIBED") {
        void loadVehicles();
      }

    });

  // Резервно обновяване на данните

  const interval = window.setInterval(() => {
    void loadVehicles();
  }, 5000);

  return () => {

    active = false;

    window.clearInterval(interval);

    void supabase.removeChannel(channel);

  };

}, [loadVehicles]);

  // ========================================
  // Статистики
  // ========================================

  const availableCount = vehicles.filter(
    (v) => v.vehicle_status === "available"
  ).length;

  const busyCount = vehicles.filter(
    (v) => v.vehicle_status === "busy"
  ).length;

  const locatedCount = vehicles.filter(
    hasLocation
  ).length;

  // ========================================
  // Филтриране
  // ========================================

  const filteredVehicles = vehicles.filter((vehicle) => {

    const matchesFilter =
      filter === "all" ||
      vehicle.vehicle_status === filter ||
      vehicle.vehicle_type === filter;

    const query = search.trim().toLowerCase();

    const searchableText = [
      vehicle.brand,
      vehicle.model,
      vehicle.registration_number,
    ]
      .join(" ")
      .toLowerCase();

    return (
      matchesFilter &&
      searchableText.includes(query)
    );

  });

  const selectedVehicle = filteredVehicles.find(
    (vehicle) =>
      vehicle.vehicle_id === selectedVehicleId
  );

  const visibleSelectedId =
    selectedVehicle?.vehicle_id ?? null;

  // ========================================
  // Интерфейс
  // ========================================

  return (

    <div className="gps-page">

      {/* Заглавие */}

      <div className="gps-header">

        <div>

          <h1>GPS проследяване</h1>

          <p>
            Наблюдавайте позициите и статусите
            на автомобилите.
          </p>

        </div>

        <button
          type="button"
          className="gps-refresh"
          disabled={refreshing}
          onClick={() => void loadVehicles()}
        >

          <RefreshCw
            size={18}
            className={
              refreshing ? "gps-spinner" : ""
            }
          />

          Обнови

        </button>

      </div>

      {/* Статистики */}

      <div className="gps-stats">

        <div className="gps-stat">

          <div className="gps-stat-icon blue">
            <CarFront size={25} />
          </div>

          <div>
            <span>Всички автомобили</span>
            <strong>{vehicles.length}</strong>
          </div>

        </div>

        <div className="gps-stat">

          <div className="gps-stat-icon green">
            <CheckCircle2 size={25} />
          </div>

          <div>
            <span>Свободни автомобили</span>
            <strong>{availableCount}</strong>
          </div>

        </div>

        <div className="gps-stat">

          <div className="gps-stat-icon orange">
            <Route size={25} />
          </div>

          <div>
            <span>Заети автомобили</span>
            <strong>{busyCount}</strong>
          </div>

        </div>

        <div className="gps-stat">

          <div className="gps-stat-icon purple">
            <MapPin size={25} />
          </div>

          <div>
            <span>С GPS позиция</span>
            <strong>{locatedCount}</strong>
          </div>

        </div>

      </div>

      {/* Информация за симулацията */}

      <div className="gps-simulation-info">

        <Cpu size={21} />

        <div>

          <strong>Режим на GPS симулация</strong>

          <p>
            Позициите са демонстрационни.
            Системата не управлява реални автомобили.
          </p>

        </div>

      </div>

      {/* Грешки */}

      {error && (

        <div className="gps-error">

          <AlertCircle size={20} />

          <span>{error}</span>

        </div>

      )}

      {/* Търсене и филтри */}

      <div className="gps-toolbar">

        <div className="gps-filters">

          {filters.map((item) => (

            <button
              type="button"
              key={item.value}
              aria-pressed={filter === item.value}
              className={
                "gps-filter " +
                (
                  filter === item.value
                    ? "gps-filter-active"
                    : ""
                )
              }
              onClick={() => {
                setFilter(item.value);
                setSelectedVehicleId(null);
              }}
            >

              {item.label}

            </button>

          ))}

        </div>

        <div className="gps-search">

          <Search size={19} />

          <input
            type="text"
            placeholder="Търсене на автомобил..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedVehicleId(null);
            }}
          />

        </div>

      </div>

      {/* Зареждане */}

      {loading ? (

        <div className="gps-empty">

          <Loader2
            size={32}
            className="gps-spinner"
          />

          <h3>Зареждане на GPS данните...</h3>

        </div>

      ) : (

        <>

          <div className="gps-layout">

            {/* Карта */}

            <GPSMap
              vehicles={filteredVehicles}
              selectedVehicleId={visibleSelectedId}
              onSelectVehicle={setSelectedVehicleId}
            />

            {/* Списък с автомобили */}

            <div className="gps-vehicles-panel">

              <div className="gps-panel-header">

                <h3>
                  Автомобили ({filteredVehicles.length})
                </h3>

                <span
  className={
    realtimeConnected
      ? "gps-realtime-online"
      : "gps-realtime-offline"
  }
>
                <span className="gps-realtime-dot" />
                    {realtimeConnected
                     ? "Връзка в реално време"
                    : "Резервно обновяване"}
                </span>

              </div>

              <div className="gps-vehicles-list">

                {filteredVehicles.length === 0 ? (

                  <div className="gps-empty">

                    <CarFront size={36} />

                    <h3>Няма автомобили</h3>

                    <p>
                      Няма намерени автомобили
                      според избраните филтри.
                    </p>

                  </div>

                ) : (

                  filteredVehicles.map((vehicle) => {

                    const selected =
                      vehicle.vehicle_id ===
                      visibleSelectedId;

                    return (

                      <div
                        key={vehicle.vehicle_id}
                        className={
                          "gps-vehicle-card " +
                          (
                            selected
                              ? "gps-vehicle-selected"
                              : ""
                          )
                        }
                      >

                        <VehicleImage
                          imagePath={vehicle.image_path}
                          brand={vehicle.brand}
                          model={vehicle.model}
                          height={140}
                        />

                        <div className="gps-vehicle-heading">

                          <div>

                            <h4>
                              {vehicle.brand}{" "}
                              {vehicle.model}
                            </h4>

                            <span>
                              {vehicle.registration_number}
                            </span>

                          </div>

                          <span
                            className="gps-status"
                            style={{
                              color: getStatusColor(
                                vehicle.vehicle_status
                              ),
                            }}
                          >

                            ● {getStatusName(
                              vehicle.vehicle_status
                            )}

                          </span>

                        </div>

                        <div className="gps-vehicle-type">

                          {vehicle.vehicle_type ===
                            "autonomous"
                              ? <Cpu size={16} />
                              : <CarFront size={16} />}

                          {vehicle.vehicle_type ===
                            "autonomous"
                              ? "Автономно такси"
                              : "Стандартно такси"}

                        </div>

                        <div className="gps-vehicle-metrics">

                          <div>

                            <Gauge size={18} />

                            <span>Скорост</span>

                            <strong>
                              {vehicle.speed_kmh !== null
                                ? vehicle.speed_kmh
                                    .toFixed(1) + " км/ч"
                                : "—"}
                            </strong>

                          </div>

                          <div>

                            <Navigation size={18} />

                            <span>Посока</span>

                            <strong>
                              {vehicle.heading !== null
                                ? vehicle.heading
                                    .toFixed(0) + "°"
                                : "—"}
                            </strong>

                          </div>

                        </div>

                        <GPSEnergy vehicle={vehicle} />

                        {vehicle.route_progress !== null && (

                          <div className="gps-progress">

                            <div className="gps-progress-label">

                              <span>Напредък на курса</span>

                              <strong>
                                {vehicle.route_progress
                                  .toFixed(0)}%
                              </strong>

                            </div>

                            <div className="gps-progress-track">

                              <div
                                className="gps-progress-fill"
                                style={{
                                  width: `${
                                    Math.max(
                                      0,
                                      Math.min(
                                        100,
                                        vehicle.route_progress
                                      )
                                    )
                                  }%`,
                                }}
                              />

                            </div>

                          </div>

                        )}

                        <div className="gps-location-info">

                          <Clock size={15} />

                          <span>

                            Последна GPS позиция:

                            <br />

                            {formatDate(
                              vehicle.recorded_at
                            )}

                          </span>

                        </div>

                        <button
                          type="button"
                          className="gps-locate-button"
                          disabled={!hasLocation(vehicle)}
                          aria-pressed={selected}
                          onClick={() =>
                            setSelectedVehicleId(
                              vehicle.vehicle_id
                            )
                          }
                        >

                          <MapPin size={17} />

                          {!hasLocation(vehicle)
                            ? "Няма GPS позиция"
                            : selected
                              ? "Избран автомобил"
                              : "Покажи на картата"}

                        </button>

                      </div>

                    );

                  })

                )}

              </div>

            </div>

          </div>

          {/* Информация за избрания автомобил */}

          {selectedVehicle && (

            <div className="gps-details">

              <div className="gps-details-header">

                <div>

                  <h3>Информация за автомобила</h3>

                  <p>
                    {selectedVehicle.brand}{" "}
                    {selectedVehicle.model}
                    {" · "}
                    {selectedVehicle.registration_number}
                  </p>

                </div>

                <button
                  type="button"
                  className="gps-refresh"
                  onClick={() =>
                    setSelectedVehicleId(null)
                  }
                >

                  Затвори

                </button>

              </div>

              {selectedVehicle.active_ride_id && (
                <div className="gps-simulation-info">
                  <Route size={21} />
                  <div>
                    <strong>Маршрут на активния курс</strong>
                    <p>От: {selectedVehicle.pickup_address ?? "—"}</p>
                    <p>До: {selectedVehicle.destination_address ?? "—"}</p>
                    <p>{selectedVehicle.distance_km ?? "—"} км · {selectedVehicle.estimated_duration_minutes ?? "—"} мин.</p>
                  </div>
                </div>
              )}
              <GPSEnergy vehicle={selectedVehicle} />
              <div className="gps-details-grid">

                <div>

                  <span>Географска ширина</span>

                  <strong>
                    {selectedVehicle.latitude !== null
                      ? selectedVehicle.latitude.toFixed(6)
                      : "—"}
                  </strong>

                </div>

                <div>

                  <span>Географска дължина</span>

                  <strong>
                    {selectedVehicle.longitude !== null
                      ? selectedVehicle.longitude.toFixed(6)
                      : "—"}
                  </strong>

                </div>

                <div>

                  <span>Скорост</span>

                  <strong>
                    {selectedVehicle.speed_kmh !== null
                      ? selectedVehicle.speed_kmh
                          .toFixed(1) + " км/ч"
                      : "—"}
                  </strong>

                </div>

                <div>

                  <span>Източник на GPS</span>

                  <strong>
                    {selectedVehicle.is_simulated === true
                      ? "Симулация"
                      : selectedVehicle.is_simulated === false
                        ? "Реален GPS"
                        : "Няма данни"}
                  </strong>

                </div>

                <div>

                  <span>Статус</span>

                  <strong
                    style={{
                      color: getStatusColor(
                        selectedVehicle.vehicle_status
                      ),
                    }}
                  >
                    {getStatusName(
                      selectedVehicle.vehicle_status
                    )}
                  </strong>

                </div>

                <div>

                  <span>Последна позиция</span>

                  <strong>
                    {formatDate(
                      selectedVehicle.recorded_at
                    )}
                  </strong>

                </div>

              </div>

            </div>

          )}

          <div className="gps-footer">

            <RefreshCw size={14} />

            {error
              ? "GPS данните са недостъпни."
              : "Последно зареждане: " +
                formatDate(lastUpdated)}

          </div>

        </>

      )}

      {/* =====================================
          CSS ДИЗАЙН
      ===================================== */}

      <style>{`

        .gps-energy { display: grid; gap: 8px; padding: 12px; margin: 12px 0; border: 1px solid #e2e8f0; border-radius: 9px; background: #f8fafc; font-size: 12px; }
        .gps-energy-label { display: flex; justify-content: space-between; gap: 8px; }
        .gps-energy small { display: block; color: #475569; margin-top: 5px; }
        .gps-energy-track { height: 8px; border-radius: 8px; background: #e2e8f0; overflow: hidden; margin: 6px 0; }
        .gps-energy-track > div { height: 100%; transition: width 600ms ease; }
        .gps-page {
          width: 100%;
          min-width: 0;
          color: #172033;
        }

        .gps-page * {
          box-sizing: border-box;
        }

        .gps-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 26px;
        }

        .gps-header h1 {
          margin: 0 0 8px;
          font-size: 28px;
          font-weight: 700;
        }

        .gps-header p {
          margin: 0;
          color: #64748b;
          font-size: 14px;
          line-height: 1.5;
        }

        .gps-refresh {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 11px 17px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 9px;
          color: #334155;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .gps-refresh:hover:not(:disabled) {
          background: #f1f5f9;
        }

        .gps-page button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        /* Статистики */

        .gps-stats {
          display: grid;
          grid-template-columns:
            repeat(4, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 24px;
        }

        .gps-stat {
          display: flex;
          align-items: center;
          gap: 15px;
          padding: 21px;
          min-width: 0;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 13px;
          box-shadow: 0 3px 12px rgba(0,0,0,0.03);
        }

        .gps-stat-icon {
          width: 48px;
          height: 48px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 12px;
        }

        .gps-stat-icon.blue {
          background: #eff6ff;
          color: #2563eb;
        }

        .gps-stat-icon.green {
          background: #f0fdf4;
          color: #16a34a;
        }

        .gps-stat-icon.orange {
          background: #fff7ed;
          color: #ea580c;
        }

        .gps-stat-icon.purple {
          background: #f5f3ff;
          color: #7c3aed;
        }

        .gps-stat > div:last-child {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }

        .gps-stat span {
          font-size: 12px;
          color: #64748b;
        }

        .gps-stat strong {
          font-size: 28px;
          font-weight: 750;
        }

        /* Информация за симулацията */

        .gps-simulation-info {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 16px;
          margin-bottom: 24px;
          border: 1px solid #bfdbfe;
          border-radius: 10px;
          background: #eff6ff;
          color: #2563eb;
        }

        .gps-simulation-info svg {
          flex-shrink: 0;
        }

        .gps-simulation-info strong {
          font-size: 13px;
        }

        .gps-simulation-info p {
          margin: 5px 0 0;
          font-size: 12px;
          line-height: 1.5;
          color: #475569;
        }

        /* Филтри и търсене */

        .gps-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 22px;
        }

        .gps-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          padding: 5px;
          background: #e9edf4;
          border-radius: 10px;
        }

        .gps-filter {
          padding: 10px 15px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: #64748b;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .gps-filter-active {
          background: #ffffff;
          color: #2563eb;
          box-shadow: 0 2px 6px rgba(0,0,0,0.06);
        }

        .gps-search {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 15px;
          border: 1px solid #e2e8f0;
          border-radius: 9px;
          background: #ffffff;
          color: #94a3b8;
          min-width: 0;
        }

        .gps-search input {
          border: none;
          outline: none;
          background: transparent;
          color: #172033;
          font-size: 13px;
          width: 200px;
          min-width: 0;
        }

        .gps-search:focus-within {
          border-color: #2563eb;
        }

        /* Основно разположение */

        .gps-layout {
          display: grid;
          grid-template-columns:
            minmax(0, 1fr) 330px;
          align-items: start;
          gap: 22px;
        }

        /* Списък с автомобили */

        .gps-vehicles-panel {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          overflow: hidden;
          min-width: 0;
        }

        .gps-panel-header {
          padding: 20px;
          border-bottom: 1px solid #e2e8f0;
        }

        .gps-panel-header h3 {
          margin: 0 0 6px;
          font-size: 18px;
        }

        .gps-panel-header span {
          color: #94a3b8;
          font-size: 11px;
        }
          .gps-panel-header .gps-realtime-online,
.gps-panel-header .gps-realtime-offline {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 600;
}

.gps-panel-header .gps-realtime-online {
  background: #f0fdf4;
  color: #16a34a;
}

.gps-panel-header .gps-realtime-offline {
  background: #fff7ed;
  color: #ea580c;
}

.gps-realtime-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.gps-realtime-online .gps-realtime-dot {
  animation: gps-live-pulse 2s infinite;
}

@keyframes gps-live-pulse {
  0%, 100% {
    opacity: 1;
  }

  50% {
    opacity: 0.4;
  }
}

        .gps-vehicles-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 14px;
          max-height: 610px;
          overflow-y: auto;
        }

        .gps-vehicle-card {
          padding: 13px;
          border: 2px solid #e2e8f0;
          border-radius: 12px;
          background: #ffffff;
          min-width: 0;
        }

        .gps-vehicle-selected {
          border-color: #2563eb;
          background: #eff6ff;
        }

        .gps-vehicle-card img {
          object-fit: contain !important;
        }

        .gps-vehicle-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 13px;
        }

        .gps-vehicle-heading h4 {
          margin: 0 0 5px;
          font-size: 15px;
          overflow-wrap: anywhere;
        }

        .gps-vehicle-heading span {
          color: #64748b;
          font-size: 12px;
        }

        .gps-status {
          font-size: 11px !important;
          font-weight: 600;
        }

        .gps-vehicle-type {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 11px;
          color: #475569;
          font-size: 12px;
        }

        /* Скорост и посока */

        .gps-vehicle-metrics {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 9px;
          margin-top: 14px;
        }

        .gps-vehicle-metrics > div {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 11px;
          border-radius: 8px;
          background: #f8fafc;
        }

        .gps-vehicle-metrics svg {
          color: #2563eb;
        }

        .gps-vehicle-metrics span {
          color: #64748b;
          font-size: 11px;
        }

        .gps-vehicle-metrics strong {
          font-size: 15px;
        }

        /* Напредък */

        .gps-progress {
          margin-top: 15px;
        }

        .gps-progress-label {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          font-size: 11px;
          margin-bottom: 8px;
          color: #64748b;
        }

        .gps-progress-label strong {
          color: #2563eb;
        }

        .gps-progress-track {
          height: 7px;
          border-radius: 20px;
          background: #e2e8f0;
          overflow: hidden;
        }

        .gps-progress-fill {
          height: 100%;
          border-radius: 20px;
          background: #2563eb;
          transition: width 0.4s;
        }

        /* GPS информация */

        .gps-location-info {
          display: flex;
          align-items: flex-start;
          gap: 7px;
          margin-top: 13px;
          color: #64748b;
          font-size: 11px;
          line-height: 1.6;
        }

        .gps-location-info svg {
          flex-shrink: 0;
        }

        .gps-locate-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          padding: 11px;
          margin-top: 13px;
          border: none;
          border-radius: 8px;
          background: #2563eb;
          color: #ffffff;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }

        .gps-locate-button:hover:not(:disabled) {
          background: #1d4ed8;
        }

        /* Избран автомобил */

        .gps-details {
          margin-top: 24px;
          padding: 22px;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          background: #ffffff;
        }

        .gps-details-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 20px;
        }

        .gps-details-header h3 {
          margin: 0 0 7px;
          font-size: 19px;
        }

        .gps-details-header p {
          margin: 0;
          font-size: 13px;
          color: #64748b;
        }

        .gps-details-grid {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 12px;
        }

        .gps-details-grid > div {
          display: flex;
          flex-direction: column;
          gap: 9px;
          padding: 16px;
          border-radius: 9px;
          background: #f8fafc;
          min-width: 0;
        }

        .gps-details-grid span {
          color: #64748b;
          font-size: 12px;
        }

        .gps-details-grid strong {
          font-size: 14px;
          overflow-wrap: anywhere;
        }

        /* Съобщения */

        .gps-error {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 15px;
          margin-bottom: 20px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          border-radius: 9px;
          color: #dc2626;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .gps-error svg {
          flex-shrink: 0;
        }

        .gps-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 12px;
          padding: 40px 15px;
          color: #94a3b8;
        }

        .gps-empty h3 {
          margin: 0;
          color: #334155;
          font-size: 16px;
        }

        .gps-empty p {
          margin: 0;
          font-size: 12px;
          line-height: 1.5;
        }

        .gps-footer {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 20px;
          color: #94a3b8;
          font-size: 11px;
        }

        .gps-spinner {
          animation: gps-spin 1s linear infinite;
        }

        @keyframes gps-spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        /* Адаптивен дизайн */

        @media (max-width: 1300px) {

          .gps-stats {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

        }

        @media (max-width: 1100px) {

          .gps-layout {
            grid-template-columns: 1fr;
          }

          .gps-vehicles-list {
            display: grid;
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
            max-height: none;
          }

        }

        @media (max-width: 700px) {

          .gps-header {
            flex-wrap: wrap;
          }

          .gps-header h1 {
            font-size: 23px;
          }

          .gps-stat {
            flex-direction: column;
            align-items: flex-start;
            padding: 15px;
          }

          .gps-stat strong {
            font-size: 23px;
          }

          .gps-stats {
            gap: 10px;
          }

          .gps-search {
            width: 100%;
          }

          .gps-search input {
            flex: 1;
            width: 100%;
          }

          .gps-filter {
            padding: 8px 10px;
            font-size: 11px;
          }

          .gps-vehicles-list {
            grid-template-columns: 1fr;
          }

          .gps-details-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

          .gps-details-header {
            flex-wrap: wrap;
          }

        }

        @media (max-width: 380px) {

          .gps-details-grid {
            grid-template-columns: 1fr;
          }

        }

      `}</style>

    </div>

  );

}
