import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PublicItemSummary } from '../../types/item.types';

function markerPin(type: 'lost' | 'found') {
  const bg = type === 'lost' ? '#E11D48' : '#7C3AED';
  return L.divIcon({
    className: 'findmate-overview-pin',
    html: `<div style="width:24px;height:24px;border-radius:50%;background:${bg};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">${
      type === 'lost' ? 'L' : 'F'
    }</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

export function LeafletOverviewMap({
  items,
  onSelectItem,
}: {
  items: PublicItemSummary[];
  onSelectItem: (item: PublicItemSummary) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      items.length > 0
        ? [items[0].approximateLat, items[0].approximateLng]
        : [37.4275, -122.1697];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (items.length === 0) return;

    const bounds: L.LatLngTuple[] = [];

    items.forEach((item) => {
      const coords: L.LatLngTuple = [item.approximateLat, item.approximateLng];
      bounds.push(coords);

      const marker = L.marker(coords, {
        icon: markerPin(item.itemType),
      });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '180px';
      popupEl.innerHTML = `
        <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.4;">
          <div style="font-weight:700;color:#0B1633;margin-bottom:2px;">${item.title.replace(/</g, '&lt;')}</div>
          <div style="color:#64748B;margin-bottom:6px;">${item.itemType.toUpperCase()} &bull; ${item.locationLabel.replace(/</g, '&lt;')}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'View details';
      btn.style.cssText =
        'background:#6D28D9;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;';
      btn.onclick = () => onSelectItem(item);
      popupEl.appendChild(btn);

      marker.bindPopup(popupEl);
      marker.addTo(group);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    } else {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [items, onSelectItem]);

  return (
    <div
      ref={containerRef}
      className="h-[440px] w-full overflow-hidden rounded-2xl border border-slate-200 shadow-xs dark:border-slate-800 z-0"
    />
  );
}
