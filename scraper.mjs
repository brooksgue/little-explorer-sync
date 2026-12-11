// scraper.mjs — Fetches local museum/town-center pages, extracts family events via Gemini Flash, and pushes to CloudKit
import crypto from "node:crypto";

const CONTAINER = "iCloud.com.brooksguerrero.LittleExplorer";
const ENV = "development"; // Switch to "production" once you deploy your schema in CloudKit Console
const KEY_ID = process.env.CLOUDKIT_KEY_ID;
const PRIVATE_KEY = process.env.CLOUDKIT_PRIVATE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const SOURCES = [
  // Jackson, MS (JAN)
  { city: "Jackson, MS", spot: "Belhaven Town Center", url: "https://www.belhaventowncenter.com" },
  { city: "Jackson, MS", spot: "MS Ag Museum", url: "https://www.msagmuseum.org/events/" },
  { city: "Jackson, MS", spot: "MS Children's Museum", url: "https://mschildrensmuseum.org/events/" },
  { city: "Jackson, MS", spot: "MS Museum of Natural Science", url: "https://www.mdwfp.com/museum/calendar" },
  { city: "Jackson, MS", spot: "Mississippi Museum of Art", url: "https://www.msmuseumart.org/events/" },

  // San Francisco (SFO)
  { city: "San Francisco", spot: "Exploratorium", url: "https://www.exploratorium.edu/visit/calendar" },
  { city: "San Francisco", spot: "Bay Area Discovery Museum", url: "https://bayareadiscoverymuseum.org/events/" },
  { city: "San Francisco", spot: "Presidio Tunnel Tops", url: "https://presidio.gov/explore/events" },
  { city: "San Francisco", spot: "California Academy of Sciences", url: "https://www.calacademy.org/daily-calendar-view" },

  // Barcelona (BCN)
  { city: "Barcelona", spot: "Fundació Joan Miró", url: "https://www.fmirobcn.org/en/activities/families/" },
  { city: "Barcelona", spot: "CosmoCaixa", url: "https://cosmocaixa.org/en/activities" },
  { city: "Barcelona", spot: "Museu Picasso Barcelona", url: "https://museupicassobcn.cat/en/whats-on/activities" },
  { city: "Barcelona", spot: "CCCB Family & Cultural Activities", url: "https://www.cccb.org/en/activities" },
  { city: "Barcelona", spot: "MNAC (Museu Nacional d'Art de Catalunya)", url: "https://www.museunacional.cat/en/activities" },

  // New York (NYC)
  { city: "New York", spot: "Children's Museum of Manhattan", url: "https://cmom.org/visit/calendar/" },
  { city: "New York", spot: "Brooklyn Botanic Garden", url: "https://www.bbg.org/visit/family_programs" },
  { city: "New York", spot: "MoMA Family Programs", url: "https://www.moma.org/calendar/?happening_filter=For+families" },
  { city: "New York", spot: "American Museum of Natural History", url: "https://www.amnh.org/calendar" }
];

async function extractEventsWithGemini(source, rawHtml) {
  const cleanText = rawHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 14000);
  const prompt = `Extract upcoming family/children's events from this webpage text for ${source.spot} in ${source.city}.
Return ONLY a JSON array of objects with keys:
- "title" (string)
- "neighborhood" (string, e.g. "${source.spot}")
- "category" (one of: "Montessori", "Art & Culture", "Nature", "STEM")
- "ageGroup" (one of: "All Ages", "1–3 yrs", "3–5 yrs", "6+ yrs")
- "schedule" (string, e.g. "SAT DEC 12 • 10:00 AM")
- "montessoriNote" (1-sentence hands-on learning takeaway)

Webpage text: ${cleanText}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    }
  );
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
  return JSON.parse(text);
}

async function pushToCloudKit(city, event) {
  const recordName = crypto.createHash("sha256").update(`${city}-${event.title}-${event.schedule}`).digest("hex").slice(0, 32);
  const subpath = `/database/1/${CONTAINER}/${ENV}/public/records/modify`;
  const body = JSON.stringify({
    operations: [{
      operationType: "forceUpdate",
      record: {
        recordType: "CommunityEvent",
        recordName,
        fields: {
          title: { value: event.title },
          city: { value: city },
          neighborhood: { value: event.neighborhood },
          category: { value: event.category },
          ageGroup: { value: event.ageGroup },
          schedule: { value: event.schedule },
          montessoriNote: { value: event.montessoriNote }
        }
      }
    }]
  });

  const date = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const bodyHash = crypto.createHash("sha256").update(body).digest("base64");
  const message = `${date}:${bodyHash}:${subpath}`;
  const sign = crypto.createSign("SHA256");
  sign.update(message);
  const signature = sign.sign(PRIVATE_KEY, "base64");

  await fetch(`https://api.apple-cloudkit.com${subpath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Apple-CloudKit-Request-KeyID": KEY_ID,
      "X-Apple-CloudKit-Request-ISO8601Date": date,
      "X-Apple-CloudKit-Request-SignatureV1": signature
    },
    body
  });
}

for (const source of SOURCES) {
  try {
    const html = await (await fetch(source.url)).text();
    const events = await extractEventsWithGemini(source, html);
    for (const ev of events) {
      await pushToCloudKit(source.city, ev);
    }
    console.log(`Synced ${events.length} events for ${source.spot}`);
  } catch (err) {
    console.error(`Failed ${source.spot}:`, err.message);
  }
}
