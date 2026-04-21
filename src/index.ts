import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as dotenv from "dotenv";
dotenv.config();

const MOCK_MODE = !process.env.SF_USERNAME || process.env.SF_USERNAME === "your_salesforce_username@example.com";

if (MOCK_MODE) {
  console.error("Running in MOCK MODE — set SF credentials in .env for live Salesforce data");
}

// Mock data
const MOCK_ACCOUNTS = [
  { Id: "001xx000003GYkJAAW", Name: "Acme Corp", Industry: "Technology", AnnualRevenue: 5000000 },
  { Id: "001xx000003GYkKAAW", Name: "Global Media", Industry: "Media", AnnualRevenue: 12000000 },
  { Id: "001xx000003GYkLAAW", Name: "TechStart Inc", Industry: "Technology", AnnualRevenue: 800000 },
];

const MOCK_CONTACTS = [
  { Id: "003xx000004TMxAAAW", FirstName: "John", LastName: "Smith", Email: "john@acme.com", Phone: "555-1234", AccountId: "001xx000003GYkJAAW" },
  { Id: "003xx000004TMxBAAW", FirstName: "Sarah", LastName: "Johnson", Email: "sarah@globalmedia.com", Phone: "555-5678", AccountId: "001xx000003GYkKAAW" },
];

const MOCK_OPPORTUNITIES = [
  { Id: "006xx000001MxAAAW", Name: "Acme Enterprise Deal", StageName: "Proposal/Price Quote", Amount: 250000, CloseDate: "2026-06-30", AccountId: "001xx000003GYkJAAW" },
  { Id: "006xx000001MxBAAW", Name: "Global Media Renewal", StageName: "Closed Won", Amount: 120000, CloseDate: "2026-04-15", AccountId: "001xx000003GYkKAAW" },
];

// Salesforce connection (real mode)
let conn: any = null;

