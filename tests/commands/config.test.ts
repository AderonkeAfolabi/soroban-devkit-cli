import { formatValidationResult, buildDefaultConfigContent } from "../../src/commands/config";
import { parseConfig, validateConfig } from "../../src/utils/config";

describe("formatValidationResult", () => {
  it("lists every error, one per line", () => {
    const output = formatValidationResult([
      'network: "mainet" is not a valid network',
      "pollingIntervalMs: must be a positive integer, got -1",
    ]);
    expect(output).toContain('network: "mainet" is not a valid network');
    expect(output).toContain("pollingIntervalMs: must be a positive integer, got -1");
    expect(output.split("\n")).toHaveLength(2);
  });

  it("returns a single-line result for one error", () => {
    const output = formatValidationResult(["contracts: must be an array of strings"]);
    expect(output).toContain("contracts: must be an array of strings");
  });
});

describe("buildDefaultConfigContent", () => {
  it("produces a file sdev config validate accepts as-is", () => {
    // The whole point of `config init` is a working starting point — a
    // scaffold that config validate immediately rejects would be worse
    // than no scaffold at all.
    const content = buildDefaultConfigContent();
    const parsed = parseConfig(content);
    expect("config" in parsed).toBe(true);
    if ("config" in parsed) {
      expect(validateConfig(parsed.config)).toEqual([]);
    }
  });

  it("defaults to testnet", () => {
    const parsed = parseConfig(buildDefaultConfigContent());
    expect("config" in parsed && parsed.config.network).toBe("testnet");
  });

  it("ends with a trailing newline, like a hand-written JSON file would", () => {
    expect(buildDefaultConfigContent().endsWith("\n")).toBe(true);
  });

  it("is valid JSON with 2-space indentation, matching this project's style", () => {
    const content = buildDefaultConfigContent();
    expect(content).toBe(JSON.stringify(JSON.parse(content), null, 2) + "\n");
  });
});
