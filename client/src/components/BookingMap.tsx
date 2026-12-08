
import { useEffect, useState } from "react";

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
} from "react-leaflet";

import { latLngBounds } from "leaflet";

import type {
  Coordinates,
  Location,
  RouteResult,
} from "../lib/routing";

import "leaflet/dist/leaflet.css";

type BookingMapProps = {
  pickup: Location | null;
  destination: Location | null;
  route: RouteResult | null;
};

type MapType = "standard" | "satellite";

// Начална позиция - Пловдив
const defaultCenter: Coordinates = [
  42.1354,
  24.7453,
];

// Автоматично позициониране на картата
function MapController({
  pickup,
  destination,
  route,
}: BookingMapProps) {
  const map = useMap();

  useEffect(() => {
    map.invalidateSize();

    // Ако има изчислен маршрут
    if (route && route.coordinates.length > 0) {
      const bounds = latLngBounds(
        route.coordinates
      );

      if (pickup) {
        bounds.extend([
          pickup.latitude,
          pickup.longitude,
        ]);
      }

      if (destination) {
        bounds.extend([
          destination.latitude,
          destination.longitude,
        ]);
      }

      map.fitBounds(bounds, {
        paddingTopLeft: [40, 40],
        paddingBottomRight: [40, 120],
        maxZoom: 16,
        animate: true,
      });

      return;
    }

    // Ако има начална и крайна точка
    if (pickup && destination) {
      const bounds = latLngBounds([
        [pickup.latitude, pickup.longitude],
        [
          destination.latitude,
          destination.longitude,
        ],
      ]);

      map.fitBounds(bounds, {
        paddingTopLeft: [40, 40],
        paddingBottomRight: [40, 120],
        maxZoom: 16,
      });

      return;
    }

    // Ако има само една точка
    const location = pickup || destination;

    if (location) {
      map.setView(
        [
          location.latitude,
          location.longitude,
        ],
        15
      );

      return;
    }

    map.setView(defaultCenter, 13);

  }, [map, pickup, destination, route]);

  // Адаптиране при промяна на размера
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });

    observer.observe(map.getContainer());

    return () => observer.disconnect();

  }, [map]);

  return null;
}

