
import {
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import {
  ClipboardList,
  CarFront,
  Route,
  CheckCircle2,
  MapPin,
  Navigation,
  Clock,
  RefreshCw,
  Search,
  User,
  Cpu,
  AlertCircle,
  Loader2,
  Play,
  Flag,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { formatPrice } from "../lib/routing";
import { rankVehicles } from "../lib/vehicleRanking";
import VehicleImage from "../components/VehicleImage";

// ==========================================
// Типове
// ==========================================

type BookingStatus =
  | "pending"
  | "assigned"
  | "accepted"
  | "in_progress"
  | "completed"
  | "cancelled";

type NextStatus = "accepted" | "in_progress" | "completed";

const autonomousActions = {
  assigned: { next: "accepted", label: "Приеми автономния курс", Icon: CheckCircle2 },
  accepted: { next: "in_progress", label: "Започни автономния курс", Icon: Play },
  in_progress: { next: "completed", label: "Приключи автономния курс", Icon: Flag },
} as const;

const autonomousStages = ["assigned", "accepted", "in_progress", "completed"] as const;

type VehicleType =
  | "conventional"
  | "autonomous";

type Booking = {
  id: string;
  customer_name: string | null;
  pickup_address: string;
  destination_address: string;
  vehicle_type: VehicleType;
  status: BookingStatus;
  distance_km: number | null;
  estimated_duration_minutes: number | null;
  estimated_price: number | null;
  vehicle_id: string | null;
  vehicle_name: string | null;
  registration_number: string | null;
  driver_name: string | null;
  ride_id: string | null;
  created_at: string | null;
  image_path: string | null;
  pickup_latitude: number | null;
  pickup_longitude: number | null;
};

type Vehicle = {
  id: string;
  brand: string;
  model: string;
  registration_number: string;
  vehicle_type: VehicleType;
  driver_id: string | null;
  driver_name: string | null;
  status: string;
  image_path: string | null;
  latitude: number | null;
  longitude: number | null;
  location_recorded_at: string | null;
};

const statusNames: Record<BookingStatus, string> = {
  pending: "Изчакваща",
  assigned: "Назначена",
  accepted: "Приета",
  in_progress: "В изпълнение",
  completed: "Завършена",
  cancelled: "Отменена",
};

const filters = [
  { value: "all", label: "Всички" },
  { value: "pending", label: "Нови" },
  { value: "active", label: "Активни" },
  { value: "completed", label: "Завършени" },
  { value: "cancelled", label: "Отменени" },
];

function isActive(status: BookingStatus) {
  return [
    "assigned",
    "accepted",
    "in_progress",
  ].includes(status);
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleString("bg-BG", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

// ==========================================
// Основен компонент
// ==========================================

export default function Dispatch() {

  const [bookings, setBookings] =
    useState<Booking[]>([]);

  const [vehicles, setVehicles] =
    useState<Vehicle[]>([]);

  const [selectedVehicles, setSelectedVehicles] =
    useState<Record<string, string>>({});

  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [assigningId, setAssigningId] =
    useState<string | null>(null);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const busy = assigningId !== null || updatingId !== null;

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadingRef = useRef(false);
  const assigningRef = useRef(false);

  // ========================================
  // Зареждане на данните
  // ========================================

  const loadData = useCallback(async () => {

    if (loadingRef.current) return;

    loadingRef.current = true;
    setRefreshing(true);

    try {

      const [bookingResult, vehicleResult] =
        await Promise.all([
          supabase.rpc("get_dispatch_bookings"),
          supabase.rpc("get_available_dispatch_vehicles"),
        ]);

      if (bookingResult.error) {
        throw new Error(bookingResult.error.message);
      }

      if (vehicleResult.error) {
        throw new Error(vehicleResult.error.message);
      }

      const newBookings: Booking[] =
        bookingResult.data || [];

      const newVehicles: Vehicle[] =
        vehicleResult.data || [];

      setBookings(newBookings);
      setVehicles(newVehicles);
      setError("");

      // Премахване на невалидни избори

      setSelectedVehicles((previous) => {

        const updated: Record<string, string> = {};

        for (const [bookingId, vehicleId]
          of Object.entries(previous)) {

          const booking = newBookings.find(
            (b) =>
              b.id === bookingId &&
              b.status === "pending"
          );

          const vehicle = newVehicles.find(
            (v) =>
              v.id === vehicleId &&
              v.vehicle_type === booking?.vehicle_type
          );

          if (booking && vehicle) {
            updated[bookingId] = vehicleId;
          }
        }

        return updated;
      });

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Данните не могат да бъдат заредени."
      );

    } finally {

      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;

    }

  }, []);

  // Автоматично обновяване на всеки 10 секунди

  useEffect(() => {

    void loadData();

    const interval = window.setInterval(() => {
      if (!assigningRef.current) {
        void loadData();
      }
    }, 10000);

    return () => {
      window.clearInterval(interval);
    };

  }, [loadData]);

  // ========================================
  // Назначаване на автомобил
  // ========================================

  async function assignVehicle(bookingId: string) {

    if (
      assigningRef.current ||
      loadingRef.current
    ) return;

    setError("");
    setSuccess("");

    const vehicleId = selectedVehicles[bookingId];

    if (!vehicleId) {
      setError("Изберете свободен автомобил.");
      return;
    }

    const vehicle = vehicles.find(
      (v) => v.id === vehicleId
    );

    const booking = bookings.find(
      (b) => b.id === bookingId
    );

    if (
      !vehicle ||
      !booking ||
      booking.status !== "pending" ||
      vehicle.vehicle_type !== booking.vehicle_type
    ) {
      setError(
        "Автомобилът или поръчката вече не са налични."
      );

      await loadData();
      return;
    }

    assigningRef.current = true;
    setAssigningId(bookingId);

    try {

      const { error } = await supabase.rpc(
        "assign_booking",
        {
          p_booking_id: bookingId,
          p_vehicle_id: vehicleId,
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      setSelectedVehicles((previous) => {
        const updated = { ...previous };
        delete updated[bookingId];
        return updated;
      });

      setSuccess(
        `${vehicle.brand} ${vehicle.model} ` +
        "е назначен успешно към поръчката."
      );

      await loadData();

    } catch (err) {

      const message =
        err instanceof Error
          ? err.message
          : "Автомобилът не може да бъде назначен.";

      await loadData();
      setError(message);

    } finally {

      assigningRef.current = false;
      setAssigningId(null);

    }
  }

  async function updateAutonomousRide(booking: Booking, next: NextStatus) {
    if (assigningRef.current || loadingRef.current) return;
    if (booking.vehicle_type !== "autonomous" || !booking.ride_id) return;
    if (!isActive(booking.status)) return;
    const action = autonomousActions[booking.status as keyof typeof autonomousActions];
    if (!action || action.next !== next) return;
    if (next === "completed" && !window.confirm("Да приключим ли автономния курс?")) return;

    assigningRef.current = true;
    setUpdatingId(booking.id);
    setError("");
    setSuccess("");
    try {
      const { error } = await supabase.rpc("update_autonomous_ride_status", {
        p_ride_id: booking.ride_id,
        p_new_status: next,
      });
      if (error) throw new Error(error.message);
      setSuccess(next === "completed"
        ? "Автономният курс е завършен. Автомобилът е свободен."
        : next === "accepted" ? "Автономният курс е приет." : "Автономният курс е започнат.");
      await loadData();
    } catch (err) {
      await loadData();
      setError(err instanceof Error ? err.message : "Статусът не може да бъде променен.");
    } finally {
      assigningRef.current = false;
      setUpdatingId(null);
    }
  }

  // ========================================
  // Статистики
  // ========================================

  const pendingCount = bookings.filter(
    (b) => b.status === "pending"
  ).length;

  const activeCount = bookings.filter(
    (b) => isActive(b.status)
  ).length;

  const completedCount = bookings.filter(
    (b) => b.status === "completed"
  ).length;

  const availableCount = vehicles.length;

  // ========================================
  // Филтриране и търсене
  // ========================================

  const filteredBookings = bookings.filter((b) => {

    const matchesFilter =
      filter === "all" ||
      (filter === "active" && isActive(b.status)) ||
      b.status === filter;

    const query = search.trim().toLowerCase();

    const searchableText = [
      b.id,
      b.customer_name,
      b.pickup_address,
      b.destination_address,
      b.vehicle_name,
      b.registration_number,
      b.driver_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      matchesFilter &&
      searchableText.includes(query)
    );

  });

  // ========================================
  // Интерфейс
  // ========================================

  return (

    <div className="dispatch-page">

      {/* Заглавие */}

      <div className="dispatch-header">

        <div>
          <h1>Управление на курсове</h1>
          <p>
            Управлявайте поръчките и автомобилите
            на вашата компания.
          </p>
        </div>

        <button
          type="button"
          className="dispatch-refresh"
          onClick={() => void loadData()}
          disabled={refreshing || busy}
        >
          <RefreshCw
            size={18}
            className={
              refreshing ? "dispatch-spinner" : ""
            }
          />
          Обнови
        </button>

      </div>

      {/* Статистики */}

      <div className="dispatch-stats">

        <div className="dispatch-stat">
          <div className="dispatch-stat-icon orange">
            <ClipboardList size={25} />
          </div>
          <div>
            <span>Нови поръчки</span>
            <strong>{pendingCount}</strong>
          </div>
        </div>

        <div className="dispatch-stat">
          <div className="dispatch-stat-icon blue">
            <Route size={25} />
          </div>
          <div>
            <span>Активни курсове</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="dispatch-stat">
          <div className="dispatch-stat-icon green">
            <CarFront size={25} />
          </div>
          <div>
            <span>Свободни автомобили</span>
            <strong>{availableCount}</strong>
          </div>
        </div>

        <div className="dispatch-stat">
          <div className="dispatch-stat-icon purple">
            <CheckCircle2 size={25} />
          </div>
          <div>
            <span>Завършени курсове</span>
            <strong>{completedCount}</strong>
          </div>
        </div>

      </div>

      {/* Съобщения */}

      {error && (
        <div className="dispatch-error">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="dispatch-success">
          <CheckCircle2 size={20} />
          <span>{success}</span>
        </div>
      )}

      {/* Търсене и филтри */}

      <div className="dispatch-toolbar">

        <div className="dispatch-filters">

          {filters.map((item) => (

            <button
              type="button"
              key={item.value}
              aria-pressed={filter === item.value}
              className={
                "dispatch-filter " +
                (
                  filter === item.value
                    ? "dispatch-filter-active"
                    : ""
                )
              }
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>

          ))}

        </div>

        <div className="dispatch-search">
          <Search size={19} />

          <input
            type="text"
            placeholder="Търсене на поръчка..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

      </div>

      <div className="dispatch-list-header">
        <h2>Поръчки ({filteredBookings.length})</h2>

        <span>
          Автоматично обновяване на 10 сек.
        </span>
      </div>

      {/* Зареждане */}

      {loading ? (

        <div className="dispatch-empty">
          <Loader2
            size={32}
            className="dispatch-spinner"
          />
          <h3>Зареждане на поръчките...</h3>
        </div>

      ) : filteredBookings.length === 0 ? (

        <div className="dispatch-empty">
          <ClipboardList size={40} />
          <h3>Няма намерени поръчки</h3>
          <p>Новите поръчки ще се появяват тук.</p>
        </div>

      ) : (

        <div className="dispatch-bookings">

          {filteredBookings.map((booking) => {

            // Подходящи автомобили и класиране

            const matchingVehicles = rankVehicles(
              vehicles.filter(
                (v) =>
                  v.vehicle_type === booking.vehicle_type
              ),
              booking.pickup_latitude,
              booking.pickup_longitude
            );

            const action = autonomousActions[booking.status as keyof typeof autonomousActions];
            const stageIndex = autonomousStages.findIndex(stage => stage === booking.status);

            const hasRoute =
              booking.distance_km !== null &&
              booking.estimated_price !== null &&
              booking.estimated_duration_minutes !== null;

            return (

              <div
                key={booking.id}
                className="dispatch-booking-card"
              >

                {/* Информация за поръчката */}

                <div className="dispatch-card-header">

                  <div>
                    <h3>
                      Поръчка #
                      {booking.id.slice(0, 8).toUpperCase()}
                    </h3>

                    <span>
                      {formatDate(booking.created_at)}
                    </span>
                  </div>

                  <span
                    className={
                      "dispatch-status dispatch-status-" +
                      booking.status
                    }
                  >
                    {statusNames[booking.status]}
                  </span>

                </div>

                {/* Клиент и вид такси */}

                <div className="dispatch-customer">

                  <User size={18} />

                  <span>
                    {booking.customer_name || "Клиент"}
                  </span>

                  <div className="dispatch-type">

                    {booking.vehicle_type === "autonomous"
                      ? <Cpu size={16} />
                      : <CarFront size={16} />}

                    {booking.vehicle_type === "autonomous"
                      ? "Автономно"
                      : "Стандартно"}

                  </div>

                </div>

                {/* Маршрут */}

                <div className="dispatch-route">

                  <div className="dispatch-route-point">

                    <MapPin size={22} color="#16a34a" />

                    <div>
                      <span>Начален адрес</span>
                      <strong>
                        {booking.pickup_address}
                      </strong>
                    </div>

                  </div>

                  <div className="dispatch-route-line" />

                  <div className="dispatch-route-point">

                    <Navigation
                      size={22}
                      color="#dc2626"
                    />

                    <div>
                      <span>Крайна дестинация</span>
                      <strong>
                        {booking.destination_address}
                      </strong>
                    </div>

                  </div>

                </div>

                {/* Данни за пътуването */}

                <div className="dispatch-trip-details">

                  <div>
                    <Route size={19} />
                    <span>Разстояние</span>

                    <strong>
                      {booking.distance_km !== null
                        ? Number(
                            booking.distance_km
                          ).toFixed(2) + " км"
                        : "—"}
                    </strong>
                  </div>

                  <div>
                    <Clock size={19} />
                    <span>Времетраене</span>

                    <strong>
                      {booking.estimated_duration_minutes
                        !== null
                        ? booking.estimated_duration_minutes
                          + " мин."
                        : "—"}
                    </strong>
                  </div>

                  <div>
                    <CarFront size={19} />
                    <span>Прогнозна цена</span>

                    <strong>
                      {booking.estimated_price !== null
                        ? formatPrice(
                            Number(booking.estimated_price)
                          )
                        : "—"}
                    </strong>
                  </div>

                </div>

                {/* Назначаване на автомобил */}

                {booking.status === "pending" && (

                  <div className="dispatch-assignment">

                    {!hasRoute ? (

                      <div className="dispatch-notice">
                        <AlertCircle size={19} />

                        <span>
                          Стара поръчка без изчислен
                          маршрут. Не може да бъде
                          назначена.
                        </span>
                      </div>

                    ) : (

                      <>

                        <div className="dispatch-selection-heading">

                          <strong>
                            Подходящи автомобили
                          </strong>

                          <span>
                            Свободни: {matchingVehicles.length}
                          </span>

                        </div>

                        {matchingVehicles.length === 0 ? (

                          <div className="dispatch-notice">
                            <AlertCircle size={19} />
                            Няма свободни автомобили
                            от този вид.
                          </div>

                        ) : (

                          <div className="dispatch-vehicle-list">

                            {matchingVehicles.map(
                              (vehicle, index) => {

                              const selected =
                                selectedVehicles[booking.id]
                                === vehicle.id;

                              const nearest =
                                index === 0 &&
                                vehicle.distanceToPickup
                                !== null;

                              return (

                                <button
                                  type="button"
                                  key={vehicle.id}
                                  aria-pressed={selected}
                                  disabled={busy}
                                  className={
                                    "dispatch-vehicle-option" +
                                    (selected
                                      ? " dispatch-vehicle-selected"
                                      : "")
                                  }
                                  onClick={() => {
                                    setSelectedVehicles(
                                      (previous) => ({
                                        ...previous,
                                        [booking.id]: vehicle.id,
                                      })
                                    );
                                  }}
                                >

                                  {nearest && (
                                    <span className="dispatch-nearest">
                                      <CheckCircle2 size={15} />
                                      Най-близък по права линия
                                    </span>
                                  )}

                                  <div className="dispatch-vehicle-main">

                                    <div className="dispatch-vehicle-photo">

                                      <VehicleImage
                                        imagePath={vehicle.image_path}
                                        brand={vehicle.brand}
                                        model={vehicle.model}
                                        height={100}
                                      />

                                    </div>

                                    <div className="dispatch-vehicle-info">

                                      <strong>
                                        {vehicle.brand}{" "}
                                        {vehicle.model}
                                      </strong>

                                      <span>
                                        {vehicle.registration_number}
                                      </span>

                                      <span className="dispatch-vehicle-available">
                                        ● Свободен
                                      </span>

                                      <small>
                                        {vehicle.vehicle_type
                                          === "autonomous"
                                          ? "Автономно такси"
                                          : "Шофьор: " +
                                            (vehicle.driver_name || "—")}
                                      </small>

                                    </div>

                                    <div className="dispatch-vehicle-radio">

                                      {selected && (
                                        <CheckCircle2 size={23} />
                                      )}

                                    </div>

                                  </div>

                                  {/* GPS информация */}

                                  <div className="dispatch-vehicle-metrics">

                                    <div>
                                      <span>
                                        До клиента (по права линия)
                                      </span>

                                      <strong>
                                        {vehicle.distanceToPickup !== null
                                          ? vehicle.distanceToPickup
                                              .toFixed(2) + " км"
                                          : "—"}
                                      </strong>
                                    </div>

                                    <div>
                                      <span>
                                        Време до клиента
                                      </span>
                                      <strong>—</strong>
                                    </div>

                                  </div>

                                  <small className="dispatch-gps-info">

                                    {vehicle.distanceToPickup === null
                                      ? "Няма актуални GPS данни за класиране"
                                      : "Последна позиция: " +
                                        formatDate(
                                          vehicle.location_recorded_at
                                        )}

                                  </small>

                                </button>

                              );
                            })}

                          </div>

                        )}

                        {/* Бутон за назначаване */}

                        <button
                          type="button"
                          className="dispatch-assign-button"
                          disabled={
                            !selectedVehicles[booking.id] ||
                            busy ||
                            refreshing
                          }
                          onClick={() =>
                            void assignVehicle(booking.id)
                          }
                        >

                          {assigningId === booking.id ? (

                            <>
                              <Loader2
                                size={19}
                                className="dispatch-spinner"
                              />
                              Назначаване...
                            </>

                          ) : (

                            <>
                              <CarFront size={19} />
                              Назначи автомобил
                            </>

                          )}

                        </button>

                      </>

                    )}

                  </div>

                )}

                {/* Вече назначен автомобил */}

                {booking.vehicle_id && (

                  <div className="dispatch-assigned">

                    <div className="dispatch-assigned-photo">

                      <VehicleImage
                        imagePath={booking.image_path}
                        brand={booking.vehicle_name || "Автомобил"}
                        model=""
                        height={90}
                      />

                    </div>

                    <div>

                      <span>Назначен автомобил</span>

                      <strong>
                        {booking.vehicle_name || "Автомобил"}
                      </strong>

                      <small>
                        {booking.registration_number || "—"}
                      </small>

                      <small>
                        {booking.vehicle_type === "autonomous"
                          ? "Автономен режим (симулация)"
                          : "Шофьор: " +
                            (booking.driver_name || "—")}
                      </small>

                    </div>

                  </div>

                )}

                {booking.vehicle_type === "autonomous" && booking.ride_id && stageIndex >= 0 && (
                  <section className="dispatch-autonomous">
                    <strong><Cpu size={18} /> Управление на автономния курс</strong>
                    <div className="dispatch-autonomous-stages">
                      {autonomousStages.map((stage, index) => (
                        <div key={stage} className={index <= stageIndex ? "reached" : ""}>
                          <span>{index < stageIndex || booking.status === "completed" ? <CheckCircle2 size={18} /> : index + 1}</span>
                          <small>{statusNames[stage]}</small>
                        </div>
                      ))}
                    </div>
                    {action && (
                      <button type="button" className="dispatch-assign-button"
                        disabled={busy || refreshing}
                        onClick={() => void updateAutonomousRide(booking, action.next)}>
                        {updatingId === booking.id ? <><Loader2 size={19} className="dispatch-spinner" /> Обработване...</> : <><action.Icon size={19} />{action.label}</>}
                      </button>
                    )}
                    {booking.status === "completed" && <p className="dispatch-autonomous-done">Курсът е успешно завършен.</p>}
                    <small>Ръчно управление на симулацията. GPS проследяването предстои.</small>
                  </section>
                )}

              </div>

            );

          })}

        </div>

      )}

      {/* =====================================
          CSS ДИЗАЙН
      ===================================== */}

      <style>{`

        .dispatch-page {
          width: 100%;
          min-width: 0;
          color: #172033;
        }

        .dispatch-page * {
          box-sizing: border-box;
        }

        .dispatch-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 26px;
        }

        .dispatch-header h1 {
          margin: 0 0 8px;
          font-size: 28px;
          font-weight: 700;
        }

        .dispatch-header p {
          margin: 0;
          color: #64748b;
          font-size: 14px;
          line-height: 1.5;
        }

        .dispatch-refresh {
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

        .dispatch-refresh:hover:not(:disabled) {
          background: #f1f5f9;
        }

        /* Статистики */

        .dispatch-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 26px;
        }

        .dispatch-stat {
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

        .dispatch-stat-icon {
          width: 48px;
          height: 48px;
          flex-shrink: 0;
          display: flex;
          justify-content: center;
          align-items: center;
          border-radius: 12px;
        }

        .dispatch-stat-icon.orange {
          background: #fff7ed;
          color: #ea580c;
        }

        .dispatch-stat-icon.blue {
          background: #eff6ff;
          color: #2563eb;
        }

        .dispatch-stat-icon.green {
          background: #f0fdf4;
          color: #16a34a;
        }

        .dispatch-stat-icon.purple {
          background: #f5f3ff;
          color: #7c3aed;
        }

        .dispatch-stat > div:last-child {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }

        .dispatch-stat span {
          font-size: 12px;
          color: #64748b;
        }

        .dispatch-stat strong {
          font-size: 28px;
          font-weight: 750;
        }

        /* Филтри и търсене */

        .dispatch-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
        }

        .dispatch-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          padding: 5px;
          background: #e9edf4;
          border-radius: 10px;
        }

        .dispatch-filter {
          padding: 10px 15px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: #64748b;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: 0.2s;
        }

        .dispatch-filter-active {
          background: #ffffff;
          color: #2563eb;
          box-shadow: 0 2px 6px rgba(0,0,0,0.06);
        }

        .dispatch-search {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 15px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 9px;
          color: #94a3b8;
          min-width: 0;
        }

        .dispatch-search input {
          border: none;
          outline: none;
          background: transparent;
          color: #172033;
          font-size: 13px;
          min-width: 0;
          width: 220px;
        }

        .dispatch-search:focus-within {
          border-color: #2563eb;
        }

        .dispatch-list-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 17px;
        }

        .dispatch-list-header h2 {
          margin: 0;
          font-size: 19px;
        }

        .dispatch-list-header > span {
          color: #94a3b8;
          font-size: 11px;
        }

        /* Карти на поръчките */

        .dispatch-bookings {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          align-items: start;
          gap: 22px;
        }

        .dispatch-booking-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          padding: 23px;
          min-width: 0;
          box-shadow: 0 3px 12px rgba(0,0,0,0.03);
        }

        .dispatch-card-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 18px;
        }

        .dispatch-card-header h3 {
          margin: 0 0 6px;
          font-size: 15px;
        }

        .dispatch-card-header > div > span {
          color: #94a3b8;
          font-size: 11px;
        }

        /* Статуси */

        .dispatch-status {
          display: inline-flex;
          align-items: center;
          padding: 7px 10px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 600;
          white-space: nowrap;
        }

        .dispatch-status-pending {
          background: #fff7ed;
          color: #c2410c;
        }

        .dispatch-status-assigned {
          background: #eff6ff;
          color: #2563eb;
        }

        .dispatch-status-accepted {
          background: #f5f3ff;
          color: #7c3aed;
        }

        .dispatch-status-in_progress {
          background: #ecfeff;
          color: #0891b2;
        }

        .dispatch-status-completed {
          background: #f0fdf4;
          color: #15803d;
        }

        .dispatch-status-cancelled {
          background: #fef2f2;
          color: #dc2626;
        }

        /* Клиент */

        .dispatch-customer {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 9px;
          font-size: 13px;
          color: #475569;
          margin-bottom: 18px;
        }

        .dispatch-type {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-left: auto;
          padding: 6px 9px;
          background: #f1f5f9;
          border-radius: 7px;
          font-size: 11px;
          color: #475569;
        }

        /* Маршрут */

        .dispatch-route {
          padding: 16px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: #f8fafc;
        }

        .dispatch-route-point {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .dispatch-route-point svg {
          flex-shrink: 0;
        }

        .dispatch-route-point > div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .dispatch-route-point span {
          font-size: 11px;
          color: #64748b;
        }

        .dispatch-route-point strong {
          font-size: 13px;
          font-weight: 600;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .dispatch-route-line {
          height: 22px;
          border-left: 2px dashed #cbd5e1;
          margin: 5px 0 5px 10px;
        }

        /* Данни за пътуването */

        .dispatch-trip-details {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-top: 16px;
        }

        .dispatch-trip-details > div {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 12px;
          background: #f8fafc;
          border-radius: 9px;
          min-width: 0;
        }

        .dispatch-trip-details svg {
          color: #2563eb;
        }

        .dispatch-trip-details span {
          color: #64748b;
          font-size: 11px;
        }

        .dispatch-trip-details strong {
          font-size: 15px;
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        /* Назначаване на автомобил */

        .dispatch-assignment {
          border-top: 1px solid #e2e8f0;
          margin-top: 20px;
          padding-top: 19px;
        }

        .dispatch-selection-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 14px;
        }

        .dispatch-selection-heading strong {
          font-size: 14px;
          color: #172033;
        }

        .dispatch-selection-heading span {
          font-size: 12px;
          color: #64748b;
        }

        /* Списък с автомобили */

        .dispatch-vehicle-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
          max-height: 480px;
          overflow-y: auto;
          padding: 3px;
        }

        .dispatch-vehicle-option {
          display: block;
          width: 100%;
          text-align: left;
          background: #ffffff;
          border: 2px solid #e2e8f0;
          border-radius: 12px;
          padding: 14px;
          color: #172033;
          font-family: inherit;
          cursor: pointer;
          transition: 0.2s;
        }

        .dispatch-vehicle-option:hover:not(:disabled) {
          border-color: #93c5fd;
          background: #f8fafc;
        }

        .dispatch-vehicle-option.dispatch-vehicle-selected {
          border-color: #2563eb;
          background: #eff6ff;
        }

        .dispatch-vehicle-option:focus-visible {
          outline: 2px solid #2563eb;
          outline-offset: 2px;
        }

        .dispatch-nearest {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #15803d;
          font-size: 11px;
          font-weight: 600;
          margin-bottom: 12px;
        }

        .dispatch-vehicle-main {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .dispatch-vehicle-photo {
          width: 125px;
          flex-shrink: 0;
          border-radius: 9px;
          overflow: hidden;
        }

        .dispatch-vehicle-photo img,
        .dispatch-assigned-photo img {
          object-fit: contain !important;
          width: 100%;
        }

        .dispatch-vehicle-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
          overflow-wrap: anywhere;
        }

        .dispatch-vehicle-info strong {
          font-size: 15px;
        }

        .dispatch-vehicle-info span {
          font-size: 12px;
          color: #64748b;
        }

        .dispatch-vehicle-info small {
          font-size: 11px;
          color: #475569;
        }

        .dispatch-vehicle-info .dispatch-vehicle-available {
          color: #16a34a;
          font-weight: 600;
        }

        .dispatch-vehicle-radio {
          width: 23px;
          height: 23px;
          border: 2px solid #cbd5e1;
          border-radius: 50%;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #2563eb;
        }

        .dispatch-vehicle-selected .dispatch-vehicle-radio {
          border-color: transparent;
        }

        .dispatch-vehicle-radio svg {
          flex-shrink: 0;
        }

        /* GPS информация */

        .dispatch-vehicle-metrics {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
          margin-top: 13px;
          padding-top: 13px;
          border-top: 1px solid #e2e8f0;
        }

        .dispatch-vehicle-metrics > div {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .dispatch-vehicle-metrics span {
          color: #64748b;
          font-size: 11px;
        }

        .dispatch-vehicle-metrics strong {
          font-size: 15px;
        }

        .dispatch-gps-info {
          display: block;
          color: #64748b;
          font-size: 10px;
          margin-top: 12px;
        }

        /* Бутон за назначаване */

        .dispatch-assign-button {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 9px;
          width: 100%;
          padding: 13px;
          margin-top: 12px;
          border: none;
          border-radius: 9px;
          background: #2563eb;
          color: #ffffff;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: 0.2s;
        }

        .dispatch-assign-button:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .dispatch-page button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        /* Вече назначен автомобил */

        .dispatch-assigned {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-top: 19px;
          padding: 15px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 10px;
        }

        .dispatch-assigned-photo {
          width: 125px;
          flex-shrink: 0;
          overflow: hidden;
          border-radius: 9px;
        }

        .dispatch-assigned > div:last-child {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
          overflow-wrap: anywhere;
        }

        .dispatch-assigned span {
          font-size: 11px;
          color: #64748b;
        }

        .dispatch-assigned strong {
          font-size: 14px;
        }

        .dispatch-assigned small {
          font-size: 12px;
          color: #475569;
        }

        .dispatch-autonomous { margin-top: 18px; padding: 15px; border: 1px solid #dbeafe; border-radius: 10px; background: #f8fafc; }
        .dispatch-autonomous > strong { display: flex; align-items: center; gap: 8px; font-size: 14px; }
        .dispatch-autonomous-stages { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin: 18px 0; }
        .dispatch-autonomous-stages > div { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 7px; color: #64748b; }
        .dispatch-autonomous-stages span { display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 50%; background: #e2e8f0; }
        .dispatch-autonomous-stages .reached { color: #2563eb; }
        .dispatch-autonomous-stages .reached span { background: #2563eb; color: white; }
        .dispatch-autonomous small { font-size: 11px; overflow-wrap: anywhere; }
        .dispatch-autonomous > small { display: block; margin-top: 12px; color: #64748b; }
        .dispatch-autonomous-done { color: #15803d; font-size: 13px; font-weight: 600; }

        /* Съобщения */

        .dispatch-error,
        .dispatch-success,
        .dispatch-notice {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 14px;
          border-radius: 9px;
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .dispatch-error svg,
        .dispatch-success svg,
        .dispatch-notice svg {
          flex-shrink: 0;
        }

        .dispatch-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #dc2626;
          margin-bottom: 18px;
        }

        .dispatch-success {
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
          color: #15803d;
          margin-bottom: 18px;
        }

        .dispatch-notice {
          background: #fff7ed;
          border: 1px solid #fed7aa;
          color: #c2410c;
        }

        .dispatch-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 12px;
          padding: 60px 20px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          color: #94a3b8;
        }

        .dispatch-empty h3 {
          margin: 0;
          color: #334155;
          font-size: 17px;
        }

        .dispatch-empty p {
          margin: 0;
          font-size: 13px;
        }

        .dispatch-spinner {
          animation: dispatch-spin 1s linear infinite;
        }

        @keyframes dispatch-spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        /* Адаптивен дизайн */

        @media (max-width: 1300px) {

          .dispatch-stats {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

        }

        @media (max-width: 1050px) {

          .dispatch-bookings {
            grid-template-columns: 1fr;
          }

        }

        @media (max-width: 600px) {

          .dispatch-header {
            flex-wrap: wrap;
          }

          .dispatch-header h1 {
            font-size: 23px;
          }

          .dispatch-stats {
            gap: 10px;
          }

          .dispatch-stat {
            flex-direction: column;
            align-items: flex-start;
            padding: 15px;
          }

          .dispatch-stat strong {
            font-size: 23px;
          }

          .dispatch-booking-card {
            padding: 16px;
          }

          .dispatch-search {
            width: 100%;
          }

          .dispatch-search input {
            flex: 1;
            width: 100%;
          }

          .dispatch-filter {
            padding: 8px 10px;
            font-size: 11px;
          }

          .dispatch-trip-details > div {
            padding: 9px;
          }

          .dispatch-trip-details strong {
            font-size: 13px;
          }

          .dispatch-list-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .dispatch-vehicle-photo,
          .dispatch-assigned-photo {
            width: 100px;
          }

          .dispatch-vehicle-option {
            padding: 10px;
          }

          .dispatch-vehicle-main {
            gap: 9px;
          }

          .dispatch-vehicle-info strong {
            font-size: 13px;
          }

        }

        @media (max-width: 380px) {

          .dispatch-vehicle-main {
            flex-wrap: wrap;
          }

          .dispatch-vehicle-photo {
            width: 100%;
          }

          .dispatch-assigned {
            flex-wrap: wrap;
          }

        }

      `}</style>

    </div>

  );
}
