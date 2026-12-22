# ucp-acp-validator

Zero-dependency MIT CLI and Node.js library to validate **Universal Commerce Protocol (`/.well-known/ucp`)** manifests, **OpenAI/Stripe Agentic Commerce Protocol (`/.well-known/acp.json`)** endpoints, `robots.txt` AI crawler directives, and live `OAI-SearchBot` CDN/WAF edge reachability.

Built and maintained by [ProtocolCart](https://protocolcart.com) (home of the free [500-Store AI Shopping Readiness Benchmark](https://protocolcart.com/benchmarks) and the [ProtocolCart WordPress.org WooCommerce plugin](https://wordpress.org/plugins/protocolcart-ai-shopping/)).

## Quick Start

Audit any live online store from your terminal or CI pipeline:

```bash
npx ucp-acp-validator https://shop.protocolcart.com
```

Emit machine-readable JSON for GitHub Actions:

```bash
npx ucp-acp-validator https://yourstore.com --json
```

Validate a local draft `/.well-known/ucp` file before deploying:

```bash
npx ucp-acp-validator --file ./ucp.json
```

## What It Checks

1. **UCP Discovery (`/.well-known/ucp`)**: Verifies HTTP 200 JSON, `ucp.version`, reverse-domain `ucp.services` HTTPS endpoints, declared `capabilities`, and payment handlers.
2. **ACP Discovery (`/.well-known/acp.json`)**: Checks HTTPS `checkout_sessions` endpoint availability and protocol version metadata.
3. **`robots.txt` AI Search Rules**: Checks whether `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, or `Googlebot` are blocked at `/`.
4. **Live `OAI-SearchBot` Edge Probe**: Detects silent CDN/WAF blocks (`HTTP 403`, `429`, or connection resets) even when `robots.txt` allows crawling.

## Programmatic API

```js
import { auditStoreUrl, validateUcpManifest } from "ucp-acp-validator";

const report = await auditStoreUrl("https://shop.protocolcart.com");
console.log(report.ucp.valid, report.edgeProbe.blockedAtEdge);
```

## License

MIT. See [LICENSE](./LICENSE).
