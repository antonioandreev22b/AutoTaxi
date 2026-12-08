
type RankableVehicle = {
  id: string;
  latitude: number | null;
  longitude: number | null;
  location_recorded_at: string | null;
};

const EARTH_RADIUS_KM = 6371;
const MAX_LOCATION_AGE_MS = 5 * 60 * 1000;

function toRadians(degrees: number): number {
  return degrees * Math.PI / 180;
}

function validCoordinates(
  latitude: number | null,
  longitude: number | null
): boolean {
  return (
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2;

  const safeA = Math.min(1, Math.max(0, a));

  const c = 2 * Math.atan2(
    Math.sqrt(safeA),
    Math.sqrt(1 - safeA)
  );

  return EARTH_RADIUS_KM * c;
}

export function rankVehicles<T extends RankableVehicle>(
  vehicles: T[],
  pickupLatitude: number | null,
  pickupLongitude: number | null
) {
  const now = Date.now();

  return vehicles
    .map((vehicle) => {
      let distanceToPickup: number | null = null;

      const recordedAt = vehicle.location_recorded_at
        ? Date.parse(vehicle.location_recorded_at)
        : NaN;

      const age = now - recordedAt;

      const freshLocation =
        Number.isFinite(age) &&
        age >= 0 &&
        age <= MAX_LOCATION_AGE_MS;

      if (
        freshLocation &&
        validCoordinates(
          vehicle.latitude,
          vehicle.longitude
        ) &&
        validCoordinates(
          pickupLatitude,
          pickupLongitude
        )
      ) {
        distanceToPickup = calculateDistance(
          vehicle.latitude!,
          vehicle.longitude!,
          pickupLatitude!,
          pickupLongitude!
        );
      }

      return {
        ...vehicle,
        distanceToPickup,
      };
    })
    .sort((a, b) => {
      if (
        a.distanceToPickup === null &&
        b.distanceToPickup === null
      ) {
        return a.id.localeCompare(b.id);
      }

      if (a.distanceToPickup === null) return 1;
      if (b.distanceToPickup === null) return -1;

      return (
        a.distanceToPickup - b.distanceToPickup ||
        a.id.localeCompare(b.id)
      );
    });
}
