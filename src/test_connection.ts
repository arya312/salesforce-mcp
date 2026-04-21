import dotenv from "dotenv";
dotenv.config();

console.log("Testing Salesforce connection...");
console.log("Login URL:", process.env.SF_LOGIN_URL);
console.log("Username:", process.env.SF_USERNAME);

const loginUrl = process.env.SF_LOGIN_URL!;
const username = process.env.SF_USERNAME!;
const password = process.env.SF_PASSWORD! + process.env.SF_SECURITY_TOKEN!;
const clientId = process.env.SF_CLIENT_ID!;
const clientSecret = process.env.SF_CLIENT_SECRET!;

if (!username || !clientId) {
  console.log("⚠️  No credentials found — running in mock mode");
  console.log("Set SF_USERNAME, SF_PASSWORD, SF_SECURITY_TOKEN, SF_CLIENT_ID, SF_CLIENT_SECRET in .env");
  process.exit(0);
}

try {
  const tokenResponse = await fetch(`${loginUrl}/services/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: clientId,
      client_secret: clientSecret,
      username,
      password
    })
  });

  const token = await tokenResponse.json();

  if (token.error) {
    console.error("❌ Auth failed:", token.error, "-", token.error_description);
    process.exit(1);
  }

  console.log("✅ Connected to Salesforce!");
  console.log("Instance URL:", token.instance_url);

  const queryRes = await fetch(
    `${token.instance_url}/services/data/v59.0/query?q=${encodeURIComponent("SELECT Id, Name, Industry FROM Account LIMIT 5")}`,
    { headers: { Authorization: `Bearer ${token.access_token}` } }
  );

  const data = await queryRes.json();
  console.log(`\nFound ${data.totalSize} accounts:`);
  data.records?.forEach((r: any) => {
    console.log(`  - ${r.Name} (${r.Industry || "No industry"})`);
  });

} catch (err: any) {
  console.error("❌ Error:", err.message);
  process.exit(1);
}