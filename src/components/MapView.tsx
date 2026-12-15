"use client";

import { CircleMarker, MapContainer, Polyline, TileLayer, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";

type Point = { lat: number; lng: number };
const bounds: LatLngBoundsExpression = [[48.9, 13.9], [55.0, 24.31]];
const center: LatLngExpression = [52.1, 19.4];

function ClickHandler({ enabled, onSelect }: { enabled: boolean; onSelect: (point: Point) => void }) {
  useMapEvents({ click: (event) => enabled && onSelect({ lat: event.latlng.lat, lng: event.latlng.lng }) });
  return null;
}

export default function MapView({ selected, target, enabled, onSelect }: {
  selected: Point | null; target: Point | null; enabled: boolean; onSelect: (point: Point) => void;
}) {
  return (
    <MapContainer center={center} zoom={6} minZoom={5} maxZoom={11} maxBounds={bounds} maxBoundsViscosity={1} className="leaflet-map" scrollWheelZoom>
      <TileLayer attribution='Tiles &copy; Esri' url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
      <ClickHandler enabled={enabled} onSelect={onSelect} />
      {selected && <CircleMarker center={[selected.lat, selected.lng]} radius={8} pathOptions={{ color: "#d85e39", fillColor: "#e57d47", fillOpacity: 1 }} />}
      {target && selected && <Polyline positions={[[selected.lat, selected.lng], [target.lat, target.lng]]} pathOptions={{ color: "#304a31", weight: 2, dashArray: "6 7" }} />}
      {target && <CircleMarker center={[target.lat, target.lng]} radius={8} pathOptions={{ color: "#304a31", fillColor: "#bded54", fillOpacity: 1 }} />}
    </MapContainer>
  );
}