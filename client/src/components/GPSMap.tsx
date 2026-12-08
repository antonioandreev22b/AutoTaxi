
import {
  useEffect,
  useState,
  useRef,
  useMemo,
} from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";

import {
  divIcon,
  latLngBounds,
  latLng,
} from "leaflet";

import {
  Map,
  Satellite,
  LocateFixed,
} from "lucide-react";

import type { Marker as LeafletMarker } from "leaflet";
import "leaflet/dist/leaflet.css";

// ==========================================
// Типове
// ==========================================

export type GPSVehicle = {
  vehicle_id: string;
  company_id: string;
  brand: string;
  model: string;
  registration_number: string;
  vehicle_type: "conventional" | "autonomous";
  vehicle_status: string;
  image_path: string | null;

  // GPS данни
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  heading: number | null;
  ride_id: string | null;
  route_progress: number | null;
  is_simulated: boolean | null;
  recorded_at: string | null;

  // Данни за маршрута
  route_coordinates: [number, number][] | null;
  pickup_address: string | null;
  destination_address: string | null;
  ride_status: string | null;
  distance_km: number | null;
  estimated_duration_minutes: number | null;
  active_ride_id: string | null;

  // Технически характеристики
  production_year: number | null;
  powertrain_type: string | null;
  max_speed_kmh: number | null;

  // Гориво
  fuel_capacity_liters: number | null;
  fuel_level_liters: number | null;
  fuel_consumption_per_100km: number | null;

  // Батерия
  battery_capacity_kwh: number | null;
  battery_level_kwh: number | null;
  energy_consumption_per_100km: number | null;

  // Километраж
  odometer_km: number | null;
};

type GPSMapProps = {
  vehicles: GPSVehicle[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicleId: string) => void;
};

type LocatedVehicle = GPSVehicle & {
  latitude: number;
  longitude: number;
};

type MapType = "standard" | "satellite";

const DEFAULT_CENTER: [number, number] = [
  42.1354,
  24.7453,
];

// ==========================================
// Помощни функции
// ==========================================

function hasLocation(
  vehicle: GPSVehicle
): vehicle is LocatedVehicle {
  return (
    vehicle.latitude !== null &&
    vehicle.longitude !== null &&
    Number.isFinite(vehicle.latitude) &&
    Number.isFinite(vehicle.longitude) &&
    Math.abs(vehicle.latitude) <= 90 &&
    Math.abs(vehicle.longitude) <= 180
  );
}

function getVehicleColor(vehicle: GPSVehicle) {
  if (
    vehicle.vehicle_status === "maintenance" ||
    vehicle.vehicle_status === "inactive"
  ) {
    return "#64748b";
  }

  if (vehicle.vehicle_status === "busy") {
    return "#ea580c";
  }

  if (vehicle.vehicle_type === "autonomous") {
    return "#2563eb";
  }

  return "#16a34a";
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

function formatDate(value: string | null) {
  if (!value) return "Няма данни";

  return new Date(value).toLocaleString("bg-BG");
}

// ==========================================
// Автомобилен GPS маркер
// ==========================================

function createVehicleIcon(
  color: string,
  selected: boolean
) {
  const heading = 0;

  return divIcon({
    className: "gps-custom-marker",

    html: `
      <div style="
        position: relative;
        width: 42px;
        height: 42px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: ${color};
        border: 3px solid white;
        border-radius: 50%;
        box-shadow: ${
          selected
            ? "0 0 0 5px rgba(37,99,235,0.25)"
            : "0 3px 10px rgba(0,0,0,0.25)"
        };
      ">

        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <g class="gps-car-heading" transform="rotate(${heading} 12 12)">

            <rect
              x="6"
              y="3"
              width="12"
              height="18"
              rx="4"
            />

            <path d="M8 8 H16" />
            <path d="M8 16 H16" />
            <path d="M9 5 H15" />

          </g>
        </svg>

      </div>
    `,

    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -23],
  });
}

// ==========================================
// Управление на картата
// ==========================================

type Point = [number, number];

