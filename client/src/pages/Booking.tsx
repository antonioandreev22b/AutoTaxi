
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import {
  CarFront,
  MapPin,
  Navigation,
  Building2,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Route,
  Clock,
  Calculator,
  Loader2,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import BookingMap from "../components/BookingMap";

import {
  geocodeAddress,
  getRoute,
  calculatePrice,
  formatPrice,
} from "../lib/routing";

import type {
  Location,
  RouteResult,
  VehicleType,
} from "../lib/routing";

type Company = {
  id: string;
  name: string;
};

export default function Booking() {

  const [companies, setCompanies] =
    useState<Company[]>([]);

  const [companyId, setCompanyId] = useState("");

  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");

  const [vehicleType, setVehicleType] =
    useState<VehicleType>("conventional");

  const [pickupLocation, setPickupLocation] =
    useState<Location | null>(null);

  const [destinationLocation, setDestinationLocation] =
    useState<Location | null>(null);

  const [route, setRoute] =
    useState<RouteResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const estimatedPrice = route
    ? calculatePrice(route.distanceKm, vehicleType)
    : null;

  const selectedCompany = companies.find(
    (company) => company.id === companyId
  );

  // Зареждане на компаниите

  useEffect(() => {
    loadCompanies();
  }, []);

  async function loadCompanies() {
    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase.rpc(
        "get_booking_companies"
      );

      if (error) {
        setError(error.message);
        return;
      }

      setCompanies(data || []);

    } catch {
      setError(
        "Компаниите не могат да бъдат заредени."
      );

    } finally {
      setLoading(false);
    }
  }

  // Изчистване на маршрута

  function resetRoute() {
    setRoute(null);
    setPickupLocation(null);
    setDestinationLocation(null);
    setSuccess("");
    setError("");
  }

  function changePickup(value: string) {
    setPickup(value);
    resetRoute();
  }

  function changeDestination(value: string) {
    setDestination(value);
    resetRoute();
  }

  // Изчисляване на маршрута

  async function handleCalculateRoute() {

    if (calculating || saving) return;

    setError("");
    setSuccess("");

    if (!pickup.trim() || !destination.trim()) {
      setError(
        "Въведете начален и краен адрес."
      );
      return;
    }

    resetRoute();
    setCalculating(true);

    try {

      const start = await geocodeAddress(
        pickup.trim()
      );

      const end = await geocodeAddress(
        destination.trim()
      );

      const calculatedRoute = await getRoute(
        start,
        end
      );

      if (
        calculatedRoute.distanceKm <= 0 ||
        calculatedRoute.distanceKm > 2000 ||
        calculatedRoute.durationMinutes <= 0 ||
        calculatedRoute.durationMinutes > 10080 ||
        calculatedRoute.coordinates.length < 2 ||
        calculatedRoute.coordinates.length > 50000
      ) {
        throw new Error(
          "Маршрутът е невалиден или е извън допустимите ограничения."
        );
      }

      if (
        !calculatedRoute.segments ||
        calculatedRoute.segments.length !==
          calculatedRoute.coordinates.length - 1
      ) {
        throw new Error(
          "Пътните участъци не съответстват на маршрута."
        );
      }

      setPickupLocation(start);
      setDestinationLocation(end);
      setRoute(calculatedRoute);

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Маршрутът не може да бъде изчислен."
      );

    } finally {
      setCalculating(false);
    }
  }

  // Създаване на поръчката

  async function handleBooking(
    e: FormEvent<HTMLFormElement>
  ) {

    e.preventDefault();

    if (saving || calculating) return;

    setError("");
    setSuccess("");

    if (!companyId) {
      setError(
        "Изберете таксиметрова компания."
      );
      return;
    }

    if (!pickup.trim() || !destination.trim()) {
      setError(
        "Въведете начален и краен адрес."
      );
      return;
    }

    if (
      !route ||
      !pickupLocation ||
      !destinationLocation
    ) {
      setError(
        "Първо изчислете маршрута."
      );
      return;
    }

    if (
      !route.segments ||
      route.segments.length !== route.coordinates.length - 1
    ) {
      setError("Изчислете маршрута отново: липсват валидни пътни участъци.");
      return;
    }

    setSaving(true);

    try {

      // Изпращане на всички данни към Supabase

      const { data, error } = await supabase.rpc(
        "create_booking_with_segments",
        {
          p_company_id: companyId,

          p_pickup_address:
            pickupLocation.name,

          p_destination_address:
            destinationLocation.name,

          p_vehicle_type:
            vehicleType,

          p_pickup_latitude:
            pickupLocation.latitude,

          p_pickup_longitude:
            pickupLocation.longitude,

          p_destination_latitude:
            destinationLocation.latitude,

          p_destination_longitude:
            destinationLocation.longitude,

          p_distance_km:
            route.distanceKm,

          p_estimated_duration_minutes:
            route.durationMinutes,

          p_route_coordinates:
            route.coordinates,

          p_route_segments:
            route.segments,
        }
      );

      if (error) {
        setError(error.message);
        return;
      }

      console.log(
        "Booking created:",
        data
      );

      // Изчистване на формата

      setPickup("");
      setDestination("");
      setCompanyId("");
      setVehicleType("conventional");

      resetRoute();

      setSuccess(
        "Вашата поръчка е създадена успешно! " +
        "Очаквайте назначаване на автомобил."
      );

    } catch {

      setError(
        "Възникна проблем при създаването на поръчката."
      );

    } finally {
      setSaving(false);
    }
  }

  return (

    <div className="booking-page">

      <div className="booking-header">

        <h1>Поръчай такси</h1>

        <p>
          Изберете маршрут и предпочитан вид такси.
        </p>

      </div>

      <div className="booking-layout">

        {/* Лява част - форма за поръчка */}

        <form
          className="booking-card"
          onSubmit={handleBooking}
        >

          <h2>Информация за пътуването</h2>

          {/* Съобщения */}

          {error && (
            <div className="booking-error">
              <AlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="booking-success">
              <CheckCircle2 size={20} />
              <span>{success}</span>
            </div>
          )}

          {/* Начален адрес */}

          <label>Начален адрес</label>

          <div className="booking-input">

            <MapPin
              size={20}
              color="#16a34a"
            />

            <input
              type="text"
              placeholder="Въведете начален адрес"
              value={pickup}
              onChange={(e) =>
                changePickup(e.target.value)
              }
              disabled={calculating || saving}
              required
            />

          </div>

          {/* Краен адрес */}

          <label>Крайна дестинация</label>

          <div className="booking-input">

            <Navigation
              size={20}
              color="#dc2626"
            />

            <input
              type="text"
              placeholder="Въведете крайна дестинация"
              value={destination}
              onChange={(e) =>
                changeDestination(e.target.value)
              }
              disabled={calculating || saving}
              required
            />

          </div>

          {/* Изчисляване на маршрута */}

          <button
            type="button"
            className="booking-calculate"
            onClick={handleCalculateRoute}
            disabled={
              calculating ||
              saving ||
              !pickup.trim() ||
              !destination.trim()
            }
          >

            {calculating ? (
              <>
                <Loader2
                  size={19}
                  className="booking-spinner"
                />
                Изчисляване...
              </>
            ) : (
              <>
                <Calculator size={19} />
                Изчисли маршрут
              </>
            )}

          </button>

          {route && (
            <div className="booking-route-ready">
              <CheckCircle2 size={17} />
              Маршрутът е изчислен успешно
            </div>
          )}

          {/* Избор на компания */}

          <label>Таксиметрова компания</label>

          <div className="booking-input">

            <Building2 size={20} />

            <select
              value={companyId}
              onChange={(e) =>
                setCompanyId(e.target.value)
              }
              disabled={loading || saving}
              required
            >

              <option value="">
                {loading
                  ? "Зареждане..."
                  : "Изберете компания"}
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

          </div>

          {!loading && companies.length === 0 && (
            <p className="booking-description">
              Няма налични таксиметрови компании.
            </p>
          )}

          {/* Избор на вид автомобил */}

          <label>Вид такси</label>

          <div className="booking-types">

            <button
              type="button"
              aria-pressed={
                vehicleType === "conventional"
              }
              className={
                "booking-type " +
                (
                  vehicleType === "conventional"
                    ? "booking-selected"
                    : ""
                )
              }
              onClick={() =>
                setVehicleType("conventional")
              }
              disabled={saving}
            >

              <CarFront size={35} />

              <strong>Стандартно</strong>

              <span>Такси с шофьор</span>

              {route && (
                <b>
                  {formatPrice(
                    calculatePrice(
                      route.distanceKm,
                      "conventional"
                    )
                  )}
                </b>
              )}

            </button>

            <button
              type="button"
              aria-pressed={
                vehicleType === "autonomous"
              }
              className={
                "booking-type " +
                (
                  vehicleType === "autonomous"
                    ? "booking-selected"
                    : ""
                )
              }
              onClick={() =>
                setVehicleType("autonomous")
              }
              disabled={saving}
            >

              <Cpu size={35} />

              <strong>Автономно</strong>

              <span>Такси без шофьор</span>

              {route && (
                <b>
                  {formatPrice(
                    calculatePrice(
                      route.distanceKm,
                      "autonomous"
                    )
                  )}
                </b>
              )}

            </button>

          </div>

          {/* Потвърждаване на поръчката */}

          <button
            type="submit"
            className="booking-submit"
            disabled={
              saving ||
              loading ||
              calculating ||
              !route ||
              !companyId ||
              companies.length === 0
            }
          >

            {saving ? (
              <>
                <Loader2
                  size={20}
                  className="booking-spinner"
                />
                Създаване на поръчка...
              </>
            ) : (
              <>
                <CarFront size={20} />
                Потвърди поръчката
              </>
            )}

          </button>

          <p className="booking-description">
            Демонстрационна платформа.
            Движението на автомобилите се симулира.
          </p>

        </form>

        {/* Дясна част */}

        <div className="booking-right">

          {/* Интерактивна карта */}

          <BookingMap
            pickup={pickupLocation}
            destination={destinationLocation}
            route={route}
          />

          {/* Обобщение на пътуването */}

          <div className="booking-card booking-summary">

            <h2>Вашето пътуване</h2>

            <div className="booking-route">

              <div className="booking-route-item">

                <MapPin
                  size={22}
                  color="#16a34a"
                />

                <div>
                  <span>Начален адрес</span>

                  <strong>
                    {pickupLocation?.name ||
                      pickup ||
                      "Не е въведен"}
                  </strong>
                </div>

              </div>

              <div className="booking-route-line" />

              <div className="booking-route-item">

                <Navigation
                  size={22}
                  color="#dc2626"
                />

                <div>
                  <span>Крайна дестинация</span>

                  <strong>
                    {destinationLocation?.name ||
                      destination ||
                      "Не е въведена"}
                  </strong>
                </div>

              </div>

            </div>

            {/* Разстояние и време */}

            <div className="booking-trip-stats">

              <div className="booking-stat">

                <Route
                  size={23}
                  color="#2563eb"
                />

                <span>Разстояние</span>

                <strong>
                  {route
                    ? route.distanceKm.toFixed(2) + " км"
                    : "—"}
                </strong>

              </div>

              <div className="booking-stat">

                <Clock
                  size={23}
                  color="#2563eb"
                />

                <span>Времетраене</span>

                <strong>
                  {route
                    ? route.durationMinutes + " мин."
                    : "—"}
                </strong>

              </div>

            </div>

            <div className="booking-divider" />

            {/* Компания */}

            <div className="booking-summary-row">

              <span>Компания</span>

              <strong>
                {selectedCompany?.name ||
                  "Не е избрана"}
              </strong>

            </div>

            {/* Вид автомобил */}

            <div className="booking-summary-row">

              <span>Вид такси</span>

              <strong>
                {vehicleType === "conventional"
                  ? "Стандартно"
                  : "Автономно"}
              </strong>

            </div>

            {/* Цена */}

            <div className="booking-price">

              <span>Ориентировъчна цена</span>

              <strong>
                {estimatedPrice !== null
                  ? formatPrice(estimatedPrice)
                  : "Предстои изчисляване"}
              </strong>

            </div>

            <p className="booking-description">
              Цената е изчислена според
              разстоянието и избрания вид такси,
              използвайки демонстрационни тарифи.
            </p>

          </div>

        </div>

      </div>

      {/* CSS дизайн */}

      <style>{`

        .booking-page {
          width: 100%;
          min-width: 0;
          color: #172033;
        }

        .booking-header {
          margin-bottom: 24px;
        }

        .booking-header h1 {
          margin: 0 0 8px;
          font-size: 28px;
          font-weight: 700;
        }

        .booking-header p {
          margin: 0;
          color: #64748b;
          font-size: 14px;
        }

        .booking-layout {
          display: grid;
          grid-template-columns:
            minmax(0, 1fr)
            minmax(0, 1fr);
          gap: 24px;
          align-items: start;
        }

        .booking-right {
          display: flex;
          flex-direction: column;
          gap: 24px;
          min-width: 0;
        }

        .booking-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 26px;
          min-width: 0;
          box-sizing: border-box;
          box-shadow:
            0 3px 12px rgba(0, 0, 0, 0.03);
        }

        .booking-card h2 {
          margin: 0 0 24px;
          font-size: 19px;
          font-weight: 650;
        }

        .booking-card label {
          display: block;
          margin: 20px 0 9px;
          font-size: 13px;
          font-weight: 600;
          color: #334155;
        }

        .booking-input {
          display: flex;
          align-items: center;
          gap: 11px;
          border: 1px solid #dbe1ea;
          border-radius: 9px;
          padding: 13px;
          color: #64748b;
          background: #ffffff;
          transition: 0.2s;
        }

        .booking-input:focus-within {
          border-color: #2563eb;
          box-shadow:
            0 0 0 3px rgba(37, 99, 235, 0.1);
        }

        .booking-input svg {
          flex-shrink: 0;
        }

        .booking-input input,
        .booking-input select {
          flex: 1;
          width: 100%;
          min-width: 0;
          outline: none;
          border: none;
          background: transparent;
          color: #172033;
          font-size: 14px;
          font-family: inherit;
        }

        .booking-input input::placeholder {
          color: #94a3b8;
        }

        .booking-calculate {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 9px;
          width: 100%;
          margin-top: 15px;
          padding: 13px;
          border: 1px solid #bfdbfe;
          border-radius: 9px;
          background: #eff6ff;
          color: #2563eb;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: 0.2s;
        }

        .booking-calculate:hover:not(:disabled) {
          background: #dbeafe;
        }

        .booking-route-ready {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 12px;
          color: #16a34a;
          font-size: 12px;
          font-weight: 500;
        }

        .booking-types {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 13px;
        }

        .booking-type {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          min-width: 0;
          padding: 22px 10px;
          background: #ffffff;
          border: 2px solid #e2e8f0;
          border-radius: 12px;
          color: #64748b;
          cursor: pointer;
          transition: 0.2s;
        }

        .booking-type strong {
          font-size: 14px;
          color: #172033;
        }

        .booking-type span {
          font-size: 12px;
        }

        .booking-type b {
          color: #2563eb;
          font-size: 18px;
          margin-top: 4px;
        }

        .booking-type:hover:not(:disabled) {
          border-color: #93c5fd;
        }

        .booking-selected {
          border-color: #2563eb;
          background: #eff6ff;
          color: #2563eb;
        }

        .booking-submit {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
          margin-top: 24px;
          padding: 15px;
          border: none;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: 0.2s;
        }

        .booking-submit:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .booking-submit:disabled,
        .booking-calculate:disabled,
        .booking-type:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .booking-description {
          margin: 15px 0 0;
          font-size: 12px;
          color: #94a3b8;
          line-height: 1.6;
        }

        .booking-error,
        .booking-success {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 13px;
          margin-bottom: 18px;
          border-radius: 9px;
          font-size: 13px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .booking-error svg,
        .booking-success svg {
          flex-shrink: 0;
        }

        .booking-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #dc2626;
        }

        .booking-success {
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
          color: #15803d;
        }

        .booking-route {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 18px;
        }

        .booking-route-item {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .booking-route-item svg {
          flex-shrink: 0;
        }

        .booking-route-item div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .booking-route-item span {
          font-size: 12px;
          color: #64748b;
        }

        .booking-route-item strong {
          font-size: 13px;
          font-weight: 600;
          overflow-wrap: anywhere;
        }

        .booking-route-line {
          height: 24px;
          border-left: 2px dashed #cbd5e1;
          margin: 5px 0 5px 10px;
        }

        .booking-trip-stats {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-top: 18px;
        }

        .booking-stat {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 17px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 11px;
        }

        .booking-stat span {
          font-size: 12px;
          color: #64748b;
        }

        .booking-stat strong {
          font-size: 20px;
          font-weight: 700;
        }

        .booking-divider {
          height: 1px;
          background: #e2e8f0;
          margin: 22px 0;
        }

        .booking-summary-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
          font-size: 13px;
        }

        .booking-summary-row span {
          color: #64748b;
        }

        .booking-summary-row strong {
          text-align: right;
          overflow-wrap: anywhere;
        }

        .booking-price {
          display: flex;
          flex-direction: column;
          gap: 9px;
          margin-top: 22px;
          padding: 20px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 12px;
        }

        .booking-price span {
          color: #475569;
          font-size: 13px;
        }

        .booking-price strong {
          color: #2563eb;
          font-size: 27px;
          font-weight: 750;
        }

        .booking-spinner {
          animation:
            booking-spin 1s linear infinite;
        }

        @keyframes booking-spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 1100px) {

          .booking-layout {
            grid-template-columns: 1fr;
          }

        }

        @media (max-width: 480px) {

          .booking-card {
            padding: 18px;
          }

          .booking-types {
            grid-template-columns: 1fr;
          }

          .booking-header h1 {
            font-size: 24px;
          }

          .booking-price strong {
            font-size: 22px;
          }

          .booking-stat {
            padding: 12px;
          }

          .booking-stat strong {
            font-size: 17px;
          }

        }

      `}</style>

    </div>

  );
}
