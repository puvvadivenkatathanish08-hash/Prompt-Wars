import { env } from '../config/env.js';
import { getSupabaseClients } from '../config/supabase.js';
import { encryptSecret } from '../utils/crypto.js';
import { createGeminiService } from '../services/gemini.service.js';
import { createMatchingService } from '../services/matching.service.js';
import { createNotificationService } from '../services/notification.service.js';
import { createAgentService } from '../services/agent.service.js';

const DEMO_USERS = [
  { email: 'demo.owner@findmate.ai', password: 'DemoUser123!', fullName: 'Aarav Mehta (Demo Owner)', role: 'user' },
  { email: 'demo.finder@findmate.ai', password: 'DemoUser123!', fullName: 'Maya Lin (Demo Finder)', role: 'user' },
  { email: 'demo.admin@findmate.ai', password: 'DemoAdmin123!', fullName: 'FindMate Admin (Demo)', role: 'admin' },
];

export const DEMO_REPORTS = [
  // Signature Scenario (Lost #1 & Found #1)
  { type: 'lost', title: 'Black Leather Bifold Wallet', category: 'wallet', desc: 'Black leather bifold wallet lost near the college library entrance.', privateDetails: 'Small scratch on the left side, College Library ID #409 inside, blue cafe stamp card', lat: 37.4275, lng: -122.1697, location: 'College Library Entrance', hoursAgo: 6, slug: 'black-wallet-lost' },
  { type: 'found', title: 'Black Wallet Found Near Library', category: 'wallet', desc: 'Found a black leather bifold wallet on a bench outside the college library.', privateDetails: 'Small scratch on the left side, student library card inside', lat: 37.4276, lng: -122.1698, location: 'College Library Bench', hoursAgo: 4, slug: 'black-wallet-found' },
  // Phones
  { type: 'lost', title: 'Midnight Blue iPhone 15', category: 'phone', desc: 'Midnight blue smartphone with clear protective case lost near Science Hall.', privateDetails: 'Mountain lockscreen wallpaper and crack near bottom right speaker', lat: 37.4289, lng: -122.1712, location: 'Science Hall Atrium', hoursAgo: 12, slug: 'blue-iphone' },
  { type: 'found', title: 'Dark Smartphone in Clear Case', category: 'phone', desc: 'Found a dark blue phone in a clear case left on a lecture desk.', privateDetails: 'Mountain wallpaper on lockscreen', lat: 37.4290, lng: -122.1710, location: 'Science Hall Room 204', hoursAgo: 10, slug: 'found-phone' },
  // Keys
  { type: 'lost', title: 'Silver Keychain with 3 Keys', category: 'keys', desc: 'Set of three silver house and bike keys with a navy lanyard.', privateDetails: 'Brass padlock key engraved K-19 and small red carabiner', lat: 37.4262, lng: -122.1684, location: 'Bike Rack Plaza', hoursAgo: 18, slug: 'silver-keys' },
  { type: 'found', title: 'Keys on Navy Lanyard', category: 'keys', desc: 'Found a set of keys attached to a dark blue lanyard near bike racks.', privateDetails: 'Three keys with small red clip', lat: 37.4264, lng: -122.1685, location: 'North Bike Racks', hoursAgo: 15, slug: 'found-keys' },
  // Bags
  { type: 'lost', title: 'Charcoal Canvas Backpack', category: 'bag', desc: 'Charcoal grey canvas backpack lost in the student cafeteria.', privateDetails: 'Yellow enamel pin inside front pocket and geometry notebook', lat: 37.4254, lng: -122.1705, location: 'Student Union Cafeteria', hoursAgo: 24, slug: 'grey-backpack' },
  { type: 'found', title: 'Grey Canvas Backpack', category: 'bag', desc: 'Turned in a charcoal canvas backpack left under a cafeteria table.', privateDetails: 'Contains notebook and yellow pin inside pocket', lat: 37.4255, lng: -122.1704, location: 'Student Union Desk', hoursAgo: 20, slug: 'found-backpack' },
  // ID Cards
  { type: 'lost', title: 'Campus Student ID Card', category: 'id_card', desc: 'Plastic campus access ID card in a transparent sleeve.', privateDetails: 'Holographic sticker on the back corner', lat: 37.4281, lng: -122.1672, location: 'Engineering Quad', hoursAgo: 9, slug: 'student-id' },
  { type: 'found', title: 'Student Access Card Found', category: 'id_card', desc: 'Found a student ID card in a clear holder on the pathway.', privateDetails: 'Hologram sticker on back', lat: 37.4282, lng: -122.1673, location: 'Engineering Walkway', hoursAgo: 7, slug: 'found-id' },
  // Earphones
  { type: 'lost', title: 'White Wireless Earbuds Case', category: 'earphones', desc: 'White charging case for wireless earbuds lost in gym locker room.', privateDetails: 'Initials A.M. written inside lid in fine marker', lat: 37.4301, lng: -122.1665, location: 'Campus Recreation Center', hoursAgo: 14, slug: 'white-earbuds' },
  { type: 'found', title: 'Wireless Earphones Charging Case', category: 'earphones', desc: 'Found a white wireless earbuds case on a gym bench.', privateDetails: 'Faint initials inside top lid', lat: 37.4300, lng: -122.1666, location: 'Recreation Center Front Desk', hoursAgo: 11, slug: 'found-earbuds' },
  // Water bottles
  { type: 'lost', title: 'Matte Teal Insulated Bottle', category: 'water_bottle', desc: '32oz matte teal stainless steel water bottle with black cap.', privateDetails: 'White sticker of a pine tree near the base', lat: 37.4248, lng: -122.1691, location: 'Tennis Courts', hoursAgo: 30, slug: 'teal-bottle' },
  { type: 'found', title: 'Teal Steel Water Flask', category: 'water_bottle', desc: 'Found a matte teal insulated water bottle by the bleachers.', privateDetails: 'Tree decal at bottom', lat: 37.4249, lng: -122.1692, location: 'Athletics Bleachers', hoursAgo: 26, slug: 'found-bottle' },
  // Books
  { type: 'lost', title: 'Algorithms Hardcover Textbook', category: 'book', desc: 'Thick blue hardcover computer science textbook left in study room.', privateDetails: 'Green sticky tabs on chapter 7 and name written inside back cover', lat: 37.4274, lng: -122.1699, location: 'Library 3rd Floor', hoursAgo: 36, slug: 'cs-textbook' },
  { type: 'found', title: 'Blue Computer Science Textbook', category: 'book', desc: 'Found a blue hardcover algorithms textbook at a library carrel.', privateDetails: 'Green page tabs inside', lat: 37.4275, lng: -122.1698, location: 'Library Reference Desk', hoursAgo: 31, slug: 'found-textbook' },
  // Laptops
  { type: 'lost', title: 'Silver 14-inch Laptop Sleeve', category: 'laptop', desc: 'Silver ultrabook inside a padded navy sleeve.', privateDetails: 'Hexagonal space sticker on bottom casing', lat: 37.4295, lng: -122.1720, location: 'Design Studio Lab', hoursAgo: 8, slug: 'silver-laptop' },
  { type: 'found', title: 'Ultrabook in Navy Sleeve', category: 'laptop', desc: 'Found a silver laptop inside a navy sleeve left plugged in.', privateDetails: 'Space sticker underneath', lat: 37.4294, lng: -122.1719, location: 'Design Studio Helpdesk', hoursAgo: 5, slug: 'found-laptop' },
  // Umbrellas
  { type: 'lost', title: 'Compact Forest Green Umbrella', category: 'umbrella', desc: 'Foldable forest green umbrella with wooden handle.', privateDetails: 'Small tear near velcro strap', lat: 37.4268, lng: -122.1731, location: 'Bus Transit Stop', hoursAgo: 40, slug: 'green-umbrella' },
  { type: 'found', title: 'Green Folding Umbrella', category: 'umbrella', desc: 'Found a dark green compact umbrella on a transit shelter bench.', privateDetails: 'Wooden handle and frayed strap', lat: 37.4269, lng: -122.1730, location: 'Campus Bus Hub', hoursAgo: 35, slug: 'found-umbrella' },
  // Watches & Glasses & Extra items (reaching 28 total reports)
  { type: 'lost', title: 'Black Sport Smartwatch', category: 'watch', desc: 'Black silicone band smartwatch lost near track field.', privateDetails: 'Tiny nick on upper bezel', lat: 37.4310, lng: -122.1650, location: 'Track & Field', hoursAgo: 22, slug: 'black-watch' },
  { type: 'found', title: 'Digital Sport Watch', category: 'watch', desc: 'Found a black strap smartwatch near the track bleachers.', privateDetails: 'Small bezel scratch', lat: 37.4311, lng: -122.1652, location: 'Stadium Gate', hoursAgo: 19, slug: 'found-watch' },
  { type: 'lost', title: 'Tortoiseshell Eyeglasses Case', category: 'glasses', desc: 'Hard brown glasses case with tortoiseshell reading glasses.', privateDetails: 'Microfiber cloth with museum print inside', lat: 37.4271, lng: -122.1689, location: 'Art Auditorium', hoursAgo: 28, slug: 'glasses-case' },
  { type: 'found', title: 'Brown Eyeglasses Case', category: 'glasses', desc: 'Found a brown hard glasses case in auditorium row D.', privateDetails: 'Printed cleaning cloth inside', lat: 37.4270, lng: -122.1690, location: 'Auditorium Lost Desk', hoursAgo: 25, slug: 'found-glasses' },
  { type: 'lost', title: 'Red Travel Coffee Tumbler', category: 'water_bottle', desc: 'Matte red stainless travel mug with flip lid.', privateDetails: 'Dent on bottom rim', lat: 37.4258, lng: -122.1708, location: 'Coffee Kiosk', hoursAgo: 16, slug: 'red-tumbler' },
  { type: 'found', title: 'Navy Canvas Tote Bag', category: 'bag', desc: 'Found a navy tote bag containing a scarf near bookstore.', privateDetails: 'Plaid wool scarf inside', lat: 37.4260, lng: -122.1715, location: 'Campus Bookstore', hoursAgo: 13, slug: 'navy-tote' },
  { type: 'lost', title: 'Brown Leather Cardholder', category: 'wallet', desc: 'Slim brown leather cardholder lost near parking structure.', privateDetails: 'Embossed initials J.P. on back', lat: 37.4242, lng: -122.1725, location: 'West Parking Deck', hoursAgo: 48, slug: 'brown-cardholder' },
  { type: 'found', title: 'Silver USB-C Hub & Cable', category: 'other', desc: 'Found a silver multi-port USB-C adapter in computer lab.', privateDetails: 'Blue cable tie wrapped around cord', lat: 37.4285, lng: -122.1678, location: 'CS Computer Lab', hoursAgo: 9, slug: 'usb-hub' },
];

