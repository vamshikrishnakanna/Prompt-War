import type { HazardZone, WeatherSnapshot } from '../../shared/domain.js';
import type { WeatherProvider } from '../providers/weatherProvider.js';
import type { HazardRepository } from '../repositories/interfaces.js';

export interface WeatherAssessment {
  snapshot: WeatherSnapshot;
  activeHazards: HazardZone[];
  summary: string;
}

export class WeatherAgent {
  constructor(
    private readonly provider: WeatherProvider,
    private readonly hazardRepo: HazardRepository,
  ) {}

  async assessConditions(sandboxId: string): Promise<WeatherAssessment> {
    const snapshot = await this.provider.getBengaluruWeather();

    if (snapshot.floodRiskLevel === 'HIGH') {
      await this.hazardRepo.upsertHazard(sandboxId, {
        id: 'hz-weather-silkboard',
        name: 'Silk Board Weather Flood Advisory',
        center: { lat: 12.9177, lng: 77.6238 },
        radiusKm: 1.4,
        severity: 'WARNING',
        source: 'WEATHER',
        active: true,
        createdAt: new Date().toISOString(),
      });
    }

    const activeHazards = (await this.hazardRepo.listHazards(sandboxId)).filter((h) => h.active);
    const summary =
      `${snapshot.conditionLabel} (${snapshot.temperatureC}°C, ${snapshot.precipitationMm} mm/h, ` +
      `3h forecast ${snapshot.forecastNext3HoursMm} mm). Flood risk: ${snapshot.floodRiskLevel}. ` +
      `Active hazard zones: ${activeHazards.length}.`;

    return { snapshot, activeHazards, summary };
  }

  async addSimulatedHazard(sandboxId: string, hazard: HazardZone): Promise<void> {
    await this.hazardRepo.upsertHazard(sandboxId, hazard);
  }
}
