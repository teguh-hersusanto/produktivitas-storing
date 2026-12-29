// Heatmap lokasi gudang baru: jumlah article di tiap lokasi, dari sheet HEATMAP LOKASI GUDANG BARU.
// Satu baris DATA.heatmap = satu rak: { lorong, rak, isi, stok }. isi = 16 angka urut 1A, 1B, 2A, ... 8B. null = lokasinya tidak ada.
// stok[urutan] = { sku: qty } di lokasi itu, dan DATA.artikel = { sku: nama }.

const batasArticle = level => level === 1 ? 4 : 1; // lebih dari ini = over
const nol = (n, panjang) => String(n).padStart(panjang, '0');
const PETA = { kiri: 22, rak: 18, kotak: 8, baris: 15, atas: 18, jalan: 30 }; // ukuran gambar
let sedangMuat = false, galatHeatmap = '';

/** Data heatmap baru diambil saat menunya dibuka, supaya halaman lain tidak ikut lambat. */
async function muatHeatmap() {
  if (sedangMuat) return;
  sedangMuat = true;
  try {
    const { heatmap, artikel } = await minta('heatmap');
    Object.assign(DATA, { heatmap, artikel });
    saring.lorong = lorongAwal();
  } catch (galat) {
    galatHeatmap = galat.message;
  }
  sedangMuat = false;
  if (halaman === 'heatmap') pindah();
}

/** Semua lokasi yang ada, satu baris per lokasi. */
function daftarLokasi() {
  return DATA.heatmap.flatMap(r => r.isi.map((article, i) => {
    const level = Math.floor(i / 2) + 1;
    return { lorong: r.lorong, rak: r.rak, level, sisi: 'AB'[i % 2], article, over: article > batasArticle(level) };
  })).filter(l => l.article !== null);
}

function namaLokasi(l) {
  return `${nol(l.lorong, 2)}.${nol(l.rak, 3)}.${l.level}${l.sisi}`;
}

/** Yang pertama dibuka: lorong dengan lokasi over terbanyak. */
function lorongAwal() {
  if (!DATA.heatmap) return [];
  const over = {};
  daftarLokasi().forEach(l => over[l.lorong] = (over[l.lorong] || 0) + l.over);
  return Object.keys(over).sort((a, b) => over[b] - over[a]).slice(0, 1);
}

function isiHeatmap() {
  if (!DATA.heatmap) {
    const pesan = galatHeatmap;
    galatHeatmap = '';
    if (!pesan) muatHeatmap();
    return `<section class="kaca kartu"><p class="hampa">${pesan ? aman(pesan) + ' Klik menu Heatmap lokasi untuk mencoba lagi.' : 'Memuat heatmap...'}</p></section>`;
  }
  const semua = daftarLokasi(), nomor = [...new Set(semua.map(l => l.lorong))].sort((a, b) => a - b);
  const pilih = semua.filter(l => lolos('lorong', l.lorong));
  const terisi = pilih.filter(l => l.article), over = pilih.filter(l => l.over);
  const tombol = nomor.map(n => {
    const jumlahOver = semua.filter(l => l.lorong === n && l.over).length;
    return `<button data-lorong="${n}" aria-pressed="${saring.lorong.includes(String(n))}"><b>${nol(n, 2)}</b><small>${jumlahOver} over</small></button>`;
  }).join('');
  const baris = [...over].sort((a, b) => b.article - a.article || namaLokasi(a).localeCompare(namaLokasi(b)))
    .map(l => `<tr><td><b>${namaLokasi(l)}</b></td><td>Level ${l.level}</td><td class="angka">${l.article}</td><td class="angka">${batasArticle(l.level)}</td><td class="angka">${l.article - batasArticle(l.level)}</td></tr>`);

  return kartuAngka([
    ['Lokasi terisi', terisi.length, `${pilih.length ? Math.round(terisi.length / pilih.length * 100) : 0}% dari ${angka(pilih.length)} lokasi`],
    ['Lokasi kosong', pilih.length - terisi.length, 'belum ada article'],
    ['Over level 1', over.filter(l => l.level === 1).length, 'lebih dari 4 article'],
    ['Over level 2-8', over.filter(l => l.level > 1).length, 'lebih dari 1 article']]) +
    `<section class="kaca kartu pilih-lorong"><h2>Pilih lorong</h2><div><button data-lorong="" aria-pressed="${!saring.lorong.length}"><b>Semua</b><small>${semua.filter(l => l.over).length} over</small></button>${tombol}</div></section>
    <section class="kaca kartu"><div class="kartu-atas"><h2>Jumlah article per lokasi</h2>
      <p class="skala"><i class="k0"></i>Kosong<i class="k1"></i>1<i class="k2"></i>2<i class="k3"></i>3<i class="k4"></i>4 article<i class="kx"></i>Over</p></div>
      ${nomor.filter(n => lolos('lorong', n)).map(petaLorong).join('')}
      <p class="ket-batang">Over = lebih dari 4 article di level 1, atau lebih dari 1 article di level 2 sampai 8. Arahkan kursor ke satu kotak untuk melihat lokasi dan isinya.</p><div id="tipLokasi" hidden></div></section>
    <section class="kaca kartu berisi"><div class="kartu-atas"><h2>Daftar lokasi over</h2><small>${angka(over.length)} lokasi, terbanyak dulu</small></div>
      ${baris.length ? tabelPanjang('<th>Lokasi</th><th>Level</th><th class="angka">Jumlah article</th><th class="angka">Batas</th><th class="angka">Kelebihan</th>', baris) : '<p class="hampa">Tidak ada lokasi over.</p>'}</section>`;
}

