import assert from "node:assert/strict";
import { auditRobotsTxt, validateAcpManifest, validateUcpManifest } from "../src/validator.mjs";

// 1. Valid UCP manifest
const goodUcp = validateUcpManifest({
  ucp: {
    version: "2026-08-25",
    services: {
      "dev.ucp.shopping": { rest: { endpoint: "https://shop.example.com/ucp" } },
    },
    capabilities: [{ name: "dev.ucp.shopping.checkout", version: "2026-08-25" }],
  },
  payment: { handlers: [{ id: "store_checkout", name: "Store Checkout" }] },
});
assert.equal(goodUcp.valid, true);
assert.equal(goodUcp.errors.length, 0);

// 2. Invalid UCP (http endpoint + missing version)
const badUcp = validateUcpManifest({
  ucp: {
    services: { shopping: { rest: { endpoint: "http://insecure.example.com/ucp/" } } },
  },
});
assert.equal(badUcp.valid, false);
assert.ok(badUcp.errors.length >= 2);
assert.ok(badUcp.warnings.length >= 1);

// 3. Valid ACP manifest (2026-04-17 schema)
const goodAcp = validateAcpManifest({
  acp_version: "2026-04-17",
  checkout_sessions_endpoint: "https://shop.example.com/api/acp/checkout_sessions",
});
assert.equal(goodAcp.valid, true);
assert.equal(goodAcp.warnings.length, 0);

// 3b. Valid UCP 2026-08-25 map-of-arrays shape
const ucp2026 = validateUcpManifest({
  ucp: {
    version: "2026-08-25",
    services: {
      "dev.ucp.shopping": [{ transport: "rest", endpoint: "https://shop.example.com/ucp" }],
    },
    capabilities: { "dev.ucp.shopping.checkout": [{ version: "2026-08-25" }] },
    payment_handlers: {},
  },
});
assert.equal(ucp2026.valid, true);
assert.equal(ucp2026.warnings.length, 0);

// 4. robots.txt blocking OAI-SearchBot
const blockedRobots = auditRobotsTxt("User-agent: OAI-SearchBot\nDisallow: /\n");
assert.equal(blockedRobots.allowsAiDiscovery, false);
assert.deepEqual(blockedRobots.blockedBots, ["OAI-SearchBot"]);

const openRobots = auditRobotsTxt("User-agent: *\nAllow: /\n");
assert.equal(openRobots.allowsAiDiscovery, true);

console.log("ALL ucp-acp-validator UNIT TESTS PASSED (5/5)");
