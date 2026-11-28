// Lapisan penerjemah & pengambil data publik Supabase dengan fallback aman ke berkas lokal app/data/*.js
import { reactive, computed } from 'vue';
import { getSupabaseClient, isSupabaseConfigured } from '~/utils/supabaseClient.js';
import {
  isOfflineOrNetworkError,
  OFFLINE_PUBLIC_NOTICE,
  GENERIC_PUBLIC_ERROR,
} from '~/utils/networkError.js';
import { PLANETS, SUN, MOONS } from '~/data/solarSystem.js';
import { HISTORY } from '~/data/history.js';
import { PHENOMENA } from '~/data/phenomena.js';
import { QUIZ } from '~/data/quiz.js';
import { SHIPS, SHIP_IDS } from '~/data/ships.js';
import { MYTHS, FACTS } from '~/data/learning.js';

// Batas waktu pemuatan kueri Supabase publik sebelum jatuh ke data lokal (mencegah hanging saat koneksi lambat ekstrem)
const PUBLIC_FETCH_TIMEOUT_MS = 7000;

// Pemetaan dua arah ID Planet: Nuxt (lokal) <-> Supabase (bahasa Inggris)
export const LOCAL_TO_SUPABASE_PLANET = {
  merkurius: 'mercury',
  venus: 'venus',
  bumi: 'earth',
  mars: 'mars',
  jupiter: 'jupiter',
  saturnus: 'saturn',
  uranus: 'uranus',
  neptunus: 'neptune',
  matahari: 'sun',
  bulan: 'moon',
  io: 'io',
  europa: 'europa',
  ganymede: 'ganymede',
  callisto: 'callisto',
  titan: 'titan',
};

export const SUPABASE_TO_LOCAL_PLANET = Object.fromEntries(
  Object.entries(LOCAL_TO_SUPABASE_PLANET).map(([k, v]) => [v, k])
);

export const toSupabasePlanetId = (id) => LOCAL_TO_SUPABASE_PLANET[id] || id;
export const toLocalPlanetId = (id) => SUPABASE_TO_LOCAL_PLANET[id] || id;

// Pemetaan ID Pesawat
export const LOCAL_TO_SUPABASE_SHIP = {
  astra: 'astra-scout',
  orion: 'orion-glider',
  nova: 'nova-voyager',
};

export const SUPABASE_TO_LOCAL_SHIP = Object.fromEntries(
  Object.entries(LOCAL_TO_SUPABASE_SHIP).map(([k, v]) => [v, k])
);

export const toSupabaseShipId = (id) => LOCAL_TO_SUPABASE_SHIP[id] || id;
export const toLocalShipId = (id) => SUPABASE_TO_LOCAL_SHIP[id] || id;

// Helper untuk membangun data ilmiah bawaan (fallback jika belum ada di DB)
function getFallbackScientificData(planetId) {
  const p = PLANETS.find((x) => x.id === planetId);
  const m = !p ? MOONS.find((x) => x.id === planetId) : null;
  if (!p && !m) return null;
  const target = p || m;
  const isEarth = target.id === 'bumi';
  const isMoon = !!m;
  const retro = (target.tilt || 0) > 90;
  const nf = (n, d = 1) => (n != null ? n.toLocaleString('id-ID', { maximumFractionDigits: d }) : '—');
  const rotText = target.rotationDays < 2 ? `${nf(target.rotationDays * 24)} jam` : `${nf(target.rotationDays, 1)} hari`;
  const orbText = isMoon
    ? `${nf(target.orbitDays, 1)} hari`
    : (target.periodYears < 2 ? `${nf(target.periodYears * 365.25, 0)} hari` : `${nf(target.periodYears, 2)} tahun`);

  return {
    planet_id: toSupabasePlanetId(target.id),
    local_id: target.id,
    nama: target.name,
    body_type: isMoon ? 'moon' : 'planet',
    parent_planet_id: isMoon ? toSupabasePlanetId(target.parent) : null,
    urutan_planet: target.order || (isMoon ? 8 + MOONS.findIndex((x) => x.id === target.id) + 1 : 1),
    deskripsi_materi: target.desc,
    diameter_km: target.radiusKm * 2,
    perbandingan_bumi: isEarth ? 'Standar acuan (1,00×)' : `${nf((target.radiusKm * 2) / (6371.0084 * 2), 2)}× ukuran Bumi`,
    periode_rotasi: rotText,
    subteks_rotasi: isMoon ? 'Terkunci Pasang Surut' : (retro ? 'Rotasi berlawanan arah (retrograd)' : 'Rotasi searah orbit (prograd)'),
    periode_orbit: orbText,
    subteks_orbit: isMoon
      ? `Mengelilingi ${target.parent ? target.parent.charAt(0).toUpperCase() + target.parent.slice(1) : 'Planet Induk'}`
      : `Waktu revolusi mengitari Matahari (${nf(target.periodYears, 2)} tahun)`,
    kemiringan_sumbu: `${nf(target.tilt || 0, 2)}°`,
    suhu_rata_c: target.id === 'venus' ? '465 °C' : target.id === 'merkurius' ? '167 °C' : target.id === 'bumi' ? '15 °C' : target.id === 'mars' ? '-65 °C' : target.id === 'bulan' ? '-20 °C' : target.id === 'titan' ? '-179 °C' : '-130 °C',
    rentang_suhu: target.id === 'bulan' ? 'Rentang ekstrem −130 °C hingga 120 °C' : target.id === 'merkurius' ? 'Rentang ekstrem −180 °C hingga 430 °C' : target.id === 'venus' ? 'Konstan siang & malam akibat efek rumah kaca' : 'Bervariasi sesuai musim dan letak lintang',
    usia_planet: '± 4,5 miliar tahun',
    subteks_usia: 'Terbentuk bersamaan dengan Tata Surya',
    judul_rotasi: isMoon ? 'Sinkronisasi Pasang Surut' : (retro ? 'Arah Rotasi Terbalik (Retrograd)' : 'Arah Rotasi Searah (Prograd)'),
    deskripsi_rotasi: isMoon
      ? 'Rotasi terkunci pasang surut dengan periode rotasi sama dengan periode orbit mengelilingi planet induk.'
      : (retro
        ? `Karena kemiringan sumbunya mencapai ${nf(target.tilt, 1)}°, planet ini berputar terbalik dibandingkan mayoritas planet lain. Di sini Matahari terbit dari barat.`
        : `Planet berotasi searah jarum jam relatif terhadap kutub utara ekliptika dengan kemiringan sumbu ${nf(target.tilt, 1)}°.`),
    sumber_referensi: target.sumber_referensi || (isMoon ? 'NASA Solar System Exploration' : 'NASA Planetary Fact Sheet'),
  };
}

