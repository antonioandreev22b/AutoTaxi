
import { useEffect, useState } from "react";
import { CarFront, Loader2 } from "lucide-react";
import { getVehicleImageUrl } from "../lib/vehicleImages";

type VehicleImageProps = {
  imagePath: string | null | undefined;
  brand?: string;
  model?: string;
  height?: number;
  className?: string;
};

export default function VehicleImage({
  imagePath,
  brand = "",
  model = "",
  height = 160,
  className = "",
}: VehicleImageProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const vehicleName =
    `${brand} ${model}`.trim() || "Автомобил";

  useEffect(() => {
    let active = true;
    let requestRunning = false;

    setImageUrl(null);
    setFailed(false);
    setLoading(Boolean(imagePath));

    if (!imagePath) {
      return;
    }

    async function loadImage() {
      if (requestRunning) return;

      requestRunning = true;

      try {
        const url = await getVehicleImageUrl(imagePath);

        if (active) {
          setImageUrl(url);
          setFailed(!url);
        }
      } catch {
        if (active) {
          setFailed(true);
        }
      } finally {
        requestRunning = false;

        if (active) {
          setLoading(false);
        }
      }
    }

    void loadImage();

    // Обновяване на временния URL на всеки 50 минути.
    const interval = window.setInterval(
      loadImage,
      50 * 60 * 1000
    );

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [imagePath]);

  return (
    <div
      className={`vehicle-image ${className}`}
      style={{ height }}
    >
      {loading ? (
        <div className="vehicle-image-placeholder">
          <Loader2
            size={28}
            className="vehicle-image-spinner"
          />
          <span>Зареждане...</span>
        </div>
      ) : imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={vehicleName}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="vehicle-image-placeholder">
          <CarFront size={42} strokeWidth={1.5} />
          <span>
            {imagePath
              ? "Снимката е недостъпна"
              : "Няма снимка"}
          </span>
        </div>
      )}

      <style>{`
        .vehicle-image {
          width: 100%;
          position: relative;
          overflow: hidden;
          border-radius: 12px;
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
          box-sizing: border-box;
        }

        .vehicle-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .vehicle-image-placeholder {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          color: #94a3b8;
        }

        .vehicle-image-placeholder span {
          font-size: 12px;
          font-weight: 500;
          text-align: center;
        }

        .vehicle-image-spinner {
          animation: vehicleImageSpin 1s linear infinite;
        }

        @keyframes vehicleImageSpin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}
