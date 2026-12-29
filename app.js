const $ = id => document.getElementById(id);
const angka = n => Math.round(n).toLocaleString('id-ID');
const aman = teks => String(teks).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const jumlah = (daftar, ambil) => daftar.reduce((total, x) => total + (ambil(x) || 0), 0);
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SATUAN = { Picking: 'Case ID', Putaway: 'LPN', Replenish: 'SKU', Pressing: 'lokasi' };

let DATA;  // diisi pakaiData, dari Apps Script atau data contoh
let orang; // NIK ke data orangnya
let halaman = 'ringkasan';
const HAL_ORANG = ['orang', 'kehadiran'], HAL_CASE = ['berulang', 'detail'];
// Semua pilihan saringan. Daftar kosong = Semua. Tanggal berlaku di semua halaman, sisanya hanya di halaman yang punya saringannya.
const saring = { area: [], dari: '', sampai: '', alasan: [], batch: [], status: [], proses: [], lorong: [], penuh: false, buka: '' };
let shift = 0; // 0 = semua shift, hanya dipakai untuk periode satu hari
let urut = 'rendah';
let titik = [];      // titik grafik tren yang sedang tampil

function tanggalTeks(tgl, denganTahun) {
  const [t, b, h] = tgl.split('-');
  return Number(h) + ' ' + BULAN[b - 1] + (denganTahun ? ' ' + t : '');
}

// ---------- Area dan rentang tanggal ----------

function areaCocok(a) {
  return !saring.area.length || saring.area.includes(String(a));
}

function areaTampil() {
  return [1, 2, 3].filter(areaCocok);
}

function teksArea() {
  return saring.area.length ? 'Area ' + [...saring.area].sort().join(' + ') : 'Semua area';
}

/** Area awal: semua, atau areanya sendiri untuk anggota. */
function areaAwal() {
  return DATA.pengguna.area ? [String(DATA.pengguna.area)] : [];
}

function hariDalamBulan(bulan) {
  const n = new Date(bulan.slice(0, 4), bulan.slice(5), 0).getDate();
  return Array.from({ length: n }, (_, i) => bulan + '-' + String(i + 1).padStart(2, '0'));
}

function namaBulan(bulan) {
  return BULAN[bulan.slice(5) - 1] + ' ' + bulan.slice(0, 4);
}

function pilihBulan(bulan) {
  const hari = hariDalamBulan(bulan);
  saring.dari = hari[0];
  saring.sampai = hari.at(-1);
}

/** Mengubah satu ujung rentang. Kalau jadi terbalik, ujung satunya ikut disamakan. */
function ubahTanggal(ujung, tgl) {
  saring[ujung] = tgl;
  if (saring.dari > saring.sampai) saring.dari = saring.sampai = tgl;
}

/** Nama bulannya kalau rentang tepat satu bulan penuh, kalau tidak null. */
function bulanPenuh() {
  const hari = hariDalamBulan(saring.dari.slice(0, 7));
  return saring.dari === hari[0] && saring.sampai === hari.at(-1) ? saring.dari.slice(0, 7) : null;
}

function teksRentang(dari, sampai) {
  if (dari === sampai) return tanggalTeks(dari, true);
  const awal = dari.slice(0, 7) === sampai.slice(0, 7) ? Number(dari.slice(8)) : tanggalTeks(dari, dari.slice(0, 4) !== sampai.slice(0, 4));
  return awal + ' sampai ' + tanggalTeks(sampai, true);
}

function teksPeriode() {
  return bulanPenuh() ? namaBulan(bulanPenuh()) : teksRentang(saring.dari, saring.sampai);
}

function dalamPeriode(x) {
  return x.tgl >= saring.dari && x.tgl <= saring.sampai;
}

/** Tanggal untuk tren, riwayat, dan tabel persentase: sesuai periode, atau sebulan penuh kalau periodenya cuma satu hari. */
function hariTren() {
  if (saring.dari === saring.sampai) return hariDalamBulan(saring.dari.slice(0, 7));
  const hari = [];
  for (let t = new Date(saring.dari); t <= new Date(saring.sampai); t.setUTCDate(t.getUTCDate() + 1)) hari.push(t.toISOString().slice(0, 10));
  return hari;
}

function teksTren() {
  return saring.dari === saring.sampai ? namaBulan(saring.dari.slice(0, 7)) : teksPeriode();
}

/** Skor rata-rata, ditimbang jam yang dinilai. Hasilnya null kalau tidak ada yang dinilai. */
function capaian(harian) {
  const dinilai = harian.filter(h => h.skor !== null);
  return dinilai.length ? jumlah(dinilai, h => h.skor * h.jam) / jumlah(dinilai, h => h.jam) : null;
}

