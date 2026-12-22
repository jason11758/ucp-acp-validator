/**
 * ucp-acp-validator
 * Zero-dependency MIT validator for Universal Commerce Protocol (UCP)
 * and OpenAI/Stripe Agentic Commerce Protocol (ACP) storefront manifests.
 *
 * Docs & full live store grader: https://protocolcart.com
 */

export function validateUcpManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { valid: false, errors: ["Manifest must be a JSON object."], warnings };
  }

  const root = manifest.ucp && typeof manifest.ucp === "object" ? manifest.ucp : manifest;

  if (!root.version || typeof root.version !== "string") {
    errors.push("Missing required string field: ucp.version (for example, '2026-08-25').");
  }

  if (!root.services || typeof root.services !== "object" || Object.keys(root.services).length === 0) {
    errors.push("Missing required object: ucp.services with at least one service namespace.");
  } else {
    for (const [ns, svc] of Object.entries(root.services)) {
      if (!ns.includes(".")) {
        warnings.push(`Service key '${ns}' should use reverse-domain notation (e.g., dev.ucp.shopping).`);
      }
      const entries = Array.isArray(svc) ? svc : [svc];
      for (const entry of entries) {
        const rest =
          (entry && typeof entry.endpoint === "string" && entry.endpoint) ||
          (entry && entry.rest && typeof entry.rest.endpoint === "string" && entry.rest.endpoint) ||
          "";
        if (rest) {
          if (!rest.startsWith("https://")) {
            errors.push(`Service '${ns}' REST endpoint must use https:// (got '${rest}').`);
          }
          if (rest.endsWith("/")) {
            warnings.push(`Service '${ns}' REST endpoint has a trailing slash: '${rest}'.`);
          }
        }
      }
    }
  }

  const hasCapabilities =
    (Array.isArray(root.capabilities) && root.capabilities.length > 0) ||
    (root.capabilities && typeof root.capabilities === "object" && !Array.isArray(root.capabilities) && Object.keys(root.capabilities).length > 0);
  if (!hasCapabilities) {
    warnings.push("No ucp.capabilities declared.");
  }

  const hasPaymentHandlersField =
    (manifest.payment && Array.isArray(manifest.payment.handlers)) ||
    Array.isArray(root.payment_handlers) ||
    (root.payment_handlers && typeof root.payment_handlers === "object");
  if (!hasPaymentHandlersField) {
    warnings.push("Missing payment_handlers declaration (use {} for Store Checkout fallback or declare handler entries).");
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateAcpManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { valid: false, errors: ["ACP manifest must be a JSON object."], warnings };
  }

  const endpoints = manifest.endpoints || manifest;
  const checkoutUrl =
    endpoints.checkout_sessions ||
    manifest.checkout_sessions_endpoint ||
    manifest.checkout_sessions_url ||
    manifest.checkout_url ||
    "";

  if (!checkoutUrl || typeof checkoutUrl !== "string") {
    errors.push("Missing ACP checkout_sessions endpoint URL.");
  } else if (!checkoutUrl.startsWith("https://")) {
    errors.push(`ACP checkout_sessions endpoint must use https:// (got '${checkoutUrl}').`);
  }

  if (!manifest.acp_version && !manifest.version && !manifest.protocol_version && !manifest.api_version) {
    warnings.push("ACP manifest does not declare an acp_version / version field.");
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function auditRobotsTxt(robotsText) {
  const blockedBots = [];
  const bots = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot"];
  const lines = String(robotsText || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, "").trim())
    .filter(Boolean);

  let currentAgents = [];
  const rules = {};
  for (const line of lines) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      currentAgents.push(val.toLowerCase());
    } else if (key === "disallow" || key === "allow") {
      for (const ag of currentAgents) {
        if (!rules[ag]) rules[ag] = [];
        rules[ag].push({ key, val });
      }
      if (lines[lines.indexOf(line) + 1]?.toLowerCase().startsWith("user-agent:")) {
        currentAgents = [];
      }
    }
  }

  for (const bot of bots) {
    const agentRules = rules[bot.toLowerCase()] || rules["*"] || [];
    const blocksRoot = agentRules.some((r) => r.key === "disallow" && r.val === "/");
    if (blocksRoot) blockedBots.push(bot);
  }

  return {
    allowsAiDiscovery: blockedBots.length === 0,
    blockedBots,
  };
}

async function fetchWithTimeout(url, headers = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, redirect: "follow", signal: ctrl.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, contentType: res.headers.get("content-type") || "", text };
  } catch (err) {
    return { ok: false, status: 0, contentType: "", text: "", error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export async function auditStoreUrl(rawUrl) {
  const origin = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`).origin;

  const [ucpRes, acpRes, robotsRes, oaiEdgeRes] = await Promise.all([
    fetchWithTimeout(`${origin}/.well-known/ucp`, { Accept: "application/json" }),
    fetchWithTimeout(`${origin}/.well-known/acp.json`, { Accept: "application/json" }),
    fetchWithTimeout(`${origin}/robots.txt`),
    fetchWithTimeout(`${origin}/`, {
      "User-Agent": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
    }),
  ]);

  let ucpValidation = { valid: false, errors: [`HTTP ${ucpRes.status || "ERR"} at /.well-known/ucp`], warnings: [] };
  if (ucpRes.status === 200) {
    try {
      ucpValidation = validateUcpManifest(JSON.parse(ucpRes.text));
    } catch (e) {
      ucpValidation = { valid: false, errors: [`Invalid JSON at /.well-known/ucp: ${e.message}`], warnings: [] };
    }
  }

  let acpValidation = { valid: false, errors: [`HTTP ${acpRes.status || "ERR"} at /.well-known/acp.json`], warnings: [] };
  if (acpRes.status === 200) {
    try {
      acpValidation = validateAcpManifest(JSON.parse(acpRes.text));
    } catch (e) {
      acpValidation = { valid: false, errors: [`Invalid JSON at /.well-known/acp.json: ${e.message}`], warnings: [] };
    }
  }

  const robotsAudit = robotsRes.status === 200 ? auditRobotsTxt(robotsRes.text) : { allowsAiDiscovery: true, blockedBots: [] };
  const edgeBlocked = oaiEdgeRes.status === 403 || oaiEdgeRes.status === 429 || oaiEdgeRes.status === 0;

  return {
    origin,
    ucp: { status: ucpRes.status, ...ucpValidation },
    acp: { status: acpRes.status, ...acpValidation },
    robots: { status: robotsRes.status, ...robotsAudit },
    edgeProbe: {
      userAgent: "OAI-SearchBot/1.0",
      status: oaiEdgeRes.status,
      blockedAtEdge: edgeBlocked,
    },
  };
}
