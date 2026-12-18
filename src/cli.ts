#!/usr/bin/env node

import { Command } from "commander";
import { registerSimulate } from "./commands/simulate";
import { registerDecode } from "./commands/decode";
import { registerMonitor } from "./commands/monitor";
import { registerBindings } from "./commands/bindings";
import { registerChain } from "./commands/chain";
import { registerCompletion } from "./commands/completion";
import { registerConfig } from "./commands/config";

import { version } from "../package.json";

const program = new Command();

program
  .name("sdev")
  .description("Soroban DevKit CLI — developer tooling for Soroban smart contracts on Stellar")
  .version(version);

registerSimulate(program);
registerDecode(program);
registerMonitor(program);
registerBindings(program);
registerChain(program);
registerCompletion(program);
registerConfig(program);

program.parse(process.argv);
