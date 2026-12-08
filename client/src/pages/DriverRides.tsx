
import { useEffect, useState, useCallback, useRef } from "react";

import {
  CarFront,
  ClipboardList,
  CheckCircle2,
  MapPin,
  Navigation,
  Route,
  Clock,
  Wallet,
  User,
  RefreshCw,
  AlertCircle,
  Loader2,
  Play,
  Flag,
  Map,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { formatPrice } from "../lib/routing";
import type {
  Coordinates,
  Location,
  RouteResult,
} from "../lib/routing";

import BookingMap from "../components/BookingMap";

type RideStatus =
  | "assigned"
  | "accepted"
  | "in_progress"
  | "completed"
  | "cancelled";

type NextStatus =
  | "accepted"
  | "in_progress"
  | "completed";

type Ride = {
  ride_id: string;
  booking_id: string;
  customer_name: string | null;
  pickup_address: string;
  destination_address: string;
  pickup_latitude: number | null;
  pickup_longitude: number | null;
  destination_latitude: number | null;
  destination_longitude: number | null;
  route_coordinates: Coordinates[] | null;
  vehicle_id: string;
  vehicle_name: string;
  registration_number: string;
  dispatcher_name: string | null;
  status: RideStatus;
  distance_km: number | null;
  estimated_duration_minutes: number | null;
  estimated_price: number | null;
  final_price: number | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
};

const statusNames: Record<RideStatus, string> = {
  assigned: "Назначен",
  accepted: "Приет",
  in_progress: "В изпълнение",
  completed: "Завършен",
  cancelled: "Отменен",
};

const rideStages = [
  "assigned",
  "accepted",
  "in_progress",
  "completed",
];

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleString("bg-BG", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function getPickup(ride: Ride): Location | null {
  if (
    ride.pickup_latitude === null ||
    ride.pickup_longitude === null
  ) {
    return null;
  }

  return {
    name: ride.pickup_address,
    latitude: ride.pickup_latitude,
    longitude: ride.pickup_longitude,
  };
}

function getDestination(ride: Ride): Location | null {
  if (
    ride.destination_latitude === null ||
    ride.destination_longitude === null
  ) {
    return null;
  }

  return {
    name: ride.destination_address,
    latitude: ride.destination_latitude,
    longitude: ride.destination_longitude,
  };
}

function getRideRoute(ride: Ride): RouteResult | null {
  if (
    !Array.isArray(ride.route_coordinates) ||
    ride.route_coordinates.length < 2 ||
    ride.distance_km === null ||
    ride.estimated_duration_minutes === null
  ) {
    return null;
  }

  return {
    coordinates: ride.route_coordinates,
    distanceKm: Number(ride.distance_km),
    durationMinutes: ride.estimated_duration_minutes,
  };
}

export default function DriverRides() {

  const [rides, setRides] = useState<Ride[]>([]);

  const [filter, setFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [updatingId, setUpdatingId] =
    useState<string | null>(null);

  const [openMapId, setOpenMapId] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadingRef = useRef(false);
  const updatingRef = useRef(false);

  // Зареждане на курсовете

  const loadRides = useCallback(async () => {

    if (loadingRef.current) return;

    loadingRef.current = true;
    setRefreshing(true);

    try {

      const { data, error } = await supabase.rpc(
        "get_driver_rides"
      );

      if (error) {
        throw new Error(error.message);
      }

      setRides(data || []);
      setError("");

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Курсовете не могат да бъдат заредени."
      );

    } finally {

      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;

    }

  }, []);

  // Автоматично обновяване

  useEffect(() => {

    void loadRides();

    const interval = window.setInterval(() => {

      if (!updatingRef.current) {
        void loadRides();
      }

    }, 10000);

    return () => {
      window.clearInterval(interval);
    };

  }, [loadRides]);

  // Промяна на статуса

  async function updateStatus(
    rideId: string,
    newStatus: NextStatus
  ) {

    if (
      updatingRef.current ||
      loadingRef.current
    ) {
      return;
    }

    if (newStatus === "completed") {

      const confirmed = window.confirm(
        "Сигурни ли сте, че искате да приключите курса?"
      );

      if (!confirmed) return;

    }

    updatingRef.current = true;
    setUpdatingId(rideId);

    setError("");
    setSuccess("");

    try {

      const { error } = await supabase.rpc(
        "update_ride_status",
        {
          p_ride_id: rideId,
          p_new_status: newStatus,
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      const messages: Record<NextStatus, string> = {
        accepted: "Курсът е приет успешно.",
        in_progress: "Курсът е започнат успешно.",
        completed:
          "Курсът е приключен. Автомобилът е освободен.",
      };

      setSuccess(messages[newStatus]);

      await loadRides();

    } catch (err) {

      const message =
        err instanceof Error
          ? err.message
          : "Статусът не може да бъде променен.";

      await loadRides();
      setError(message);

    } finally {

      updatingRef.current = false;
      setUpdatingId(null);

    }
  }

  // Статистики

  const assignedCount = rides.filter(
    (r) => r.status === "assigned"
  ).length;

  const activeCount = rides.filter(
    (r) =>
      r.status === "accepted" ||
      r.status === "in_progress"
  ).length;

  const completedCount = rides.filter(
    (r) => r.status === "completed"
  ).length;

  // Филтриране

  const filteredRides = rides.filter((ride) => {

    if (filter === "all") return true;

    if (filter === "active") {
      return (
        ride.status === "accepted" ||
        ride.status === "in_progress"
      );
    }

    return ride.status === filter;

  });

  return (

    <div className="driver-rides-page">

      {/* Заглавие */}

      <div className="dr-header">

        <div>

          <h1>Моите курсове</h1>

          <p>
            Преглеждайте и управлявайте
            назначените ви курсове.
          </p>

        </div>

        <button
          className="dr-refresh"
          onClick={() => void loadRides()}
          disabled={refreshing || updatingId !== null}
        >

          <RefreshCw
            size={18}
            className={refreshing ? "dr-spinner" : ""}
          />

          Обнови

        </button>

      </div>

      {/* Статистики */}

      <div className="dr-stats">

        <div className="dr-stat">

          <div className="dr-stat-icon orange">
            <ClipboardList size={25} />
          </div>

          <div>
            <span>Нови курсове</span>
            <strong>{assignedCount}</strong>
          </div>

        </div>

        <div className="dr-stat">

          <div className="dr-stat-icon blue">
            <Route size={25} />
          </div>

          <div>
            <span>Активни курсове</span>
            <strong>{activeCount}</strong>
          </div>

        </div>

        <div className="dr-stat">

          <div className="dr-stat-icon green">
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

        <div className="dr-message dr-error">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>

      )}

      {success && (

        <div className="dr-message dr-success">
          <CheckCircle2 size={20} />
          <span>{success}</span>
        </div>

      )}

      {/* Филтри */}

      <div className="dr-toolbar">

        <div className="dr-filters">

          {[
            { value: "all", label: "Всички" },
            { value: "assigned", label: "Нови" },
            { value: "active", label: "Активни" },
            { value: "completed", label: "Завършени" },
            { value: "cancelled", label: "Отменени" },
          ].map((item) => (

            <button
              key={item.value}
              aria-pressed={filter === item.value}
              className={
                "dr-filter " +
                (filter === item.value ? "selected" : "")
              }
              onClick={() => setFilter(item.value)}
            >

              {item.label}

            </button>

          ))}

        </div>

        <span className="dr-auto-refresh">
          Автоматично обновяване на 10 сек.
        </span>

      </div>

      {/* Курсове */}

      {loading ? (

        <div className="dr-empty">

          <Loader2
            size={32}
            className="dr-spinner"
          />

          <h3>Зареждане на курсовете...</h3>

        </div>

      ) : filteredRides.length === 0 ? (

        <div className="dr-empty">

          <ClipboardList size={42} />

          <h3>Няма намерени курсове</h3>

          <p>
            Назначените ви курсове ще се появят тук.
          </p>

        </div>

      ) : (

        <div className="dr-list">

          {filteredRides.map((ride) => {

            const stageIndex =
              rideStages.indexOf(ride.status);

            const route = getRideRoute(ride);

            const price =
              ride.final_price ?? ride.estimated_price;

            const disabled =
              updatingId !== null || refreshing;

            return (

              <div
                className="dr-card"
                key={ride.ride_id}
              >

                {/* Заглавие на курса */}

                <div className="dr-card-header">

                  <div>

                    <h3>
                      Курс #
                      {ride.ride_id
                        .slice(0, 8)
                        .toUpperCase()}
                    </h3>

                    <small>
                      {formatDate(ride.created_at)}
                    </small>

                  </div>

                  <span
                    className={
                      "dr-status dr-status-" +
                      ride.status
                    }
                  >
                    {statusNames[ride.status]}
                  </span>

                </div>

                {/* Клиент и автомобил */}

                <div className="dr-info-grid">

                  <div className="dr-info">

                    <div className="dr-info-icon">
                      <User size={23} />
                    </div>

                    <div>
                      <span>Клиент</span>
                      <strong>
                        {ride.customer_name || "Клиент"}
                      </strong>
                    </div>

                  </div>

                  <div className="dr-info">

                    <div className="dr-info-icon">
                      <CarFront size={23} />
                    </div>

                    <div>
                      <span>Автомобил</span>
                      <strong>{ride.vehicle_name}</strong>
                      <small>
                        {ride.registration_number}
                      </small>
                    </div>

                  </div>

                </div>

                {/* Адреси */}

                <div className="dr-route">

                  <div className="dr-route-point">

                    <MapPin
                      size={23}
                      color="#16a34a"
                    />

                    <div>
                      <span>Начален адрес</span>
                      <strong>
                        {ride.pickup_address}
                      </strong>
                    </div>

                  </div>

                  <div className="dr-route-line" />

                  <div className="dr-route-point">

                    <Navigation
                      size={23}
                      color="#dc2626"
                    />

                    <div>
                      <span>Крайна дестинация</span>
                      <strong>
                        {ride.destination_address}
                      </strong>
                    </div>

                  </div>

                </div>

                {/* Разстояние, време и цена */}

                <div className="dr-details">

                  <div>

                    <Route size={20} />

                    <span>Разстояние</span>

                    <strong>
                      {ride.distance_km !== null
                        ? Number(
                            ride.distance_km
                          ).toFixed(2) + " км"
                        : "—"}
                    </strong>

                  </div>

                  <div>

                    <Clock size={20} />

                    <span>Прогнозно време</span>

                    <strong>
                      {ride.estimated_duration_minutes
                        !== null
                        ? ride.estimated_duration_minutes
                          + " мин."
                        : "—"}
                    </strong>

                  </div>

                  <div>

                    <Wallet size={20} />

                    <span>
                      {ride.final_price !== null
                        ? "Крайна цена"
                        : "Прогнозна цена"}
                    </span>

                    <strong>
                      {price !== null
                        ? formatPrice(Number(price))
                        : "—"}
                    </strong>

                  </div>

                </div>

                {/* Карта */}

                {route && (

                  <div className="dr-map-section">

                    <button
                      className="dr-map-button"
                      aria-expanded={
                        openMapId === ride.ride_id
                      }
                      onClick={() =>
                        setOpenMapId(
                          openMapId === ride.ride_id
                            ? null
                            : ride.ride_id
                        )
                      }
                    >

                      <Map size={19} />

                      {openMapId === ride.ride_id
                        ? "Скрий картата"
                        : "Покажи маршрута на картата"}

                    </button>

                    {openMapId === ride.ride_id && (

                      <div className="dr-map">

                        <BookingMap
                          pickup={getPickup(ride)}
                          destination={getDestination(ride)}
                          route={route}
                        />

                      </div>

                    )}

                  </div>

                )}

                {/* Диспечер */}

                <div className="dr-dispatcher">

                  <span>Назначен от:</span>

                  <strong>
                    {ride.dispatcher_name || "—"}
                  </strong>

                </div>

                {/* Напредък */}

                {ride.status !== "cancelled" && (

                  <div className="dr-progress">

                    {[
                      "Назначен",
                      "Приет",
                      "Започнат",
                      "Завършен",
                    ].map((stage, index) => (

                      <div
                        key={stage}
                        className={
                          "dr-progress-step " +
                          (
                            index <= stageIndex
                              ? "done"
                              : ""
                          )
                        }
                      >

                        <div className="dr-progress-bar" />

                        <div className="dr-progress-circle">

                          {index <= stageIndex
                            ? <CheckCircle2 size={19} />
                            : <span>{index + 1}</span>}

                        </div>

                        <span>{stage}</span>

                      </div>

                    ))}

                  </div>

                )}

                {/* Начален и краен час */}

                {ride.started_at && (

                  <div className="dr-time-row">
                    <span>Начало на курса</span>
                    <strong>
                      {formatDate(ride.started_at)}
                    </strong>
                  </div>

                )}

                {ride.completed_at && (

                  <div className="dr-time-row">
                    <span>Край на курса</span>
                    <strong>
                      {formatDate(ride.completed_at)}
                    </strong>
                  </div>

                )}

                {/* Бутони за управление */}

                {ride.status === "assigned" && (

                  <button
                    className="dr-action"
                    disabled={disabled}
                    onClick={() =>
                      void updateStatus(
                        ride.ride_id,
                        "accepted"
                      )
                    }
                  >

                    {updatingId === ride.ride_id
                      ? <Loader2
                          size={20}
                          className="dr-spinner"
                        />
                      : <CheckCircle2 size={20} />}

                    Приеми курса

                  </button>

                )}

                {ride.status === "accepted" && (

                  <button
                    className="dr-action"
                    disabled={disabled}
                    onClick={() =>
                      void updateStatus(
                        ride.ride_id,
                        "in_progress"
                      )
                    }
                  >

                    {updatingId === ride.ride_id
                      ? <Loader2
                          size={20}
                          className="dr-spinner"
                        />
                      : <Play size={20} />}

                    Започни курса

                  </button>

                )}

                {ride.status === "in_progress" && (

                  <button
                    className="dr-action dr-finish"
                    disabled={disabled}
                    onClick={() =>
                      void updateStatus(
                        ride.ride_id,
                        "completed"
                      )
                    }
                  >

                    {updatingId === ride.ride_id
                      ? <Loader2
                          size={20}
                          className="dr-spinner"
                        />
                      : <Flag size={20} />}

                    Приключи курса

                  </button>

                )}

                {ride.status === "completed" && (

                  <div className="dr-completed">

                    <CheckCircle2 size={25} />

                    <div>
                      <strong>
                        Успешно завършен курс
                      </strong>
                      <span>
                        Курсът е записан в историята.
                      </span>
                    </div>

                  </div>

                )}

              </div>

            );

          })}

        </div>

      )}

      {/* CSS дизайн */}

      <style>{`

        .driver-rides-page {
          width: 100%;
          min-width: 0;
          color: #172033;
        }

        .driver-rides-page * {
          box-sizing: border-box;
        }

        .dr-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 26px;
        }

        .dr-header h1 {
          font-size: 28px;
          margin: 0 0 8px;
        }

        .dr-header p {
          font-size: 14px;
          color: #64748b;
          margin: 0;
          line-height: 1.5;
        }

        .dr-refresh {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 11px 17px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 9px;
          color: #334155;
          font-weight: 600;
          cursor: pointer;
        }

        .dr-stats {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 26px;
        }

        .dr-stat {
          display: flex;
          align-items: center;
          gap: 15px;
          padding: 22px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 13px;
          min-width: 0;
          box-shadow: 0 3px 12px rgba(0,0,0,0.03);
        }

        .dr-stat-icon {
          width: 48px;
          height: 48px;
          display: flex;
          justify-content: center;
          align-items: center;
          flex-shrink: 0;
          border-radius: 12px;
        }

        .dr-stat-icon.orange {
          background: #fff7ed;
          color: #ea580c;
        }

        .dr-stat-icon.blue {
          background: #eff6ff;
          color: #2563eb;
        }

        .dr-stat-icon.green {
          background: #f0fdf4;
          color: #16a34a;
        }

        .dr-stat > div:last-child {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .dr-stat span {
          font-size: 12px;
          color: #64748b;
        }

        .dr-stat strong {
          font-size: 28px;
        }

        .dr-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 15px;
          margin-bottom: 22px;
        }

        .dr-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          padding: 5px;
          background: #e9edf4;
          border-radius: 10px;
        }

        .dr-filter {
          padding: 10px 15px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: #64748b;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .dr-filter.selected {
          background: #ffffff;
          color: #2563eb;
          box-shadow: 0 2px 6px rgba(0,0,0,0.06);
        }

        .dr-auto-refresh {
          color: #64748b;
          font-size: 11px;
        }

        .dr-list {
          display: grid;
          grid-template-columns: 1fr;
          gap: 22px;
        }

        .dr-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          padding: 25px;
          min-width: 0;
          box-shadow: 0 3px 12px rgba(0,0,0,0.03);
        }

        .dr-card-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 22px;
        }

        .dr-card-header h3 {
          margin: 0 0 7px;
          font-size: 17px;
        }

        .dr-card-header small {
          color: #94a3b8;
          font-size: 12px;
        }

        .dr-status {
          padding: 8px 12px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
        }

        .dr-status-assigned {
          background: #eff6ff;
          color: #2563eb;
        }

        .dr-status-accepted {
          background: #f5f3ff;
          color: #7c3aed;
        }

        .dr-status-in_progress {
          background: #ecfeff;
          color: #0891b2;
        }

        .dr-status-completed {
          background: #f0fdf4;
          color: #15803d;
        }

        .dr-status-cancelled {
          background: #fef2f2;
          color: #dc2626;
        }

        .dr-info-grid {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 15px;
          margin-bottom: 20px;
        }

        .dr-info {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 15px;
          background: #f8fafc;
          border-radius: 10px;
          min-width: 0;
        }

        .dr-info-icon {
          width: 44px;
          height: 44px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #e0eaff;
          color: #2563eb;
          border-radius: 10px;
        }

        .dr-info > div:last-child {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
          overflow-wrap: anywhere;
        }

        .dr-info span {
          font-size: 11px;
          color: #64748b;
        }

        .dr-info strong {
          font-size: 14px;
        }

        .dr-info small {
          color: #64748b;
          font-size: 12px;
        }

        .dr-route {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          padding: 18px;
          border-radius: 11px;
        }

        .dr-route-point {
          display: flex;
          align-items: flex-start;
          gap: 13px;
        }

        .dr-route-point svg {
          flex-shrink: 0;
        }

        .dr-route-point > div {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
        }

        .dr-route-point span {
          font-size: 12px;
          color: #64748b;
        }

        .dr-route-point strong {
          font-size: 14px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .dr-route-line {
          height: 24px;
          border-left: 2px dashed #cbd5e1;
          margin: 6px 0 6px 11px;
        }

        .dr-details {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-top: 17px;
        }

        .dr-details > div {
          display: flex;
          flex-direction: column;
          gap: 8px;
          background: #f8fafc;
          border-radius: 10px;
          padding: 16px;
          min-width: 0;
        }

        .dr-details svg {
          color: #2563eb;
        }

        .dr-details span {
          color: #64748b;
          font-size: 12px;
        }

        .dr-details strong {
          font-size: 18px;
          overflow-wrap: anywhere;
        }

        .dr-map-section {
          margin-top: 18px;
        }

        .dr-map-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          width: 100%;
          padding: 13px;
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #bfdbfe;
          border-radius: 9px;
          font-weight: 600;
          cursor: pointer;
        }

        .dr-map {
          margin-top: 15px;
          min-width: 0;
        }

        .dr-dispatcher {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          font-size: 13px;
          margin-top: 20px;
          color: #64748b;
        }

        .dr-dispatcher strong {
          color: #334155;
        }

        .dr-progress {
          display: grid;
          grid-template-columns:
            repeat(4, minmax(0, 1fr));
          gap: 8px;
          border-top: 1px solid #e2e8f0;
          margin-top: 22px;
          padding-top: 22px;
        }

        .dr-progress-step {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 9px;
          color: #94a3b8;
          font-size: 11px;
          text-align: center;
        }

        .dr-progress-bar {
          width: 100%;
          height: 5px;
          background: #e2e8f0;
          border-radius: 10px;
        }

        .dr-progress-circle {
          width: 30px;
          height: 30px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f1f5f9;
          border-radius: 50%;
          font-weight: 600;
        }

        .dr-progress-step.done {
          color: #2563eb;
        }

        .dr-progress-step.done .dr-progress-bar {
          background: #2563eb;
        }

        .dr-progress-step.done .dr-progress-circle {
          background: #eff6ff;
        }

        .dr-time-row {
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          font-size: 12px;
          color: #64748b;
          margin-top: 17px;
        }

        .dr-time-row strong {
          color: #334155;
        }

        .dr-action {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 15px;
          margin-top: 22px;
          background: #2563eb;
          color: #ffffff;
          border: none;
          border-radius: 10px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: 0.2s;
        }

        .dr-action:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .dr-action.dr-finish {
          background: #16a34a;
        }

        .dr-action.dr-finish:hover:not(:disabled) {
          background: #15803d;
        }

        .driver-rides-page button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .dr-completed {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 17px;
          margin-top: 22px;
          background: #f0fdf4;
          color: #15803d;
          border: 1px solid #bbf7d0;
          border-radius: 10px;
        }

        .dr-completed svg {
          flex-shrink: 0;
        }

        .dr-completed > div {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .dr-completed span {
          font-size: 12px;
        }

        .dr-message {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 15px;
          margin-bottom: 20px;
          border-radius: 10px;
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .dr-message svg {
          flex-shrink: 0;
        }

        .dr-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #dc2626;
        }

        .dr-success {
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
          color: #15803d;
        }

        .dr-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 13px;
          padding: 60px 20px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          color: #94a3b8;
        }

        .dr-empty h3 {
          margin: 0;
          color: #334155;
          font-size: 17px;
        }

        .dr-empty p {
          margin: 0;
          font-size: 13px;
        }

        .dr-spinner {
          animation: dr-spin 1s linear infinite;
        }

        @keyframes dr-spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 1000px) {

          .dr-stat {
            flex-direction: column;
            align-items: flex-start;
            padding: 16px;
          }

        }

        @media (max-width: 600px) {

          .dr-header {
            flex-wrap: wrap;
          }

          .dr-header h1 {
            font-size: 23px;
          }

          .dr-stats {
            gap: 8px;
          }

          .dr-stat {
            padding: 12px;
          }

          .dr-stat strong {
            font-size: 23px;
          }

          .dr-stat span {
            font-size: 10px;
          }

          .dr-stat-icon {
            width: 38px;
            height: 38px;
          }

          .dr-card {
            padding: 16px;
          }

          .dr-info-grid {
            grid-template-columns: 1fr;
          }

          .dr-details {
            gap: 7px;
          }

          .dr-details > div {
            padding: 10px;
          }

          .dr-details strong {
            font-size: 14px;
          }

          .dr-details span {
            font-size: 10px;
          }

          .dr-filter {
            padding: 8px 10px;
            font-size: 11px;
          }

          .dr-progress-step {
            font-size: 10px;
          }

        }

      `}</style>

    </div>

  );
}
