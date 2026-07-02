import { useEffect, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { AmenitiesResponse, BufferResponse, LatLng } from "@/lib/tod-api";

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Keys match the real backend amenity categories (singular: school / park).
const CAT_COLORS: Record<string, string> = {
  school: "var(--cat-school)", healthcare: "var(--cat-healthcare)",
  food: "var(--cat-food)", park: "var(--cat-park)",
};

function dotIcon(color: string) {
  return L.divIcon({
    className: "tod-dot",
    html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:${color};border:2px solid rgba(255,255,255,0.9);box-shadow:0 1px 3px rgba(0,0,0,0.6)"></span>`,
    iconSize: [14, 14], iconAnchor: [7, 7],
  });
}
function centerIcon() {
  return L.divIcon({
    className: "tod-center",
    html: `<span style="display:block;width:22px;height:22px;border-radius:9999px;background:var(--primary);border:3px solid white;box-shadow:0 0 0 4px rgba(212,168,76,0.25),0 2px 8px rgba(0,0,0,0.6)"></span>`,
    iconSize: [22, 22], iconAnchor: [11, 11],
  });
}
function FlyTo({ target }: { target: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 14), { duration: 0.9 });
  }, [target, map]);
  return null;
}
function ClickHandler({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click(e) { onPick({ lat: e.latlng.lat, lng: e.latlng.lng }); } });
  return null;
}

export type MapViewProps = {
  center: LatLng; flyTarget: LatLng | null;
  buffer: BufferResponse["buffer"] | null; amenities: AmenitiesResponse | null;
  onPick: (p: LatLng) => void;
};

export default function MapView(props: MapViewProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading map…</div>;

  return (
    <MapContainer center={[props.center.lat, props.center.lng]} zoom={13} scrollWheelZoom className="h-full w-full" style={{ minHeight: 320 }}>
      <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
      <ClickHandler onPick={props.onPick} />
      <FlyTo target={props.flyTarget} />
      <Marker position={[props.center.lat, props.center.lng]} icon={centerIcon()}>
        <Popup><div className="text-xs"><div className="font-semibold">Selected center</div>
          <div className="opacity-80">{props.center.lat.toFixed(5)}, {props.center.lng.toFixed(5)}</div></div></Popup>
      </Marker>
      {props.buffer && (
        <GeoJSON key={JSON.stringify(props.buffer)} data={props.buffer}
          style={{ color: "oklch(0.78 0.14 85)", weight: 2, fillColor: "oklch(0.78 0.14 85)", fillOpacity: 0.12, dashArray: "4 4" }} />
      )}
      {props.amenities?.points.map((p, idx) => (
        <Marker key={`${p.category}-${idx}`} position={[p.lat, p.lng]} icon={dotIcon(CAT_COLORS[p.category] ?? "white")}>
          <Popup><div className="text-xs"><div className="font-semibold">{p.name}</div>
            <div className="capitalize opacity-80">{p.category}</div></div></Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
