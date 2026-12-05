import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Navigation, Sun } from 'lucide-react';
import { getUnits, kmh, su, type Weather } from '../lib/ride';
import { sky, temp, windFrom, type Sky } from '../lib/weather';
import { Card } from './ui/card';

const ICON: Record<Sky, [typeof Sun, typeof Sun]> = {
  clear: [Sun, Moon], partly: [CloudSun, CloudMoon], cloud: [Cloud, Cloud], fog: [CloudFog, CloudFog],
  drizzle: [CloudDrizzle, CloudDrizzle], rain: [CloudRain, CloudRain], snow: [CloudSnow, CloudSnow], storm: [CloudLightning, CloudLightning],
};

/** Weather at ride time: sky and temperature on the left, wind with a direction arrow on the right. */
export function WeatherRow({ w, loading }: { w?: Weather | null; loading?: boolean }) {
  if (!w) return loading ? <Card className="flex h-[74px] items-center px-4 text-sm text-muted-foreground">Looking up the weather for this ride…</Card> : null;
  const s = sky(w.code), Icon = ICON[s.kind][w.day ? 0 : 1], u = getUnits();
  return (
    <Card className="flex items-center gap-4 p-4">
      <Icon className="size-8 shrink-0 text-primary" strokeWidth={1.6} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="num text-xl leading-tight font-semibold">{temp(w.t, u)} <span className="text-base font-normal text-muted-foreground">{s.label}</span></div>
        <div className="num text-xs text-muted-foreground">
          {w.feels != null && Math.abs(w.feels - w.t) >= 1.5 ? `Felt like ${temp(w.feels, u)}` : 'Weather at ride time'}{w.rain > 0 ? `, ${w.rain} mm rain that hour` : ''}
        </div>
      </div>
      <div className="text-right">
        <div className="num flex items-center justify-end gap-1.5 font-semibold">
          {/* the arrow points where the wind blew to */}
          <Navigation className="size-3.5 fill-current" style={{ transform: `rotate(${(w.dir + 180) % 360 - 45}deg)` }} aria-hidden="true" />
          {kmh(w.wind)}<span className="text-xs font-normal text-muted-foreground">{su()}</span>
        </div>
        <div className="text-xs text-muted-foreground">Wind from {windFrom(w.dir)}{w.gust && w.gust > w.wind + 10 ? `, gusts ${kmh(w.gust)}` : ''}</div>
      </div>
    </Card>
  );
}