function nilai(skor) {
  if (skor === null) return '<span class="nilai netral">Tidak dinilai</span>';
  return `<span class="nilai ${kelas(skor)}">${Math.round(skor * 100)}%</span>`;
}

function kelas(skor) {
  const persen = Math.round(skor * 100);
  return persen >= 100 ? 'baik' : persen >= 80 ? 'dekat' : 'kurang';
}

function batang(skor) {
  return `<div class="batang"><i style="width:${Math.min(skor / 1.25, 1) * 100}%"></i></div>`;
}

/**
 * Hasil dan target per jobdesk. "Picking Lorong 8" atau "Teammate Putaway" ikut kelompoknya, sama seperti tab Rekap.
 * Hasil di luar plot (jam 0) dan hasil tanpa target ikut dijumlah, tapi tidak ikut persen.
 */
function perJobdesk(aktivitas) {
  return Object.keys(SATUAN).map(nama => {
    const a = aktivitas.filter(x => x.jobdesk.includes(nama));
    const target = jumlah(a, x => x.target);
    return { nama, hasil: jumlah(a, x => x.hasil), target, tanpa: jumlah(a.filter(x => !x.target), x => x.hasil),
      persen: target ? jumlah(a.filter(x => x.target), x => x.hasil) / target : null, luar: jumlah(a.filter(x => !x.jam), x => x.hasil) };
  }).filter(j => j.hasil || j.target);
}

function barisJobdesk(j) {
  return `<div class="baris"><div class="baris-atas"><span>${j.nama} <small>${SATUAN[j.nama]}</small></span>
    <span><b>${angka(j.hasil)}</b> <small>${j.target ? 'dari ' + angka(j.target) : tanpaTarget(j)}</small></span></div>
    ${j.target ? batang(j.persen) : ''}</div>`;
}

function tanpaTarget(j) {
  return j.luar === j.hasil ? 'di luar plot' : 'tanpa target';
}

function dataPeriode() {
  return { harian: DATA.harian.filter(dalamPeriode), aktivitas: DATA.aktivitas.filter(dalamPeriode) };
}

/** Satu baris per orang untuk periode dan area yang dipilih. */
function daftarOrang(harian, aktivitas) {
  return [...new Set(harian.map(h => h.nik))].map(nik => {
    const h = harian.filter(x => x.nik === nik);
    return { ...orang.get(nik), h, skor: capaian(h), job: perJobdesk(aktivitas.filter(a => a.nik === nik)) };
  });
}

function urutkan(daftar, cara) {
  return [...daftar].sort((a, b) => {
    if (cara !== 'nama' && a.skor !== b.skor) {
      if (a.skor === null) return 1; // yang tidak dinilai selalu di bawah
      if (b.skor === null) return -1;
      return cara === 'rendah' ? a.skor - b.skor : b.skor - a.skor;
    }
    return a.nama.localeCompare(b.nama);
  });
}

function rincian(o) {
  return o.job.map(j => `${j.nama} ${angka(j.hasil)}${j.target ? '/' + angka(j.target) : ''}`).join(', ');
}

function hitungHadir(harian) {
  return ['Hadir', 'Tidak hadir', 'Cuti', 'Libur'].map(k => harian.filter(h => h.kehadiran === k).length);
}

/** Menampilkan isi baru dengan gerakan masuk. Dipakai untuk semua perpindahan, kecuali saat mengetik pencarian. */
function pindah() {
  tampilkan();
  $('isi').classList.remove('gerak');
  void $('isi').offsetWidth; // supaya gerakannya mulai lagi dari awal
  $('isi').classList.add('gerak');
}

/** Kotak putih di belakang menu yang sedang aktif. Bergeser ke tombol yang baru dipilih. */
function pasangPenanda() {
  const tombol = document.querySelector('#menu [aria-current]');
  $('penandaMenu').style.cssText = `width:${tombol.offsetWidth}px;height:${tombol.offsetHeight}px;transform:translate(${tombol.offsetLeft}px,${tombol.offsetTop}px)`;
}

