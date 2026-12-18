import { Inject, Injectable, Logger } from '@nestjs/common';
import { Diagnostic, MetricSource, Reconciler } from './reconciliation';

export interface SdevConfig {
  network?: Network;
  contracts?: string[];
  pollingIntervalMs?: number;
  /** Friendly name -> contract ID, so --contract can take an alias instead of a raw C... ID */
  aliases?: Record<string, string>;
  /** Extra HTTP headers sent with every RPC request — e.g. an API key for a paid provider */
  rpcHeaders?: Record<string, string>;
}

it('names the `network` field in the error message', () => {
  const { network, ...configWithoutNetwork } = validConfig();

  const result = validateConfig(configWithoutNetwork);

  expect(result.ok).toBe(false);
  const messages = result.errors.map((e: any) => e.message ?? String(e)).join('\n');
  expect(messages).toMatch(/\bnetwork\b/i);
});

export const CONFIG_FILE = "sdev.config.json";

/** Every field SdevConfig defines. Anything else in the file is a mistake. */
const KNOWN_CONFIG_KEYS = [
  "network",
  "contracts",
  "pollingIntervalMs",
  "aliases",
  "rpcHeaders",
] as const satisfies readonly (keyof SdevConfig)[];
import { describe, it, expect } from 'vitest'; // or omit for Jest globals
import { validateConfig } from './validate';   // adjust name and path

describe('validation: missing network', () => {
  it('names the `network` field in the error message', () => {
    const { network, ...configWithoutNetwork } = validConfig(); // see helper below

    expect(() => validateConfig(configWithoutNetwork)).toThrow(/\bnetwork\b/i);
  });
});

/**
 * Parse raw sdev.config.json text. Pure — no I/O — so it's testable without
 * touching the filesystem. Valid JSON that isn't an object (null, an array,
 * a string, a number) is rejected too: JSON.parse("null") returns null,
 * which used to be handed back as the config, crashing every command on
 * `config.network` with "Cannot read properties of null".
 */
export function parseConfig(raw: string): { config: SdevConfig } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: `could not parse ${CONFIG_FILE}` };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { error: `${CONFIG_FILE} must contain a JSON object` };
  }
  return { config: parsed as SdevConfig };
}

/**
 * Load sdev.config.json from the current working directory.
 * Returns an empty config object if the file does not exist.
 * Returns an empty config and logs a warning if the file is malformed JSON
 * or isn't a JSON object.
 */
export function loadConfig(): SdevConfig {
  const configPath = path.resolve(process.cwd(), CONFIG_FILE);
  if (!fs.existsSync(configPath)) return {};

  const result = parseConfig(fs.readFileSync(configPath, "utf-8"));
  if ("error" in result) {
    process.stderr.write(`Warning: ${result.error}, ignoring.\n`);
    return {};
  }
  return result.config;
}

/**
 * Resolve a --contract value against sdev.config.json's aliases map.
 * Returns the value unchanged if it isn't a known alias (i.e. it's already a raw contract ID).
 */
export function resolveContractId(idOrAlias: string, config: SdevConfig): string {
  return config.aliases?.[idOrAlias] ?? idOrAlias;
}

/**
 * Add or update one alias in a config, returning a new config object.
 * Pure — no I/O — so it's testable without touching the filesystem; the
 * actual read-modify-write around sdev.config.json lives in the `config
 * add-alias` command. Never mutates `config` or `config.aliases`.
 */
export function addAlias(config: SdevConfig, name: string, contractId: string): SdevConfig {
  return { ...config, aliases: { ...config.aliases, [name]: contractId } };
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every((v) => typeof v === "string");
}
export const METRIC_SOURCES = Symbol('METRIC_SOURCES');

const HOUR = 60 * 60 * 1000;
/** Leaves time for in-flight events to land before a window is compared. */
const SETTLE_MS = 15 * 60 * 1000;

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);
  private readonly reconciler: Reconciler;

  constructor(@Inject(METRIC_SOURCES) sources: MetricSource[]) {
    this.reconciler = new Reconciler(sources);
  }

  /** Compares the last 24 settled hours. Call from your scheduler. */
  async reconcileRecent(now = new Date()): Promise<Diagnostic[]> {
    const to = new Date(now.getTime() - SETTLE_MS);
    const from = new Date(to.getTime() - 24 * HOUR);
    const results = await this.reconciler.run({ from, to });

    for (const d of results) {
      const line = JSON.stringify({ event: 'analytics_reconciliation', ...d });
      if (d.status === 'discrepancy' || d.status === 'unavailable') this.logger.warn(line);
      else if (d.recovered) this.logger.log(line);
    }
    return results;
  }
}
