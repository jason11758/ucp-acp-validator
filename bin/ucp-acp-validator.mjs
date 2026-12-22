#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { auditStoreUrl, validateAcpManifest, validateUcpManifest } from "../src/validator.mjs";

const args = process.argv.slice(2);

if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
  console.log(`ucp-acp-validator (MIT)
Validate Universal Commerce Protocol (UCP) and OpenAI/Stripe ACP storefronts.

Usage:
  npx ucp-acp-validator https://yourstore.com [--json]
  npx ucp-acp-validator --file ./ucp.json [--acp] [--json]

Full visual readiness grader & 500-store benchmark:
  https://protocolcart.com
`);
  process.exit(0);
}

const jsonMode = args.includes("--json");
const acpMode = args.includes("--acp");
const fileFlagIdx = args.indexOf("--file");

async function main() {
  if (fileFlagIdx !== -1) {
    const filePath = args[fileFlagIdx + 1];
    if (!filePath) {
      console.error("Error: provide a path after --file");
      process.exit(2);
    }
    const parsed = JSON.parse(readFileSync(filePath, "utf8"));
    const result = acpMode ? validateAcpManifest(parsed) : validateUcpManifest(parsed);
    if (jsonMode) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Local ${acpMode ? "ACP" : "UCP"} Validation: ${result.valid ? "PASS" : "FAIL"}`);
      for (const e of result.errors) console.log(`  [ERROR] ${e}`);
      for (const w of result.warnings) console.log(`  [WARN]  ${w}`);
    }
    process.exit(result.valid ? 0 : 1);
  }

  const target = args.find((a) => !a.startsWith("-"));
  const report = await auditStoreUrl(target);
  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`AI Shopping Protocol Audit: ${report.origin}`);
    console.log(`  UCP (/.well-known/ucp):      HTTP ${report.ucp.status} | ${report.ucp.valid ? "PASS" : "FAIL"}`);
    for (const e of report.ucp.errors) console.log(`    [ERROR] ${e}`);
    for (const w of report.ucp.warnings) console.log(`    [WARN]  ${w}`);
    console.log(`  ACP (/.well-known/acp.json): HTTP ${report.acp.status} | ${report.acp.valid ? "PASS" : "MISSING/FAIL"}`);
    console.log(`  robots.txt AI Discovery:     HTTP ${report.robots.status} | ${report.robots.allowsAiDiscovery ? "OPEN" : "BLOCKED (" + report.robots.blockedBots.join(", ") + ")"}`);
    console.log(`  OAI-SearchBot Edge Probe:    HTTP ${report.edgeProbe.status} | ${report.edgeProbe.blockedAtEdge ? "BLOCKED AT CDN/WAF" : "REACHABLE"}`);
    console.log(`\nNeed dual UCP + ACP checkout for WooCommerce, Next.js, or Stripe? https://protocolcart.com`);
  }
  const hasAnyProtocol = report.ucp.valid || report.acp.valid;
  process.exit(hasAnyProtocol && !report.edgeProbe.blockedAtEdge ? 0 : 1);
}

main().catch((err) => {
  console.error("Validation error:", err.message);
  process.exit(2);
});