async function ensureDemoUsers(supabaseAdmin) {
  const userIds = {};
  for (const u of DEMO_USERS) {
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', u.email)
      .maybeSingle();

    let id = existing?.id;
    if (!id) {
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true,
        user_metadata: { full_name: u.fullName },
      });
      if (error) throw new Error(`Failed creating demo user ${u.email}: ${error.message}`);
      id = created.user.id;
    }

    await supabaseAdmin.from('users').upsert(
      {
        id,
        email: u.email,
        full_name: u.fullName,
        role: u.role,
        preferred_contact: 'in_app_chat',
        is_active: true,
      },
      { onConflict: 'id' }
    );
    userIds[u.email] = id;
  }
  return userIds;
}

export async function seed({ quiet = false, fastLocalSeed = false } = {}) {
  const { supabaseAdmin, isConfigured, mode } = getSupabaseClients();
  if (!isConfigured) {
    console.error('Database is not configured.');
    process.exit(1);
  }

  if (!quiet) console.log(`Seeding FindMate AI demo users & 28 sample reports (${mode})...`);
  const userIds = await ensureDemoUsers(supabaseAdmin);
  const ownerId = userIds['demo.owner@findmate.ai'];
  const finderId = userIds['demo.finder@findmate.ai'];

  const geminiService = fastLocalSeed
    ? createGeminiService({ supabaseAdmin, geminiClient: null })
    : createGeminiService({ supabaseAdmin });
  const matchingService = fastLocalSeed
    ? createMatchingService({ supabaseAdmin, geminiClient: null })
    : createMatchingService({ supabaseAdmin });
  const notificationService = createNotificationService({ supabaseAdmin });
  const agentService = createAgentService({
    supabaseAdmin,
    geminiService,
    matchingService,
    notificationService,
  });

  const createdIds = [];
  for (const item of DEMO_REPORTS) {
    const isLost = item.type === 'lost';
    const table = isLost ? 'lost_items' : 'found_items';
    const eventTime = new Date(Date.now() - item.hoursAgo * 3600 * 1000).toISOString();

    const { data: existing } = await supabaseAdmin
      .from(table)
      .select('id')
      .eq('title', item.title)
      .eq('is_demo', true)
      .maybeSingle();

    if (existing) {
      createdIds.push({ type: item.type, id: existing.id, title: item.title });
      continue;
    }

    const basePayload = {
      user_id: isLost ? ownerId : finderId,
      title: item.title,
      category: item.category,
      public_description: item.desc,
      private_ownership_details: item.privateDetails,
      private_ownership_encrypted: encryptSecret(item.privateDetails),
      approximate_lat: item.lat,
      approximate_lng: item.lng,
      location_label: item.location,
      contact_preference: 'in_app_chat',
      status: 'report_submitted',
      moderation_status: 'active',
      is_demo: true,
    };

    if (isLost) {
      basePayload.lost_at = eventTime;
      basePayload.uncertainty_radius_m = 250;
      basePayload.consent_accepted = true;
    } else {
      basePayload.found_at = eventTime;
      basePayload.possession_status = 'with_finder';
      basePayload.privacy_pledge_accepted = true;
    }

    const { data: inserted, error } = await supabaseAdmin
      .from(table)
      .insert(basePayload)
      .select('*')
      .single();
    if (error) throw new Error(`Seed insert error (${item.title}): ${error.message}`);

    await supabaseAdmin.from('item_images').insert({
      item_type: item.type,
      lost_item_id: isLost ? inserted.id : null,
      found_item_id: isLost ? null : inserted.id,
      uploaded_by: isLost ? ownerId : finderId,
      storage_bucket: 'item-images',
      storage_path: `demo://${item.slug}`,
      thumbnail_path: `demo://${item.slug}`,
      original_filename: `${item.slug}.svg`,
      mime_type: 'image/webp',
      file_size_bytes: 2048,
      display_order: 0,
      is_primary: true,
      exif_stripped: true,
      is_demo: true,
    });

    await geminiService.analyzeAndPersistItem({ itemType: item.type, itemId: inserted.id });
    createdIds.push({ type: item.type, id: inserted.id, title: item.title });
  }

  // Trigger Recovery Agent on the signature College Library Black Wallet item
  const walletLost = createdIds.find((x) => x.title === 'Black Leather Bifold Wallet');
  if (walletLost) {
    await agentService.processReportWorkflow({ itemType: 'lost', itemId: walletLost.id });
  }

  if (!quiet) {
    console.log(`Seed complete: ${createdIds.length} demo reports ready.`);
    console.log('Demo Credentials:');
    console.log('  Owner:  demo.owner@findmate.ai / DemoUser123!');
    console.log('  Finder: demo.finder@findmate.ai / DemoUser123!');
    console.log('  Admin:  demo.admin@findmate.ai / DemoAdmin123!');
    console.log(`  AI Mode: ${env.geminiConfigured ? 'Gemini Live' : 'Local Fallback'}`);
  }
  return createdIds.length;
}

export async function ensureDemoSeededIfEmpty() {
  const { supabaseAdmin, isConfigured, mode } = getSupabaseClients();
  if (!isConfigured || mode !== 'local_sqlite_fallback') return;
  const { count } = await supabaseAdmin
    .from('lost_items')
    .select('id', { count: 'exact', head: true });
  if (!count) {
    await seed({ quiet: Boolean(process.env.VERCEL), fastLocalSeed: Boolean(process.env.VERCEL) });
  }
}

if (process.argv[1]?.endsWith('seedDemo.js')) {
  seed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
