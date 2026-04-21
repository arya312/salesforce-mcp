# Salesforce MCP Server

An MCP (Model Context Protocol) server that connects Claude directly to Salesforce. Query records, run SOQL, update objects, and explore your org — all from within Claude Desktop or any MCP-compatible AI assistant.

## Demo

Once connected, you can ask Claude things like:

> "Show me all open opportunities over $100k"
> "Find contacts at Acme Corp"
> "Update the stage of opportunity 006xx... to Closed Won"
> "Run this SOQL: SELECT Id, Name, Industry FROM Account WHERE Industry = 'Technology'"

Claude will query your Salesforce org in real time and return structured results.

---

## Quick start

### 1. Install

```bash
npm install -g salesforce-mcp
```

### 2. Configure Claude Desktop

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on Mac):

```json
{
  "mcpServers": {
    "salesforce": {
      "command": "salesforce-mcp",
      "env": {
        "SF_USERNAME": "your@email.com",
        "SF_PASSWORD": "yourpassword",
        "SF_SECURITY_TOKEN": "yourtoken",
        "SF_CLIENT_ID": "your_consumer_key",
        "SF_CLIENT_SECRET": "your_consumer_secret",
        "SF_LOGIN_URL": "https://login.salesforce.com"
      }
    }
  }
}
```

### 3. Get Salesforce credentials

**Security Token:** Salesforce → Avatar → Settings → Reset My Security Token → check email

**Consumer Key/Secret:** Salesforce Setup → External Client Apps → New → Enable OAuth → Enable Device Flow → Save → Settings tab

### 4. Restart Claude Desktop

Claude will now have access to your Salesforce org.

---

## Available tools

| Tool | Description | Example prompt |
|---|---|---|
| `run_soql` | Execute any SOQL query | "Run SELECT Id, Name FROM Account LIMIT 10" |
| `query_records` | Query by object type | "Show me the latest 5 opportunities" |
| `get_record` | Fetch a single record by ID | "Get account 001xx..." |
| `update_record` | Update record fields | "Update this opportunity's stage to Closed Won" |
| `list_objects` | List all available objects | "What objects are in my Salesforce org?" |

---

## Mock mode

No Salesforce credentials? The server runs in mock mode automatically with sample data — useful for testing your MCP setup before connecting a real org.

```bash
# Clone and run in mock mode
git clone https://github.com/arya312/salesforce-mcp
cd salesforce-mcp
npm install
npx tsx src/index.ts
# → Salesforce MCP server running (mock mode)
```

---

## How it works
Claude Desktop
↕ MCP protocol (stdio)
salesforce-mcp server
↕ Salesforce REST API
Your Salesforce Org

MCP uses stdio — Claude spawns your server as a subprocess and communicates via JSON over stdin/stdout. No ports, no HTTP server needed.

---

## Tech stack

- **MCP SDK** (@modelcontextprotocol/sdk) — server framework
- **Zod** — tool input validation and schema definition
- **Salesforce REST API** — data access (no jsforce dependency)
- **TypeScript** — type-safe implementation

---

## Why MCP?

Before MCP, connecting Claude to external tools required custom integrations for every combination of tool + AI model. MCP is a universal standard — build once, works with any MCP-compatible AI assistant.

This is the same pattern used by Claude Desktop's built-in integrations for filesystem, browser, and databases.

→ Read more: [modelcontextprotocol.io](https://modelcontextprotocol.io)

---

Built by [arya312](https://github.com/arya312)