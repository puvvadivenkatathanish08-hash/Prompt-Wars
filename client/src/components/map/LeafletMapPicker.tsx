import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, Search } from 'lucide-react';

function createPinIcon(color = '#7C3AED') {
  return L.divIcon({
    className: 'findmate-custom-pin',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #ffffff;box-shadow:0 4px 12px rgba(11,22,51,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#ffffff;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -28],
  });
}

export function LeafletMapPicker({
  lat,
  lng,
  radiusMeters = 250,
  onChange,
  readOnly = false,
  pinColor = '#7C3AED',
  heightClass = 'h-72',
}: {
  lat: number;
  lng: number;
  radiusMeters?: number;
  onChange?: (coords: { lat: number; lng: number; suggestedLabel?: string }) => void;
  readOnly?: boolean;
  pinColor?: string;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      icon: createPinIcon(pinColor),
      draggable: !readOnly,
    }).addTo(map);

    const circle = L.circle([lat, lng], {
      radius: radiusMeters,
      color: pinColor,
      fillColor: pinColor,
      fillOpacity: 0.14,
      weight: 2,
    }).addTo(map);

    if (!readOnly) {
      map.on('click', (evt: L.LeafletMouseEvent) => {
        onChange?.({
          lat: Number(evt.latlng.lat.toFixed(6)),
          lng: Number(evt.latlng.lng.toFixed(6)),
        });
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChange?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    markerRef.current.setLatLng([lat, lng]);
    circleRef.current.setLatLng([lat, lng]);
    circleRef.current.setRadius(radiusMeters);
    mapRef.current.panTo([lat, lng], { animate: true });
  }, [lat, lng, radiusMeters]);

  const handleLocateMe = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange?.({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setGeoError('Location permission denied. Click on the map to pin manually.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSearchPlace = async () => {
    if (!searchQuery.trim()) return;
    setGeoError(null);
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        searchQuery.trim()
      )}`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      const results = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (!results || results.length === 0) {
        setGeoError('Place not found. Try a broader landmark or click directly on the map.');
        return;
      }
      const top = results[0];
      onChange?.({
        lat: Number(Number(top.lat).toFixed(6)),
        lng: Number(Number(top.lon).toFixed(6)),
        suggestedLabel: top.display_name.split(',').slice(0, 2).join(', '),
      });
    } catch {
      setGeoError('Map search unavailable offline. Click directly on the map to set pin.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {!readOnly && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearchPlace();
                }
              }}
              placeholder="Search landmark, campus building, or street..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-20 pl-9 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
            <button
              type="button"
              onClick={handleSearchPlace}
              disabled={searching}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-violet-100 hover:text-violet-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-violet-900"
            >
              {searching ? '...' : 'Find'}
            </button>
          </div>
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-400 hover:text-violet-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200 dark:hover:border-violet-600"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Use My Location
          </button>
        </div>
      )}

      {geoError && (
        <p className="text-xs text-amber-700 dark:text-amber-300">{geoError}</p>
      )}

      <div
        ref={containerRef}
        className={`${heightClass} w-full overflow-hidden rounded-2xl border border-slate-200 shadow-xs dark:border-slate-800 z-0`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
          Coordinates: <code className="font-mono">{lat.toFixed(5)}, {lng.toFixed(5)}</code>
        </span>
        <span>Approximate radius: {radiusMeters}m (no exact home address stored)</span>
      </div>
    </div>
  );
}
