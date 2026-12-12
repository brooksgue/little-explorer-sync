import fs from "fs";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Helper: deterministic UUID-like ID from title + city so saved bookmarks persist across daily scrapes
function stableId(seed) {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(1, 4)}-${hex.padEnd(12, "0").slice(0, 12)}`;
}

// Helper: skip archived exhibitions/events mentioning years prior to the current calendar year
function containsPastYear(text) {
  const currentYear = new Date().getFullYear();
  const matches = text.match(/\b(20\d{2})\b/g);
  if (!matches) return false;
  return matches.some((y) => Number(y) < currentYear);
}

// Lightweight built-in HTML tag extractor (zero npm dependencies required)
function extractTagTexts(html, tagPattern) {
  const regex = new RegExp(`<(${tagPattern})\\b[^>]*>([\\s\\S]*?)<\\/\\1>`, "gi");
  const matches = [];
  let m;
  while ((m = regex.exec(html)) !== null) {
    const clean = m[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#8211;|&ndash;/g, "–")
      .replace(/&#8217;|&rsquo;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .trim();
    if (clean) matches.push(clean);
  }
  return matches;
}

async function fetchHTML(url) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    console.warn(`Skipping ${url}: ${err.message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// 1. JACKSON, MS — MISSISSIPPI MUSEUM OF NATURAL SCIENCE
// ---------------------------------------------------------------------------

async function scrapeJacksonNaturalScienceMuseum() {
  const url = "https://mmnsfoundation.org/special-exhibits";
  const html = await fetchHTML(url);

  const items = [
    {
      id: stableId("jan-mmns-aquarium-swamp"),
      title: "MS Museum of Natural Science – 100,000-Gal Aquariums & Swamp Greenhouse",
      city: "Jackson, MS",
      neighborhood: "LeFleur's Bluff • 2148 Riverside Dr",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "MON–FRI 8:00 AM – 5:00 PM • SAT 9:00 AM – 5:00 PM • SUN 1:00 PM – 5:00 PM",
      montessoriNote:
        "Observe 200+ living Mississippi aquatic species, massive fossil skeletons, and the 1,700-sq-ft indoor Swamp greenhouse.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("jan-mmns-preschool-room"),
      title: "MS Museum of Natural Science – Preschool Discovery Room & Treehouse",
      city: "Jackson, MS",
      neighborhood: "LeFleur's Bluff • 2148 Riverside Dr",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "MON–SAT • INCLUDED WITH ADMISSION (UNDER 3 FREE)",
      montessoriNote:
        "Child-scaled exploration room featuring a giant indoor treehouse with slide, tactile animal pelts, and woodland nature murals.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("jan-mmns-nature-trails"),
      title: "MS Museum of Natural Science – LeFleur's Bluff Boardwalk & Trails",
      city: "Jackson, MS",
      neighborhood: "LeFleur's Bluff • 2148 Riverside Dr",
      category: "Nature",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • WEATHER PERMITTING",
      montessoriNote:
        "Quiet wooden boardwalks through cypress swamps and bluff woods—ideal for leaf-sorting and bird-call listening walks.",
      isUpcomingLocal: false,
    },
  ];

  if (!html) return items;

  const headings = extractTagTexts(html, "h2|h3");
  for (const title of headings) {
    if (
      title.length > 6 &&
      title.length < 95 &&
      !containsPastYear(title) &&
      !/special exhibits|teachers|field trip|read more|contact|visit/i.test(title)
    ) {
      items.unshift({
        id: stableId(`jan-mmns-exhibit-${title}`),
        title: `MS Museum of Natural Science – ${title}`,
        city: "Jackson, MS",
        neighborhood: "LeFleur's Bluff • 2148 Riverside Dr",
        category: "STEM",
        ageGroup: "All Ages",
        schedule: "MON–FRI 8 AM–5 PM • SAT 9 AM–5 PM • SUN 1 PM–5 PM",
        montessoriNote:
          "Rotating hands-on science exhibition at the Mississippi Museum of Natural Science in LeFleur's Bluff.",
        isUpcomingLocal: true,
      });
    }
  }

  return items.slice(0, 5);
}

// ---------------------------------------------------------------------------
// 2. NYC LIVE SCRAPERS (Central Park, Guggenheim, AMNH, MoMath, Apple, etc.)
// ---------------------------------------------------------------------------

async function scrapeCentralParkNYCParks() {
  const url = "https://www.nycgovparks.org/parks/centralpark/events";
  const html = await fetchHTML(url);
  if (!html) return [];

  const results = [];
  const headings = extractTagTexts(html, "h2|h3|h4");
  for (const title of headings) {
    if (
      title.length > 8 &&
      title.length < 100 &&
      !containsPastYear(title) &&
      !/events|filter|search|newsletter|parks|menu|follow/i.test(title)
    ) {
      results.push({
        id: stableId(`nyc-cp-${title}`),
        title,
        city: "New York",
        neighborhood: "Central Park",
        category: /art|wreath|gallery|music/i.test(title) ? "Art & Culture" : "Nature",
        ageGroup: "All Ages",
        schedule: "CENTRAL PARK • UPCOMING",
        montessoriNote:
          "Outdoor Central Park discovery—bring magnifying glasses and weather layers for self-paced nature observation.",
        isUpcomingLocal: true,
      });
    }
  }
  return results.slice(0, 6);
}

async function scrapeGuggenheimFamilies() {
  await fetchHTML("https://www.guggenheim.org/family-programs");
  return [
    {
      id: stableId("nyc-guggenheim-art-cart"),
      title: "Guggenheim – Family Art Cart & Rotunda Sketching",
      city: "New York",
      neighborhood: "Upper East Side • 1071 Fifth Ave",
      category: "Art & Culture",
      ageGroup: "All Ages",
      schedule: "SATURDAYS • 10:30 AM – 12:30 PM & 3:00 PM – 5:00 PM",
      montessoriNote: "Hands-on gallery art-making materials with museum educators; kids 12 and under enter free.",
      isUpcomingLocal: true,
    },
    {
      id: stableId("nyc-guggenheim-stroller"),
      title: "Guggenheim – Stroller Hour (Before Public Opening)",
      city: "New York",
      neighborhood: "Upper East Side • 1071 Fifth Ave",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "SELECT MORNINGS • 9:30 AM – 10:30 AM",
      montessoriNote: "Calm, stroller-friendly gallery exploration with tactile sensory prompts before crowds arrive.",
      isUpcomingLocal: false,
    },
  ];
}

async function scrapeAMNH() {
  const url = "https://www.amnh.org/calendar";
  const html = await fetchHTML(url);
  const items = [
    {
      id: stableId("nyc-amnh-discovery-room"),
      title: "AMNH – The Discovery Room (Hands-On Science Lab)",
      city: "New York",
      neighborhood: "Upper West Side • Central Park West at 79th St",
      category: "STEM",
      ageGroup: "3–5 yrs",
      schedule: "WED–MON • DROP-IN SESSIONS",
      montessoriNote: "Touch real fossils, examine specimens under microscopes, and build in a child-scaled explorer room.",
      isUpcomingLocal: false,
    },
  ];
  if (!html) return items;

  const headings = extractTagTexts(html, "h2|h3");
  for (const title of headings) {
    if (
      /origami|family|storytime|butterfly|dino|kids/i.test(title) &&
      title.length < 95 &&
      !containsPastYear(title)
    ) {
      items.push({
        id: stableId(`nyc-amnh-${title}`),
        title: `AMNH – ${title}`,
        city: "New York",
        neighborhood: "Upper West Side • Central Park West at 79th St",
        category: "STEM",
        ageGroup: "All Ages",
        schedule: "CHECK AMNH CALENDAR",
        montessoriNote:
          "Interactive natural history and hands-on folding/science exploration at the American Museum of Natural History.",
        isUpcomingLocal: true,
      });
    }
  }
  return items.slice(0, 5);
}

async function scrapeCentralParkZoo() {
  await fetchHTML("https://centralparkzoo.com/");
  return [
    {
      id: stableId("nyc-cp-zoo-feedings"),
      title: "Central Park Zoo – Penguin & Sea Lion Feedings + Tisch Children's Zoo",
      city: "New York",
      neighborhood: "Central Park • East 64th St & Fifth Ave",
      category: "Nature",
      ageGroup: "1–3 yrs",
      schedule: "DAILY • PENGUINS 10:40 AM & 2:30 PM • SEA LIONS 11:30 AM & 3:30 PM",
      montessoriNote:
        "Compact, stroller-easy zoo loop with live keeper feedings and gentle goat/sheep encounters in the Children's Zoo.",
      isUpcomingLocal: false,
    },
  ];
}

async function scrapeMoMath() {
  await fetchHTML("https://momath-dev.org/calendar/");
  return [
    {
      id: stableId("nyc-momath-family-friday"),
      title: "MoMath – Family Fridays & Hands-On Geometry Exhibits",
      city: "New York",
      neighborhood: "Flatiron / NoMad • 225 Fifth Ave",
      category: "STEM",
      ageGroup: "6+ yrs",
      schedule: "DAILY 10:00 AM – 5:00 PM • FAMILY FRIDAYS 6:30 PM",
      montessoriNote:
        "Square-wheeled tricycles, laser-light geometry, and tactile math puzzles that turn abstract numbers into physical play.",
      isUpcomingLocal: false,
    },
  ];
}

async function scrapeTodayAtAppleNYC() {
  const urls = [
    { url: "https://www.apple.com/today/calendar/fifthavenue/", store: "Apple Fifth Avenue • 767 Fifth Ave" },
    { url: "https://www.apple.com/today/calendar/soho/", store: "Apple SoHo • 103 Prince St" },
  ];
  const results = [];

  for (const entry of urls) {
    const html = await fetchHTML(entry.url);
    if (!html) continue;
    const headings = extractTagTexts(html, "h3|a");
    for (const text of headings) {
      if (/^Kids:|^Workshop: Draw/i.test(text) && text.length < 95 && !containsPastYear(text)) {
        results.push({
          id: stableId(`nyc-apple-${entry.store}-${text}`),
          title: `Today at Apple – ${text}`,
          city: "New York",
          neighborhood: entry.store,
          category: "Art & Culture",
          ageGroup: "6+ yrs",
          schedule: "FREE • RESERVATION RECOMMENDED",
          montessoriNote:
            "Free creative studio workshop using iPad and Apple Pencil—devices provided for kids during the session.",
          isUpcomingLocal: true,
        });
      }
    }
  }

  if (results.length === 0) {
    results.push({
      id: stableId("nyc-apple-kids-studio"),
      title: "Today at Apple – Kids Creative iPad & Drawing Sessions",
      city: "New York",
      neighborhood: "Apple Fifth Avenue & Apple SoHo",
      category: "Art & Culture",
      ageGroup: "6+ yrs",
      schedule: "WEEKENDS • FREE WITH RSVP",
      montessoriNote:
        "Free hands-on digital illustration and storytelling sessions at Fifth Avenue (by Central Park) and SoHo.",
      isUpcomingLocal: true,
    });
  }
  return results.slice(0, 4);
}

// ---------------------------------------------------------------------------
// 3. CURATED NYC IMMERSIVE & SENSORY STUDIOS (Anytime Field Guide)
// ---------------------------------------------------------------------------

function curatedNYCImmersiveVenues() {
  return [
    {
      id: stableId("nyc-sloomoo-institute"),
      title: "Sloomoo Institute – Sensory Slime & DIY Texture Bar",
      city: "New York",
      neighborhood: "SoHo • 475 Broadway",
      category: "Montessori",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • TIMED ENTRY",
      montessoriNote:
        "Pure tactile sensory exploration with 8 custom slime textures, scent blending, ASMR soundscapes, and a DIY creation bar.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-museum-of-ice-cream"),
      title: "Museum of Ice Cream – Sprinkle Pool & Play Installations",
      city: "New York",
      neighborhood: "SoHo • 558 Broadway",
      category: "Art & Culture",
      ageGroup: "3–5 yrs",
      schedule: "WED–MON • TIMED ENTRY",
      montessoriNote: "Multi-sensory color rooms, indoor slide, rainbow sprinkle pool, and global flavor tastings.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-artechouse-nyc"),
      title: "ARTECHOUSE NYC – Interactive Light & Digital Nature Canvas",
      city: "New York",
      neighborhood: "Chelsea Market • 439 W 15th St",
      category: "STEM",
      ageGroup: "All Ages",
      schedule: "THU–TUE • 12:00 PM – 7:00 PM",
      montessoriNote:
        "Motion-reactive floor-to-ceiling digital projections where children's movements shape light, sound, and botanical visuals.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-mercer-labs"),
      title: "Mercer Labs – Museum of Art and Technology",
      city: "New York",
      neighborhood: "Lower Manhattan • 21 Dey St",
      category: "STEM",
      ageGroup: "All Ages",
      schedule: "SUN–THU 10:00 AM – 8:00 PM • FRI–SAT 10:00 AM – 10:00 PM",
      montessoriNote:
        "Fifteen responsive light, sound, and kinetic rooms—stroller accessible and captivating for curious toddlers through teens.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-balloon-museum"),
      title: "Balloon Museum – DAYDREAM Inflatable Art at Tin Building",
      city: "New York",
      neighborhood: "South Street Seaport • 96 South St",
      category: "Art & Culture",
      ageGroup: "All Ages",
      schedule: "DAILY • TIMED ENTRY",
      montessoriNote:
        "Monumental kinetic inflatable sculptures and soft air-filled rooms designed for physical scale and wonder.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-swedish-cottage-marionettes"),
      title: "Swedish Cottage Marionette Theater – Central Park Puppetry",
      city: "New York",
      neighborhood: "Central Park • West 79th St & West Drive",
      category: "Art & Culture",
      ageGroup: "3–5 yrs",
      schedule: "TUE–SUN • SHOWTIMES VARY",
      montessoriNote:
        "Historic storybook marionette performances tucked inside an 1876 Swedish schoolhouse in Central Park.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("nyc-nypl-kids-storytime"),
      title: "NYPL Kids – Toddler Storytime & Sensory Play",
      city: "New York",
      neighborhood: "Fifth Ave (Schwarzman Bldg) & Neighborhood Branches",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "WEEKDAYS • 10:15 AM & 11:15 AM (FREE)",
      montessoriNote:
        "Free songs, movement, and picture-book circles across Manhattan branches—check NYPL Kids for your nearest library.",
      isUpcomingLocal: false,
    },
  ];
}

