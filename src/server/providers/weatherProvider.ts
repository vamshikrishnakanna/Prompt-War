import { z } from 'zod';
import type { WeatherSnapshot } from '../../shared/domain.js';
import { TtlCache } from '../services/ttlCache.js';

export interface WeatherProvider {
  getBengaluruWeather(): Promise<WeatherSnapshot>;
}

const OpenMeteoResponseSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    precipitation: z.number().min(0),
    rain: z.number().min(0),
    wind_speed_10m: z.number().min(0),
    weather_code: z.number().int(),
  }),
  hourly: z
    .object({
      precipitation: z.array(z.number().min(0)).optional(),
    })
    .optional(),
});

function mapWeatherCode(code: number): string {
  if (code >= 95) return 'Thunderstorm with heavy rain';
  if (code >= 80) return 'Heavy monsoon showers';
  if (code >= 61) return 'Steady rainfall';
  if (code >= 51) return 'Light drizzle';
  if (code >= 1 && code <= 3) return 'Overcast skies';
  return 'Clear / humid';
}

function classifyFloodRisk(precipMm: number, forecast3hMm: number): 'LOW' | 'MODERATE' | 'HIGH' {
  if (precipMm >= 10 || forecast3hMm >= 22) return 'HIGH';
  if (precipMm >= 3 || forecast3hMm >= 8) return 'MODERATE';
  return 'LOW';
}

async function fetchWithRetry(
  url: string,
  timeoutMs: number,
  maxRetries: number,
): Promise<unknown> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Weather fetch failed');
}

export class OpenMeteoWeatherProvider implements WeatherProvider {
  private readonly cache = new TtlCache<WeatherSnapshot>(5 * 60_000);

  constructor(private readonly baseUrl: string) {}

  async getBengaluruWeather(): Promise<WeatherSnapshot> {
    const cached = this.cache.get('bengaluru');
    if (cached) return cached;

    const query =
      'latitude=12.9716&longitude=77.5946&current=temperature_2m,precipitation,rain,wind_speed_10m,weather_code&hourly=precipitation&forecast_days=1&timezone=Asia/Kolkata';
    const url = `${this.baseUrl}/forecast?${query}`;

    try {
      const raw = await fetchWithRetry(url, 4000, 2);
      const parsed = OpenMeteoResponseSchema.parse(raw);
      const forecast3h = (parsed.hourly?.precipitation ?? [])
        .slice(0, 3)
        .reduce((acc, v) => acc + v, 0);
      const now = Date.now();
      const snapshot: WeatherSnapshot = {
        locationName: 'Bengaluru Urban Basin',
        temperatureC: parsed.current.temperature_2m,
        precipitationMm: parsed.current.precipitation,
        rainMm: parsed.current.rain,
        windKmh: parsed.current.wind_speed_10m,
        forecastNext3HoursMm: Number(forecast3h.toFixed(1)),
        conditionLabel: mapWeatherCode(parsed.current.weather_code),
        floodRiskLevel: classifyFloodRisk(parsed.current.precipitation, forecast3h),
        source: 'OPEN_METEO',
        fetchedAt: new Date(now).toISOString(),
        cachedUntil: new Date(now + 5 * 60_000).toISOString(),
      };
      this.cache.set('bengaluru', snapshot);
      return snapshot;
    } catch {
      return new FakeWeatherProvider().getBengaluruWeather();
    }
  }
}

export class FakeWeatherProvider implements WeatherProvider {
  getBengaluruWeather(): Promise<WeatherSnapshot> {
    const now = Date.now();
    return Promise.resolve({
      locationName: 'Bengaluru Urban Basin',
      temperatureC: 24.2,
      precipitationMm: 4.5,
      rainMm: 4.2,
      windKmh: 18.4,
      forecastNext3HoursMm: 12.6,
      conditionLabel: 'Moderate monsoon showers',
      floodRiskLevel: 'MODERATE',
      source: 'FAKE_OFFLINE',
      fetchedAt: new Date(now).toISOString(),
      cachedUntil: new Date(now + 5 * 60_000).toISOString(),
    });
  }
}
