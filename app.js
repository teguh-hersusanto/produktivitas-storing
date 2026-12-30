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

/** Tanggal untuk riwayat dan tabel persentase: sesuai periode, atau sebulan penuh kalau periodenya cuma satu hari. */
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

function isiRingkasan(harian, aktivitas, satuHari) {
  return `${isiFulfillment()}
    ${kartuDemand()}
    <h2 class="bagian">Occupancy dan absensi</h2>
    <div class="kisi hasil">
      ${kartuOccupancy()}
      <section class="kaca kartu"><h3>${ikon('area')}Absensi area, ${teksPeriode()}</h3>${absensiArea(satuHari)}</section>
    </div>
    <h2 class="bagian">Persentase picking</h2>
    ${kartuPersen()}`;
}

/** Baru tampilannya. Hitungan dan datanya belum ada, jadi pengukurnya masih kosong. */
function kartuOccupancy() {
  return `<section class="kartu-utama"><h3>Occupancy</h3>${pengukur(null)}<p>Data belum tersedia</p></section>`;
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
  area: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  lv1: 'M4 4v16M20 4v16M4 9h16M4 18h16M9 18v-5h6v5',
  lv12: 'M4 4v16M20 4v16M4 11h16M4 18h16M9 18v-4h6v4M9 11V7h6v4'
};

function ikon(nama) {
  return `<span class="ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IKON[nama]}"/></svg></span>`;
}

/** Lingkaran persen kecil. Penuh = 100% atau lebih, warnanya mengikuti status. */
function lingkaran(skor) {
  const keliling = 2 * Math.PI * 24;
  return `<svg class="lingkaran ${skor === null ? '' : 'w-' + kelas(skor)}" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24"/>
    ${skor ? `<circle class="isi" cx="30" cy="30" r="24" transform="rotate(-90 30 30)" stroke-dasharray="${Math.min(skor, 1) * keliling} ${keliling}"/>` : ''}
    <text x="30" y="34" text-anchor="middle">${skor === null ? '-' : Math.round(skor * 100) + '%'}</text></svg>`;
}

/** Pengukur setengah lingkaran, dari 0 sampai 100%. */
function pengukur(persen) {
  const busur = 'M20 100A80 80 0 0 1 180 100', panjang = Math.PI * 80, teks = persen === null ? '-' : Math.round(persen * 100) + '%';
  return `<svg class="pengukur" viewBox="0 0 200 112" role="img" aria-label="Occupancy ${persen === null ? 'belum ada' : teks}"><path d="${busur}"/>
    ${persen ? `<path class="isi" d="${busur}" stroke-dasharray="${Math.min(persen, 1) * panjang} ${panjang}"/>` : ''}<text x="100" y="98" text-anchor="middle">${teks}</text></svg>`;
}

function inisial(nama) {
  return aman(nama.trim().split(/\s+/).slice(0, 2).map(k => k[0]).join(''));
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
  DATA.demand = DATA.demand || []; // server versi lama belum mengirim demand
  orang = new Map(DATA.mpp.map(o => [o.nik, o]));
  saring.area = areaAwal();
  $('avatar').innerHTML = DATA.pengguna.peran === 'admin' ? '<img src="arc.png" alt="">' : inisial(DATA.pengguna.nama);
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
    if (tab) { shift = Number(tab.dataset.shift); pindah(); }
    if (baris) bukaDetail(Number(baris.dataset.nik));
  };
  $('isi').onmousemove = tunjukLokasi;
  $('detail').onclick = e => { if (e.target === $('detail')) $('detail').close(); };
  onresize = pasangPenanda;
  document.onclick = document.onkeydown = tutupPilihan;
  pindah();
}
