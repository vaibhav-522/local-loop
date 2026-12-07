/**
 * Repeatable seed for LocalLoop (spec §17).
 * Run: npm run db:seed  (safe to re-run — everything upserts by unique keys)
 *
 * Demo credentials are DEVELOPMENT ONLY and documented in README.md.
 * All payment records are explicitly SIMULATED — no real money anywhere.
 */
try {
  process.loadEnvFile(); // no extra deps; Prisma CLI v7 does not auto-load .env
} catch {
  /* .env missing → prisma adapter will fail with DATABASE_URL error */
}

import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { calculateOrderPrice, DEFAULT_FEE_CONFIG } from '../src/modules/bookings/pricing';

const DAY = 86_400_000;

/** Date N days from now at HH:MM IST (+05:30). */
function at(daysFromNow: number, time: string): Date {
  const d = new Date(Date.now() + daysFromNow * DAY);
  const ymd = d.toISOString().slice(0, 10);
  return new Date(`${ymd}T${time}:00+05:30`);
}

const CANCELLATION_POLICY =
  'Full refund if you cancel at least 24 hours before the event starts. ' +
  'Cancellations inside 24 hours are not eligible for a refund. ' +
  'The organiser may cancel due to weather or unavoidable issues, in which case you receive a full simulated refund.';

// ------------------------------ accounts ------------------------------

const DEMO_PASSWORD = 'Password123!'; // dev-only, documented in README

const ACCOUNTS = [
  { name: 'Ishita Rao', email: 'admin@localloop.test', role: 'ADMIN' as const },
  { name: 'Aarav Mehta', email: 'organizer@localloop.test', role: 'ORGANIZER' as const },
  { name: 'Zoya Kapoor', email: 'organizer2@localloop.test', role: 'ORGANIZER' as const },
  { name: 'Rahul Verma', email: 'customer1@localloop.test', role: 'CUSTOMER' as const },
  { name: 'Sana Khan', email: 'customer2@localloop.test', role: 'CUSTOMER' as const },
  { name: 'Dev Patel', email: 'customer3@localloop.test', role: 'CUSTOMER' as const },
  { name: 'Meera Iyer', email: 'customer4@localloop.test', role: 'CUSTOMER' as const },
  { name: 'Karan Joshi', email: 'customer5@localloop.test', role: 'CUSTOMER' as const },
];

// ------------------------------ categories ------------------------------

const CATEGORIES = [
  { name: 'Live Music', slug: 'live-music', description: 'Gigs, festivals and live performances.' },
  { name: 'Comedy', slug: 'comedy', description: 'Stand-up, open mics and improv nights.' },
  { name: 'Food & Drink', slug: 'food-drink', description: 'Food festivals, tastings and culinary walks.' },
  { name: 'Art & Workshops', slug: 'art-workshops', description: 'Hands-on workshops, art labs and maker sessions.' },
  { name: 'Networking', slug: 'networking', description: 'Mixers, summits and professional meetups.' },
  { name: 'College & Campus', slug: 'college-campus', description: 'Campus fests, club nights and student meetups.' },
  { name: 'Sports & Fitness', slug: 'sports-fitness', description: 'Runs, yoga, matches and fitness sessions.' },
  { name: 'Film & Theatre', slug: 'film-theatre', description: 'Screenings, plays and performing arts.' },
  { name: 'Nightlife & Parties', slug: 'nightlife-parties', description: 'Trivia nights, raves and after-dark events.' },
];

// ------------------------------ events ------------------------------

interface TicketSeed {
  name: string;
  priceMinor: number;
  inventory: number;
  minPerOrder?: number;
  maxPerOrder?: number;
  salesStartDaysAgo?: number;
}

interface EventSeed {
  slug: string;
  title: string;
  category: string;
  organizer: string;
  city: string;
  venue: string;
  address: string;
  postalCode?: string;
  start: Date;
  end: Date;
  summary: string;
  description: string;
  status?: 'DRAFT' | 'SUBMITTED' | 'PUBLISHED' | 'REJECTED';
  featured?: boolean;
  rejectionReason?: string;
  ageRestriction?: string;
  accessibility?: string;
  tickets: TicketSeed[];
}



