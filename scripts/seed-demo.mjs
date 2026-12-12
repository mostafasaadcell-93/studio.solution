// Creates demo data: 1 admin, 2 clients and 12 approved creatives with portfolios and packages.
// Uses the SERVICE ROLE key from .env.local — run on your computer only, never ship that key in the app.
//
//   node scripts/seed-demo.mjs            create demo users (idempotent: skips existing emails)
//   node scripts/seed-demo.mjs --delete   remove every demo user (marked demo=true)
//
// .env.local needs: EXPO_PUBLIC_SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=...
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['.env.local', '.env']) {
  if (!existsSync(join(root, f))) continue;
  // Tolerates Windows Notepad quirks: BOM, CRLF, spaces around "=", quotes.
  for (const line of readFileSync(join(root, f), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^([A-Z_]+)\s*=\s*(.*)$/.exec(line.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
}
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing ' + [!url && 'EXPO_PUBLIC_SUPABASE_URL (in .env)', !serviceKey && 'SUPABASE_SERVICE_ROLE_KEY (in .env.local)'].filter(Boolean).join(' and '));
  console.error('Files found: ' + ['.env', '.env.local'].map((f) => `${f}=${existsSync(join(root, f)) ? 'yes' : 'NO'}`).join(', '));
  process.exit(1);
}
const db = createClient(url, serviceKey, { auth: { persistSession: false } });
const PASSWORD = process.env.DEMO_PASSWORD || 'demo-pass-123';

const photos = ['gold', 'rose', 'sea', 'dusk', 'night', 'olive', 'ivory', 'studio'].flatMap((n) => [`${n}-l.jpg`, `${n}-p.jpg`]);

// Specialties per demo creative (same order as `creatives`). Skipped if the specialties tables aren't there yet.
const demoSpecialties = [
  ['photographer.event_photographer', 'photographer.portrait_photographer'],
  ['videographer.wedding_videographer', 'videographer.event_videographer', 'photographer.event_photographer'],
  ['drone.drone_pilot_and_operator', 'drone.aerial_cinematographer', 'drone.real_estate_drone_operator'],
  ['designer.brand_identity_and_logo_designer', 'designer.graphic_designer', 'designer.packaging_designer'],
  ['editor.video_editor', 'editor.reels_and_tiktok_editor', 'editor.wedding_and_event_editor'],
  ['content_creator.content_creator', 'content_creator.ugc_creator_user_generated_content'],
  ['filmmaker.film_director', 'videographer.music_video_videographer', 'videographer.commercial_videographer'],
  ['photographer.portrait_photographer', 'photographer.event_photographer'],
  ['motion.motion_designer_and_motion_graphics_artist', 'motion.2d_animator', 'motion.logo_animator'],
  ['videographer.event_videographer', 'videographer.live_event_videographer'],
  ['photographer.product_photographer', 'photographer.food_photographer', 'content_creator.content_creator'],
  ['designer.social_media_designer', 'editor.reels_and_tiktok_editor'],
];

const creatives = [
  ['Karim Haddad', 'Wedding & event photographer', ['photographer'], 'batroun', ['north', 'mount-lebanon', 'keserwan-jbeil'], 900],
  ['Maya Khoury', 'Photo & video for weddings', ['videographer', 'photographer'], 'achrafieh', ['beirut', 'mount-lebanon'], 650],
  ['Rami Nassar', 'Licensed drone operator, 4K aerials', ['drone'], 'jounieh', ['keserwan-jbeil', 'beirut', 'mount-lebanon'], 400],
  ['Lea Saab', 'Brand designer for small businesses', ['designer'], 'hamra', ['beirut'], 300],
  ['Hadi Mansour', 'Video editor: reels, ads, weddings', ['editor'], 'saida', ['south'], 150],
  ['Nour Fakhoury', 'Content creator for food & lifestyle', ['content_creator'], 'tripoli', ['north', 'akkar'], 250],
  ['Ziad Aoun', 'Filmmaker: music videos & ads', ['filmmaker', 'videographer'], 'baabda', ['mount-lebanon', 'beirut'], 1800],
  ['Tala Jaber', 'Portrait & engagement photographer', ['photographer'], 'zahle', ['beqaa', 'baalbek-hermel'], 450],
  ['Omar Itani', 'Motion designer & 2D animation', ['motion'], 'verdun', ['beirut'], 500],
  ['Christelle Maalouf', 'Event videographer, same-day edits', ['videographer'], 'byblos', ['keserwan-jbeil', 'north'], 1100],
  ['Ali Hamdan', 'Product & food photographer', ['photographer', 'content_creator'], 'nabatieh-city', ['nabatieh', 'south'], 350],
  ['Sara Daou', 'Social media designer', ['designer', 'editor'], 'jounieh', ['keserwan-jbeil'], 200],
];

async function ensureUser(email, meta) {
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  const found = list?.users.find((u) => u.email === email);
  if (found) return { id: found.id, created: false };
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { ...meta, demo: true } });
  if (error) throw error;
  return { id: data.user.id, created: true };
}