// State terpusat (singleton reaktif)
const state = reactive({
  loading: false,
  loaded: false,
  fromSupabase: false,
  loadedFromDb: {
    planets: false,
    history: false,
    phenomena: false,
    questions: false,
    ships: false,
    myths: false,
    facts: false,
  },
  error: null,
  planets: {},          // key: local_id & supabase_id
  historyEvents: {},    // key: local_id -> array event
  phenomena: {},        // key: local_id
  questions: {},        // key: local_id -> array soal
  ships: {},            // key: local_id
  myths: [],            // array mitos/fakta
  facts: {},            // key: body_id -> array kartu fakta
});

export async function fetchAllPublicContent(force = false) {
  // Hanya lewati jika SELURUH tabel berhasil termuat dari basis data live dan bukan paksa muat ulang
  const allLoadedFromDb = Object.values(state.loadedFromDb).every(Boolean);
  if (state.loaded && allLoadedFromDb && !force) return state;
  if (state.loading) return state;

  state.loading = true;
  state.error = null;

  const client = getSupabaseClient();
  if (!client) {
    // Mode offline / fallback lokal jika konfigurasi Supabase tidak ditemukan
    populateWithFallback();
    state.loading = false;
    state.loaded = true;
    state.fromSupabase = false;
    return state;
  }

  try {
    // Kueri defensif per tabel secara independen tanpa .order() / .eq() SQL berisiko, agar error 1 tabel tidak menggagalkan tabel lain
    const safeFetch = async (tableName) => {
      let timer = null;
      try {
        const queryPromise = client.from(tableName).select('*');
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Timeout kueri Supabase tabel '${tableName}' (${PUBLIC_FETCH_TIMEOUT_MS}ms)`));
          }, PUBLIC_FETCH_TIMEOUT_MS);
        });

        const res = await Promise.race([queryPromise, timeoutPromise]);
        if (res.error) {
          console.warn(`[AstroSphere Supabase] Kueri '${tableName}' galat:`, res.error.message || res.error);
          return { data: null, error: res.error };
        }
        return { data: res.data || [], error: null };
      } catch (err) {
        console.warn(`[AstroSphere Supabase] Exception pada kueri '${tableName}':`, err);
        return { data: null, error: err };
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    // Ambil hanya tabel yang belum berhasil dimuat dari DB (atau semua jika force = true)
    const fetchPromises = [];
    if (!state.loadedFromDb.planets || force) {
      fetchPromises.push(safeFetch('planets').then((res) => ({ table: 'planets', res })));
    }
    if (!state.loadedFromDb.history || force) {
      fetchPromises.push(safeFetch('history_events').then((res) => ({ table: 'history', res })));
    }
    if (!state.loadedFromDb.phenomena || force) {
      fetchPromises.push(safeFetch('phenomena').then((res) => ({ table: 'phenomena', res })));
    }
    if (!state.loadedFromDb.questions || force) {
      fetchPromises.push(safeFetch('questions').then((res) => ({ table: 'questions', res })));
    }
    if (!state.loadedFromDb.ships || force) {
      fetchPromises.push(safeFetch('ships').then((res) => ({ table: 'ships', res })));
    }
    if (!state.loadedFromDb.myths || force) {
      fetchPromises.push(safeFetch('myths').then((res) => ({ table: 'myths', res })));
    }
    if (!state.loadedFromDb.facts || force) {
      fetchPromises.push(safeFetch('facts').then((res) => ({ table: 'facts', res })));
    }

    const results = await Promise.all(fetchPromises);
    const resMap = Object.fromEntries(results.map((r) => [r.table, r.res]));

    // 1. Petakan Planet (Simpan di dua kunci: ID lokal dan ID Supabase agar lookup selalu berhasil)
    if (resMap.planets && !resMap.planets.error && Array.isArray(resMap.planets.data)) {
      const sortedRows = [...resMap.planets.data].sort((a, b) => Number(a.urutan_planet || 0) - Number(b.urutan_planet || 0));
      const pMap = {};
      for (const row of sortedRows) {
        const localId = toLocalPlanetId(row.planet_id);
        const fb = getFallbackScientificData(localId) || {};
        const planetItem = {
          ...fb,
          ...row,
          is_active: row.is_active !== false,
          sumber_referensi: row.sumber_referensi || fb.sumber_referensi || 'NASA Planetary Fact Sheet',
          local_id: localId,
        };
        pMap[localId] = planetItem;
        if (row.planet_id && row.planet_id !== localId) {
          pMap[row.planet_id] = planetItem;
        }
      }
      state.planets = pMap;
      state.loadedFromDb.planets = true;
    } else if (resMap.planets && !state.loadedFromDb.planets) {
      fillPlanetsFallback();
    }

    // 2. Petakan History Events (Urutkan secara kronologis di JavaScript agar tidak bergantung pada .order SQL)
    if (resMap.history && !resMap.history.error && Array.isArray(resMap.history.data)) {
      const hMap = {};
      for (const row of resMap.history.data) {
        if (row.is_active === false) continue;
        const cleanPlanetId = (row.planet_id || '').toLowerCase().trim();
        const localId = toLocalPlanetId(cleanPlanetId);
        const supId = toSupabasePlanetId(cleanPlanetId);

        const yr = row.tahun_kejadian != null ? Number(row.tahun_kejadian) : (row.year != null ? Number(row.year) : 0);

        const eventItem = {
          id: row.event_id || row.id || `evt-${Math.random()}`,
          planet_id: row.planet_id,
          local_planet_id: localId,
          year: yr,
          tahun_kejadian: yr,
          era_label: (row.era_label || '').trim() || 'Sejarah & Bentang Alam',
          title: row.judul || row.title || 'Peristiwa Sejarah',
          judul: row.judul || row.title || 'Peristiwa Sejarah',
          kategori_poi: row.kategori_poi || 'Titik Observasi & Sejarah',
          locationType: row.kategori_poi || 'surface',
          actor: row.nama_wahana || row.actor || '',
          nama_wahana: row.nama_wahana || row.actor || '',
          karakteristik_fisik: row.karakteristik_fisik || '',
          body: row.ringkasan_singkat || row.deskripsi?.slice(0, 120) || row.body || '',
          ringkasan_singkat: row.ringkasan_singkat || row.body || '',
          detail: row.deskripsi || row.detail || '',
          deskripsi: row.deskripsi || row.detail || '',
          gambar_url: row.gambar_url || '',
          sumber_referensi: row.sumber_referensi || '',
          is_active: true,
          memorial: Boolean(row.memorial || (row.kategori_poi && row.kategori_poi.toLowerCase().includes('kenangan')) || (row.judul && row.judul.toLowerCase().includes('kenangan'))),
        };

        const targetKeys = new Set([cleanPlanetId, localId, supId].filter(Boolean));
        for (const k of targetKeys) {
          if (!hMap[k]) hMap[k] = [];
          hMap[k].push(eventItem);
        }
      }

      // Urutkan setiap list planet secara kronologis berdasarkan tahun di JavaScript
      for (const k of Object.keys(hMap)) {
        hMap[k].sort((a, b) => a.year - b.year);
      }

      state.historyEvents = hMap;
      state.loadedFromDb.history = true;
      console.info(`[AstroSphere Supabase] history_events berhasil dimuat: ${resMap.history.data.length} baris.`);
    } else if (resMap.history && !state.loadedFromDb.history) {
      fillHistoryFallback();
    }

    // 3. Petakan Fenomena
    if (resMap.phenomena && !resMap.phenomena.error && Array.isArray(resMap.phenomena.data)) {
      const phMap = {};
      for (const row of resMap.phenomena.data) {
        const localId = toLocalPlanetId(row.planet_id);
        const localPh = PHENOMENA[localId] || {};
        const kv = row.konfigurasi_visual && typeof row.konfigurasi_visual === 'object' ? row.konfigurasi_visual : {};
        const phenoItem = {
          ...localPh,
          ...kv,
          phenomenon_id: row.phenomenon_id,
          planet_id: row.planet_id,
          title: row.judul || localPh.title,
          judul: row.judul || localPh.title,
          short: row.deskripsi_edukatif || row.deskripsi_singkat || localPh.short,
          deskripsi_edukatif: row.deskripsi_edukatif || row.deskripsi_singkat || localPh.short,
          tombol_aksi_label: row.tombol_aksi_label || localPh.tombol_aksi_label || 'Putar Simulasi Fenomena',
          tipe_animasi: row.tipe_animasi || localPh.tipe_animasi || 'CUSTOM_ALIGNMENT',
          konfigurasi_visual: kv,
          penjelasan_matahari: row.penjelasan_matahari || kv.penjelasan_matahari || '',
          penjelasan_bulan: row.penjelasan_bulan || kv.penjelasan_bulan || '',
          judul_matahari: row.judul_matahari || kv.judul_matahari || '',
          judul_bulan: row.judul_bulan || kv.judul_bulan || '',
          sumber_referensi: row.sumber_referensi || kv.sumber_referensi || 'NASA',
          tebak_dulu: row.tebak_dulu || null,
          is_active: row.is_active !== false,
        };
        phMap[localId] = phenoItem;
        if (row.planet_id && row.planet_id !== localId) {
          phMap[row.planet_id] = phenoItem;
        }
      }
      state.phenomena = phMap;
      state.loadedFromDb.phenomena = true;
    } else if (resMap.phenomena && !state.loadedFromDb.phenomena) {
      fillPhenomenaFallback();
    }

    // 4. Petakan Soal Kuis
    if (resMap.questions && !resMap.questions.error && Array.isArray(resMap.questions.data)) {
      const qMap = {};
      for (const row of resMap.questions.data) {
        if (row.is_active === false) continue;
        const localId = toLocalPlanetId(row.planet_id);
        if (!qMap[localId]) qMap[localId] = { topic: `Kuis ${localId}`, questions: [] };

        let options = [];
        if (Array.isArray(row.opsi)) {
          options = row.opsi;
        } else if (Array.isArray(row.pilihan_jawaban)) {
          options = row.pilihan_jawaban;
        } else if (row.pilihan_a != null) {
          options = [row.pilihan_a, row.pilihan_b, row.pilihan_c, row.pilihan_d].filter(Boolean);
        }

        let answer = 0;
        if (Number.isInteger(row.kunci_jawaban)) {
          answer = row.kunci_jawaban;
        } else if (typeof row.jawaban_benar === 'string') {
          const map = { A: 0, B: 1, C: 2, D: 3 };
          answer = map[row.jawaban_benar.toUpperCase()] ?? 0;
        }

        const qItem = {
          id: row.question_id,
          text: row.soal || row.pertanyaan || row.teks_soal || '',
          options,
          answer,
          explanation: row.pembahasan_edukatif || row.penjelasan || row.penjelasan_pembahasan || '',
          points: Number(row.bobot_poin || row.poin_hadiah || 50),
          is_active: true,
        };
        qMap[localId].questions.push(qItem);
        if (row.planet_id && row.planet_id !== localId) {
          if (!qMap[row.planet_id]) qMap[row.planet_id] = { topic: `Kuis ${row.planet_id}`, questions: [] };
          qMap[row.planet_id].questions.push(qItem);
        }
      }
      state.questions = qMap;
      state.loadedFromDb.questions = true;
    } else if (resMap.questions && !state.loadedFromDb.questions) {
      fillQuestionsFallback();
    }

    // 5. Petakan Pesawat
    if (resMap.ships && !resMap.ships.error && Array.isArray(resMap.ships.data)) {
      applyShipsRows(resMap.ships.data);
    } else if (resMap.ships && !state.loadedFromDb.ships) {
      fillShipsFallback();
    }

    // 6. Petakan Mitos atau Fakta (public.myths)
    if (resMap.myths && !resMap.myths.error && Array.isArray(resMap.myths.data)) {
      state.myths = resMap.myths.data.map((row) => ({
        id: row.slug || row.myth_id,
        myth_id: row.myth_id,
        s: row.pernyataan,
        pernyataan: row.pernyataan,
        fact: row.is_fact,
        is_fact: row.is_fact,
        why: row.penjelasan,
        penjelasan: row.penjelasan,
        src: row.sumber_referensi || 'NASA',
        sumber_referensi: row.sumber_referensi || 'NASA',
        points: Number(row.bobot_poin || 10),
        body: row.benda_langit || 'bumi',
        is_active: row.is_active !== false,
      }));
      state.loadedFromDb.myths = true;
    } else if (resMap.myths && !state.loadedFromDb.myths) {
      fillMythsFallback();
    }

    // 7. Petakan Kartu Fakta "Tahukah Kamu?" (public.facts)
    if (resMap.facts && !resMap.facts.error && Array.isArray(resMap.facts.data)) {
      const fMap = {};
      for (const row of resMap.facts.data) {
        if (row.is_active === false) continue;
        const bodyId = String(row.body_id || '').toLowerCase().trim();
        if (!bodyId) continue;
        if (!fMap[bodyId]) fMap[bodyId] = [];
        fMap[bodyId].push({
          id: row.fact_id,
          fact_id: row.fact_id,
          body_id: bodyId,
          h: row.judul || '',
          judul: row.judul || '',
          t: row.isi_fakta || '',
          isi_fakta: row.isi_fakta || '',
          src: row.sumber_referensi || 'NASA',
          sumber_referensi: row.sumber_referensi || 'NASA',
          urutan: Number(row.urutan || 1),
          is_active: true,
        });
      }
      for (const k of Object.keys(fMap)) {
        fMap[k].sort((a, b) => a.urutan - b.urutan);
      }
      state.facts = fMap;
      state.loadedFromDb.facts = true;
    } else if (resMap.facts && !state.loadedFromDb.facts) {
      fillFactsFallback();
    }

    state.fromSupabase = Object.values(state.loadedFromDb).some(Boolean);
    state.loaded = true;

    if (state.fromSupabase) {
      const totalEvents = Object.values(state.historyEvents).flat().length;
      const totalQuizzes = Object.values(state.questions).reduce((acc, q) => acc + (q.questions?.length || 0), 0);
      const totalFacts = Object.values(state.facts).reduce((acc, list) => acc + (list?.length || 0), 0);
      console.info(`[AstroSphere] Status LIVE Supabase termuat: planets=${state.loadedFromDb.planets}, history=${state.loadedFromDb.history} (${totalEvents} peristiwa), pheno=${state.loadedFromDb.phenomena}, quizzes=${totalQuizzes}, ships=${state.loadedFromDb.ships}, myths=${state.loadedFromDb.myths}, facts=${totalFacts}.`);
    }
  } catch (err) {
    console.warn('[AstroSphere] Gagal mengambil data Supabase, menggunakan data lokal:', err);
    state.error = isOfflineOrNetworkError(err) ? OFFLINE_PUBLIC_NOTICE : GENERIC_PUBLIC_ERROR;
    populateWithFallback();
    state.fromSupabase = Object.values(state.loadedFromDb).some(Boolean);
    state.loaded = true;
  } finally {
    state.loading = false;
  }

  return state;
}

function fillPlanetsFallback() {
  const pMap = {};
  for (const p of PLANETS) {
    const item = getFallbackScientificData(p.id);
    pMap[p.id] = item;
    const supId = toSupabasePlanetId(p.id);
    if (supId !== p.id) pMap[supId] = item;
  }
  for (const m of MOONS) {
    const item = getFallbackScientificData(m.id);
    pMap[m.id] = item;
    const supId = toSupabasePlanetId(m.id);
    if (supId !== m.id) pMap[supId] = item;
  }
  state.planets = pMap;
}

function fillHistoryFallback() {
  const hMap = {};
  for (const [planetId, list] of Object.entries(HISTORY)) {
    const items = list.map((e) => ({
      ...e,
      tahun_kejadian: e.year,
      judul: e.title,
      ringkasan_singkat: e.body,
      deskripsi: e.detail || e.body,
      kategori_poi: e.locationType || 'Titik Observasi',
      nama_wahana: e.actor || '',
      karakteristik_fisik: '',
      gambar_url: e.gambar_url || '',
      sumber_referensi: 'NASA / Arsip Sejarah Antariksa',
      era_label: e.year < 1609 ? 'Kuno' : e.year < 1957 ? 'Teleskopik' : 'Era Antariksa',
    }));
    hMap[planetId] = items;
    const supId = toSupabasePlanetId(planetId);
    if (supId !== planetId) hMap[supId] = items;
  }
  state.historyEvents = hMap;
}

function fillPhenomenaFallback() {
  const phMap = { ...PHENOMENA };
  for (const [k, v] of Object.entries(PHENOMENA)) {
    const supId = toSupabasePlanetId(k);
    if (supId !== k) phMap[supId] = v;
  }
  state.phenomena = phMap;
}

function fillQuestionsFallback() {
  const qMap = { ...QUIZ };
  for (const [k, v] of Object.entries(QUIZ)) {
    const supId = toSupabasePlanetId(k);
    if (supId !== k) qMap[supId] = v;
  }
  state.questions = qMap;
}

function numOr(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStatBar(val, fallback) {
  const n = Number(val);
  if (val === null || val === undefined || val === '' || !Number.isFinite(n)) return fallback;
  return n > 1 ? Math.min(1, Math.max(0, n / 100)) : Math.min(1, Math.max(0, n));
}

function applyShipsRows(rows) {
  const sMap = {};
  for (const row of rows || []) {
    const localId = toLocalShipId(row.ship_id);
    const localS = SHIPS[localId] || {};
    const sb = row.statistik_bar && typeof row.statistik_bar === 'object' ? row.statistik_bar : {};
    const ls = localS.stats || {};
    const shipItem = {
      ...localS,
      ...row,
      id: localId,
      ship_id: row.ship_id,
      name: row.nama || localS.name,
      cls: row.kelas_pesawat || row.kategori || localS.cls || 'Pesawat Eksplorasi',
      length: row.panjang_meter ? `${row.panjang_meter} m` : localS.length,
      panjang_meter: numOr(row.panjang_meter, 37),
      price: numOr(row.harga_poin ?? row.biaya_bintang, localS.price ?? 0),
      speed: numOr(row.kecepatan_jelajah, localS.speed ?? 70),
      boost: numOr(row.kecepatan_turbo, localS.boost ?? 4.5),
      accel: numOr(row.akselerasi, localS.accel ?? 1.5),
      turn: numOr(row.kelincahan, localS.turn ?? 1.15),
      stats: {
        Kecepatan: normalizeStatBar(sb.speed ?? sb.Kecepatan, ls.Kecepatan ?? 0.62),
        Kelincahan: normalizeStatBar(sb.agility ?? sb.Kelincahan, ls.Kelincahan ?? 0.92),
        Akselerasi: normalizeStatBar(sb.accel ?? sb.Akselerasi, ls.Akselerasi ?? 0.85),
        'Daya boost': normalizeStatBar(sb.boost ?? sb['Daya boost'], ls['Daya boost'] ?? 0.7),
      },
      desc: row.deskripsi || localS.desc,
      is_active: row.is_active !== false,
    };
    sMap[localId] = shipItem;
    if (row.ship_id && row.ship_id !== localId) {
      sMap[row.ship_id] = shipItem;
    }
  }
  state.ships = sMap;
  state.loadedFromDb.ships = true;
}

async function refreshShips() {
  const client = getSupabaseClient();
  if (!client) return state.ships;
  let timer = null;
  try {
    const queryPromise = client.from('ships').select('*');
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Timeout kueri Supabase tabel 'ships' (${PUBLIC_FETCH_TIMEOUT_MS}ms)`));
      }, PUBLIC_FETCH_TIMEOUT_MS);
    });

    const { data, error: fetchErr } = await Promise.race([queryPromise, timeoutPromise]);
    if (fetchErr || !Array.isArray(data)) return state.ships;
    applyShipsRows(data);
  } catch (err) {
    console.warn('[AstroSphere Supabase] Gagal menyegarkan data pesawat:', err);
  } finally {
    if (timer) clearTimeout(timer);
  }
  return state.ships;
}