const EVENTS: EventSeed[] = [
  {
    slug: 'monsoon-music-fest-2026',
    title: 'Monsoon Music Fest 2026',
    category: 'live-music',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Viman Nagar Open Grounds',
    address: 'Near Viman Nagar Square, Pune, Maharashtra 411014',
    postalCode: '411014',
    start: at(14, '17:00'),
    end: at(14, '23:00'),
    summary: 'Six indie acts, one rain-washed evening of live music in the heart of Pune.',
    description:
      'Monsoon Music Fest brings together six of the city’s most beloved indie acts for an open-air evening of live music. ' +
      'Expect alt-rock, electronica and a surprise guest set as the first monsoon clouds roll in. Food trucks, warm chai ' +
      'stalls and a covered dance floor keep the night going rain or shine. Gates open at 5:00 pm; carry a light rain jacket.',
    featured: true,
    tickets: [
      { name: 'Early Bird', priceMinor: 49900, inventory: 40, salesStartDaysAgo: 10 },
      { name: 'General Admission', priceMinor: 79900, inventory: 150 },
      { name: 'VIP', priceMinor: 149900, inventory: 25, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'comedy-chaos-night',
    title: 'Comedy Chaos Night',
    category: 'comedy',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'The Canvas Laugh Room',
    address: '2nd Floor, Linking Road, Bandra West, Mumbai 400050',
    postalCode: '400050',
    start: at(7, '20:00'),
    end: at(7, '23:00'),
    summary: 'Four headliners and an open mic compete for your loudest laugh of the month.',
    description:
      'Comedy Chaos Night packs four headliners, one chaotic open mic and ahost with zero chill into a single room. ' +
      'Sets cover everything from terrible dating apps to even worse family WhatsApp groups. Arrive by 7:45 pm to grab ' +
      'a table seat — the front two rows are audibly risky.',
    ageRestriction: '16+ (valid ID required at entry)',
    accessibility: 'Step-free entrance, accessible restrooms, front-row space for wheelchair users.',
    tickets: [
      { name: 'General Admission', priceMinor: 39900, inventory: 80 },
      { name: 'Front Row', priceMinor: 69900, inventory: 20, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'pune-street-food-carnival',
    title: 'Pune Street Food Carnival',
    category: 'food-drink',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'FC Road Promenade',
    address: 'Fergusson College Road, Shivajinagar, Pune 411005',
    postalCode: '411005',
    start: at(22, '16:00'),
    end: at(22, '22:00'),
    summary: 'Forty stalls of misal, momos and malpua along one very hungry road.',
    description:
      'The Pune Street Food Carnival takes over FC Road with forty stalls serving everything from fiery misal pav to ' +
      'late-night momos, kulfi and fresh sugarcane juice. Live acoustic sets play between tastings, and the Tasting Pack ' +
      'gets you six signature plates without queueing. Vegetarian and Jain options clearly marked at every stall.',
    featured: true,
    tickets: [
      { name: 'Foodie Pass', priceMinor: 29900, inventory: 200 },
      { name: 'Tasting Pack', priceMinor: 59900, inventory: 60, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'abstract-art-lab',
    title: 'Abstract Art Lab',
    category: 'art-workshops',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Kala Studio, Baner',
    address: 'Lane 5, Baner Road, Pune 411045',
    postalCode: '411045',
    start: at(1, '10:00'),
    end: at(1, '13:00'),
    summary: 'A three-hour acrylic workshop for absolute beginners — all materials included.',
    description:
      'Abstract Art Lab is a hands-on three-hour session where beginners learn colour theory, palette-knife texture and ' +
      'big loose composition. Every seat includes canvas, acrylics, brushes and aprons; take your finished piece home the ' +
      'same day. No drawing experience needed — the only rule is to make something you have never made before.',
    accessibility: 'Ground-floor studio, lift access, seated workstations available.',
    tickets: [{ name: 'Workshop Seat', priceMinor: 120000, inventory: 16, maxPerOrder: 4 }],
  },
  {
    slug: 'founders-funders-mixer',
    title: 'Founders & Funders Mixer',
    category: 'networking',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'The Bayview Terrace',
    address: 'Worli Sea Face, Worli, Mumbai 400030',
    postalCode: '400030',
    start: at(5, '18:30'),
    end: at(5, '21:30'),
    summary: 'An unhurried evening mixer for early-stage founders and the people who fund them.',
    description:
      'Founders & Funders Mixer puts thirty early-stage founders in one room with angels, seed funds and operators. ' +
      'The format is deliberately unstructured: structured introductions in the first hour, then terrace conversations ' +
      'with a skyline view. Bring business cards or QR codes; the guest list is curated so every conversation is useful.',
    tickets: [
      { name: 'General Admission', priceMinor: 99900, inventory: 60 },
      { name: 'Founder Pass', priceMinor: 49900, inventory: 30 },
    ],
  },
  {
    slug: 'campus-cult-night',
    title: 'Campus Cult Night',
    category: 'college-campus',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Symbiosis Open Amphitheatre',
    address: 'Viman Nagar, Pune 411014',
    postalCode: '411014',
    start: at(16, '17:00'),
    end: at(16, '22:00'),
    summary: 'Free entry to an inter-college night of bands, dance circles and street theatre.',
    description:
      'Campus Cult Night is the biggest free gathering of the college season — inter-college bands, dance circles, ' +
      'street theatre and a closing DJ set under the amphitheatre lights. Entry is free, but the backstage Band Pass ' +
      'gets you soundcheck access and the performer meet-and-greet.',
    tickets: [
      { name: 'Entry Pass', priceMinor: 0, inventory: 300 },
      { name: 'Band Pass', priceMinor: 0, inventory: 25, maxPerOrder: 2 },
    ],
  },
  {
    slug: 'sunset-yoga-by-the-sea',
    title: 'Sunset Yoga by the Sea',
    category: 'sports-fitness',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Juhu Beach Deck',
    address: 'Juhu Tara Road, Juhu, Mumbai 400049',
    postalCode: '400049',
    start: at(2, '17:30'),
    end: at(2, '19:00'),
    summary: 'A slow vinyasa flow timed exactly to sunset, mats provided.',
    description:
      'Sunset Yoga by the Sea is a gentle 90-minute vinyasa flow on a private deck facing the water, paced so the ' +
      'final savasana lands exactly at sunset. Mats, straps and cold towels are provided; first-timers are welcome. ' +
      'Please arrive fifteen minutes early — the gate closes once the session begins.',
    accessibility: 'Beach ramp access, mats with extra support on request.',
    tickets: [
      { name: 'Sunset Mat', priceMinor: 49900, inventory: 45 },
      { name: 'Observer', priceMinor: 19900, inventory: 20 },
    ],
  },
  {
    slug: 'indie-film-screening',
    title: 'Indie Film Screening: “Rear Window”',
    category: 'film-theatre',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'NFAI Experimental Hall',
    address: 'Tilak Road, Shukrawar Peth, Pune 411030',
    postalCode: '411030',
    start: at(8, '19:00'),
    end: at(8, '22:00'),
    summary: 'A restored 35mm classic with a pre-screening talk by a film critic.',
    description:
      'Settle into the NFAI Experimental Hall for a restored screening of a cinema classic, introduced by a film critic ' +
      'who unpacks its famous blocked-space storytelling. The ticket includes the 30-minute pre-screening talk and a ' +
      'printed programme note. Students get a discounted rate — carry a valid college ID.',
    tickets: [
      { name: 'Standard', priceMinor: 24900, inventory: 70 },
      { name: 'Student', priceMinor: 14990, inventory: 25, maxPerOrder: 3 },
    ],
  },
  {
    slug: 'bollywood-trivia-night',
    title: 'Bollywood Trivia Night',
    category: 'nightlife-parties',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'The Tap House, Lower Parel',
    address: 'Senapati Bapat Marg, Lower Parel, Mumbai 400013',
    postalCode: '400013',
    start: at(13, '20:00'),
    end: at(13, '23:30'),
    summary: 'Six rounds of film trivia, Bollywood karaoke and a prize for the smuggest team.',
    description:
      'Bollywood Trivia Night tests everything from 90s playback lyrics to the props that made iconic songs iconic. ' +
      'Six rounds, one karaoke interlude and a hamper for the team that argues the loudest and answers the fastest. ' +
      'Come as a squad — the Team Entry seats a table of four with a reserved booth.',
    tickets: [
      { name: 'Team Entry (4 pax)', priceMinor: 159900, inventory: 20, maxPerOrder: 4 },
      { name: 'Solo Entry', priceMinor: 49900, inventory: 40 },
    ],
  },
  {
    slug: 'mahalaxmi-10k-run',
    title: 'Mahalaxmi 10K Run',
    category: 'sports-fitness',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Mahalaxmi Racecourse Gate 3',
    address: 'Mhatre Bridge, Mahalaxmi, Mumbai 400023',
    postalCode: '400023',
    start: at(23, '06:00'),
    end: at(23, '09:00'),
    summary: 'A timed 10K through the city’s coolest morning loop, with pacers for every pace.',
    description:
      'The Mahalaxmi 10K Run loops the racecourse and sea link approach at the coolest hour of the day. Timed chips are ' +
      'issued at bib pickup, pacer groups cover 55-, 65- and 75-minute targets, and hydration stations sit every 2.5 km. ' +
      'The Pro Timed category includes a pace card and post-race physio station.',
    tickets: [
      { name: 'Early Bird', priceMinor: 59900, inventory: 100, salesStartDaysAgo: 20 },
      { name: 'Regular', priceMinor: 79900, inventory: 150 },
      { name: 'Pro Timed', priceMinor: 129900, inventory: 40 },
    ],
  },
  {
    slug: 'ceramics-for-beginners',
    title: 'Ceramics for Beginners',
    category: 'art-workshops',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Clay House, Kothrud',
    address: 'Paud Road, Kothrud, Pune 411038',
    postalCode: '411038',
    start: at(9, '11:00'),
    end: at(9, '14:00'),
    summary: 'Throw your first bowl on the wheel — clay, firing and tea included.',
    description:
      'Ceramics for Beginners is a small-group wheel session where you centre clay, pull walls and throw your first bowl. ' +
      'All clay, tools and firing are included — pick your glazed piece up two weeks later. Twelve seats only, so the ' +
      'instructor can give everyone proper hands-on time.',
    accessibility: 'Wheel-height stations and grip aids available on request.',
    tickets: [{ name: 'Studio Seat', priceMinor: 149900, inventory: 12, maxPerOrder: 2 }],
  },
  {
    slug: 'pune-tech-summit-2026',
    title: 'Pune Tech Summit 2026',
    category: 'networking',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'JW Marriott, Senapati Bapat Road',
    address: 'Senapati Bapat Road, Pune 411053',
    postalCode: '411053',
    start: at(50, '09:00'),
    end: at(50, '18:00'),
    summary: 'A full-day summit on AI, platform engineering and building products that last.',
    description:
      'Pune Tech Summit 2026 gathers engineering leaders, open-source maintainers and product teams for a full day of ' +
      'talks, panels and hallway conversations. Tracks cover AI-assisted development, platform reliability and scaling ' +
      'teams. The Super Early Bird rate includes lunch and the evening networking hour.',
    featured: true,
    accessibility: 'Step-free venue, hearing loop in the main hall, live captioning on all stages.',
    tickets: [
      { name: 'Super Early Bird', priceMinor: 199900, inventory: 50, salesStartDaysAgo: 15 },
      { name: 'Conference Pass', priceMinor: 299900, inventory: 200 },
      { name: 'VIP All-Access', priceMinor: 599900, inventory: 30, maxPerOrder: 3 },
    ],
  },
  {
    slug: 'standup-open-mic-night',
    title: 'Stand-Up Open Mic Night',
    category: 'comedy',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'The Horn OK Please Cafe',
    address: 'North Main Road, Koregaon Park, Pune 411001',
    postalCode: '411001',
    start: at(4, '20:30'),
    end: at(4, '23:00'),
    summary: 'Twelve brave new comics, five minutes each, one very honest room.',
    description:
      'Stand-Up Open Mic Night gives twelve new comics five minutes each in front of a kind-but-honest room. Half the ' +
      'bill is decided by lottery, so no two nights look alike. Entry is a steal at ₹99 — arrive early for the good ' +
      'seats and order something from the kitchen.',
    tickets: [{ name: 'General Admission', priceMinor: 9900, inventory: 100 }],
  },
  {
    slug: 'jazz-by-the-bay',
    title: 'Jazz by the Bay',
    category: 'live-music',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Sji Pavilion, Ballard Estate',
    address: 'Shahid Bhagat Singh Road, Fort, Mumbai 400001',
    postalCode: '400001',
    start: at(21, '19:30'),
    end: at(21, '22:30'),
    summary: 'A five-piece jazz ensemble, a harbour breeze and tables of four.',
    description:
      'Jazz by the Bay brings a five-piece ensemble to a open-air pavilion overlooking the harbour for an evening of ' +
      'standards, bossa nova and a couple of originals. Tables of four sit closest to the stage; the Front Row Table ' +
      'is literally the best seat in the house — only one available.',
    tickets: [
      { name: 'General Admission', priceMinor: 89900, inventory: 120 },
      { name: 'VIP Table', priceMinor: 199900, inventory: 30, maxPerOrder: 4 },
      { name: 'Front Row Table', priceMinor: 249900, inventory: 1, maxPerOrder: 1 },
    ],
  },
  {
    slug: 'diwali-food-walk',
    title: 'Diwali Food Walk',
    category: 'food-drink',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Starts at Dadar Flower Market',
    address: 'Shivaji Park, Dadar West, Mumbai 400028',
    postalCode: '400028',
    start: at(11, '17:00'),
    end: at(11, '21:00'),
    summary: 'Four hours of festive grazing through Dadar’s brightest Diwali lanes.',
    description:
      'The Diwali Food Walk winds through Dadar’s lantern-lit lanes with six food stops, a rangoli demonstration and a ' +
      'guide who knows every stall owner by name. Expect faral, puran poli, kebabs and something sweet you cannot ' +
      'pronounce. The Family Pack covers four people with a shared tasting board at every stop.',
    tickets: [
      { name: 'Walk Ticket', priceMinor: 79900, inventory: 80 },
      { name: 'Family Pack', priceMinor: 249900, inventory: 20, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'kathak-fusion-evening',
    title: 'Kathak Fusion Evening',
    category: 'film-theatre',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Bal Gandharva Rang Mandir',
    address: 'Shivajinagar, Pune 411005',
    postalCode: '411005',
    start: at(28, '18:00'),
    end: at(28, '21:00'),
    summary: 'Classical Kathak reworked with live electronic sound and projection art.',
    description:
      'Kathak Fusion Evening pairs a nationally acclaimed Kathak soloist with a live electronic score and projection art ' +
      'mapped to the stage. The 110-minute programme includes one interval. Gallery seating is unreserved; Front Row ' +
      'seats include a printed programme and post-show meet with the artist.',
    tickets: [
      { name: 'Gallery', priceMinor: 59900, inventory: 90 },
      { name: 'Front Row', priceMinor: 119900, inventory: 30, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'bandra-night-market',
    title: 'Bandra Night Market',
    category: 'food-drink',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Carter Road Promenade',
    address: 'Carter Road, Bandra West, Mumbai 400050',
    postalCode: '400050',
    start: at(29, '18:00'),
    end: at(29, '23:00'),
    summary: 'Sea-facing night market with craft stalls, grills and a live bossa set.',
    description:
      'Bandra Night Market lines Carter Road with thirty craft stalls, charcoal grills and a small stage for live bossa ' +
      'nova. Entry is free-flow, but the Taster Bundle gets you five signature plates from the market’s best vendors ' +
      'without waiting in the queues. Dogs on leads very welcome.',
    tickets: [
      { name: 'Entry', priceMinor: 49900, inventory: 250 },
      { name: 'Taster Bundle', priceMinor: 99900, inventory: 50, maxPerOrder: 4 },
    ],
  },
  {
    slug: 'pune-book-swap-meet',
    title: 'Pune Book Swap Meet',
    category: 'art-workshops',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Pagdandi Books Chai Bar',
    address: 'Baner Road, Baner, Pune 411045',
    postalCode: '411045',
    start: at(35, '10:00'),
    end: at(35, '16:00'),
    summary: 'Bring three books, leave with three different ones — plus chai all day.',
    description:
      'The Pune Book Swap Meet is a free, unhurried day of trading shelves: bring up to three books you have finished, ' +
      'swap them for three you have not, and stay for as much chai as you like. Author corner at noon, quiet reading ' +
      'nook all afternoon. Reader Pass keeps the swap tables uncrowded.',
    tickets: [{ name: 'Reader Pass', priceMinor: 0, inventory: 150 }],
  },
  {
    slug: 'startup-pitch-night',
    title: 'Startup Pitch Night',
    category: 'networking',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'WeWork Enam Sambhav',
    address: 'Curry Road, Lower Parel, Mumbai 400013',
    postalCode: '400013',
    start: at(45, '18:00'),
    end: at(45, '21:00'),
    summary: 'Eight early-stage teams pitch for six minutes each — audience votes the winner.',
    description:
      'Startup Pitch Night gives eight early-stage teams six minutes on stage and four minutes of hard questions from ' +
      'the panel. The audience vote decides the wildcard winner, who returns to the next edition’s headline slot. ' +
      'Submitted for platform review — approval pending.',
    status: 'SUBMITTED',
    tickets: [{ name: 'Audience', priceMinor: 69900, inventory: 80 }],
  },
  {
    slug: 'neon-rave-after-dark',
    title: 'Neon Rave After Dark',
    category: 'nightlife-parties',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'Warehouse 47',
    address: 'Moshi, Pune 412105',
    postalCode: '412105',
    start: at(26, '21:00'),
    end: at(27, '02:00'),
    summary: 'A warehouse rave with three DJs, laser rigs and a strict no-phones floor.',
    description:
      'Neon Rave After Dark takes over a warehouse with three DJs, a full laser rig and a cloakroom-only phone policy. ' +
      'Doors at 9 pm, peak set after midnight. Eighteen-plus with valid ID. Submitted for platform review.',
    status: 'REJECTED',
    rejectionReason:
      'Venue capacity certificate and noise-clearance document missing. Upload both to the event page and resubmit.',
    ageRestriction: '18+ (valid government ID required)',
    tickets: [{ name: 'Guest List', priceMinor: 99900, inventory: 200 }],
  },
  {
    slug: 'q1-founders-brunch',
    title: 'Q1 Founders Brunch',
    category: 'networking',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'The Orchid Hotel Terrace',
    address: 'Balewadi, Pune 411045',
    postalCode: '411045',
    start: at(43, '10:00'),
    end: at(43, '13:00'),
    summary: 'Draft: an unhurried brunch for founders to set the quarter’s tone.',
    description:
      'Q1 Founders Brunch is a draft event — a relaxed morning for founders to share one win, one block and one ask ' +
      'over a long table. Still being configured by the organiser before submission.',
    status: 'DRAFT',
    tickets: [{ name: 'Seat', priceMinor: 149900, inventory: 40 }],
  },
  {
    slug: 'git-your-first-commit',
    title: 'Git Your First Commit',
    category: 'college-campus',
    organizer: 'organizer@localloop.test',
    city: 'Pune',
    venue: 'COEP Tech Campus, Lab 4',
    address: 'Wellesley Road, Shivajinagar, Pune 411005',
    postalCode: '411005',
    start: at(-14, '15:00'),
    end: at(-14, '18:00'),
    summary: 'A free three-hour git & GitHub clinic for students who have never committed.',
    description:
      'Git Your First Commit was a free three-hour clinic covering repos, branches, pull requests and fixing your first ' +
      'merge conflict without panic. Laptops required; mentors circulate for one-on-one help. This edition has already ' +
      'happened — browse the event page for the follow-up session.',
    tickets: [{ name: 'Seat', priceMinor: 0, inventory: 40 }],
  },
  {
    slug: 'street-food-night-walk',
    title: 'Street Food Night Walk',
    category: 'food-drink',
    organizer: 'organizer2@localloop.test',
    city: 'Mumbai',
    venue: 'Start at Marine Drive Pavilion',
    address: 'Marine Drive, Churchgate, Mumbai 400020',
    postalCode: '400020',
    start: at(-10, '18:00'),
    end: at(-10, '21:00'),
    summary: 'A past walk along Marine Drive with five snack stops and a guide who knows every vendor.',
    description:
      'The Street Food Night Walk traced Marine Drive with five snack stops — bhel, pav, kulfis and a final sweet — ' +
      'and stories from a guide who has known the vendors for a decade. This edition has already happened; the next ' +
      'one gets announced on this page.',
    tickets: [{ name: 'Walk', priceMinor: 69900, inventory: 60 }],
  },
];

// ------------------------------ bookings ------------------------------

interface BookingSeed {
  reference: string;
  eventSlug: string;
  user: string;
  items: { ticket: string; qty: number }[];
  status: 'CONFIRMED' | 'CANCELLED' | 'FAILED' | 'AWAITING_PAYMENT';
  createdAtDaysAgo: number;
  cancelReason?: string;
  failureReason?: string;
  holdMinutes?: number;
  history: {
    to: 'AWAITING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'FAILED';
    daysAgo?: number;
    reason?: string;
  }[];
}

const BOOKINGS: BookingSeed[] = [
  {
    reference: 'LL-SEED-C1A7',
    eventSlug: 'comedy-chaos-night',
    user: 'customer1@localloop.test',
    items: [{ ticket: 'General Admission', qty: 2 }],
    status: 'CONFIRMED',
    createdAtDaysAgo: 3,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 3 },
      { to: 'CONFIRMED', daysAgo: 3 },
    ],
  },
  {
    reference: 'LL-SEED-M4B2',
    eventSlug: 'monsoon-music-fest-2026',
    user: 'customer1@localloop.test',
    items: [{ ticket: 'VIP', qty: 1 }],
    status: 'CONFIRMED',
    createdAtDaysAgo: 2,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 2 },
      { to: 'CONFIRMED', daysAgo: 2 },
    ],
  },
  {
    reference: 'LL-SEED-D9K3',
    eventSlug: 'diwali-food-walk',
    user: 'customer2@localloop.test',
    items: [{ ticket: 'Walk Ticket', qty: 2 }],
    status: 'CONFIRMED',
    createdAtDaysAgo: 4,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 4 },
      { to: 'CONFIRMED', daysAgo: 4 },
    ],
  },
  {
    reference: 'LL-SEED-X2P8',
    eventSlug: 'pune-street-food-carnival',
    user: 'customer2@localloop.test',
    items: [{ ticket: 'Foodie Pass', qty: 2 }],
    status: 'CANCELLED',
    createdAtDaysAgo: 6,
    cancelReason: 'Travel plans changed — cancelling within the eligible window.',
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 6 },
      { to: 'CONFIRMED', daysAgo: 6 },
      { to: 'CANCELLED', daysAgo: 1, reason: 'Customer request: travel plans changed' },
    ],
  },
  {
    reference: 'LL-SEED-F6T1',
    eventSlug: 'bollywood-trivia-night',
    user: 'customer3@localloop.test',
    items: [{ ticket: 'Team Entry (4 pax)', qty: 1 }],
    status: 'FAILED',
    createdAtDaysAgo: 1,
    failureReason: 'Simulated bank declined the payment (test outcome: FAILURE)',
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 1 },
      { to: 'FAILED', daysAgo: 1, reason: 'Simulated payment failed' },
    ],
  },
  {
    reference: 'LL-SEED-A8L5',
    eventSlug: 'mahalaxmi-10k-run',
    user: 'customer4@localloop.test',
    items: [{ ticket: 'Regular', qty: 1 }],
    status: 'AWAITING_PAYMENT',
    createdAtDaysAgo: 0,
    holdMinutes: 20,
    history: [{ to: 'AWAITING_PAYMENT', daysAgo: 0 }],
  },
  {
    reference: 'LL-SEED-S3W9',
    eventSlug: 'jazz-by-the-bay',
    user: 'customer5@localloop.test',
    items: [
      { ticket: 'General Admission', qty: 2 },
      { ticket: 'VIP Table', qty: 1 },
    ],
    status: 'CONFIRMED',
    createdAtDaysAgo: 2,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 2 },
      { to: 'CONFIRMED', daysAgo: 2 },
    ],
  },
  {
    reference: 'LL-SEED-P7H4',
    eventSlug: 'street-food-night-walk',
    user: 'customer5@localloop.test',
    items: [{ ticket: 'Walk', qty: 1 }],
    status: 'CONFIRMED',
    createdAtDaysAgo: 12,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 12 },
      { to: 'CONFIRMED', daysAgo: 12 },
    ],
  },
  {
    reference: 'LL-SEED-G5N2',
    eventSlug: 'git-your-first-commit',
    user: 'customer4@localloop.test',
    items: [{ ticket: 'Seat', qty: 1 }],
    status: 'CONFIRMED',
    createdAtDaysAgo: 15,
    history: [
      { to: 'AWAITING_PAYMENT', daysAgo: 15 },
      { to: 'CONFIRMED', daysAgo: 15 },
    ],
  },
];