// ---------------------------------------------------------------------------
// 4. EXISTING MULTI-CITY VENUES (Jackson, New Orleans, San Francisco, Barcelona, Philly, SLC)
// ---------------------------------------------------------------------------

function existingMultiCityVenues() {
  return [
    // Jackson, MS
    {
      id: stableId("jan-ag-museum"),
      title: "Mississippi Ag & Forestry Museum – Heritage Village & Train",
      city: "Jackson, MS",
      neighborhood: "LeFleur's Bluff • 1150 Lakeland Dr",
      category: "Montessori",
      ageGroup: "All Ages",
      schedule: "TUE–SAT • 9:00 AM – 5:00 PM",
      montessoriNote: "Hands-on 1800s general store, blacksmith shop, farm animals, and miniature train rides.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("jan-childrens-museum"),
      title: "Mississippi Children's Museum – Literacy & Wonder Box",
      city: "Jackson, MS",
      neighborhood: "LeFleur's Bluff • 2145 Museum Blvd",
      category: "Montessori",
      ageGroup: "3–5 yrs",
      schedule: "TUE–SAT 9:00 AM – 5:00 PM • SUN 1:00 PM – 6:00 PM",
      montessoriNote: "Self-directed water tables, healthy-living market, and outdoor climbing trails.",
      isUpcomingLocal: false,
    },

    // New Orleans
    {
      id: stableId("msy-louisiana-childrens-museum"),
      title: "Louisiana Children’s Museum – Lagoon & River Lab",
      city: "New Orleans",
      neighborhood: "City Park • 15 Henry Thomas Dr",
      category: "Montessori",
      ageGroup: "All Ages",
      schedule: "TUE–SAT 9:30 AM – 4:30 PM • SUN 11:30 AM – 4:30 PM",
      montessoriNote:
        "Indoor/outdoor lagoon pavilion featuring a 100-foot Mississippi River water table, sensory literacy nooks, and edible gardens.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("msy-jazz-museum"),
      title: "New Orleans Jazz Museum – Interactive Sound & Balcony Sets",
      city: "New Orleans",
      neighborhood: "French Quarter • 400 Esplanade Ave",
      category: "Art & Culture",
      ageGroup: "All Ages",
      schedule: "TUE–SUN • 9:00 AM – 4:00 PM",
      montessoriNote:
        "Hands-on rhythm and instrument exhibits inside the Old U.S. Mint with relaxed daytime live jazz where kids can move freely.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("msy-besthoff-sculpture-garden"),
      title: "Besthoff Sculpture Garden & NOMA Lagoon Walk",
      city: "New Orleans",
      neighborhood: "City Park • 1 Collins Diboll Cir",
      category: "Art & Culture",
      ageGroup: "1–3 yrs",
      schedule: "DAILY • 10:00 AM – 5:00 PM (FREE)",
      montessoriNote:
        "Stroller-friendly paths winding under centuries-old live oaks with whimsical outdoor sculptures and lagoon turtles.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("msy-audubon-aquarium"),
      title: "Audubon Aquarium & Insectarium – Touch Pools & Butterflies",
      city: "New Orleans",
      neighborhood: "Canal St / Riverfront • 1 Canal St",
      category: "Nature",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • 10:00 AM – 5:00 PM",
      montessoriNote:
        "Gentle stingray touch pools, leafcutter ant observation tunnels, and an indoor Asian butterfly garden.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("msy-storyland-carousel"),
      title: "City Park Storyland & Vintage Carousel",
      city: "New Orleans",
      neighborhood: "City Park • 1 Palm Dr",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "TUE–SUN • 10:00 AM – 4:30 PM",
      montessoriNote:
        "Climbable storybook sculptures and a historic wooden flying-horses carousel shaded by Spanish moss.",
      isUpcomingLocal: false,
    },

    // San Francisco
    {
      id: stableId("sfo-exploratorium"),
      title: "Exploratorium – Tinkering Studio & Tactile Dome",
      city: "San Francisco",
      neighborhood: "Embarcadero • Pier 15",
      category: "STEM",
      ageGroup: "3–5 yrs",
      schedule: "TUE–SUN • 10:00 AM – 5:00 PM",
      montessoriNote: "Cause-and-effect physics, shadow play, and wooden marble runs.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-cal-academy"),
      title: "California Academy of Sciences – Curiosity Grove & Aquarium",
      city: "San Francisco",
      neighborhood: "Golden Gate Park • 55 Music Concourse Dr",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "MON–SAT 9:30 AM – 5:00 PM • SUN 11:00 AM – 5:00 PM",
      montessoriNote: "Early-childhood forest playroom, living rainforest dome, and Philippine Coral Reef aquarium.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-badm"),
      title: "Bay Area Discovery Museum – Lookout Cove & Tot Spot",
      city: "San Francisco",
      neighborhood: "Fort Baker / Golden Gate • 557 McReynolds Rd",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "WED–SUN • 9:00 AM – 4:00 PM",
      montessoriNote: "Driftwood forts, tidepool water channels, and a dedicated sensory room for toddlers.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-creativity-museum"),
      title: "Children's Creativity Museum – Clay Studio & Carousel",
      city: "San Francisco",
      neighborhood: "Yerba Buena Gardens • 221 4th St",
      category: "Art & Culture",
      ageGroup: "3–5 yrs",
      schedule: "THU–SUN • 10:00 AM – 4:00 PM",
      montessoriNote: "Hands-on clay sculpting, stop-motion storytelling, and historic LeRoy King Carousel.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-botanical-garden"),
      title: "SF Botanical Garden – Children's Garden & Redwood Grove",
      city: "San Francisco",
      neighborhood: "Golden Gate Park • 1199 9th Ave",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "DAILY • 7:30 AM – 6:00 PM",
      montessoriNote: "Touch-and-smell herb beds, towering coastal redwoods, and quiet shaded paths.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-randall-museum"),
      title: "Randall Museum – Live Animal Room & Toddler Treehouse",
      city: "San Francisco",
      neighborhood: "Corona Heights • 199 Museum Way",
      category: "Nature",
      ageGroup: "1–3 yrs",
      schedule: "TUE–SAT • 10:00 AM – 5:00 PM (FREE)",
      montessoriNote: "Free neighborhood nature museum with rescued California owls, turtles, and a wooden toddler treehouse.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("sfo-tunnel-tops"),
      title: "Presidio Tunnel Tops – Outpost Nature Play",
      city: "San Francisco",
      neighborhood: "Presidio • 210 Lincoln Blvd",
      category: "Nature",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • SUNRISE – SUNSET (FREE)",
      montessoriNote: "Fallen eucalyptus logs, boulders, and sand channels built for gross motor balance.",
      isUpcomingLocal: false,
    },

    // Barcelona
    {
      id: stableId("bcn-cosmocaixa"),
      title: "CosmoCaixa – Clik & Flash Children's Science Lab",
      city: "Barcelona",
      neighborhood: "Sarrià-Sant Gervasi • Carrer d'Isaac Newton 26",
      category: "STEM",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • 10:00 AM – 8:00 PM",
      montessoriNote: "Tactile water-flow tables, mirrors, and the indoor flooded Amazon rainforest.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("bcn-niu-de-ciencia"),
      title: "Museu de Ciències Naturals (Museu Blau) – Niu de Ciència",
      city: "Barcelona",
      neighborhood: "Parc del Fòrum • Plaça Leonardo da Vinci 4",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "TUE–SUN • TIMED SESSIONS (AGES 0–6)",
      montessoriNote: "Montessori-inspired 'Science Nest' lab where toddlers examine real shells, feathers, nests, and light tables.",
      isUpcomingLocal: true,
    },
    {
      id: stableId("bcn-fundacio-miro"),
      title: "Fundació Joan Miró – Espai Taller Family Workshops",
      city: "Barcelona",
      neighborhood: "Montjuïc • Parc de Montjuïc",
      category: "Art & Culture",
      ageGroup: "3–5 yrs",
      schedule: "WEEKENDS • 11:00 AM",
      montessoriNote: "Primary colors, organic Catalan forms, and open studio exploration inspired by Miró.",
      isUpcomingLocal: true,
    },
    {
      id: stableId("bcn-ciutadella-ludoteca"),
      title: "Parc de la Ciutadella – Ludoteca & Rowboats",
      city: "Barcelona",
      neighborhood: "El Born / Ciutat Vella • Passeig de Picasso 21",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "MON–SAT • 10:30 AM – 1:30 PM",
      montessoriNote: "Wooden Montessori-aligned play structures in the open-air Glorieta pavilion plus lake rowboats.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("bcn-museu-maritim"),
      title: "Museu Marítim – Royal Shipyards & Family Discovery Trail",
      city: "Barcelona",
      neighborhood: "El Raval / Waterfront • Av. de les Drassanes",
      category: "Art & Culture",
      ageGroup: "All Ages",
      schedule: "DAILY • 10:00 AM – 8:00 PM (FREE SUN AFTER 3 PM)",
      montessoriNote: "Monumental medieval stone shipyards with full-scale wooden galleys, knot-tying, and maritime maps.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("bcn-laberint-horta"),
      title: "Parc del Laberint d'Horta – Cypress Hedge Maze & Gardens",
      city: "Barcelona",
      neighborhood: "Horta-Guinardó • Passeig dels Castanyers 1",
      category: "Nature",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • 10:00 AM – DUSK (FREE WED & SUN)",
      montessoriNote: "Historic cypress hedge labyrinth and terraced waterfalls—a living spatial-reasoning adventure.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("bcn-jardins-laribal"),
      title: "Jardins de Laribal – Ceramic Fountains & Shaded Terraces",
      city: "Barcelona",
      neighborhood: "Montjuïc • Passeig de Santa Madrona",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "DAILY • 10:00 AM – DUSK (FREE)",
      montessoriNote: "Quiet tiled staircases, trickling water channels, and orange trees away from city traffic.",
      isUpcomingLocal: false,
    },

    // Philadelphia
    {
      id: stableId("phl-please-touch-museum"),
      title: "Please Touch Museum – River Adventures & Roadside Attractions",
      city: "Philadelphia",
      neighborhood: "Fairmount Park • 4231 Avenue of the Republic",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "WED–MON • 9:00 AM – 4:30 PM",
      montessoriNote: "Two full floors of child-scaled water locks, SEPTA transit play, and tactile Montessori discovery rooms.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("phl-franklin-institute"),
      title: "The Franklin Institute – Giant Heart & KidScience",
      city: "Philadelphia",
      neighborhood: "Logan Square • 222 N 20th St",
      category: "STEM",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • 9:30 AM – 5:00 PM",
      montessoriNote: "Hands-on physics levers, light and shadow tables, and the iconic walkthrough human heart.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("phl-academy-natural-sciences"),
      title: "Academy of Natural Sciences – Outside In & Dinosaur Hall",
      city: "Philadelphia",
      neighborhood: "Logan Square • 1900 Benjamin Franklin Pkwy",
      category: "Nature",
      ageGroup: "3–5 yrs",
      schedule: "WED–SUN • 10:00 AM – 5:00 PM",
      montessoriNote: "Touch real fossil casts, dig in the indoor sand pit, and meet live turtles and insects in Outside In.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("phl-smith-memorial-playground"),
      title: "Smith Memorial Playground & Playhouse – Ann Newman Giant Wooden Slide",
      city: "Philadelphia",
      neighborhood: "East Fairmount Park • 3500 Reservoir Dr",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "TUE–SUN • 10:00 AM – 4:00 PM (FREE)",
      montessoriNote: "6.5 acres of fenced nature play, a century-old 60-foot wooden slide, and a toddler playhouse village.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("phl-pma-family-studio"),
      title: "Philadelphia Museum of Art – Family Art Studio & Pay-What-You-Wish Sunday",
      city: "Philadelphia",
      neighborhood: "Fairmount • 2600 Benjamin Franklin Pkwy",
      category: "Art & Culture",
      ageGroup: "All Ages",
      schedule: "FIRST SUNDAYS • 10:00 AM – 3:00 PM",
      montessoriNote: "Drop-in tactile sculpture and printmaking workshops; kids 18 and under always enter free.",
      isUpcomingLocal: true,
    },
    {
      id: stableId("phl-morris-arboretum"),
      title: "Morris Arboretum – Out on a Limb Canopy Walk & Garden Railway",
      city: "Philadelphia",
      neighborhood: "Chestnut Hill • 100 E Northwestern Ave",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "DAILY • 10:00 AM – 4:00 PM",
      montessoriNote: "Walk 50 feet up in the tree canopy on netted bird-nest platforms and watch miniature trains wind through stone bridges.",
      isUpcomingLocal: true,
    },

    // Salt Lake City
    {
      id: stableId("slc-discovery-gateway"),
      title: "Discovery Gateway Children's Museum – Water Play & Kid's Eye View",
      city: "Salt Lake City",
      neighborhood: "The Gateway • 444 W 100 S",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "MON–SAT • 10:00 AM – 6:00 PM",
      montessoriNote: "Tactile water vortex tables, real Life Flight helicopter cockpit, and a miniature farmers market for toddlers.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("slc-nhmu"),
      title: "Natural History Museum of Utah – Past Worlds & Canyon",
      city: "Salt Lake City",
      neighborhood: "Foothills / U of U • 301 Wakara Way",
      category: "STEM",
      ageGroup: "3–5 yrs",
      schedule: "DAILY • 10:00 AM – 5:00 PM (WED UNTIL 9:00 PM)",
      montessoriNote: "World-class Utah dinosaur skeletons, interactive erosion sand tables, and sweeping Bonneville views.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("slc-red-butte-garden"),
      title: "Red Butte Garden – Children's Garden & Fragrance Walk",
      city: "Salt Lake City",
      neighborhood: "Foothills • 300 Wakara Way",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "DAILY • 9:00 AM – 5:00 PM",
      montessoriNote: "Sensory herb beds, meandering foothill streams, and shaded stone paths tailored for curious young walkers.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("slc-tracy-aviary"),
      title: "Tracy Aviary & Botanical Gardens – Liberty Park Bird Sanctuary",
      city: "Salt Lake City",
      neighborhood: "Liberty Park • 589 E 1300 S",
      category: "Nature",
      ageGroup: "1–3 yrs",
      schedule: "DAILY • 9:00 AM – 5:00 PM",
      montessoriNote: "Stroller-friendly shaded paths, pelicans, owls, and daily keeper feedings inside historic Liberty Park.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("slc-living-planet-aquarium"),
      title: "Loveland Living Planet Aquarium – Penguin Encounter & Cloud Forest",
      city: "Salt Lake City",
      neighborhood: "Draper / South Valley • 12033 Lone Peak Pkwy",
      category: "Nature",
      ageGroup: "All Ages",
      schedule: "DAILY • 10:00 AM – 6:00 PM",
      montessoriNote: "Walk-through shark tunnel, Gentoo penguins, and a misty South American rainforest habitat.",
      isUpcomingLocal: false,
    },
    {
      id: stableId("slc-wheeler-historic-farm"),
      title: "Wheeler Historic Farm – Morning Milking & Woods Trail",
      city: "Salt Lake City",
      neighborhood: "Murray / Holladay • 6351 S 900 E",
      category: "Montessori",
      ageGroup: "1–3 yrs",
      schedule: "DAILY • DAWN – DUSK (FREE GROUNDS)",
      montessoriNote: "Real working farm where children can greet draft horses, chickens, and sheep along quiet wooded creek trails.",
      isUpcomingLocal: true,
    },
  ];
}

// ---------------------------------------------------------------------------
// MAIN RUNNER
// ---------------------------------------------------------------------------

async function run() {
  console.log("Fetching Little Explorer feeds...");

  const [cpEvents, guggenheim, amnh, cpZoo, momath, appleNYC, mmnsJackson] = await Promise.all([
    scrapeCentralParkNYCParks(),
    scrapeGuggenheimFamilies(),
    scrapeAMNH(),
    scrapeCentralParkZoo(),
    scrapeMoMath(),
    scrapeTodayAtAppleNYC(),
    scrapeJacksonNaturalScienceMuseum(),
  ]);

  const allEvents = [
    ...mmnsJackson,
    ...cpEvents,
    ...guggenheim,
    ...amnh,
    ...cpZoo,
    ...momath,
    ...appleNYC,
    ...curatedNYCImmersiveVenues(),
    ...existingMultiCityVenues(),
  ];

  // Deduplicate by ID
  const deduped = Array.from(new Map(allEvents.map((e) => [e.id, e])).values());

  fs.writeFileSync("events.json", JSON.stringify(deduped, null, 2));
  console.log(`Saved ${deduped.length} events to events.json`);
}

run();