function getRoute(vehicle: GPSVehicle | undefined): Point[] {
  const points = vehicle?.route_coordinates;
  if (!vehicle?.active_ride_id || !Array.isArray(points) || points.length < 2) return [];
  return points.every(p => Array.isArray(p) && p.length === 2 &&
    p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) ? points : [];
}

function measureRoute(points: Point[]) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + latLng(points[i - 1]).distanceTo(latLng(points[i])));
  }
  return lengths;
}

function splitRoute(points: Point[], lengths: number[], progress: number) {
  const total = lengths[lengths.length - 1] || 0;
  const target = total * Math.max(0, Math.min(100, progress)) / 100;
  let i = 1;
  while (i < points.length - 1 && lengths[i] < target) i++;
  const span = lengths[i] - lengths[i - 1];
  const t = span > 0 ? (target - lengths[i - 1]) / span : 0;
  const a = points[i - 1], b = points[i];
  const position: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { position, traveled: [...points.slice(0, i), position], remaining: [position, ...points.slice(i)] };
}

function AnimatedVehicle({ vehicle, selected, follow, onSelect }: {
  vehicle: LocatedVehicle; selected: boolean; follow: boolean; onSelect: () => void;
}) {
  const map = useMap();
  const marker = useRef<LeafletMarker>(null);
  const initial = useRef<Point>([vehicle.latitude, vehicle.longitude]);
  const angle = useRef(vehicle.heading ?? 0);
  const previous = useRef({ ride: vehicle.ride_id, progress: vehicle.route_progress, time: vehicle.recorded_at });
  const progressRef = useRef(vehicle.route_progress);
  const followRef = useRef(follow);
  useEffect(() => { followRef.current = follow; }, [follow]);
  const color = getVehicleColor(vehicle);
  const icon = useMemo(() => createVehicleIcon(color, selected), [color, selected]);
  const route = useMemo(() => getRoute(vehicle), [vehicle.route_coordinates, vehicle.active_ride_id]);
  const lengths = useMemo(() => measureRoute(route), [route]);
  const routeRef = useRef({ route, lengths });
  useEffect(() => { routeRef.current = { route, lengths }; }, [route, lengths]);
  useEffect(() => {
    const m = marker.current;
    if (!m) return;
    const from = m.getLatLng();
    const to: Point = [vehicle.latitude, vehicle.longitude];
    const old = previous.current;
    const startProgress = progressRef.current;
    const endProgress = vehicle.route_progress;
    const sameRide = old.ride === vehicle.ride_id;
    const { route, lengths } = routeRef.current;
    const alongRoute = sameRide && vehicle.ride_id !== null && vehicle.ride_id === vehicle.active_ride_id &&
      route.length >= 2 && startProgress !== null && endProgress !== null && endProgress >= startProgress;
    const startAngle = angle.current;
    const endAngle = vehicle.heading ?? startAngle;
    const delta = ((endAngle - startAngle + 540) % 360) - 180;
    const elapsed = Date.parse(vehicle.recorded_at ?? '') - Date.parse(old.time ?? '');
    const duration = sameRide ? Math.min(1500, Math.max(250, Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 1000)) : 0;
    previous.current = { ride: vehicle.ride_id, progress: endProgress, time: vehicle.recorded_at };
    let frame = 0;
    const started = performance.now();
    function draw(now: number) {
      if (!m) return;
      const t = duration === 0 ? 1 : Math.min(1, (now - started) / duration);
      let point: Point = [from.lat + (to[0] - from.lat) * t, from.lng + (to[1] - from.lng) * t];
      if (alongRoute && startProgress !== null && endProgress !== null) {
        progressRef.current = startProgress + (endProgress - startProgress) * t;
        point = splitRoute(route, lengths, progressRef.current).position;
      }
      if (t === 1) { point = to; progressRef.current = endProgress; }
      m.setLatLng(point);
      angle.current = startAngle + delta * t;
      m.getElement()?.querySelector('.gps-car-heading')?.setAttribute('transform', `rotate(${angle.current} 12 12)`);
      if (followRef.current) map.panTo(point, { animate: false });
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [map, icon, vehicle.latitude, vehicle.longitude, vehicle.heading, vehicle.recorded_at, vehicle.ride_id, vehicle.active_ride_id, vehicle.route_progress]);
  return <Marker ref={marker} position={initial.current} icon={icon} eventHandlers={{ click: onSelect }}>
              <Popup>

                <div className="gps-popup">

                  <h3>
                    {vehicle.brand} {vehicle.model}
                  </h3>

                  <span className="gps-popup-registration">
                    {vehicle.registration_number}
                  </span>

                  <div className="gps-popup-row">

                    <span>Вид</span>

                    <strong>
                      {vehicle.vehicle_type === "autonomous"
                        ? "Автономно"
                        : "Стандартно"}
                    </strong>

                  </div>

                  <div className="gps-popup-row">

                    <span>Статус</span>

                    <strong
                      style={{
                        color: getVehicleColor(vehicle),
                      }}
                    >
                      {getStatusName(
                        vehicle.vehicle_status
                      )}
                    </strong>

                  </div>

                  <div className="gps-popup-row">

                    <span>Скорост</span>

                    <strong>
                      {vehicle.speed_kmh !== null
                        ? vehicle.speed_kmh.toFixed(1)
                          + " км/ч"
                        : "—"}
                    </strong>

                  </div>

                  {vehicle.route_progress !== null && (

                    <div className="gps-popup-row">

                      <span>Напредък</span>

                      <strong>
                        {vehicle.route_progress.toFixed(0)}%
                      </strong>

                    </div>

                  )}

                  <div className="gps-popup-date">

                    Последна позиция:

                    <br />

                    {formatDate(vehicle.recorded_at)}

                  </div>

                  {vehicle.is_simulated && (

                    <div className="gps-popup-simulation">
                      Симулирана GPS позиция
                    </div>

                  )}

                </div>

              </Popup>

  </Marker>;
}

function MapController({
  vehicles,
  selectedVehicleId,
  fitRequest,
}: {
  vehicles: GPSVehicle[];
  selectedVehicleId: string | null;
  fitRequest: number;
}) {
  const map = useMap();

  const vehiclesRef = useRef(vehicles);

  // Запазваме актуалните GPS данни,
  // без да променяме изгледа на картата.

  useEffect(() => {
    vehiclesRef.current = vehicles;
  }, [vehicles]);

  // Адаптиране при промяна на размера.

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });

    observer.observe(map.getContainer());

    return () => observer.disconnect();
  }, [map]);

  // Променяме изгледа само при избор
  // на автомобил или натискане на "Всички".

  useEffect(() => {
    const currentVehicles = vehiclesRef.current;

    const selectedVehicle = currentVehicles.find(
      (vehicle) =>
        vehicle.vehicle_id === selectedVehicleId
    );

    if (
      selectedVehicle &&
      hasLocation(selectedVehicle)
    ) {
      map.setView(
        [
          selectedVehicle.latitude,
          selectedVehicle.longitude,
        ],
        Math.max(map.getZoom(), 15)
      );

      return;
    }

    const positions = currentVehicles
      .filter(hasLocation)
      .map(
        (vehicle): [number, number] => [
          vehicle.latitude,
          vehicle.longitude,
        ]
      );

    if (positions.length === 0) {
      map.setView(DEFAULT_CENTER, 13);
      return;
    }

    if (positions.length === 1) {
      map.setView(positions[0], 14);
      return;
    }

    map.fitBounds(
      latLngBounds(positions),
      {
        padding: [55, 55],
        maxZoom: 15,
      }
    );

  }, [
    map,
    selectedVehicleId,
    fitRequest,
  ]);

  return null;
}