function fillShipsFallback() {
  const sMap = {};
  for (const [k, v] of Object.entries(SHIPS)) {
    const item = { ...v, is_active: true };
    sMap[k] = item;
    const supId = toSupabaseShipId(k);
    if (supId !== k) sMap[supId] = item;
  }
  state.ships = sMap;
}

function fillFactsFallback() {
  const fMap = {};
  for (const [bodyId, list] of Object.entries(FACTS)) {
    fMap[bodyId] = list.map((f, idx) => ({
      ...f,
      body_id: bodyId,
      judul: f.h,
      isi_fakta: f.t,
      sumber_referensi: f.src || 'NASA',
      urutan: idx + 1,
      is_active: true,
    }));
  }
  state.facts = fMap;
}

function fillMythsFallback() {
  state.myths = MYTHS.map((m) => ({
    ...m,
    is_fact: m.fact,
    pernyataan: m.s,
    penjelasan: m.why,
    sumber_referensi: m.src,
    bobot_poin: 10,
    is_active: true,
  }));
}

function populateWithFallback() {
  if (!state.loadedFromDb.planets) fillPlanetsFallback();
  if (!state.loadedFromDb.history) fillHistoryFallback();
  if (!state.loadedFromDb.phenomena) fillPhenomenaFallback();
  if (!state.loadedFromDb.questions) fillQuestionsFallback();
  if (!state.loadedFromDb.ships) fillShipsFallback();
  if (!state.loadedFromDb.myths) fillMythsFallback();
  if (!state.loadedFromDb.facts) fillFactsFallback();
}

