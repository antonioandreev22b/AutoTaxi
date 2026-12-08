
export type Coordinates = [number, number];

export type VehicleType =
  | "conventional"
  | "autonomous";

export type Location = {
  name: string;
  latitude: number;
  longitude: number;
};

// Данни за отделен участък
export type RouteSegment = {
  distance_meters: number;
  duration_seconds: number;
  speed_kmh: number;
};

export type RouteResult = {
  distanceKm: number;
  durationMinutes: number;
  coordinates: Coordinates[];
  segments?: RouteSegment[];
};

type GeocodingResult = {
  display_name: string;
  lat: string;
  lon: string;
};

type RouteAnnotation = {
  distance: number[];
  duration: number[];
  speed: number[];
};

// Демонстрационни тарифи в евро
export const tariffs = {
  conventional: {
    initialFee: 1.5,
    pricePerKm: 0.9,
    minimumPrice: 3.0,
  },

  autonomous: {
    initialFee: 1.0,
    pricePerKm: 0.7,
    minimumPrice: 2.5,
  },
};

// Кеширане на вече намерените адреси
const locationCache = new Map<string, Location>();

// Ограничаване на заявките към Nominatim
let lastRequestTime = 0;
let geocodingQueue: Promise<void> = Promise.resolve();

// Намиране на координати по адрес
export function geocodeAddress(
  address: string
): Promise<Location> {
  const query = address.trim();

  const task = geocodingQueue.then(async () => {
    if (!query) {
      throw new Error("Въведете адрес.");
    }

    const cacheKey = query.toLowerCase();
    const cached = locationCache.get(cacheKey);

    if (cached) {
      return cached;
    }

    const delay = Math.max(
      0,
      1100 - (Date.now() - lastRequestTime)
    );

    await new Promise((resolve) =>
      setTimeout(resolve, delay)
    );

    lastRequestTime = Date.now();

    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
      countrycodes: "bg",
      "accept-language": "bg",
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`
    );

    if (!response.ok) {
      throw new Error(
        "Услугата за намиране на адреси е недостъпна."
      );
    }

    const data: GeocodingResult[] =
      await response.json();

    if (data.length === 0) {
      throw new Error(
        `Адресът "${query}" не е намерен.`
      );
    }

    const location: Location = {
      name: data[0].display_name,
      latitude: Number(data[0].lat),
      longitude: Number(data[0].lon),
    };

    if (
      !Number.isFinite(location.latitude) ||
      !Number.isFinite(location.longitude)
    ) {
      throw new Error("Невалидни координати.");
    }

    locationCache.set(cacheKey, location);

    return location;
  });

  geocodingQueue = task.then(
    () => undefined,
    () => undefined
  );

  return task;
}

// Обработка на участъците от OSRM
function parseRouteSegments(
  legs: { annotation?: RouteAnnotation }[]
): RouteSegment[] {
  const segments: RouteSegment[] = [];

  for (const leg of legs) {
    const annotation = leg.annotation;

    if (!annotation) {
      throw new Error(
        "Липсват данни за участъците."
      );
    }

    const { distance, duration, speed } = annotation;

    if (
      !Array.isArray(distance) ||
      !Array.isArray(duration) ||
      !Array.isArray(speed) ||
      distance.length !== duration.length ||
      distance.length !== speed.length
    ) {
      throw new Error(
        "Невалидни данни за участъците."
      );
    }

    for (let i = 0; i < distance.length; i++) {
      const meters = distance[i];
      const seconds = duration[i];
      const speedMs = speed[i];

      if (
        !Number.isFinite(meters) ||
        !Number.isFinite(seconds) ||
        !Number.isFinite(speedMs) ||
        meters < 0 ||
        seconds < 0 ||
        speedMs < 0
      ) {
        throw new Error(
          "Невалидни характеристики на участък."
        );
      }

      segments.push({
        distance_meters: meters,
        duration_seconds: seconds,
        speed_kmh: Number(
          (speedMs * 3.6).toFixed(2)
        ),
      });
    }
  }

  return segments;
}

// Изчисляване на маршрут между две точки
export async function getRoute(
  pickup: Location,
  destination: Location
): Promise<RouteResult> {
  const start =
    `${pickup.longitude},${pickup.latitude}`;

  const end =
    `${destination.longitude},${destination.latitude}`;

  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${start};${end}` +
    "?overview=full" +
    "&geometries=geojson" +
    "&steps=false" +
    "&annotations=distance,duration,speed";

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      "Услугата за маршрути е недостъпна."
    );
  }

  const data = await response.json();

  if (
    data.code !== "Ok" ||
    !data.routes ||
    data.routes.length === 0
  ) {
    throw new Error(
      "Не може да бъде намерен маршрут."
    );
  }

  const route = data.routes[0];

  const coordinates: Coordinates[] =
    route.geometry.coordinates.map(
      ([longitude, latitude]: [number, number]) =>
        [latitude, longitude]
    );

  const segments = parseRouteSegments(route.legs);

  if (
    segments.length === 0 ||
    !segments.some(
      (segment) => segment.distance_meters > 0
    )
  ) {
    throw new Error(
      "Маршрутът няма валидни участъци."
    );
  }

  console.log("AutoTaxi Route Analysis", {
    distanceKm: route.distance / 1000,
    durationMinutes: Math.ceil(route.duration / 60),
    coordinateCount: coordinates.length,
    segmentCount: segments.length,
    segmentsMatchCoordinates:
      segments.length === coordinates.length - 1,
    segments,
  });

  return {
    distanceKm: route.distance / 1000,
    durationMinutes: Math.ceil(route.duration / 60),
    coordinates,
    segments,
  };
}

// Изчисляване на ориентировъчна цена
export function calculatePrice(
  distanceKm: number,
  vehicleType: VehicleType
): number {
  if (
    !Number.isFinite(distanceKm) ||
    distanceKm < 0
  ) {
    throw new Error("Невалидно разстояние.");
  }

  const tariff = tariffs[vehicleType];

  const price =
    tariff.initialFee +
    distanceKm * tariff.pricePerKm;

  return Number(
    Math.max(
      price,
      tariff.minimumPrice
    ).toFixed(2)
  );
}

// Форматиране на цената в евро
export function formatPrice(price: number): string {
  return new Intl.NumberFormat("bg-BG", {
    style: "currency",
    currency: "EUR",
  }).format(price);
}