// ==========================================
// Основен GPS компонент
// ==========================================

export default function GPSMap({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
}: GPSMapProps) {

  const [mapType, setMapType] =
    useState<MapType>("satellite");

  const [fitRequest, setFitRequest] =
    useState(0);

  const [showAll, setShowAll] =
    useState(false);

  const [follow, setFollow] = useState(false);
  const selectedVehicle = showAll ? undefined : vehicles.find(v => v.vehicle_id === selectedVehicleId);
  const route = getRoute(selectedVehicle);
  const routeParts = route.length >= 2 ? splitRoute(route, measureRoute(route), selectedVehicle?.route_progress ?? 0) : null;

  const locatedVehicles =
    vehicles.filter(hasLocation);

  useEffect(() => {
    setShowAll(false);
    setFollow(false);
  }, [selectedVehicleId]);

  function handleSelectVehicle(vehicleId: string) {
    setShowAll(false);

    onSelectVehicle(vehicleId);

    setFitRequest(
      (previous) => previous + 1
    );
  }

  return (

    <div className="gps-map-card">

      {/* Заглавие */}

      <div className="gps-map-header">

        <div>

          <h3>GPS карта</h3>

          <p>
            AutoTaxi Maps · Симулирани позиции
          </p>

        </div>

        <span className="gps-map-live">
          <span />
          GPS
        </span>

      </div>

      {/* Карта */}

      <div className="gps-map-wrapper">

        <MapContainer
          center={DEFAULT_CENTER}
          zoom={13}
          minZoom={3}
          maxZoom={19}
          scrollWheelZoom={true}
          className="gps-leaflet-map"
        >

          {mapType === "standard" ? (

            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              maxZoom={19}
            />

          ) : (

            <>

              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                attribution="Tiles &copy; Esri, Maxar, Earthstar Geographics and GIS User Community"
                maxZoom={19}
                zIndex={1}
              />

              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                attribution="Transportation &copy; Esri"
                maxZoom={19}
                zIndex={2}
              />

            </>

          )}

          <MapController
            vehicles={locatedVehicles}
            selectedVehicleId={
              showAll ? null : selectedVehicleId
            }
            fitRequest={fitRequest}
          />

          {/* GPS маркери */}

          {route.length >= 2 && routeParts && (
            <>
              <Polyline positions={route} pathOptions={{ color: "white", weight: 9, opacity: 0.85 }} />
              <Polyline positions={routeParts.remaining} pathOptions={{ color: "#2563eb", weight: 5 }} />
              <Polyline positions={routeParts.traveled} pathOptions={{ color: "#64748b", weight: 5 }} />
              <CircleMarker center={route[0]} radius={8} pathOptions={{ color: "white", fillColor: "#16a34a", fillOpacity: 1 }}><Popup>{selectedVehicle?.pickup_address ?? "Начална точка"}</Popup></CircleMarker>
              <CircleMarker center={route[route.length - 1]} radius={8} pathOptions={{ color: "white", fillColor: "#dc2626", fillOpacity: 1 }}><Popup>{selectedVehicle?.destination_address ?? "Дестинация"}</Popup></CircleMarker>
            </>
          )}
          {locatedVehicles.map(vehicle => (
            <AnimatedVehicle key={vehicle.vehicle_id} vehicle={vehicle}
              selected={!showAll && selectedVehicleId === vehicle.vehicle_id}
              follow={follow && !showAll && selectedVehicleId === vehicle.vehicle_id}
              onSelect={() => handleSelectVehicle(vehicle.vehicle_id)} />
          ))}

        </MapContainer>

        {/* Превключване на картата */}

        <div className="gps-map-controls">

          <button
            type="button"
            aria-pressed={mapType === "standard"}
            className={
              mapType === "standard"
                ? "gps-map-button gps-map-button-active"
                : "gps-map-button"
            }
            onClick={() => setMapType("standard")}
          >

            <Map size={19} />

            Карта

          </button>

          <button
            type="button"
            aria-pressed={mapType === "satellite"}
            className={
              mapType === "satellite"
                ? "gps-map-button gps-map-button-active"
                : "gps-map-button"
            }
            onClick={() => setMapType("satellite")}
          >

            <Satellite size={19} />

            Сателит

          </button>

          <button
            type="button"
            className="gps-map-button"
            title="Покажи всички автомобили"
            onClick={() => {
              setShowAll(true);
              setFollow(false);

              setFitRequest(
                (previous) => previous + 1
              );
            }}
          >

            <LocateFixed size={19} />

            Всички

          </button>
          <button type="button" className={"gps-map-button " + (follow ? "gps-map-button-active" : "")}
            disabled={!selectedVehicle || !hasLocation(selectedVehicle)} aria-pressed={follow}
            onClick={() => { setFollow(v => !v); if (!follow) setFitRequest(v => v + 1); }}>
            <LocateFixed size={19} />{follow ? "Спри следването" : "Следвай"}
          </button>
        </div>
      </div>
      {routeParts && <div className="gps-map-footer">
        <strong>{selectedVehicle?.pickup_address} → {selectedVehicle?.destination_address}</strong>
        <div>Синьо: оставащ път · Сиво: изминат път</div>
      </div>}
      {/* Легенда */}

      <div className="gps-map-legend">

        <div>
          <span style={{ background: "#16a34a" }} />
          Стандартно
        </div>

        <div>
          <span style={{ background: "#2563eb" }} />
          Автономно
        </div>

        <div>
          <span style={{ background: "#ea580c" }} />
          Заето
        </div>

        <div>
          <span style={{ background: "#64748b" }} />
          Неактивно / сервиз
        </div>

      </div>

      <div className="gps-map-footer">

        Автомобили с GPS позиция:{" "}

        <strong>
          {locatedVehicles.length} / {vehicles.length}
        </strong>

      </div>

      {/* =====================================
          CSS ДИЗАЙН
      ===================================== */}

      <style>{`

        .gps-map-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          overflow: hidden;
          min-width: 0;
          box-shadow: 0 3px 12px rgba(0,0,0,0.03);
        }

        .gps-map-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 20px;
        }

        .gps-map-header h3 {
          margin: 0 0 6px;
          font-size: 19px;
          color: #172033;
        }

        .gps-map-header p {
          margin: 0;
          color: #64748b;
          font-size: 12px;
        }

        .gps-map-live {
          display: flex;
          align-items: center;
          gap: 7px;
          background: #f0fdf4;
          color: #15803d;
          padding: 8px 11px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 600;
        }

        .gps-map-live > span {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #16a34a;
        }

        .gps-map-wrapper {
          position: relative;
          isolation: isolate;
        }

        .gps-leaflet-map {
          width: 100%;
          height: 550px;
          z-index: 1;
          background: #e2e8f0;
        }

        .gps-custom-marker {
          background: transparent;
          border: none;
        }

        .gps-map-controls {
          position: absolute;
          left: 12px;
          bottom: 28px;
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          z-index: 500;
        }

        .gps-map-button {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-width: 68px;
          padding: 10px;
          border: 2px solid #ffffff;
          border-radius: 9px;
          background: #ffffff;
          color: #334155;
          box-shadow: 0 3px 12px rgba(0,0,0,0.2);
          font-size: 10px;
          font-weight: 600;
          cursor: pointer;
        }

        .gps-map-button-active {
          border-color: #2563eb;
          color: #2563eb;
          background: #eff6ff;
        }

        .gps-map-button:hover {
          background: #f1f5f9;
        }

        .gps-map-legend {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          padding: 17px 20px;
        }

        .gps-map-legend > div {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11px;
          color: #475569;
        }

        .gps-map-legend > div > span {
          width: 10px;
          height: 10px;
          border-radius: 50%;
        }

        .gps-map-footer {
          border-top: 1px solid #e2e8f0;
          padding: 13px 20px;
          color: #64748b;
          font-size: 12px;
        }

        .gps-popup {
          min-width: 190px;
          color: #172033;
        }

        .gps-popup h3 {
          margin: 0 0 5px;
          font-size: 16px;
        }

        .gps-popup-registration {
          display: block;
          margin-bottom: 12px;
          color: #64748b;
          font-size: 12px;
        }

        .gps-popup-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 7px 0;
          border-bottom: 1px solid #e2e8f0;
          font-size: 12px;
        }

        .gps-popup-row > span {
          color: #64748b;
        }

        .gps-popup-date {
          margin-top: 12px;
          color: #64748b;
          font-size: 10px;
          line-height: 1.5;
        }

        .gps-popup-simulation {
          margin-top: 10px;
          padding: 7px;
          border-radius: 6px;
          background: #eff6ff;
          color: #2563eb;
          text-align: center;
          font-size: 10px;
          font-weight: 600;
        }

        @media (max-width: 700px) {

          .gps-leaflet-map {
            height: 420px;
          }

          .gps-map-header {
            padding: 15px;
          }

          .gps-map-legend {
            gap: 10px;
            padding: 13px;
          }

        }

      `}</style>

    </div>

  );
}