async function getSFConnection() {
  if (MOCK_MODE) return null;
  if (conn) return conn;

  const loginUrl = process.env.SF_LOGIN_URL!;
  const tokenResponse = await fetch(`${loginUrl}/services/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: process.env.SF_CLIENT_ID!,
      client_secret: process.env.SF_CLIENT_SECRET!,
      username: process.env.SF_USERNAME!,
      password: process.env.SF_PASSWORD! + process.env.SF_SECURITY_TOKEN!
    })
  });
  const token = await tokenResponse.json();
  if (token.error) throw new Error(`Salesforce auth failed: ${token.error_description}`);
  conn = { accessToken: token.access_token, instanceUrl: token.instance_url };
  return conn;
}

async function sfQuery(soql: string) {
  const c = await getSFConnection();
  const res = await fetch(
    `${c.instanceUrl}/services/data/v59.0/query?q=${encodeURIComponent(soql)}`,
    { headers: { Authorization: `Bearer ${c.accessToken}` } }
  );
  return res.json();
}

// Create MCP server
const server = new McpServer({
  name: "salesforce-mcp",
  version: "1.0.0",
  description: "Connect Claude to Salesforce — query records, run SOQL, update objects"
});


// Tool 1: Run SOQL
server.tool(
  "run_soql",
  "Run a SOQL query against Salesforce and return results",
  { query: z.string().describe("SOQL query. Example: SELECT Id, Name FROM Account LIMIT 10") },
  async ({ query }) => {
    if (MOCK_MODE) {
      const mockResult = { totalSize: 3, records: MOCK_ACCOUNTS };
      return { content: [{ type: "text", text: JSON.stringify(mockResult, null, 2) }] };
    }
    const result = await sfQuery(query);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);


// Tool 2: Query records by object type
server.tool(
  "query_records",
  "Query Salesforce records by object type with optional limit",
  {
    objectType: z.string().describe("Salesforce object: Account, Contact, Opportunity, Lead, Case"),
    limit: z.number().optional().describe("Max records to return (default 10)")
  },
  async ({ objectType, limit = 10 }) => {
    if (MOCK_MODE) {
      const mockData: Record<string, any[]> = {
        Account: MOCK_ACCOUNTS,
        Contact: MOCK_CONTACTS,
        Opportunity: MOCK_OPPORTUNITIES,
      };
      const records = (mockData[objectType] || []).slice(0, limit);
      return { content: [{ type: "text", text: JSON.stringify({ objectType, totalSize: records.length, records }, null, 2) }] };
    }
    const defaultFields: Record<string, string[]> = {
      Account: ["Id", "Name", "Industry", "AnnualRevenue"],
      Contact: ["Id", "FirstName", "LastName", "Email", "Phone"],
      Opportunity: ["Id", "Name", "StageName", "Amount", "CloseDate"],
      Lead: ["Id", "FirstName", "LastName", "Email", "Company"],
      Case: ["Id", "Subject", "Status", "Priority"]
    };
    const fields = defaultFields[objectType] || ["Id", "Name"];
    const result = await sfQuery(`SELECT ${fields.join(", ")} FROM ${objectType} LIMIT ${limit}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);


// Tool 3: Get single record
server.tool(
  "get_record",
  "Get a single Salesforce record by object type and ID",
  {
    objectType: z.string().describe("Salesforce object type e.g. Account, Contact"),
    recordId: z.string().describe("The Salesforce record ID")
  },
  async ({ objectType, recordId }) => {
    if (MOCK_MODE) {
      const allRecords = [...MOCK_ACCOUNTS, ...MOCK_CONTACTS, ...MOCK_OPPORTUNITIES];
      const record = allRecords.find(r => r.Id === recordId) || { error: "Record not found in mock data" };
      return { content: [{ type: "text", text: JSON.stringify(record, null, 2) }] };
    }
    const c = await getSFConnection();
    const res = await fetch(
      `${c.instanceUrl}/services/data/v59.0/sobjects/${objectType}/${recordId}`,
      { headers: { Authorization: `Bearer ${c.accessToken}` } }
    );
    const record = await res.json();
    return { content: [{ type: "text", text: JSON.stringify(record, null, 2) }] };
  }
);


// Tool 4: Update record
server.tool(
  "update_record",
  "Update a Salesforce record by object type and ID",
  {
    objectType: z.string().describe("Salesforce object type e.g. Account, Opportunity"),
    recordId: z.string().describe("The record ID to update"),
    fields: z.record(z.any()).describe("Fields to update as key-value pairs")
  },
  async ({ objectType, recordId, fields }) => {
    if (MOCK_MODE) {
      return { content: [{ type: "text", text: JSON.stringify({ success: true, id: recordId, message: `[MOCK] Updated ${objectType} ${recordId} with fields: ${JSON.stringify(fields)}` }, null, 2) }] };
    }
    const c = await getSFConnection();
    const res = await fetch(
      `${c.instanceUrl}/services/data/v59.0/sobjects/${objectType}/${recordId}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${c.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(fields)
      }
    );
    const success = res.status === 204;
    return { content: [{ type: "text", text: JSON.stringify({ success, id: recordId, status: res.status }, null, 2) }] };
  }
);


// Tool 5: List objects
server.tool(
  "list_objects",
  "List available Salesforce objects in the org",
  {},
  async () => {
    if (MOCK_MODE) {
      const objects = [
        { name: "Account", label: "Account" },
        { name: "Contact", label: "Contact" },
        { name: "Opportunity", label: "Opportunity" },
        { name: "Lead", label: "Lead" },
        { name: "Case", label: "Case" },
        { name: "Task", label: "Task" },
        { name: "Event", label: "Event" }
      ];
      return { content: [{ type: "text", text: JSON.stringify(objects, null, 2) }] };
    }
    const c = await getSFConnection();
    const res = await fetch(`${c.instanceUrl}/services/data/v59.0/sobjects/`, { headers: { Authorization: `Bearer ${c.accessToken}` } });
    const data = await res.json();
    const objects = data.sobjects?.filter((o: any) => o.queryable).map((o: any) => ({ name: o.name, label: o.label })).slice(0, 50);
    return { content: [{ type: "text", text: JSON.stringify(objects, null, 2) }] };
  }
);


// Start server
const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Salesforce MCP server running" + (MOCK_MODE ? " (mock mode)" : " (live)"));