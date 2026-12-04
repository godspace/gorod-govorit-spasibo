"use client";

import { MapPin, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Task } from "../lib/platform";

const initialZoom = 12;
const maxZoom = 17;
const start = project(55.802, 49.135, 0);
// A viewport envelope around Kazan and its nearby suburbs.
const northWest = project(56.00, 48.80, 0);
const southEast = project(55.62, 49.48, 0);

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
function project(lat: number, lon: number, zoom: number) {
  const scale = 256 * 2 ** zoom;
  const radians = lat * Math.PI / 180;
  return [(lon + 180) * scale / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) * scale / 2];
}

export default function MapView({ tasks, onOpen }: { tasks: Task[]; onOpen: (task: Task) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 480 });
  const [requestedZoom, setZoom] = useState(initialZoom);
  const [center, setCenter] = useState(start);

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
  const zoom = Math.max(requestedZoom, minZoom);
  const scale = 2 ** zoom;
  const maxLeft = southEast[0] * scale - width;
  const maxTop = southEast[1] * scale - height;
  const left = clamp(center[0] * scale - width / 2, northWest[0] * scale, maxLeft);
  const top = clamp(center[1] * scale - height / 2, northWest[1] * scale, maxTop);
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
        <button type="button" className="icon-btn" onClick={() => { setZoom(initialZoom); setCenter(start); }} aria-label="Казань"><MapPin size={19} /></button>
      </div>
      <a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