// Inisialisasi awal dengan data fallback aman agar state langsung terisi secara reaktif sejak detik pertama
populateWithFallback();

export function useSupabaseContent() {
  return {
    state,
    fetchAllPublicContent,
    refreshShips,
    loadAll: fetchAllPublicContent,
    fetchAll: fetchAllPublicContent,
    isLoaded: computed(() => state.loaded),
    isLoading: computed(() => state.loading),
    fromSupabase: computed(() => Object.values(state.loadedFromDb).some(Boolean)),
    loadedFromDb: computed(() => state.loadedFromDb),
    getPlanet: (id) => {
      if (!id) return null;
      const cleanId = String(id).toLowerCase().trim();
      const localId = toLocalPlanetId(cleanId);
      const supId = toSupabasePlanetId(cleanId);
      if (state.loadedFromDb.planets) {
        const hit = state.planets[localId] || state.planets[supId] || state.planets[cleanId];
        if (hit) return hit;
        if (PLANETS.some((p) => p.id === localId) || MOONS.some((m) => m.id === localId)) {
          return { ...(getFallbackScientificData(localId) || {}), is_active: false };
        }
      }
      return state.planets[localId] || state.planets[supId] || state.planets[cleanId] || getFallbackScientificData(localId) || getFallbackScientificData(cleanId) || null;
    },
    getHistory: (id) => {
      if (!id) return [];
      const cleanId = String(id).toLowerCase().trim();
      const localId = toLocalPlanetId(cleanId);
      const supId = toSupabasePlanetId(cleanId);
      if (state.loadedFromDb.history && (PLANETS.some((p) => p.id === localId) || MOONS.some((m) => m.id === localId))) {
        return state.historyEvents[localId] || state.historyEvents[supId] || state.historyEvents[cleanId] || [];
      }
      return (
        state.historyEvents[localId] ||
        state.historyEvents[supId] ||
        state.historyEvents[cleanId] ||
        state.historyEvents[id] ||
        HISTORY[localId] ||
        HISTORY[supId] ||
        HISTORY[cleanId] ||
        HISTORY[id] ||
        []
      );
    },
    getPhenomenon: (id) => {
      if (!id) return null;
      const localId = toLocalPlanetId(id);
      if (state.loadedFromDb.phenomena) {
        return state.phenomena[localId] || state.phenomena[id] || null;
      }
      return state.phenomena[localId] || state.phenomena[id] || PHENOMENA[localId] || PHENOMENA[id] || null;
    },
    getQuiz: (id) => {
      if (!id) return null;
      const localId = toLocalPlanetId(id);
      if (state.loadedFromDb.questions) {
        return state.questions[localId] || state.questions[id] || { topic: `Kuis ${localId}`, questions: [] };
      }
      return state.questions[localId] || state.questions[id] || QUIZ[localId] || QUIZ[id] || null;
    },
    getShip: (id) => {
      if (!id) return null;
      const localId = toLocalShipId(id);
      const fallbackS = SHIPS[localId] || SHIPS[id] || {};
      const liveMap = state.ships || {};
      const liveS = liveMap[localId] || liveMap[id] || liveMap[toSupabaseShipId(localId)];
      if (state.loadedFromDb.ships && (!liveS || liveS.is_active === false)) {
        return { ...fallbackS, id: localId, is_active: false };
      }
      if (liveS) return liveS;
      return SHIPS[localId] ? { ...fallbackS, id: localId, is_active: true } : null;
    },
    getShips: () => {
      const liveMap = state.ships || {};
      const res = {};
      for (const id of SHIP_IDS) {
        const fallbackS = SHIPS[id] || {};
        const supId = toSupabaseShipId(id);
        const liveS = liveMap[id] || liveMap[supId];
        if (state.loadedFromDb.ships && (!liveS || liveS.is_active === false)) {
          res[id] = { ...fallbackS, is_active: false };
        } else if (liveS) {
          res[id] = { ...fallbackS, ...liveS, id, is_active: true };
        } else {
          res[id] = { ...fallbackS, id, is_active: true };
        }
      }
      return res;
    },
    getFacts: (id) => {
      if (!id) return [];
      const cleanId = toLocalPlanetId(String(id).toLowerCase().trim());
      if (state.loadedFromDb.facts) {
        return state.facts[cleanId] || state.facts[id] || [];
      }
      return state.facts[cleanId] || state.facts[id] || FACTS[cleanId] || FACTS[id] || [];
    },
    facts: computed(() => state.facts),
    allPlanets: computed(() => {
      return PLANETS.map((fallbackP) => {
        const supId = toSupabasePlanetId(fallbackP.id);
        const live = state.planets[fallbackP.id] || state.planets[supId];
        const active = state.loadedFromDb.planets
          ? (!!live && live.is_active !== false)
          : (!live || live.is_active !== false);
        const data = live || {};
        return {
          ...fallbackP,
          ...data,
          id: fallbackP.id,
          name: data.nama || data.name || fallbackP.name,
          order: data.urutan_planet ?? fallbackP.order,
          desc: data.deskripsi_materi || data.desc || fallbackP.desc,
          color: fallbackP.color,
          sumber_referensi: data.sumber_referensi || fallbackP.sumber_referensi,
          is_active: active,
        };
      }).sort((a, b) => (a.order || 0) - (b.order || 0));
    }),
    allMoons: computed(() => {
      return MOONS.map((fallbackM) => {
        const supId = toSupabasePlanetId(fallbackM.id);
        const live = state.planets[fallbackM.id] || state.planets[supId];
        const active = state.loadedFromDb.planets
          ? (!!live && live.is_active !== false)
          : (!live || live.is_active !== false);
        const data = live || {};
        return {
          ...fallbackM,
          ...data,
          id: fallbackM.id,
          name: data.nama || data.name || fallbackM.name,
          desc: data.deskripsi_materi || data.desc || fallbackM.desc,
          color: fallbackM.color,
          sumber_referensi: data.sumber_referensi || fallbackM.sumber_referensi,
          is_active: active,
        };
      });
    }),
    isBodyActive: (id) => {
      if (!id) return true;
      const cleanId = String(id).toLowerCase().trim();
      const localId = toLocalPlanetId(cleanId);
      const supId = toSupabasePlanetId(cleanId);
      if (state.loadedFromDb.planets) {
        const hit = state.planets[localId] || state.planets[supId] || state.planets[cleanId];
        return hit ? hit.is_active !== false : false;
      }
      const hit = state.planets[localId] || state.planets[supId] || state.planets[cleanId];
      return hit ? hit.is_active !== false : true;
    },
    isPlanetActive: (id) => {
      if (!id) return true;
      const cleanId = String(id).toLowerCase().trim();
      const localId = toLocalPlanetId(cleanId);
      const supId = toSupabasePlanetId(cleanId);
      if (state.loadedFromDb.planets) {
        const hit = state.planets[localId] || state.planets[supId] || state.planets[cleanId];
        return hit ? hit.is_active !== false : false;
      }
      const hit = state.planets[localId] || state.planets[supId] || state.planets[cleanId];
      return hit ? hit.is_active !== false : true;
    },
    moons: computed(() => {
      return MOONS.map((fallbackM) => {
        const supId = toSupabasePlanetId(fallbackM.id);
        const live = state.planets[fallbackM.id] || state.planets[supId];
        if (state.loadedFromDb.planets && (!live || live.is_active === false)) {
          return null;
        }
        if (live && live.is_active === false) {
          return null;
        }
        const data = live || {};
        return {
          ...fallbackM,
          ...data,
          id: fallbackM.id,
          name: data.nama || data.name || fallbackM.name,
          desc: data.deskripsi_materi || data.desc || fallbackM.desc,
          color: fallbackM.color,
          sumber_referensi: data.sumber_referensi || fallbackM.sumber_referensi,
          is_active: true,
        };
      }).filter(Boolean);
    }),
    planets: computed(() => {
      return PLANETS.map((fallbackP) => {
        const supId = toSupabasePlanetId(fallbackP.id);
        const live = state.planets[fallbackP.id] || state.planets[supId];
        if (state.loadedFromDb.planets && (!live || live.is_active === false)) {
          return null;
        }
        if (live && live.is_active === false) {
          return null;
        }
        const data = live || {};
        return {
          ...fallbackP,
          ...data,
          id: fallbackP.id,
          name: data.nama || data.name || fallbackP.name,
          order: data.urutan_planet ?? fallbackP.order,
          desc: data.deskripsi_materi || data.desc || fallbackP.desc,
          color: fallbackP.color,
          sumber_referensi: data.sumber_referensi || fallbackP.sumber_referensi,
          is_active: true,
        };
      })
        .filter(Boolean)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    }),
    ships: computed(() => {
      const liveMap = state.ships || {};
      return SHIP_IDS.map((id) => {
        const fallbackS = SHIPS[id] || {};
        const supId = toSupabaseShipId(id);
        const liveS = liveMap[id] || liveMap[supId];
        if (state.loadedFromDb.ships && (!liveS || liveS.is_active === false)) {
          return null;
        }
        const data = liveS || {};
        return {
          ...fallbackS,
          ...data,
          id,
          name: data.nama || data.name || fallbackS.name,
          desc: data.deskripsi || data.desc || fallbackS.desc,
          price: data.harga_poin ?? data.biaya_bintang ?? data.price ?? fallbackS.price ?? 0,
          cls: data.kelas_pesawat || data.kategori || data.kelas || data.cls || fallbackS.cls || 'Pesawat Eksplorasi',
          stats: data.stats || fallbackS.stats || {},
          is_active: true,
        };
      }).filter(Boolean);
    }),
    getMyths: () => (state.loadedFromDb.myths ? state.myths : (state.myths.length ? state.myths : MYTHS)),
    myths: computed(() => (state.loadedFromDb.myths ? state.myths : (state.myths.length ? state.myths : MYTHS))),
  };
}
