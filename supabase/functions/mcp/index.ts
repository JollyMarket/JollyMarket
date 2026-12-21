// `mcp` Edge Function: remote MCP server that lets an AI agent resolve markets on behalf of a Jolly
// owner or a market maker allowed to resolve (PLAN.md ADR-022). Callers authenticate with an agent
// key (`Authorization: Bearer jm_…`), not a Supabase JWT. Every tool goes through a service-role-only
// agent_* RPC that re-checks the key and the holder's live permission; this function never writes
// tables itself. Evidence files go to the private `evidence` bucket only after that check.
import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@^2.6.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@^4.6.7";
import { bearerAgentKey, describeRpcError, hashAgentKey } from "../_shared/agent-auth.ts";
import {
  EVIDENCE_CONTENT_TYPES,
  type EvidenceContentType,
  MAX_EVIDENCE_BYTES,
  contentMatches,
  decodeInlineEvidence,
  evidencePath,
  isEvidencePathFor,
  sha256Hex,
} from "../_shared/evidence.ts";
import { prices } from "../_shared/lmsr.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const evidence = admin.storage.from("evidence");

const INSTRUCTIONS =
  "Resolve JollyMarket prediction markets you are allowed to settle. Workflow: list_resolvable_markets → " +
  "research the question from reliable sources → capture evidence (screenshots/PDFs/text of the sources) and " +
  "attach it with begin_evidence_upload + finish_evidence_upload (files on disk) or upload_evidence (≤2 MB inline) → " +
  "resolve_market with a markdown write-up that cites the sources. Resolution pays out immediately and cannot be " +
  "undone; if the answer is not clear-cut, stop and tell the user instead of resolving. " +
  "list_closed_markets lists markets that are already settled or cancelled.";

/** An expected, caller-facing failure (JMxxx code), shaped like a PostgREST error for describeRpcError. */
class AgentError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

interface Whoami {
  key: { id: string; name: string; expires_at: string };
  jolly: { id: string; name: string };
  user: { id: string; display_name: string };
  is_owner: boolean;
  can_resolve_own_markets: boolean;
}

interface AgentOutcome {
  id: string;
  label: string;
  position: number;
  q: number;
}

interface AgentMarket {
  b: number;
  outcomes: AgentOutcome[];
  [field: string]: unknown;
}

interface AgentMarketDetail extends AgentMarket {
  status: "open" | "resolved" | "cancelled";
  can_resolve: boolean;
  evidence_count: number;
  resolution: { winning_outcome_id: string } | null;
}

interface AgentClosedMarket extends AgentMarket {
  status: "resolved" | "cancelled";
  cancel_reason: string | null;
  resolution: {
    winning_outcome_id: string;
    winning_outcome_label: string;
    writeup_md: string;
    resolved_at: string;
    resolved_by: string;
    via_agent: boolean;
  } | null;
}

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

async function callRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

/** Replaces raw LMSR state (b, q) with the current price of each outcome. */
function withPrices<T extends AgentMarket>({ b, outcomes, ...rest }: T) {
  const p = prices(outcomes.map((o) => o.q), b);
  return {
    ...rest,
    outcomes: outcomes.map((o, i) => ({ id: o.id, label: o.label, price: Math.round(p[i] * 10000) / 10000 })),
  };
}

/** A deliberate JMxxx refusal (ours or the database's), as opposed to an unexpected failure. */
function isRefusal(e: unknown): e is { code: string; message: string } {
  return typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" && /^JM\d{3}$/.test(e.code);
}