export default function BookingMap({
  pickup,
  destination,
  route,
}: BookingMapProps) {

  // Сателитна карта по подразбиране
  const [mapType, setMapType] =
    useState<MapType>("satellite");

  return (
    <div className="booking-map-wrapper">

      {/* Заглавие */}

      <div className="booking-map-header">
        <h3>Карта на маршрута</h3>

        <span>AutoTaxi Maps</span>
      </div>

      <div className="map-view-wrapper">

        <MapContainer
          center={defaultCenter}
          zoom={13}
          scrollWheelZoom={true}
          className="booking-map-container"
        >

          {/* Избор на картографски слой */}

          {mapType === "satellite" ? (
            <>

              {/* Сателитна карта */}

              <TileLayer
                key="satellite"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
                maxZoom={19}
                zIndex={1}
              />

              {/* Имена на улици */}

              <TileLayer
                key="street-labels"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                attribution="&copy; Esri"
                maxZoom={19}
                zIndex={2}
              />

            </>
          ) : (

            /* Стандартна карта */

            <TileLayer
              key="standard"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              maxZoom={19}
              zIndex={1}
            />

          )}

          {/* Автоматично позициониране */}

          <MapController
            pickup={pickup}
            destination={destination}
            route={route}
          />

          {/* Маршрут */}

          {route && route.coordinates.length > 0 && (
            <Polyline
              positions={route.coordinates}
              pathOptions={{
                color: "#2563eb",
                weight: 5,
                opacity: 1,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          )}

          {/* Начална точка */}

          {pickup && (
            <CircleMarker
              center={[
                pickup.latitude,
                pickup.longitude,
              ]}
              radius={10}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#16a34a",
                fillOpacity: 1,
              }}
            >
              <Popup>
                <strong>Начален адрес</strong>
                <br />
                {pickup.name}
              </Popup>
            </CircleMarker>
          )}

          {/* Крайна точка */}

          {destination && (
            <CircleMarker
              center={[
                destination.latitude,
                destination.longitude,
              ]}
              radius={10}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#dc2626",
                fillOpacity: 1,
              }}
            >
              <Popup>
                <strong>Крайна дестинация</strong>
                <br />
                {destination.name}
              </Popup>
            </CircleMarker>
          )}

        </MapContainer>

        {/* Бутони за избор на карта */}

        <div
          className="map-switcher"
          role="group"
          aria-label="Вид карта"
        >

          {/* Стандартна карта */}

          <button
            type="button"
            aria-label="Стандартна карта"
            aria-pressed={mapType === "standard"}
            className={
              "map-option " +
              (
                mapType === "standard"
                  ? "map-active"
                  : ""
              )
            }
            onClick={() =>
              setMapType("standard")
            }
          >

            <div className="map-preview standard-preview">
              <span className="map-preview-label">
                Карта
              </span>
            </div>

          </button>

          {/* Сателитна карта */}

          <button
            type="button"
            aria-label="Сателитна карта"
            aria-pressed={mapType === "satellite"}
            className={
              "map-option " +
              (
                mapType === "satellite"
                  ? "map-active"
                  : ""
              )
            }
            onClick={() =>
              setMapType("satellite")
            }
          >

            <div className="map-preview satellite-preview">
              <span className="map-preview-label">
                Сателит
              </span>
            </div>

          </button>

        </div>

      </div>

      {/* Легенда */}

      <div className="booking-map-legend">

        <div>
          <span className="map-dot map-start" />
          Начална точка
        </div>

        <div>
          <span className="map-dot map-end" />
          Крайна точка
        </div>

        <div>
          <span className="map-route-line" />
          Маршрут
        </div>

      </div>

      {/* CSS дизайн */}

      <style>{`

        .booking-map-wrapper {
          width: 100%;
          min-width: 0;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          overflow: hidden;
        }

        .booking-map-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 17px;
        }

        .booking-map-header h3 {
          margin: 0;
          font-size: 16px;
          color: #172033;
        }

        .booking-map-header span {
          font-size: 11px;
          font-weight: 500;
          color: #64748b;
        }

        .map-view-wrapper {
          position: relative;
          isolation: isolate;
        }

        .booking-map-container {
          width: 100%;
          height: 360px;
          z-index: 0;
          background: #e2e8f0;
        }

        /* Панел за избор на карта */

        .map-switcher {
          position: absolute;
          bottom: 32px;
          left: 12px;
          z-index: 500;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px;
          background: #ffffff;
          border-radius: 12px;
          box-shadow:
            0 3px 15px rgba(0, 0, 0, 0.3);
        }

        .map-option {
          display: block;
          padding: 0;
          margin: 0;
          border: none;
          background: transparent;
          border-radius: 9px;
          cursor: pointer;
        }

        .map-preview {
          position: relative;
          width: 76px;
          height: 76px;
          border: 3px solid transparent;
          border-radius: 9px;
          overflow: hidden;
          background-size: cover;
          background-position: center;
          box-sizing: border-box;
          transition: 0.2s ease;
        }

        /* Миниатюра на стандартна карта */

        .standard-preview {
          background-color: #e4e9dc;

          background-image:
            linear-gradient(
              45deg,
              transparent 43%,
              #ffffff 43%,
              #ffffff 57%,
              transparent 57%
            ),
            repeating-linear-gradient(
              90deg,
              transparent 0px,
              transparent 15px,
              #ffffff 15px,
              #ffffff 20px
            );
        }

        /* Миниатюра на сателитна карта */

        .satellite-preview {
          background-color: #344a32;

          background-image:
            linear-gradient(
              45deg,
              transparent 45%,
              #b7b3a5 45%,
              #b7b3a5 54%,
              transparent 54%
            ),
            repeating-linear-gradient(
              90deg,
              #43583b 0px,
              #43583b 10px,
              #827e6e 10px,
              #827e6e 17px
            );
        }

        /* Надпис върху миниатюрата */

        .map-preview-label {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          padding: 7px 2px 5px;
          text-align: center;
          font-size: 11px;
          font-weight: 600;
          color: #ffffff;
          background: linear-gradient(
            transparent,
            rgba(0, 0, 0, 0.85)
          );
        }

        /* Активна карта */

        .map-active .map-preview {
          border-color: #2563eb;
        }

        .map-option:hover .map-preview {
          border-color: #93c5fd;
        }

        .map-option:focus-visible {
          outline: 2px solid #2563eb;
          outline-offset: 3px;
        }

        /* Бутони за приближаване */

        .booking-map-container
        .leaflet-control-zoom {
          border: none;
          border-radius: 9px;
          overflow: hidden;
          box-shadow:
            0 2px 10px rgba(0, 0, 0, 0.25);
        }

        .booking-map-container
        .leaflet-control-zoom a {
          width: 34px;
          height: 34px;
          line-height: 34px;
          background: #ffffff;
          color: #172033;
        }

        .booking-map-container
        .leaflet-control-zoom a:hover {
          background: #f1f5f9;
        }

        /* Източник на картата */

        .booking-map-container
        .leaflet-control-attribution {
          font-size: 9px;
          max-width: 100%;
          white-space: normal;
          overflow-wrap: anywhere;
        }

        /* Легенда */

        .booking-map-legend {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          padding: 15px;
          font-size: 12px;
          color: #64748b;
        }

        .booking-map-legend > div {
          display: flex;
          align-items: center;
          gap: 7px;
        }

        .map-dot {
          display: inline-block;
          width: 11px;
          height: 11px;
          border-radius: 50%;
        }

        .map-start {
          background: #16a34a;
        }

        .map-end {
          background: #dc2626;
        }

        .map-route-line {
          display: inline-block;
          width: 22px;
          height: 4px;
          border-radius: 4px;
          background: #2563eb;
        }

        /* Адаптивен дизайн */

        @media (max-width: 650px) {

          .booking-map-container {
            height: 300px;
          }

          .booking-map-legend {
            gap: 10px;
            font-size: 11px;
          }

          .map-preview {
            width: 58px;
            height: 58px;
          }

          .map-switcher {
            gap: 5px;
            padding: 5px;
            left: 10px;
            bottom: 40px;
          }

          .map-preview-label {
            font-size: 10px;
          }

        }

      `}</style>

    </div>
  );
}
