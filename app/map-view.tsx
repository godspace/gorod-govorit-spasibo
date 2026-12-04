"use client";

import { MapPin, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import boundaries from "../lib/kazan-boundaries.json";
import type { Task } from "../lib/platform";

const initialZoom = 12;
const maxZoom = 17;
const start = project(55.802, 49.135, 0);
// A viewport envelope around Kazan and its nearby suburbs.
const northWest = project(56.00, 48.80, 0);
const southEast = project(55.58, 49.48, 0);

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
function project(lat: number, lon: number, zoom: number) {
  const scale = 256 * 2 ** zoom;
  const radians = lat * Math.PI / 180;
  return [(lon + 180) * scale / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) * scale / 2];
}

function districtShape(name: string) {
  const district = boundaries.districts[name as keyof typeof boundaries.districts];
  if (!district) return;
  const rings = district.rings.map((ring) => ring.map(([lon, lat]) => project(lat, lon, 0)));
  const points = rings.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return { rings, center: [(minX + maxX) / 2, (minY + maxY) / 2], width: maxX - minX, height: maxY - minY };
}

export default function MapView({ tasks, district, onOpen }: { tasks: Task[]; district: string; onOpen: (task: Task) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 480 });
  const [shape] = useState(() => districtShape(district));
  const [requestedZoom, setZoom] = useState<number>();
  const [center, setCenter] = useState(() => shape?.center ?? start);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setDimensions({
      width: entry.contentRect.width, height: entry.contentRect.height,
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { width, height } = dimensions;
  const minZoom = Math.min(maxZoom, Math.max(10, Math.ceil(Math.log2(Math.max(
    width / (southEast[0] - northWest[0]),
    height / (southEast[1] - northWest[1]),
  )))));
  const fitZoom = shape ? Math.floor(Math.log2(Math.min(
    Math.max(100, width - 58) / shape.width,
    Math.max(100, height - 108) / shape.height,
  ))) : initialZoom;
  const zoom = clamp(requestedZoom ?? fitZoom, minZoom, maxZoom);
  const scale = 2 ** zoom;
  const maxLeft = southEast[0] * scale - width;
  const maxTop = southEast[1] * scale - height;
  const left = clamp(center[0] * scale - width / 2, northWest[0] * scale, maxLeft);
  const top = clamp(center[1] * scale - height / 2, northWest[1] * scale, maxTop);
  const outline = shape?.rings.map((ring) => ring.map(([x, y], i) =>
    (i === 0 ? "M" : "L") + (x * scale - left).toFixed(1) + "," + (y * scale - top).toFixed(1),
  ).join("") + "Z").join("");
  const tiles = [];
  for (let x = Math.floor(left / 256); x <= Math.floor((left + dimensions.width) / 256); x++) {
    for (let y = Math.floor(top / 256); y <= Math.floor((top + dimensions.height) / 256); y++) {
      if (x >= 0 && y >= 0 && x < 2 ** zoom && y < 2 ** zoom) tiles.push({ x, y });
    }
  }
  function changeZoom(next: number) {
    setCenter([(left + width / 2) / scale, (top + height / 2) / scale]);
    setZoom(next);
  }
  return (
    <div className="map-frame" ref={area}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("button,a")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, dx: left, dy: top };
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (!d) return;
        const nextLeft = clamp(d.dx - (event.clientX - d.x), northWest[0] * scale, maxLeft);
        const nextTop = clamp(d.dy - (event.clientY - d.y), northWest[1] * scale, maxTop);
        setCenter([(nextLeft + width / 2) / scale, (nextTop + height / 2) / scale]);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      aria-label="Интерактивная карта заданий Казани">
      {tiles.map(({ x, y }) => (
        <img key={zoom + ":" + x + ":" + y} draggable={false} alt="" className="map-tile"
          src={"https://tile.openstreetmap.org/" + zoom + "/" + x + "/" + y + ".png"}
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ left: x * 256 - left, top: y * 256 - top }} />
      ))}
      {outline && <svg className="map-district-overlay" width={width} height={height} aria-hidden="true">
        <path className="map-district-shade" fillRule="evenodd" d={`M0,0H${width}V${height}H0Z${outline}`} />
        <path className="map-district-outline" d={outline} />
      </svg>}
      {tasks.filter((task) => !task.online).map((task) => {
        const [x, y] = project(task.lat, task.lng, zoom);
        return (x >= left && x <= left + dimensions.width && y >= top && y <= top + dimensions.height) &&
          <button key={task.id} type="button" className="map-pin" style={{ left: x - left, top: y - top }}
            aria-label={task.title} title={task.title} onClick={() => onOpen(task)}>
            <MapPin size={17} /> <span>{task.points}</span>
          </button>;
      })}
      <div className="map-controls">
        <button type="button" className="icon-btn" disabled={zoom >= maxZoom} onClick={() => changeZoom(zoom + 1)} aria-label="Увеличить"><Plus size={19} /></button>
        <button type="button" className="icon-btn" disabled={zoom <= minZoom} onClick={() => changeZoom(zoom - 1)} aria-label="Уменьшить"><Minus size={19} /></button>
        <button type="button" className="icon-btn" onClick={() => { setZoom(undefined); setCenter(shape?.center ?? start); }} aria-label={district ? "Показать выбранный район" : "Показать Казань"}><MapPin size={19} /></button>
      </div>
      <a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