/** Dilihat dari jalan lorong, sama seperti di sheet: rak ganjil di atas, rak genap di bawah, dan level 1 paling dekat ke jalan. */
function petaLorong(nomor) {
  const P = PETA, bawah = P.atas + 8 * P.baris + P.jalan, lebar = P.kiri + 54 * P.rak, tinggi = bawah + 8 * P.baris + P.atas;
  const jalur = {}; // satu garis bentuk per warna, supaya ringan di laptop
  DATA.heatmap.filter(r => r.lorong === nomor).forEach(r => r.isi.forEach((article, i) => {
    if (article === null) return;
    const level = Math.floor(i / 2) + 1, ganjil = r.rak % 2, kanan = ganjil ? i % 2 : 1 - i % 2; // di sisi genap, B ada di kiri
    const x = P.kiri + Math.floor((r.rak - 1) / 2) * P.rak + kanan * (P.kotak + 0.5);
    const y = ganjil ? P.atas + (8 - level) * P.baris : bawah + (level - 1) * P.baris;
    const warna = article > batasArticle(level) ? 'kx' : 'k' + article;
    jalur[warna] = (jalur[warna] || '') + `M${x} ${y}h${P.kotak}v${P.baris - 2}h-${P.kotak}z`;
  }));
  const label = [];
  for (let i = 0; i < 54; i += 3) {
    const x = P.kiri + i * P.rak + P.kotak;
    label.push(`<text x="${x}" y="${P.atas - 6}" text-anchor="middle">${nol(i * 2 + 1, 3)}</text><text x="${x}" y="${tinggi - 4}" text-anchor="middle">${nol(i * 2 + 2, 3)}</text>`);
  }
  for (let level = 1; level <= 8; level++) label.push(`<text x="4" y="${P.atas + (8 - level) * P.baris + 10}">${level}</text><text x="4" y="${bawah + (level - 1) * P.baris + 10}">${level}</text>`);
  return `<svg class="peta" data-nomor="${nomor}" viewBox="0 0 ${lebar} ${tinggi}" role="img" aria-label="Peta lorong ${nomor}. Lokasi over ditulis di tabel bawah.">
    ${Object.keys(jalur).map(w => `<path class="${w}" d="${jalur[w]}"/>`).join('')}${label.join('')}
    <text class="jalan" x="${lebar / 2}" y="${bawah - P.jalan / 2 + 4}" text-anchor="middle">LORONG ${nol(nomor, 2)}</text></svg>`;
}

/** Daftar artikel di satu lokasi, qty terbanyak dulu. */
function daftarArtikel(stok) {
  return Object.entries(stok || {}).sort((a, b) => b[1] - a[1])
    .map(([sku, qty]) => `<tr><td>${aman(sku)}</td><td>${aman(DATA.artikel[sku])}</td><td class="angka">${angka(qty)}</td></tr>`).join('');
}

/** Keterangan satu kotak di bawah kursor. */
function tunjukLokasi(e) {
  const peta = e.target.closest('.peta'), tip = $('tipLokasi'), P = PETA;
  if (!tip) return;
  tip.hidden = true;
  if (!peta) return;
  const kotak = peta.getBoundingClientRect(), skala = peta.viewBox.baseVal.width / kotak.width;
  const x = (e.clientX - kotak.left) * skala - P.kiri, y = (e.clientY - kotak.top) * skala - P.atas;
  const bawah = 8 * P.baris + P.jalan, ganjil = y < 8 * P.baris;
  const level = ganjil ? 8 - Math.floor(y / P.baris) : Math.floor((y - bawah) / P.baris) + 1;
  if (x < 0 || y < 0 || level < 1 || level > 8) return;
  const kolom = Math.floor(x / P.rak), kanan = x % P.rak >= P.kotak + 0.25 ? 1 : 0, sisi = ganjil ? kanan : 1 - kanan;
  const rak = kolom * 2 + (ganjil ? 1 : 2), lorong = Number(peta.dataset.nomor);
  const r = DATA.heatmap.find(d => d.lorong === lorong && d.rak === rak), urutan = (level - 1) * 2 + sisi, article = r ? r.isi[urutan] : null;
  if (article === null) return;
  tip.innerHTML = `<b>${namaLokasi({ lorong, rak, level, sisi: 'AB'[sisi] })}</b> ${article ? article + ' article' : 'kosong'}${article > batasArticle(level) ? ', over' : ''}`;
  const isiLokasi = daftarArtikel(r.stok && r.stok[urutan]);
  if (isiLokasi) tip.innerHTML += `<table><tr><th>SKU</th><th>Artikel</th><th class="angka">Qty</th></tr>${isiLokasi}</table>`;
  tip.hidden = false;
  // Kalau tidak muat, pindah ke kiri kursor dan geser ke atas secukupnya, supaya kotaknya tidak tertutup
  const muat = e.clientX + 14 + tip.offsetWidth < document.documentElement.clientWidth;
  tip.style.left = Math.max(8, muat ? e.clientX + 14 : e.clientX - 14 - tip.offsetWidth) + 'px';
  tip.style.top = Math.max(8, Math.min(e.clientY + 16, innerHeight - tip.offsetHeight - 8)) + 'px';
}