function tampilkan() {
  const semua = dataPeriode();
  const harian = semua.harian.filter(h => areaCocok(h.area));
  const nikArea = new Set(harian.map(h => h.nik));
  const aktivitas = semua.aktivitas.filter(a => nikArea.has(a.nik));
  const satuHari = saring.dari === saring.sampai;

  document.querySelectorAll('#menu button').forEach(b => b.value === halaman ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('periode').hidden = HAL_CASE.includes(halaman) || halaman === 'heatmap'; // Case ID memilih tanggal lewat saringan, heatmap selalu keadaan terakhir
  $('dari').value = saring.dari;
  $('sampai').value = saring.sampai;
  $('cari').placeholder = HAL_CASE.includes(halaman) ? 'Cari SKU atau Case ID' : 'Cari nama atau NIK';

  const [judul, keterangan, isi] = {
    ringkasan: [DATA.pengguna.nama, 'Selamat datang', isiRingkasan],
    berulang: ['Balikan berulang', 'Managemen Case ID, ' + namaBulan(bulanDipilih()), isiBerulang],
    detail: ['Detail balikan', 'Managemen Case ID, ' + teksPeriode(), isiDetail],
    persentase: ['Persentase picking', 'Pergerakan per lorong, ' + teksTren(), isiPersentase],
    orang: ['Per orang', 'Klik satu baris untuk melihat rincian dan riwayat', isiOrang],
    heatmap: ['Heatmap lokasi', 'Jumlah article per lokasi di gudang baru', isiHeatmap],
    [halaman in HAL_PRODUK ? halaman : 'produk']: [HAL_PRODUK[halaman], 'Per area dan per orang, ' + teksPeriode(), isiProduk],
    kehadiran: ['Kehadiran', satuHari ? 'Status kehadiran hari itu' : 'Jumlah hari per orang, ' + teksPeriode(), isiKehadiran]
  }[halaman];
  pasangPenanda();
  $('judul').textContent = judul;
  $('keterangan').textContent = keterangan;
  $('isi').innerHTML = isi(harian, aktivitas, satuHari);
}

/** Capaian per tanggal. Tanggal tanpa nilai dilewati. */
function trenHarian() {
  return hariTren().map(tgl => {
    const h = DATA.harian.filter(x => x.tgl === tgl);
    return { tgl, tim: capaian(h.filter(x => areaCocok(x.area))), semua: capaian(h) };
  }).filter(x => x.tim !== null);
}

/** Garis semua area hanya untuk yang boleh melihat semua area dan sedang memilih area tertentu. */
function dibandingkan() {
  return saring.area.length && !DATA.pengguna.area;
}

/** Capaian periode sebelumnya: hari sebelumnya yang ada datanya, atau bulan sebelumnya. Rentang lain tidak dibandingkan. */
function sebelumnya(satuHari) {
  const p = satuHari ? saring.dari : bulanPenuh();
  const semua = [...new Set(DATA.harian.map(h => satuHari ? h.tgl : h.tgl.slice(0, 7)))].sort();
  const lalu = semua[semua.indexOf(p) - 1];
  return lalu && { nama: satuHari ? tanggalTeks(lalu) : BULAN[lalu.slice(5) - 1], skor: capaian(DATA.harian.filter(h => h.tgl.startsWith(lalu) && areaCocok(h.area))) };
}

function isiRingkasan(harian, aktivitas, satuHari) {
  const skor = capaian(harian);
  const persen = skor === null ? null : Math.round(skor * 100);
  const lalu = sebelumnya(satuHari);
  const beda = lalu && lalu.skor !== null && persen !== null ? persen - Math.round(lalu.skor * 100) : null;
  const dinilai = daftarOrang(harian, aktivitas).filter(o => o.skor !== null);
  const capai = dinilai.filter(o => Math.round(o.skor * 100) >= 100).length;
  const hadir = hitungHadir(harian);
  titik = trenHarian();

  const job = perJobdesk(aktivitas);
  const kartuJob = Object.keys(SATUAN).map(nama => {
    const j = job.find(x => x.nama === nama) || { hasil: 0, target: 0, persen: null };
    return `<section class="kaca kartu sejajar"><div><h3>${ikon(nama)}${nama}</h3><p class="besar">${angka(j.hasil)}</p>
      <small>${j.target ? `dari ${angka(j.target)} ${SATUAN[nama]}` : j.hasil ? tanpaTarget(j) : 'tidak ada plot'}</small>
      ${j.target && j.tanpa ? `<small class="luar">${angka(j.tanpa)} tanpa target</small>` : ''}</div>${lingkaran(j.persen)}</section>`;
  }).join('');
  const lima = (judul, cara) => `<section class="kaca kartu lima"><h3>${ikon(cara)}${judul}</h3>${dinilai.length ? `<table><tbody>${urutkan(dinilai, cara).slice(0, 5).map(barisLima).join('')}</tbody></table>` : '<p class="hampa">Belum ada orang yang dinilai.</p>'}</section>`;

  return `${isiFulfillment()}
    <h2 class="bagian">Produktivitas ${teksPeriode()}</h2>
    <div class="kisi hasil">
      <section class="kartu-utama"><h3>Capaian ${saring.area.length ? teksArea().toLowerCase() : 'tim'}</h3>${pengukur(skor)}
        <p>${beda === null ? 'dari target' : `<b>${beda > 0 ? '+' : ''}${beda} poin</b> dari ${lalu.nama}`}</p>
        <p><b>${capai} dari ${dinilai.length} orang</b><br>mencapai target</p><small>Garis kuning = target 100%</small></section>
      <div class="kisi empat-job">${kartuJob}</div>
      <section class="kaca kartu"><h3>${ikon('area')}Absensi area</h3>${absensiArea(satuHari)}</section>
    </div>
    <h2 class="bagian">Persentase picking</h2>
    ${kartuPersen()}
    <h2 class="bagian">Tren dan kehadiran</h2>
    <div class="kisi duatiga">
      <section class="kaca kartu"><div class="kartu-atas"><div><h3>${ikon('tren')}Tren capaian</h3>${keteranganTren()}</div>
        <dl class="angka-tren"><div><dt>Tertinggi</dt><dd>${persenTitik(Math.max)}</dd></div><div><dt>Terendah</dt><dd>${persenTitik(Math.min)}</dd></div></dl></div>${grafikTren()}</section>
      <section class="kaca kartu"><h3>${ikon('hadir')}Kehadiran</h3>${donat(hadir)}<small>Persen hadir dihitung dari jadwal masuk.</small></section>
    </div>
    <div class="bagian-atas"><h2 class="bagian">Orang</h2><button class="utama" data-semua>Lihat semua</button></div>
    <div class="kisi dua">${lima('Capaian terendah', 'rendah')}${lima('Capaian tertinggi', 'tinggi')}</div>`;
}

/** Hadir, sakit, dan izin per area. Anggota tim hanya menerima jumlah tidak hadir, karena alasannya tidak dikirim server. */
function absensiArea(satuHari) {
  const periode = dataPeriode().harian.filter(h => areaCocok(h.area));
  if (!periode.length) return '<p class="hampa">Belum ada data.</p>';
  const kolom = DATA.pengguna.area ? [['Hadir', h => h.kehadiran === 'Hadir'], ['Tidak hadir', h => h.kehadiran === 'Tidak hadir']]
    : [['Hadir', h => h.kehadiran === 'Hadir'], ['Sakit', h => h.alasan === 'Sakit'], ['Izin', h => h.alasan === 'Izin']];
  const baris = (nama, h) => `<tr><td>${nama}</td>${kolom.map(([, cocok]) => `<td class="angka">${angka(h.filter(cocok).length)}</td>`).join('')}</tr>`;
  const tanpa = periode.filter(h => h.alasan === 'Tanpa keterangan').length;
  return `<table class="padat"><thead><tr><th></th>${kolom.map(([k]) => `<th class="angka">${k}</th>`).join('')}</tr></thead>
    <tbody>${areaTampil().map(a => baris('Area ' + a, periode.filter(h => h.area === a))).join('')}${areaTampil().length > 1 ? baris('<b>Total</b>', periode) : ''}</tbody></table>
    <p class="ket-batang">${satuHari ? 'Jumlah orang.' : 'Jumlah hari kerja semua orang.'}${tanpa ? ` Tanpa keterangan: ${angka(tanpa)}.` : ''}</p>`;
}

const IKON = {
  Picking: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  Putaway: 'M12 3v10m-4-4 4 4 4-4M4 15v5h16v-5',
  Replenish: 'M5 12a7 7 0 0 1 12-5l2 2m0-5v5h-5M19 12a7 7 0 0 1-12 5l-2-2m0 5v-5h5',
  Pressing: 'M4 4h16M4 20h16M12 7v3m-2-1 2 2 2-2M12 17v-3m-2 1 2-2 2 2',
  area: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  lv1: 'M4 4v16M20 4v16M4 9h16M4 18h16M9 18v-5h6v5',
  lv12: 'M4 4v16M20 4v16M4 11h16M4 18h16M9 18v-4h6v4M9 11V7h6v4',
  tren: 'M4 17l5-6 4 3 7-8M15 6h5v5',
  hadir: 'M8 12l3 3 5-6M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  rendah: 'M12 5v14m-5-5 5 5 5-5',
  tinggi: 'M12 19V5m-5 5 5-5 5 5'
};

function ikon(nama) {
  return `<span class="ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IKON[nama]}"/></svg></span>`;
}

function barisLima(o) {
  return `<tr data-nik="${o.nik}"><td><div class="orang5"><span class="avatar kecil">${inisial(o.nama)}</span>
    <div><button class="nama">${aman(o.nama)}</button><small>${rincian(o)}</small></div></div></td><td>${nilai(o.skor)}</td></tr>`;
}

/** Lingkaran persen kecil. Penuh = 100% atau lebih, warnanya mengikuti status. */
function lingkaran(skor) {
  const keliling = 2 * Math.PI * 24;
  return `<svg class="lingkaran ${skor === null ? '' : 'w-' + kelas(skor)}" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24"/>
    ${skor ? `<circle class="isi" cx="30" cy="30" r="24" transform="rotate(-90 30 30)" stroke-dasharray="${Math.min(skor, 1) * keliling} ${keliling}"/>` : ''}
    <text x="30" y="34" text-anchor="middle">${skor === null ? '-' : Math.round(skor * 100) + '%'}</text></svg>`;
}

/** Pengukur setengah lingkaran, dari 0 sampai 125%. Garis kecil = target 100%. */
function pengukur(skor) {
  const busur = 'M20 100A80 80 0 0 1 180 100', panjang = Math.PI * 80, sudut = Math.PI * (1 - 1 / 1.25);
  const ujung = r => `${100 + r * Math.cos(sudut)} ${100 - r * Math.sin(sudut)}`;
  return `<svg class="pengukur" viewBox="0 0 200 112" role="img" aria-label="Capaian ${skor === null ? 'belum ada' : Math.round(skor * 100) + ' persen'}"><path d="${busur}"/>
    ${skor ? `<path class="isi" d="${busur}" stroke-dasharray="${Math.min(skor / 1.25, 1) * panjang} ${panjang}"/>` : ''}
    <path class="target-ukur" d="M${ujung(68)}L${ujung(92)}"/><text x="100" y="98" text-anchor="middle">${skor === null ? '-' : Math.round(skor * 100) + '%'}</text></svg>`;
}

function inisial(nama) {
  return aman(nama.trim().split(/\s+/).slice(0, 2).map(k => k[0]).join(''));
}

function persenTitik(pilih) {
  return titik.length ? Math.round(pilih(...titik.map(x => x.tim)) * 100) + '%' : '-';
}

function donat(jumlahStatus) {
  const nama = ['Hadir', 'Tidak hadir', 'Cuti', 'Libur'], total = jumlah(jumlahStatus, n => n), keliling = 2 * Math.PI * 26;
  const terjadwal = jumlahStatus[0] + jumlahStatus[1], persen = terjadwal ? Math.round(jumlahStatus[0] / terjadwal * 100) + '%' : '-';
  let mulai = 0;
  const busur = jumlahStatus.map((n, i) => {
    const panjang = total ? n / total * keliling : 0;
    const b = n ? `<circle class="d${i}" cx="34" cy="34" r="26" stroke-dasharray="${Math.max(panjang - 2, 1)} ${keliling}" stroke-dashoffset="${-mulai}"><title>${nama[i]}: ${angka(n)}</title></circle>` : '';
    mulai += panjang;
    return b;
  }).join('');
  return `<div class="donat"><svg viewBox="0 0 68 68" aria-hidden="true"><g transform="rotate(-90 34 34)">${busur}</g>
    <text x="34" y="36" text-anchor="middle">${persen}</text><text class="kecil" x="34" y="43" text-anchor="middle">hadir</text></svg>
    <ul>${nama.map((k, i) => `<li><i class="d${i}"></i>${k} <b>${angka(jumlahStatus[i])}</b></li>`).join('')}</ul></div>`;
}

function keteranganTren() {
  return dibandingkan() ? `<small class="legenda"><i class="g1"></i>${teksArea()} <i class="g2"></i>Semua area, ${teksTren()}</small>` : `<small>${teksArea()}, ${teksTren()}</small>`;
}

const G = { l: 640, t: 230, kiri: 44, kanan: 12, atas: 12, bawah: 28 }; // ukuran grafik
let sumbu = null;

function grafikTren() {
  if (!titik.length) return '<p class="hampa">Belum ada capaian di periode ini.</p>';
  const semuaNilai = titik.flatMap(x => dibandingkan() ? [x.tim, x.semua] : [x.tim]).map(s => s * 100);
  const min = Math.floor(Math.min(...semuaNilai, 90) / 10) * 10, maks = Math.ceil(Math.max(...semuaNilai, 110) / 10) * 10;
  const x = i => titik.length === 1 ? (G.kiri + G.l - G.kanan) / 2 : G.kiri + i * (G.l - G.kiri - G.kanan) / (titik.length - 1);
  const y = s => G.atas + (maks - s * 100) / (maks - min) * (G.t - G.atas - G.bawah);
  sumbu = { x, y };
  // Lengkungnya tidak pernah melewati nilai sebenarnya
  const garis = kunci => titik.map((p, i) => {
    if (!i) return `M${x(0)} ${y(p[kunci])}`;
    const tengah = (x(i - 1) + x(i)) / 2;
    return `C${tengah} ${y(titik[i - 1][kunci])} ${tengah} ${y(p[kunci])} ${x(i)} ${y(p[kunci])}`;
  }).join('');
  const skala = [];
  for (let s = min; s <= maks; s += maks - min > 50 ? 20 : 10) skala.push(s);
  const lompat = Math.ceil(titik.length / 9), akhir = titik.length - 1, dasar = G.t - G.bawah;
  return `<div class="grafik"><svg id="tren" viewBox="0 0 ${G.l} ${G.t}" role="img" aria-label="Capaian harian, tertinggi ${persenTitik(Math.max)}, terendah ${persenTitik(Math.min)}">
    <defs><linearGradient id="isian" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a68bb" stop-opacity=".28"/><stop offset="1" stop-color="#3a68bb" stop-opacity="0"/></linearGradient></defs>
    ${skala.map(s => `<line class="${s === 100 ? 'target' : 'kisi-garis'}" x1="${G.kiri}" x2="${G.l - G.kanan}" y1="${y(s / 100)}" y2="${y(s / 100)}"/><text x="${G.kiri - 8}" y="${y(s / 100) + 4}" text-anchor="end">${s}%</text>`).join('')}
    <path d="${garis('tim')}L${x(akhir)} ${dasar}L${x(0)} ${dasar}Z" class="luas" fill="url(#isian)" stroke="none"/>
    ${dibandingkan() ? `<path class="garis g2" d="${garis('semua')}"/>` : ''}<path class="garis g1" d="${garis('tim')}"/>
    ${titik.map((p, i) => i % lompat ? '' : `<text x="${x(i)}" y="${G.t - 8}" text-anchor="middle">${tanggalTeks(p.tgl)}</text>`).join('')}
    <line id="pandu" y1="${G.atas}" y2="${dasar}"/>${titik.length === 1 ? `<circle class="tunggal" cx="${x(0)}" cy="${y(titik[0].tim)}" r="5"/>` : ''}<circle id="bulat" r="5"/></svg><div id="tip" hidden></div></div>
    <p class="ket-batang">Garis putus-putus = target 100%. Klik satu tanggal untuk membukanya.</p>`;
}

/** Memindahkan garis bantu grafik ke tanggal ke-i, dan menyembunyikannya kalau i = -1. */
function tunjukTitik(i) {
  const p = titik[i];
  $('tren').classList.toggle('aktif', !!p);
  $('tip').hidden = !p;
  if (!p) return;
  const x = sumbu.x(i), y = sumbu.y(p.tim);
  $('pandu').setAttribute('x1', x); $('pandu').setAttribute('x2', x);
  $('bulat').setAttribute('cx', x); $('bulat').setAttribute('cy', y);
  $('tip').innerHTML = `<b>${Math.round(p.tim * 100)}%</b> ${tanggalTeks(p.tgl)}` + (dibandingkan() ? `<br>Semua area ${Math.round(p.semua * 100)}%` : '');
  $('tip').style.left = Math.min(Math.max(x / G.l * 100, 12), 88) + '%';
  $('tip').style.top = y / G.t * 100 + '%';
}

function titikTerdekat(e) {
  const kotak = $('tren').getBoundingClientRect(), x = (e.clientX - kotak.left) / kotak.width * G.l;
  return titik.reduce((dekat, _, i) => Math.abs(sumbu.x(i) - x) < Math.abs(sumbu.x(dekat) - x) ? i : dekat, 0);
}

function persenHadir([hadir, tidak]) {
  return hadir + tidak ? Math.round(hadir / (hadir + tidak) * 100) + '% hadir' : 'Tidak dijadwalkan';
}

/** NS (masuk jam 09.00) termasuk shift 1. */
function nomorShift(h) {
  return h.shift === 'NS' ? 1 : h.shift;
}

function teksShift(h) {
  return h.kehadiran !== 'Hadir' ? '-' : h.shift === 'NS' ? 'Shift 1 (NS)' : 'Shift ' + aman(h.shift);
}

function cocokCari(o) {
  return (o.nama + ' ' + o.nik).toLowerCase().includes($('cari').value.trim().toLowerCase());
}

function isiOrang(harian, aktivitas, satuHari) {
  const daftar = urutkan(daftarOrang(harian, aktivitas).filter(o => cocokCari(o) && (!satuHari || !shift || nomorShift(o.h[0]) === shift)), urut);
  const tab = satuHari ? '<div class="tab" role="group" aria-label="Shift">' + ['Semua shift', 'Shift 1', 'Shift 2'].map((n, i) => `<button data-shift="${i}" aria-pressed="${i === shift}">${n}</button>`).join('') + '</div>' : '';
  const pilihan = [['rendah', 'Capaian terendah dulu'], ['tinggi', 'Capaian tertinggi dulu'], ['nama', 'Nama A-Z']];
  const baris = daftar.map(o => {
    const masuk = !satuHari || o.h[0].kehadiran === 'Hadir';
    return `<tr data-nik="${o.nik}"><td><button class="nama">${aman(o.nama)}</button><small>${o.nik}</small></td><td>Area ${o.area}</td>${satuHari ? `<td>${teksShift(o.h[0])}</td>` : ''}
      <td>${aman(o.jobdesk)}</td><td>${masuk ? rincian(o) || '-' : '-'}${o.job.some(j => j.luar) ? '<small class="luar">Ada hasil di luar plot</small>' : ''}</td>
      <td>${masuk ? nilai(o.skor) : `<span class="nilai netral">${aman(o.h[0].kehadiran)}</span>`}</td></tr>`;
  }).join('');
  return tab + `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>${daftar.length} orang</h2>
    <select id="urut" aria-label="Urutan">${pilihan.map(([v, n]) => `<option value="${v}"${v === urut ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
    ${baris ? `<table><thead><tr><th>Nama</th><th>Area</th>${satuHari ? '<th>Shift</th>' : ''}<th>Jobdesk utama</th><th>Hasil / target</th><th>Capaian</th></tr></thead><tbody>${baris}</tbody></table>` : HAMPA}</section>`;
}

const HAMPA = '<p class="hampa">Tidak ada orang yang cocok. Ubah pencarian atau pilihan shift.</p>';

function isiKehadiran(harian, aktivitas, satuHari) {
  const total = hitungHadir(harian);
  const daftar = urutkan(daftarOrang(harian, aktivitas).filter(cocokCari), 'nama');
  const kartu = ['Hadir', 'Tidak hadir', 'Cuti', 'Libur'].map((k, i) => `<section class="kaca kartu"><h2>${k}</h2><p class="besar">${angka(total[i])}</p><small>${satuHari ? 'orang' : 'hari, semua orang'}</small></section>`).join('');
  const warna = { Hadir: 'baik', 'Tidak hadir': 'kurang' };
  const baris = daftar.map(o => {
    const h = hitungHadir(o.h);
    return `<tr data-nik="${o.nik}"><td><button class="nama">${aman(o.nama)}</button><small>${o.nik}</small></td><td>Area ${o.area}</td>` + (satuHari
      ? `<td>${teksShift(o.h[0])}</td><td><span class="nilai ${warna[o.h[0].kehadiran] || 'netral'}">${aman(o.h[0].alasan || o.h[0].kehadiran)}</span></td></tr>`
      : h.map(n => `<td class="angka">${n}</td>`).join('') + `<td>${persenHadir(h)}</td></tr>`);
  }).join('');
  const kepala = satuHari ? '<th>Shift</th><th>Status</th>' : '<th class="angka">Hadir</th><th class="angka">Tidak hadir</th><th class="angka">Cuti</th><th class="angka">Libur</th><th>Persen hadir</th>';
  return `<div class="kisi empat">${kartu}</div><section class="kaca kartu berisi"><div class="kartu-atas"><h2>${daftar.length} orang</h2><small>${persenHadir(total)}</small></div>
    ${baris ? `<table><thead><tr><th>Nama</th><th>Area</th>${kepala}</tr></thead><tbody>${baris}</tbody></table>` : HAMPA}</section>`;
}

function bukaDetail(nik) {
  const o = orang.get(nik);
  const p = dataPeriode();
  const harian = p.harian.filter(h => h.nik === nik);
  const job = perJobdesk(p.aktivitas.filter(a => a.nik === nik));
  const luar = job.filter(j => j.luar).map(j => j.nama.toLowerCase() + ' ' + angka(j.luar));
  const hari = hariTren();
  const riwayat = DATA.harian.filter(h => h.nik === nik && hari.includes(h.tgl)).reverse();

  $('detail').innerHTML = `
    <div class="detail-kepala"><div><h2 id="detailNama">${aman(o.nama)}</h2><small>${o.nik}, area ${o.area}, ${aman(o.jobdesk)}</small></div><button id="tutup" class="tutup">Tutup</button></div>
    <h3>${teksPeriode()}</h3>
    <div class="baris-atas"><span>Capaian</span>${nilai(capaian(harian))}</div>
    ${job.map(barisJobdesk).join('')}
    ${luar.length ? `<p class="catatan">Termasuk hasil di luar plot: ${luar.join(', ')}. Hasil ini ikut menaikkan capaian.</p>` : ''}
    <h3>Riwayat ${teksTren()}</h3>
    <table class="hari">${riwayat.map(h => `<tr><td>${tanggalTeks(h.tgl)}</td>
      <td>${h.kehadiran === 'Hadir' ? DATA.aktivitas.filter(a => a.nik === nik && a.tgl === h.tgl).map(a => aman(a.jobdesk) + (a.hasil === null ? '' : ' ' + angka(a.hasil))).join(', ') : ''}</td>
      <td>${h.kehadiran === 'Hadir' ? nilai(h.skor) : `<span class="kosong">${aman(h.alasan || h.kehadiran)}</span>`}</td></tr>`).join('')}</table>`;
  $('tutup').onclick = () => $('detail').close();
  $('detail').showModal();
  $('detail').scrollTop = 0;
}

/** Memasang data baru, lalu menampilkan bulan berjalan. Anggota langsung ke areanya sendiri. */
function pakaiData(data) {
  DATA = data;
  orang = new Map(DATA.mpp.map(o => [o.nik, o]));
  saring.area = areaAwal();
  $('avatar').textContent = inisial(DATA.pengguna.nama);
  $('menuAkun').hidden = DATA.pengguna.peran === 'contoh';
  $('tombolBuat').hidden = DATA.pengguna.peran !== 'admin';
  mulai();
}

function mulai() {
  const tanggal = [...new Set([...DATA.harian, ...DATA.persen, ...DATA.release].map(h => h.tgl))].sort();
  const bulanIni = tanggal.at(-1).slice(0, 7); // bulan terakhir yang ada datanya
  pilihBulan(bulanIni);
  ['dari', 'sampai'].forEach(ujung => {
    $(ujung).min = tanggal[0].slice(0, 7) + '-01';
    $(ujung).max = saring.sampai;
    $(ujung).onchange = e => { if (e.target.validity.valid) { ubahTanggal(ujung, e.target.value); pindah(); } }; // tidak valid = belum selesai diketik
    $(ujung).onblur = e => e.target.value = saring[ujung];
  });
  $('bulanIni').onclick = () => { pilihBulan(bulanIni); pindah(); };
  $('status').textContent = `Disimpan ${DATA.disimpan}. ${DATA.status}.` + (DATA.pengguna.peran === 'contoh' ? ' Nama dan angka di halaman ini karangan.' : '');

  $('menu').onclick = e => { const b = e.target.closest('button'); if (b) { halaman = b.value; $('cari').value = ''; kosongkanSaringan(); pindah(); scrollTo(0, 0); } };
  $('cari').oninput = () => { if (![...HAL_ORANG, ...HAL_CASE, ...Object.keys(HAL_PRODUK)].includes(halaman)) halaman = 'orang'; tampilkan(); };
  $('isi').onchange = e => {
    if (e.target.id === 'urut') { urut = e.target.value; pindah(); }
    if (e.target.dataset.saring) ubahSaringan(e.target);
  };
  $('isi').onclick = e => {
    const tab = e.target.closest('[data-shift]'), baris = e.target.closest('[data-nik]');
    const kelompok = e.target.closest('[data-kelompok]'), lorong = e.target.closest('[data-lorong]');
    if (lorong) { centang('lorong', lorong.dataset.lorong); saring.penuh = false; tampilkan(); document.querySelector(`[data-lorong="${lorong.dataset.lorong}"]`).focus(); }
    if (kelompok) bukaKelompok(kelompok.dataset.kelompok);
    if (e.target.closest('[data-ulang]')) { $('cari').value = ''; kosongkanSaringan(); pilihBulan(bulanIni); tampilkan(); }
    if (e.target.closest('[data-penuh]')) { saring.penuh = true; tampilkan(); }
    if (e.target.closest('[data-semua]')) { halaman = 'orang'; pindah(); scrollTo(0, 0); }
    if (e.target.closest('#tren')) { saring.dari = saring.sampai = titik[titikTerdekat(e)].tgl; pindah(); }
    if (tab) { shift = Number(tab.dataset.shift); pindah(); }
    if (baris) bukaDetail(Number(baris.dataset.nik));
  };
  $('isi').onmousemove = e => { tunjukLokasi(e); if ($('tren')) tunjukTitik(e.target.closest('#tren') ? titikTerdekat(e) : -1); };
  $('detail').onclick = e => { if (e.target === $('detail')) $('detail').close(); };
  onresize = pasangPenanda;
  document.onclick = document.onkeydown = tutupPilihan;
  pindah();
}
