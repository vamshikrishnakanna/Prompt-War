import { CoordinatorAgent } from './agents/coordinatorAgent.js';
import { FleetAgent } from './agents/fleetAgent.js';
import { IntakeAgent } from './agents/intakeAgent.js';
import { InventoryAgent } from './agents/inventoryAgent.js';
import { RoutingAgent } from './agents/routingAgent.js';
import { WeatherAgent } from './agents/weatherAgent.js';
import type { AppEnv } from './config/env.js';
import { FakeLlmProvider, GeminiLlmProvider, type LlmProvider } from './providers/llmProvider.js';
import {
  FakeWeatherProvider,
  OpenMeteoWeatherProvider,
  type WeatherProvider,
} from './providers/weatherProvider.js';
import { createInMemoryRepositories } from './repositories/inMemoryRepositories.js';
import type { SandboxRepositories } from './repositories/interfaces.js';
import { SandboxEventBus } from './services/eventBus.js';
import { OrderService } from './services/orderService.js';
import { SimulationService } from './services/simulationService.js';

export interface AppContainer {
  repos: SandboxRepositories;
  eventBus: SandboxEventBus;
  orderService: OrderService;
  simulationService: SimulationService;
  routingAgent: RoutingAgent;
  weatherAgent: WeatherAgent;
}

export interface ContainerOverrides {
  weatherProvider?: WeatherProvider;
  llmProvider?: LlmProvider;
  repos?: SandboxRepositories;
}

export function createContainer(env: AppEnv, overrides: ContainerOverrides = {}): AppContainer {
  const repos = overrides.repos ?? createInMemoryRepositories();
  const eventBus = new SandboxEventBus();

  const weatherProvider =
    overrides.weatherProvider ??
    (env.USE_IN_MEMORY_FAKES
      ? new FakeWeatherProvider()
      : new OpenMeteoWeatherProvider(env.OPEN_METEO_BASE_URL));

  const llmProvider =
    overrides.llmProvider ??
    (!env.USE_IN_MEMORY_FAKES && env.GEMINI_API_KEY
      ? new GeminiLlmProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL)
      : new FakeLlmProvider());

  const weatherAgent = new WeatherAgent(weatherProvider, repos.hazards);
  const inventoryAgent = new InventoryAgent(repos.inventory);
  const fleetAgent = new FleetAgent(repos.fleet);
  const routingAgent = new RoutingAgent(repos.hazards);
  const intakeAgent = new IntakeAgent(llmProvider);

  const coordinator = new CoordinatorAgent({
    repos,
    llm: llmProvider,
    weather: weatherAgent,
    inventory: inventoryAgent,
    fleet: fleetAgent,
    routing: routingAgent,
    emitUpdate: (sandboxId, msg) => {
      eventBus.emitUpdate(sandboxId, msg);
    },
  });

  const simulationService = new SimulationService({
    repos,
    weather: weatherAgent,
    fleet: fleetAgent,
    routing: routingAgent,
    coordinator,
    eventBus,
  });

  const orderService = new OrderService({
    repos,
    intake: intakeAgent,
    weather: weatherAgent,
    coordinator,
    emitUpdate: (sandboxId) => {
      eventBus.emitUpdate(sandboxId);
    },
    isSimulationRunning: () => simulationService.isRunning(),
  });

  return {
    repos,
    eventBus,
    orderService,
    simulationService,
    routingAgent,
    weatherAgent,
  };
}
