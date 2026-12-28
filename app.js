const $ = id => document.getElementById(id);
const angka = n => Math.round(n).toLocaleString('id-ID');
const aman = teks => String(teks).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const jumlah = (daftar, ambil) => daftar.reduce((total, x) => total + (ambil(x) || 0), 0);
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SATUAN = { Picking: 'Case ID', Putaway: 'LPN', Replenish: 'SKU', Pressing: 'lokasi' };

let DATA;  // diisi pakaiData, dari Apps Script atau data contoh
let orang; // NIK ke data orangnya
let halaman = 'ringkasan';
let area = 0;  // 0 = semua area
let shift = 0; // 0 = semua shift, hanya dipakai untuk periode satu hari
let urut = 'rendah';
let titik = [];      // titik grafik tren yang sedang tampil

function tanggalTeks(tgl, denganTahun) {
  const [t, b, h] = tgl.split('-');
  return Number(h) + ' ' + BULAN[b - 1] + (denganTahun ? ' ' + t : '');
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

/** Data sesuai periode: "2026-12-26" untuk satu hari, "2026-12" untuk satu bulan. */
function dataPeriode() {
  const p = $('periode').value;
  return { harian: DATA.harian.filter(h => h.tgl.startsWith(p)), aktivitas: DATA.aktivitas.filter(a => a.tgl.startsWith(p)) };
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
function geserPenanda(penanda, tombol) {
  penanda.style.cssText = `width:${tombol.offsetWidth}px;height:${tombol.offsetHeight}px;transform:translate(${tombol.offsetLeft}px,${tombol.offsetTop}px)`;
}

function pasangPenanda() {
  geserPenanda($('penandaMenu'), document.querySelector('#menu [aria-current]'));
  geserPenanda($('penandaArea'), document.querySelector('#area [aria-pressed=true]'));
}

function tampilkan() {
  const semua = dataPeriode();
  const harian = semua.harian.filter(h => !area || h.area === area);
  const nikArea = new Set(harian.map(h => h.nik));
  const aktivitas = semua.aktivitas.filter(a => nikArea.has(a.nik));
  const satuHari = $('periode').value.length === 10;

  document.querySelectorAll('#menu button').forEach(b => b.value === halaman ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('area').innerHTML = (DATA.pengguna.area ? [area] : [0, 1, 2, 3]).map(a =>
    `<button value="${a}" aria-pressed="${a === area}">${a ? 'Area ' + a : 'Semua area'}${nilai(capaian(semua.harian.filter(h => !a || h.area === a)))}</button>`).join('');

  const [judul, keterangan, isi] = {
    ringkasan: [DATA.pengguna.nama, 'Selamat datang', isiRingkasan],
    orang: ['Per orang', 'Klik satu baris untuk melihat rincian dan riwayat', isiOrang],
    kehadiran: ['Kehadiran', satuHari ? 'Status kehadiran hari itu' : 'Jumlah hari per orang dalam sebulan', isiKehadiran]
  }[halaman];
  pasangPenanda();
  $('judul').textContent = judul;
  $('keterangan').textContent = keterangan;
  $('isi').innerHTML = isi(harian, aktivitas, satuHari);
}

/** Capaian per tanggal dalam satu bulan ("2026-12"). Tanggal tanpa nilai dilewati. */
function trenBulan(bulan) {
  const hari = [...new Set(DATA.harian.filter(h => h.tgl.startsWith(bulan)).map(h => h.tgl))].sort();
  return hari.map(tgl => {
    const h = DATA.harian.filter(x => x.tgl === tgl);
    return { tgl, tim: capaian(h.filter(x => !area || x.area === area)), semua: capaian(h) };
  }).filter(x => x.tim !== null);
}

/** Garis semua area hanya untuk yang boleh melihat semua area dan sedang memilih satu area. */
function dibandingkan() {
  return area && !DATA.pengguna.area;
}

/** Capaian periode sebelumnya: hari sebelumnya yang ada datanya, atau bulan sebelumnya. */
function sebelumnya(satuHari) {
  const p = $('periode').value;
  const semua = [...new Set(DATA.harian.map(h => satuHari ? h.tgl : h.tgl.slice(0, 7)))].sort();
  const lalu = semua[semua.indexOf(p) - 1];
  return lalu && { nama: satuHari ? tanggalTeks(lalu) : BULAN[lalu.slice(5) - 1], skor: capaian(DATA.harian.filter(h => h.tgl.startsWith(lalu) && (!area || h.area === area))) };
}

function isiRingkasan(harian, aktivitas, satuHari) {
  const skor = capaian(harian);
  const persen = skor === null ? null : Math.round(skor * 100);
  const lalu = sebelumnya(satuHari);
  const beda = lalu && lalu.skor !== null && persen !== null ? persen - Math.round(lalu.skor * 100) : null;
  const dinilai = daftarOrang(harian, aktivitas).filter(o => o.skor !== null);
  const capai = dinilai.filter(o => Math.round(o.skor * 100) >= 100).length;
  const hadir = hitungHadir(harian);
  titik = trenBulan($('periode').value.slice(0, 7));

  const periode = dataPeriode().harian; // ketiga area selalu tampil sebagai pembanding
  const perArea = [1, 2, 3].map(a => [a, capaian(periode.filter(h => h.area === a)), periode.filter(h => h.area === a && h.kehadiran === 'Hadir').length]).filter(x => x[1] !== null)
    .map(([a, s, n]) => `<li class="${kelas(s)}"><div><b>Area ${a}</b><small>${angka(n)} ${satuHari ? 'orang hadir' : 'kehadiran'}</small></div>${nilai(s)}</li>`).join('');
  const job = perJobdesk(aktivitas);
  const kartuJob = Object.keys(SATUAN).map(nama => {
    const j = job.find(x => x.nama === nama) || { hasil: 0, target: 0, persen: null };
    return `<section class="kaca kartu sejajar"><div><h3>${ikon(nama)}${nama}</h3><p class="besar">${angka(j.hasil)}</p>
      <small>${j.target ? `dari ${angka(j.target)} ${SATUAN[nama]}` : j.hasil ? tanpaTarget(j) : 'tidak ada plot'}</small>
      ${j.target && j.tanpa ? `<small class="luar">${angka(j.tanpa)} tanpa target</small>` : ''}</div>${lingkaran(j.persen)}</section>`;
  }).join('');
  const lima = (judul, cara) => `<section class="kaca kartu lima"><h3>${ikon(cara)}${judul}</h3>${dinilai.length ? `<table><tbody>${urutkan(dinilai, cara).slice(0, 5).map(barisLima).join('')}</tbody></table>` : '<p class="hampa">Belum ada orang yang dinilai.</p>'}</section>`;

  return `<h2 class="bagian">Hasil ${$('periode').selectedOptions[0].textContent}</h2>
    <div class="kisi hasil">
      <section class="kartu-utama"><h3>Capaian ${area ? 'area ' + area : 'tim'}</h3>${pengukur(skor)}
        <p>${beda === null ? 'dari target' : `<b>${beda > 0 ? '+' : ''}${beda} poin</b> dari ${lalu.nama}`}</p>
        <p><b>${capai} dari ${dinilai.length} orang</b><br>mencapai target</p><small>Garis kuning = target 100%</small></section>
      <div class="kisi empat-job">${kartuJob}</div>
      <section class="kaca kartu"><h3>${ikon('area')}Capaian area</h3><ul class="area-daftar">${perArea}</ul></section>
    </div>
    <h2 class="bagian">Tren dan kehadiran</h2>
    <div class="kisi duatiga">
      <section class="kaca kartu"><div class="kartu-atas"><div><h3>${ikon('tren')}Tren capaian</h3>${keteranganTren()}</div>
        <dl class="angka-tren"><div><dt>Tertinggi</dt><dd>${persenTitik(Math.max)}</dd></div><div><dt>Terendah</dt><dd>${persenTitik(Math.min)}</dd></div></dl></div>${grafikTren()}</section>
      <section class="kaca kartu"><h3>${ikon('hadir')}Kehadiran</h3>${donat(hadir)}<small>Persen hadir dihitung dari jadwal masuk.</small></section>
    </div>
    <div class="bagian-atas"><h2 class="bagian">Orang</h2><button class="utama" data-semua>Lihat semua</button></div>
    <div class="kisi dua">${lima('Capaian terendah', 'rendah')}${lima('Capaian tertinggi', 'tinggi')}</div>`;
}

const IKON = {
  Picking: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  Putaway: 'M12 3v10m-4-4 4 4 4-4M4 15v5h16v-5',
  Replenish: 'M5 12a7 7 0 0 1 12-5l2 2m0-5v5h-5M19 12a7 7 0 0 1-12 5l-2-2m0 5v-5h5',
  Pressing: 'M4 4h16M4 20h16M12 7v3m-2-1 2 2 2-2M12 17v-3m-2 1 2-2 2 2',
  area: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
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
  const bulan = $('periode').value.slice(0, 7);
  const nama = BULAN[bulan.slice(5) - 1] + ' ' + bulan.slice(0, 4);
  if (DATA.pengguna.area) return `<small>Area ${area}, ${nama}</small>`;
  return area ? `<small class="legenda"><i class="g1"></i>Area ${area} <i class="g2"></i>Semua area, ${nama}</small>` : `<small>Semua area, ${nama}</small>`;
}

const G = { l: 640, t: 230, kiri: 44, kanan: 12, atas: 12, bawah: 28 }; // ukuran grafik
let sumbu = null;

function grafikTren() {
  if (!titik.length) return '<p class="hampa">Belum ada capaian di bulan ini.</p>';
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
    <defs><linearGradient id="isian" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".28"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>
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
  const bulan = $('periode').value.slice(0, 7);
  const riwayat = DATA.harian.filter(h => h.nik === nik && h.tgl.startsWith(bulan)).reverse();

  $('detail').innerHTML = `
    <div class="detail-kepala"><div><h2 id="detailNama">${aman(o.nama)}</h2><small>${o.nik}, area ${o.area}, ${aman(o.jobdesk)}</small></div><button id="tutup" class="tutup">Tutup</button></div>
    <h3>${aman($('periode').selectedOptions[0].textContent)}</h3>
    <div class="baris-atas"><span>Capaian</span>${nilai(capaian(harian))}</div>
    ${job.map(barisJobdesk).join('')}
    ${luar.length ? `<p class="catatan">Termasuk hasil di luar plot: ${luar.join(', ')}. Hasil ini ikut menaikkan capaian.</p>` : ''}
    <h3>Riwayat ${BULAN[bulan.slice(5) - 1]} ${bulan.slice(0, 4)}</h3>
    <table class="hari">${riwayat.map(h => `<tr><td>${tanggalTeks(h.tgl)}</td>
      <td>${h.kehadiran === 'Hadir' ? DATA.aktivitas.filter(a => a.nik === nik && a.tgl === h.tgl).map(a => aman(a.jobdesk) + (a.hasil === null ? '' : ' ' + angka(a.hasil))).join(', ') : ''}</td>
      <td>${h.kehadiran === 'Hadir' ? nilai(h.skor) : `<span class="kosong">${aman(h.alasan || h.kehadiran)}</span>`}</td></tr>`).join('')}</table>`;
  $('tutup').onclick = () => $('detail').close();
  $('detail').showModal();
  $('detail').scrollTop = 0;
}

/** Memasang data baru, lalu menampilkan hari terakhir. Anggota langsung ke areanya sendiri. */
function pakaiData(data) {
  DATA = data;
  orang = new Map(DATA.mpp.map(o => [o.nik, o]));
  area = DATA.pengguna.area || 0;
  $('avatar').textContent = inisial(DATA.pengguna.nama);
  $('menuAkun').hidden = DATA.pengguna.peran === 'contoh';
  $('tombolBuat').hidden = DATA.pengguna.peran !== 'admin';
  mulai();
}

function mulai() {
  const tanggal = [...new Set(DATA.harian.map(h => h.tgl))].sort().reverse();
  const bulan = [...new Set(tanggal.map(t => t.slice(0, 7)))];
  $('periode').innerHTML =
    '<optgroup label="Per bulan">' + bulan.map(b => `<option value="${b}">${BULAN[b.slice(5) - 1]} ${b.slice(0, 4)}</option>`).join('') + '</optgroup>' +
    '<optgroup label="Per hari">' + tanggal.map(t => `<option value="${t}">${tanggalTeks(t, true)}</option>`).join('') + '</optgroup>';
  $('periode').value = tanggal[0];
  $('status').textContent = `Disimpan ${DATA.disimpan}. ${DATA.status}.` + (DATA.pengguna.peran === 'contoh' ? ' Nama dan angka di halaman ini karangan.' : '');

  $('periode').onchange = pindah;
  $('menu').onclick = e => { const b = e.target.closest('button'); if (b) { halaman = b.value; pindah(); scrollTo(0, 0); } };
  $('area').onclick = e => { const b = e.target.closest('button'); if (b) { area = Number(b.value); pindah(); } };
  $('cari').oninput = () => { if (halaman === 'ringkasan') halaman = 'orang'; tampilkan(); };
  $('isi').onchange = e => { if (e.target.id === 'urut') { urut = e.target.value; pindah(); } };
  $('isi').onclick = e => {
    const tab = e.target.closest('[data-shift]'), baris = e.target.closest('[data-nik]');
    if (e.target.closest('[data-semua]')) { halaman = 'orang'; pindah(); scrollTo(0, 0); }
    if (e.target.closest('#tren')) { $('periode').value = titik[titikTerdekat(e)].tgl; pindah(); }
    if (tab) { shift = Number(tab.dataset.shift); pindah(); }
    if (baris) bukaDetail(Number(baris.dataset.nik));
  };
  $('isi').onmousemove = e => { if ($('tren')) tunjukTitik(e.target.closest('#tren') ? titikTerdekat(e) : -1); };
  $('detail').onclick = e => { if (e.target === $('detail')) $('detail').close(); };
  onresize = pasangPenanda;
  pindah();
}