// ------------------------------ settings ------------------------------

const SETTINGS: Record<string, unknown> = {
  brandName: 'Ticket Booking',
  supportEmail: 'support@localloop.test',
  defaultCurrency: 'INR',
  bookingFeePerTicketMinor: DEFAULT_FEE_CONFIG.bookingFeePerTicketMinor,
  bookingFeePercent: DEFAULT_FEE_CONFIG.bookingFeePercent,
  taxPercent: DEFAULT_FEE_CONFIG.taxPercent,
  cancellationCutoffHours: 24,
  checkoutHoldMinutes: 15,
  paymentMode: 'simulation',
};

// ------------------------------ main ------------------------------

async function main(): Promise<void> {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  try {
    // --- password hashing (library-compatible hash, see note below) ---
    const { hashPassword } = await import('better-auth/crypto').catch(() => ({
      hashPassword: null,
    }));
    const bcrypt = await import('bcryptjs');
    const passwordHash = hashPassword
      ? await hashPassword(DEMO_PASSWORD)
      : await bcrypt.default.hash(DEMO_PASSWORD, 10);
    // NOTE: better-auth's credential verifier reads Account.password. We store
    // the identical hash on User.passwordHash (spec field) as a mirror.

    // --- users ---
    const userIds = new Map<string, string>();
    for (const a of ACCOUNTS) {
      const user = await prisma.user.upsert({
        where: { email: a.email },
        update: { name: a.name, role: a.role, passwordHash, emailVerified: true, isActive: true },
        create: {
          name: a.name,
          email: a.email,
          role: a.role,
          passwordHash,
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      });
      userIds.set(a.email, user.id);

      const account = await prisma.account.findFirst({
        where: { userId: user.id, providerId: 'credential' },
      });
      if (account) {
        // better-auth matches credential accounts by accountId === user.id.
        await prisma.account.update({
          where: { id: account.id },
          data: { accountId: user.id, password: passwordHash },
        });
      } else {
        await prisma.account.create({
          data: {
            accountId: user.id,
            providerId: 'credential',
            userId: user.id,
            password: passwordHash,
          },
        });
      }
    }

    // --- categories ---
    const categoryIds = new Map<string, string>();
    let catOrder = 0;
    for (const c of CATEGORIES) {
      const cat = await prisma.category.upsert({
        where: { slug: c.slug },
        update: { name: c.name, description: c.description, imageUrl: `/images/placeholders/${c.slug}.svg`, isActive: true, sortOrder: catOrder++ },
        create: {
          name: c.name,
          slug: c.slug,
          description: c.description,
          imageUrl: `/images/placeholders/${c.slug}.svg`,
          sortOrder: catOrder++,
        },
      });
      categoryIds.set(c.slug, cat.id);
    }

    // --- events + ticket types ---
    const ticketIds = new Map<string, string>(); // `${eventSlug}:${ticketName}` -> id
    let publishedCount = 0;

    for (const e of EVENTS) {
      const organizerId = userIds.get(e.organizer);
      const categoryId = categoryIds.get(e.category);
      if (!organizerId || !categoryId) throw new Error(`Missing relation for ${e.slug}`);

      const status = e.status ?? 'PUBLISHED';
      const data = {
        organizerId,
        categoryId,
        title: e.title,
        summary: e.summary,
        description: e.description,
        posterUrl: `/images/events/${e.slug}.svg`,
        venueName: e.venue,
        address: e.address,
        city: e.city,
        postalCode: e.postalCode ?? null,
        timezone: 'Asia/Kolkata',
        startAt: e.start,
        endAt: e.end,
        ageRestriction: e.ageRestriction ?? null,
        accessibilityInfo: e.accessibility ?? null,
        cancellationPolicy: CANCELLATION_POLICY,
        status,
        rejectionReason: e.rejectionReason ?? null,
        isFeatured: e.featured ?? false,
        publishedAt:
          status === 'PUBLISHED'
            ? new Date(Math.min(Date.now() - DAY, e.start.getTime() - DAY))
            : null,
      };
      const event = await prisma.event.upsert({
        where: { slug: e.slug },
        update: data,
        create: { slug: e.slug, ...data },
      });
      if (status === 'PUBLISHED') publishedCount++;

      // ticket types (per event, by name)
      for (const t of e.tickets) {
        const isPast = e.start.getTime() < Date.now();
        const salesStart = t.salesStartDaysAgo
          ? new Date(Date.now() - t.salesStartDaysAgo * DAY)
          : isPast
            ? new Date(e.start.getTime() - 14 * DAY)
            : new Date(Date.now() - 7 * DAY);
        const salesEnd = new Date(e.start.getTime());
        const tData = {
          name: t.name,
          priceMinor: t.priceMinor,
          currency: 'INR',
          totalInventory: t.inventory,
          minPerOrder: t.minPerOrder ?? 1,
          maxPerOrder: t.maxPerOrder ?? 10,
          salesStartAt: salesStart,
          salesEndAt: salesEnd,
          isActive: true,
        };
        const existing = await prisma.ticketType.findFirst({
          where: { eventId: event.id, name: t.name },
        });
        const tt = existing
          ? await prisma.ticketType.update({ where: { id: existing.id }, data: tData })
          : await prisma.ticketType.create({ data: { eventId: event.id, ...tData } });
        ticketIds.set(`${e.slug}:${t.name}`, tt.id);
      }
    }

    // --- settings ---
    for (const [key, value] of Object.entries(SETTINGS)) {
      await prisma.platformSetting.upsert({
        where: { key },
        update: { value: value as never },
        create: { key, value: value as never },
      });
    }

    // --- bookings, payments, tickets ---
    for (const b of BOOKINGS) {
      const event = await prisma.event.findUnique({ where: { slug: b.eventSlug } });
      if (!event) throw new Error(`Missing event ${b.eventSlug}`);

      const lines = b.items.map((it) => {
        const tid = ticketIds.get(`${b.eventSlug}:${it.ticket}`);
        if (!tid) throw new Error(`Missing ticket ${it.ticket} for ${b.eventSlug}`);
        const seed = EVENTS.find((e) => e.slug === b.eventSlug)!.tickets.find(
          (t) => t.name === it.ticket,
        )!;
        return {
          ticketName: it.ticket,
          unitPriceMinor: seed.priceMinor,
          quantity: it.qty,
          lineTotalMinor: seed.priceMinor * it.qty,
        };
      });

      const price = calculateOrderPrice(lines, 'INR', DEFAULT_FEE_CONFIG);
      const createdAt = new Date(Date.now() - b.createdAtDaysAgo * DAY);
      const userId = userIds.get(b.user)!;
      const customer = ACCOUNTS.find((a) => a.email === b.user)!;

      const booking = await prisma.booking.upsert({
        where: { bookingReference: b.reference },
        update: {},
        create: {
          bookingReference: b.reference,
          idempotencyKey: `seed:${b.reference}`,
          userId,
          customerName: customer.name,
          customerEmail: customer.email,
          eventId: event.id,
          status: b.status,
          currency: 'INR',
          subtotalMinor: price.subtotalMinor,
          feeMinor: price.feeMinor,
          taxMinor: price.taxMinor,
          discountMinor: price.discountMinor,
          totalMinor: price.totalMinor,
          cancelReason: b.cancelReason ?? null,
          expiresAt:
            b.status === 'AWAITING_PAYMENT'
              ? new Date(Date.now() + (b.holdMinutes ?? 15) * 60_000)
              : null,
          confirmedAt: b.status === 'CONFIRMED' ? createdAt : null,
          cancelledAt: b.status === 'CANCELLED' ? new Date(Date.now() - 1 * DAY) : null,
          createdAt,
        },
      });

      // items + tickets (only for confirmed/cancelled bookings)
      let lineIndex = 0;
      for (const line of price.lines) {
        const tid = ticketIds.get(`${b.eventSlug}:${line.ticketName}`)!;
        const existing = await prisma.bookingItem.findFirst({
          where: { bookingId: booking.id, ticketTypeId: tid },
        });
        const item =
          existing ??
          (await prisma.bookingItem.create({
            data: {
              bookingId: booking.id,
              ticketTypeId: tid,
              ticketNameSnapshot: line.ticketName,
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              lineTotalMinor: line.lineTotalMinor,
            },
          }));

        if (b.status === 'CONFIRMED' || b.status === 'CANCELLED') {
          const issued = await prisma.ticket.count({ where: { bookingItemId: item.id } });
          const suffix = b.reference.replace('LL-SEED-', '');
          for (let i = issued; i < line.quantity; i++) {
            await prisma.ticket.create({
              data: {
                bookingItemId: item.id,
                ticketCode: `LPS${suffix}-${lineIndex + 1}-${String(i + 1).padStart(2, '0')}`,
                status: b.status === 'CANCELLED' ? 'CANCELLED' : 'ISSUED',
              },
            });
          }
          lineIndex++;
        }
        if (b.status === 'CANCELLED') {
          await prisma.ticket.updateMany({
            where: { bookingItemId: item.id },
            data: { status: 'CANCELLED' },
          });
        }
      }

      // status history
      const historyCount = await prisma.bookingStatusHistory.count({
        where: { bookingId: booking.id },
      });
      if (historyCount === 0) {
        let prev: string | null = 'PENDING';
        await prisma.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            previousStatus: 'PENDING',
            newStatus: 'PENDING',
            reason: 'Booking created',
            createdAt,
          },
        });
        for (const h of b.history) {
          await prisma.bookingStatusHistory.create({
            data: {
              bookingId: booking.id,
              previousStatus: prev as never,
              newStatus: h.to,
              reason: h.reason ?? null,
              actorId: h.to === 'CANCELLED' ? userId : null,
              createdAt: new Date(Date.now() - (h.daysAgo ?? 0) * DAY),
            },
          });
          prev = h.to;
        }
      }

      // payment (always explicitly simulated)
      const paymentStatus =
        b.status === 'CONFIRMED'
          ? 'SUCCEEDED'
          : b.status === 'CANCELLED'
            ? 'REFUNDED'
            : b.status === 'FAILED'
              ? 'FAILED'
              : 'PENDING';
      const txRef = `SIM-SEED-${b.reference.replace('LL-SEED-', '')}`;
      const payData = {
        bookingId: booking.id,
        provider: 'simulation',
        mode: 'SIMULATED' as const,
        amountMinor: price.totalMinor,
        currency: 'INR',
        status: paymentStatus,
        failureReason: b.failureReason ?? null,
        simulatedResponse: {
          prototype: true,
          mode: 'simulation',
          outcome: paymentStatus,
          note: 'Simulated payment — no real money was collected or refunded.',
        },
      };
      await prisma.payment.upsert({
        where: { transactionReference: txRef },
        update: { status: paymentStatus },
        create: { transactionReference: txRef, ...payData },
      });
    }

    // --- recompute inventory counters from bookings (keeps reruns consistent) ---
    const sold = await prisma.bookingItem.groupBy({
      by: ['ticketTypeId'],
      where: { booking: { status: 'CONFIRMED' } },
      _sum: { quantity: true },
    });
    const reserved = await prisma.bookingItem.groupBy({
      by: ['ticketTypeId'],
      where: { booking: { status: { in: ['PENDING', 'AWAITING_PAYMENT'] } } },
      _sum: { quantity: true },
    });
    const soldMap = new Map(sold.map((s) => [s.ticketTypeId, s._sum.quantity ?? 0]));
    const resMap = new Map(reserved.map((s) => [s.ticketTypeId, s._sum.quantity ?? 0]));
    const allTypes = await prisma.ticketType.findMany({ select: { id: true } });
    for (const t of allTypes) {
      await prisma.ticketType.update({
        where: { id: t.id },
        data: {
          soldCount: soldMap.get(t.id) ?? 0,
          reservedCount: resMap.get(t.id) ?? 0,
        },
      });
    }

    // --- recompute denormalized Event.minPriceMinor (cheapest active ticket) ---
    const allEvents = await prisma.event.findMany({ select: { id: true } });
    for (const ev of allEvents) {
      const agg = await prisma.ticketType.aggregate({
        where: { eventId: ev.id, isActive: true },
        _min: { priceMinor: true },
      });
      await prisma.event.update({
        where: { id: ev.id },
        data: { minPriceMinor: agg._min.priceMinor ?? 0 },
      });
    }

    // --- audit log (repeatable) ---
    await prisma.auditLog.upsert({
      where: { id: 'seed-audit-import' },
      update: {},
      create: {
        id: 'seed-audit-import',
        actorId: userIds.get('admin@localloop.test'),
        action: 'SEED_IMPORT',
        entityType: 'Platform',
        entityId: 'localloop',
        metadata: { note: 'Development seed data imported — simulated payments only.' },
      },
    });

    const counts = {
      users: await prisma.user.count(),
      categories: await prisma.category.count(),
      events: await prisma.event.count(),
      published: publishedCount,
      ticketTypes: await prisma.ticketType.count(),
      bookings: await prisma.booking.count(),
      tickets: await prisma.ticket.count(),
      payments: await prisma.payment.count(),
    };
    console.log('Seed complete ✔');
    console.table(counts);
    console.log('\nDemo accounts (DEVELOPMENT ONLY, see README):');
    for (const a of ACCOUNTS) console.log(`  ${a.role.padEnd(9)} ${a.email}  /  ${DEMO_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
