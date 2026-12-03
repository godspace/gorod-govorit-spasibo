"use client";

import { MapPin, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Task } from "../lib/platform";

const start: [number, number] = [55.802, 49.135];
function project(lat: number, lon: number, zoom: number) {
  const scale = 256 * 2 ** zoom;
  const radians = lat * Math.PI / 180;
  return [(lon + 180) * scale / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) * scale / 2];
}

export default function MapView({ tasks, onOpen }: { tasks: Task[]; onOpen: (task: Task) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 480 });
  const [zoom, setZoom] = useState(12);
  const [offset, setOffset] = useState([0, 0]);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setDimensions({
      width: entry.contentRect.width, height: entry.contentRect.height,
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const projected = project(start[0], start[1], zoom);
  const left = projected[0] - dimensions.width / 2 + offset[0];
  const top = projected[1] - dimensions.height / 2 + offset[1];
  const tiles = [];
  for (let x = Math.floor(left / 256); x <= Math.floor((left + dimensions.width) / 256); x++) {
    for (let y = Math.floor(top / 256); y <= Math.floor((top + dimensions.height) / 256); y++) {
      if (x >= 0 && y >= 0 && x < 2 ** zoom && y < 2 ** zoom) tiles.push({ x, y });
    }
  }
  function changeZoom(next: number) {
    if (next < 10 || next > 17) return;
    const scale = 2 ** (next - zoom);
    setOffset([offset[0] * scale, offset[1] * scale]);
    setZoom(next);
  }
  return (
    <div className="map-frame" ref={area}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("button,a")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, dx: offset[0], dy: offset[1] };
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (d) setOffset([d.dx - (event.clientX - d.x), d.dy - (event.clientY - d.y)]);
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
        <button type="button" className="icon-btn" onClick={() => changeZoom(zoom + 1)} aria-label="Увеличить"><Plus size={19} /></button>
        <button type="button" className="icon-btn" onClick={() => changeZoom(zoom - 1)} aria-label="Уменьшить"><Minus size={19} /></button>
        <button type="button" className="icon-btn" onClick={() => { setZoom(12); setOffset([0, 0]); }} aria-label="Казань"><MapPin size={19} /></button>
      </div>
      <a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