async function upload(path, file) {
  const buf = readFileSync(join(root, 'design/placeholders', file));
  const { error } = await db.storage.from('portfolio').upload(path, buf, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
}

async function seed() {
  const admin = await ensureUser('admin@demo.creativehub.app', { role: 'client', full_name: 'Demo Admin', phone: '+96170000001' });
  await db.from('profiles').update({ is_admin: true, onboarded_at: new Date().toISOString(), governorate_id: 'beirut', city_id: 'achrafieh' }).eq('id', admin.id);
  for (const [i, name] of ['Rana Khoury', 'Sami Daher'].entries()) {
    const c = await ensureUser(`client${i + 1}@demo.creativehub.app`, { role: 'client', full_name: name, phone: `+9617100000${i + 2}` });
    await db.from('profiles').update({ onboarded_at: new Date().toISOString(), governorate_id: i ? 'north' : 'beirut', city_id: i ? 'batroun' : 'achrafieh' }).eq('id', c.id);
  }

  for (const [i, [name, headline, cats, city, govs, price]] of creatives.entries()) {
    const email = `creative${i + 1}@demo.creativehub.app`;
    const u = await ensureUser(email, { role: 'creative', full_name: name, phone: `+9617600${String(i).padStart(4, '0')}` });
    if (!u.created) {
      console.log(`  skip ${name} (exists)`);
      continue;
    }
    const id = u.id;
    await db.from('creative_profiles').update({
      headline,
      bio: `${headline}. Based in ${city.replace(/-/g, ' ')}, working across Lebanon for ${5 + (i % 8)} years. Calm on the day, fast delivery, and every booking handled in the app.`,
      base_city_id: city,
      service_governorate_ids: govs,
      travels: i % 3 !== 2,
      years_experience: 5 + (i % 8),
      languages: i % 2 ? ['arabic', 'english'] : ['arabic', 'english', 'french'],
    }).eq('user_id', id);
    for (const [k, c] of cats.entries()) await db.from('creative_categories').insert({ creative_id: id, category_id: c, sort: k });
    for (const sp of demoSpecialties[i] ?? []) {
      const { error } = await db.from('creative_specialties').insert({ creative_id: id, specialty_id: sp });
      if (error && !/specialt/i.test(error.message)) console.warn(`  specialty ${sp}: ${error.message}`);
    }
    for (let k = 0; k < 8; k++) {
      const file = photos[(i * 3 + k) % photos.length];
      const path = `${id}/demo-${k}.jpg`;
      await upload(path, file);
      await db.from('portfolio_items').insert({ creative_id: id, storage_path: path, sort: k });
    }
    for (const c of cats) {
      const onSite = !['editor', 'designer', 'motion'].includes(c);
      await db.from('packages').insert([
        { creative_id: id, category_id: c, title: 'Essential', description: 'The essentials, done well.', price_usd: price, hours: onSite ? 6 : null, deliverables: onSite ? ['Online gallery in 3 weeks'] : ['2 revisions'], sort: 0 },
        { creative_id: id, category_id: c, title: 'Full day', description: 'Everything, start to finish.', price_usd: Math.round(price * 1.7), hours: onSite ? 10 : null, deliverables: onSite ? ['2 shooters', 'Drone shots'] : ['Unlimited revisions', 'Source files'], sort: 1 },
      ]);
    }
    await db.from('private_contacts').update({ whish_phone_e164: `+9617600${String(i).padStart(4, '0')}` }).eq('user_id', id);
    for (const kind of ['id_front', 'id_back', 'selfie']) {
      const path = `${id}/${kind}.jpg`;
      await db.storage.from('verification').upload(path, readFileSync(join(root, 'design/placeholders/ivory-p.jpg')), { contentType: 'image/jpeg', upsert: true });
      await db.from('verification_documents').insert({ creative_id: id, kind, storage_path: path });
    }
    await db.from('creative_profiles').update({ verification_status: 'approved', verified_at: new Date().toISOString(), submitted_at: new Date().toISOString(),
      rating_avg: (4.5 + (i % 5) / 10).toFixed(2), rating_count: 10 + i * 7, jobs_done: 20 + i * 15, median_reply_minutes: 30 + i * 25 }).eq('user_id', id);
    await db.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', id);
    console.log(`  + ${name}`);
  }
  console.log(`\nDone. Log in with any demo email and password "${PASSWORD}":`);
  console.log('  admin@demo.creativehub.app (admin, open /admin on the web)');
  console.log('  client1@demo.creativehub.app, client2@demo.creativehub.app');
  console.log('  creative1@demo.creativehub.app … creative12@demo.creativehub.app');
}

async function remove() {
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const demo = (data?.users ?? []).filter((u) => u.user_metadata?.demo === true);
  for (const u of demo) {
    await db.from('profiles').update({ status: 'deleted' }).eq('id', u.id);
    const { error } = await db.auth.admin.deleteUser(u.id);
    console.log(error ? `  ! ${u.email}: ${error.message} (has bookings; marked deleted instead)` : `  - ${u.email}`);
  }
}

(process.argv.includes('--delete') ? remove() : seed()).catch((e) => {
  console.error(e);
  process.exit(1);
});