async function tool(name: string, run: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return { content: [{ type: "text", text: JSON.stringify(await run(), null, 2) }] };
  } catch (e) {
    if (isRefusal(e)) return { isError: true, content: [{ type: "text", text: describeRpcError(e) }] };
    console.error(`mcp ${name}: unexpected error: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
    return { isError: true, content: [{ type: "text", text: describeRpcError(null) }] };
  }
}

const marketId = z.uuid();
const fileName = z.string().trim().min(1).max(200);
const contentType = z.enum(EVIDENCE_CONTENT_TYPES);
const sourceUrl = z
  .url({ protocol: /^https?$/ })
  .max(2000)
  .optional()
  .describe("Public URL of the page or document this evidence captures");

function buildServer(keyHash: string, jollyId: string): McpServer {
  const server = new McpServer({ name: "jollymarket", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  const getMarket = (id: string) => callRpc<AgentMarketDetail>("agent_get_market", { p_key_hash: keyHash, p_market: id });

  async function assertWritable(id: string) {
    const market = await getMarket(id);
    if (market.status !== "open" || !market.can_resolve) {
      throw new AgentError("JM403", "you cannot attach evidence to this market");
    }
  }

  /**
   * Records an uploaded object as evidence. Never deletes on failure: the row may have committed
   * (lost response) or a concurrent call may have recorded the same path, and recorded evidence is
   * immutable. Callers that own a fresh path clean up refusals themselves.
   */
  async function record(id: string, path: string, name: string, type: string, bytes: Uint8Array, source?: string) {
    const sha = await sha256Hex(bytes);
    const evidenceId = await callRpc<string>("agent_add_evidence", {
      p_key_hash: keyHash,
      p_market: id,
      p_storage_path: path,
      p_file_name: name,
      p_content_type: type,
      p_size_bytes: bytes.length,
      p_sha256: sha,
      p_source_url: source ?? null,
    });
    return { evidence_id: evidenceId, upload_path: path, sha256: sha, size_bytes: bytes.length };
  }

  server.registerTool(
    "whoami",
    {
      description: "Shows the Jolly this agent key is scoped to, its holder, and whether they can resolve.",
      annotations: { readOnlyHint: true },
    },
    () => tool("whoami", () => callRpc<Whoami>("agent_whoami", { p_key_hash: keyHash })),
  );

  server.registerTool(
    "list_resolvable_markets",
    {
      description: "Lists the open markets in this Jolly that the key holder may resolve, with current outcome prices.",
      annotations: { readOnlyHint: true },
    },
    () =>
      tool("list_resolvable_markets", async () =>
        (await callRpc<AgentMarket[]>("agent_list_markets", { p_key_hash: keyHash })).map(withPrices)),
  );

  server.registerTool(
    "list_closed_markets",
    {
      description:
        "Lists the markets in this Jolly that are no longer open (resolved and cancelled), with outcome " +
        "prices, status, and the resolution or cancel reason.",
      annotations: { readOnlyHint: true },
    },
    () =>
      tool("list_closed_markets", async () =>
        (await callRpc<AgentClosedMarket[]>("agent_list_closed_markets", { p_key_hash: keyHash })).map(withPrices)),
  );

  server.registerTool(
    "get_market",
    {
      description: "Shows one market in this Jolly: question, outcomes with prices, status, evidence and resolution.",
      inputSchema: z.object({ market_id: marketId }),
      annotations: { readOnlyHint: true },
    },
    ({ market_id }) => tool("get_market", async () => withPrices(await getMarket(market_id))),
  );

  server.registerTool(
    "begin_evidence_upload",
    {
      description:
        "Starts uploading an evidence file (up to 10 MB) from disk: returns a signed URL to PUT the bytes to. " +
        "Then call finish_evidence_upload.",
      inputSchema: z.object({ market_id: marketId, file_name: fileName, content_type: contentType }),
    },
    ({ market_id, file_name, content_type }) =>
      tool("begin_evidence_upload", async () => {
        await assertWritable(market_id);
        const path = evidencePath(jollyId, market_id, crypto.randomUUID(), file_name);
        const { data, error } = await evidence.createSignedUploadUrl(path);
        if (error) throw new Error(`createSignedUploadUrl failed: ${error.message}`);
        return {
          upload_path: path,
          upload_url: data.signedUrl,
          method: "PUT",
          headers: { "Content-Type": content_type },
          max_bytes: MAX_EVIDENCE_BYTES,
          next:
            "PUT the raw file bytes to upload_url with that Content-Type (e.g. curl -X PUT -H 'Content-Type: <type>' " +
            "--data-binary @file '<upload_url>'), then call finish_evidence_upload",
        };
      }),
  );

  server.registerTool(
    "finish_evidence_upload",
    {
      description: "Verifies a file uploaded via begin_evidence_upload and attaches it to the market as evidence.",
      inputSchema: z.object({
        market_id: marketId,
        upload_path: z.string(),
        file_name: fileName,
        source_url: sourceUrl,
      }),
    },
    ({ market_id, upload_path, file_name, source_url }) =>
      tool("finish_evidence_upload", async () => {
        if (!isEvidencePathFor(upload_path, jollyId, market_id)) {
          throw new AgentError("JM400", "upload_path does not belong to this market");
        }
        // Storage is touched only by someone who may attach evidence to this market right now.
        await assertWritable(market_id);
        // Never touch an object that is already recorded evidence: it is immutable.
        const recorded = await admin.from("resolution_evidence").select("id").eq("storage_path", upload_path).maybeSingle();
        if (recorded.error) throw new Error(`reading evidence failed: ${recorded.error.message}`);
        if (recorded.data) throw new AgentError("JM409", "upload_path is already recorded as evidence");

        const { data: blob, error } = await evidence.download(upload_path);
        if (error) throw new AgentError("JM404", "nothing was uploaded to upload_path");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const type = blob.type.split(";")[0].trim().toLowerCase();
        const valid = bytes.length >= 1 && bytes.length <= MAX_EVIDENCE_BYTES &&
          (EVIDENCE_CONTENT_TYPES as readonly string[]).includes(type) &&
          contentMatches(bytes, type as EvidenceContentType);
        if (!valid) {
          await evidence.remove([upload_path]);
          throw new AgentError("JM400", "file content does not match its type");
        }
        return await record(market_id, upload_path, file_name, type, bytes, source_url);
      }),
  );

  server.registerTool(
    "upload_evidence",
    {
      description: "Attaches a small evidence file (up to 2 MB) sent inline as base64 to the market.",
      inputSchema: z.object({
        market_id: marketId,
        file_name: fileName,
        content_type: contentType,
        data_base64: z.string().min(1).describe("File bytes as base64 (a data: URL is accepted)"),
        source_url: sourceUrl,
      }),
    },
    ({ market_id, file_name, content_type, data_base64, source_url }) =>
      tool("upload_evidence", async () => {
        await assertWritable(market_id);
        const bytes = decodeInlineEvidence(data_base64);
        if (!contentMatches(bytes, content_type)) {
          throw new AgentError("JM400", "file content does not match its type");
        }
        const path = evidencePath(jollyId, market_id, crypto.randomUUID(), file_name);
        const { error } = await evidence.upload(path, bytes, { contentType: content_type, upsert: false });
        if (error) throw new Error(`evidence upload failed: ${error.message}`);
        try {
          return await record(market_id, path, file_name, content_type, bytes, source_url);
        } catch (e) {
          // This call minted the path and JMxxx refusals are raised before the insert, so the object is
          // an orphan nobody else references. Anything else (e.g. a lost response) may have committed.
          if (isRefusal(e)) await evidence.remove([path]);
          throw e;
        }
      }),
  );

  server.registerTool(
    "resolve_market",
    {
      description:
        "Settles the market: winning shares pay out immediately; irreversible. Requires at least one evidence " +
        "item and a write-up citing sources.",
      inputSchema: z.object({
        market_id: marketId,
        winning_outcome_id: z.uuid(),
        writeup_md: z.string().trim().min(1).max(20000).describe("Markdown write-up citing the sources"),
      }),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    ({ market_id, winning_outcome_id, writeup_md }) =>
      tool("resolve_market", async () => {
        await callRpc("agent_resolve_market", {
          p_key_hash: keyHash,
          p_market: market_id,
          p_winning_outcome: winning_outcome_id,
          p_writeup_md: writeup_md,
        });
        // The payout has happened; a failed follow-up read must not report the resolve as failed.
        try {
          const market = await getMarket(market_id);
          return {
            resolved: true,
            market_id,
            winning_outcome: market.outcomes.find((o) => o.id === market.resolution?.winning_outcome_id)?.label,
            evidence_count: market.evidence_count,
          };
        } catch (e) {
          console.error(`mcp resolve_market: follow-up read failed: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
          return { resolved: true, market_id };
        }
      }),
  );

  return server;
}

// authInfo is set below, only after agent_whoami accepted the key.
const handler = createMcpHandler(({ authInfo }) => {
  const jollyId = authInfo?.extra?.jollyId;
  if (!authInfo || typeof jollyId !== "string") throw new Error("mcp handler reached without a verified agent key");
  return buildServer(authInfo.token, jollyId);
});

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

const unauthorized = (error: string) =>
  json(401, { error, code: "JM401" }, { "WWW-Authenticate": 'Bearer realm="jollymarket"' });

Deno.serve(async (req) => {
  const key = bearerAgentKey(req.headers.get("authorization"));
  if (!key) return unauthorized("agent key required");
  const hash = await hashAgentKey(key);
  const { data, error } = await admin.rpc("agent_whoami", { p_key_hash: hash });
  if (error) {
    if (error.code === "JM401") return unauthorized(error.message);
    console.error(`mcp: agent_whoami failed: ${error.code} ${error.message}`);
    return json(500, { error: "internal error", code: "JM500" });
  }
  const me = data as Whoami;
  return handler.fetch(req, {
    authInfo: { token: hash, clientId: me.key.id, scopes: [], extra: { jollyId: me.jolly.id } },
  });
});
