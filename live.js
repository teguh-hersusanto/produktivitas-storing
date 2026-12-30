// Produktivitas Live: monitoring hari berjalan. Kecepatan per jam dihitung dari jam transaksi, sampai jam data terakhir.
// Satu baris DATA.live.orang = satu orang yang masuk kerja, dengan jobdesk-nya dan hasil per jam.

const LIVE = { Picking: 'picking', Putaway: 'putaway' };
const PERBARUI = 3; // menit
let aktivitasLive = 'Picking', galatLive = '', muatLiveJalan = false;

const jamTeks = jam => { const m = Math.floor(jam * 60 + 1e-6); return nol(Math.floor(m / 60) % 24, 2) + '.' + nol(m % 60, 2); };
const satuKoma = n => n.toFixed(1).replace('.', ',');

/** Dipanggil saat menu dibuka, lalu diulang otomatis selama menunya terlihat. */
async function muatLive() {
  if (muatLiveJalan) return;
  muatLiveJalan = true;
  const pertama = !DATA.live;
  try {
    DATA.live = (await minta('live')).live;
    if (pertama) saring.shift = shiftSekarang();
    galatLive = '';
  } catch (galat) {
    galatLive = galat.message;
  }
  muatLiveJalan = false;
  if (halaman === 'live') pertama ? pindah() : tampilkan();
}

setInterval(() => {
  if (halaman === 'live' && ALAMAT_API && !document.hidden && DATA && sessionStorage.getItem('token') && !document.querySelector('.saring details[open]')) muatLive();
}, PERBARUI * 60000);

/** Shift yang sedang berjalan pada jam data. */
function shiftSekarang() {
  return DATA.live ? [DATA.live.jamData < 16 ? '1' : '2'] : [];
}

// ---------- Hitungan ----------

const irisan = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/** Jam kerja di satu jobdesk antara dua waktu, tanpa istirahat. */
function jamKerja(o, j, dari, sampai) {
  const a = Math.max(j.dari, dari), b = Math.min(j.sampai, sampai);
  return b > a ? b - a - irisan(a, b, ...o.istirahat) : 0;
}

/**
 * Hasil, jam, dan target satu aktivitas untuk beberapa orang, di antara dua waktu.
 * Kecepatan dan capaian hanya dari orang yang punya target di aktivitas itu. Hasil lainnya (di luar plot, Teammate) tetap masuk total.
 * Kalau tidak ada yang punya target, kecepatan dihitung dari semua yang diplot.
 */
function hitungLive(daftar, nama, dari = 0, sampai = DATA.live.jamData) {
  let hasil = 0, diplot = 0, dinilai = 0, jam = 0, jamDinilai = 0, target = 0;
  daftar.forEach(o => {
    const n = jumlah(Object.entries(o[LIVE[nama]]).filter(([j]) => j >= dari && j < sampai), ([, x]) => x);
    const tugas = o.job.filter(j => j.sumber === nama).map(j => ({ jam: jamKerja(o, j, dari, sampai), target: j.target || 0 }));
    const jamOrang = jumlah(tugas, j => j.jam), targetOrang = jumlah(tugas, j => j.jam * j.target);
    hasil += n;
    jam += jamOrang;
    target += targetOrang;
    if (jamOrang) diplot += n;
    if (targetOrang) { dinilai += n; jamDinilai += jamOrang; }
  });
  const [n, waktu] = target ? [dinilai, jamDinilai] : [diplot, jam];
  return { hasil, dinilai, jam, target, jamDinilai, perJam: waktu >= 0.5 ? n / waktu : null, capaian: jamDinilai >= 0.5 ? dinilai / target : null };
}

// ---------- Tampilan ----------

function isiLive() {
  if (!DATA.live) {
    const pesan = galatLive;
    galatLive = '';
    if (!pesan) muatLive();
    return `<section class="kaca kartu"><p class="hampa">${pesan ? aman(pesan) + ' Klik menu Produktivitas Live untuk mencoba lagi.' : 'Memuat data hari ini...'}</p></section>`;
  }
  const semua = DATA.live.orang, pilih = semua.filter(o => areaCocok(o.area) && lolos('shift', nomorShift(o)));
  const total = kunci => jumlah(pilih, o => typeof o[kunci] === 'number' ? o[kunci] : jumlah(Object.values(o[kunci]), n => n));
  const shiftAda = [...new Set(semua.map(nomorShift))].sort();
  const lain = (gambar, nama, kunci, ket) => kartuKpi(gambar, nama, angka(total(kunci)), ket);

  return `<section class="kaca kartu saringan">${pilihan('shift', 'Shift', shiftAda.map(s => [s, 'Shift ' + s]))}${pilihan('area', 'Area', [1, 2, 3].map(a => [a, 'Area ' + a]))}
      <div class="ket-tabel">${statusData()}</div></section>
    <div class="kisi lima">${Object.keys(LIVE).map(n => kartuKecepatan(n, pilih)).join('')}
      ${lain('cek', 'Scan DS', 'ds', 'total, dari PACK ke DS')}${lain('sisa', 'Replenish', 'replenish', 'SKU, total')}${lain('gudang', 'Pressing', 'pressing', 'lokasi, sesuai STBL terakhir')}</div>
    <div class="tab" role="group" aria-label="Aktivitas">${[...Object.keys(LIVE), 'Total per orang'].map(n => `<button data-live="${n}" aria-pressed="${n === aktivitasLive}">${n}</button>`).join('')}</div>
    ${LIVE[aktivitasLive] ? tabelJam(aktivitasLive, pilih) : tabelTotal(pilih)}`;
}

/** Jam data terakhir, umurnya, dan peringatan kalau salah satu tarikan tertinggal. */
function statusData() {
  const { tgl, jamData, akhirTarikan } = DATA.live;
  const umur = Math.floor((Date.now() - new Date(tgl + 'T00:00:00+07:00') - jamData * 3600000) / 60000);
  const tertinggal = Object.keys(akhirTarikan).filter(k => jamData - akhirTarikan[k] > 0.75);
  const label = DATA.pengguna.peran === 'contoh' ? '<span class="nilai netral">Data karangan</span>'
    : umur > 1440 ? '<span class="nilai kurang">Bukan data hari ini</span>'
    : `<span class="nilai ${umur > 60 ? 'kurang' : umur > 40 ? 'dekat' : 'baik'}">${umur < 60 ? Math.max(umur, 0) + ' menit' : Math.floor(umur / 60) + ' jam ' + umur % 60 + ' menit'} lalu</span>`;
  return `<b class="jam-data">Data sampai ${jamTeks(jamData)}</b> ${label} ${tertinggal.map(k => `<span class="nilai dekat">Tarikan ${k} baru sampai ${akhirTarikan[k] ? jamTeks(akhirTarikan[k]) : '-'}</span>`).join(' ')}
    <br>${tanggalTeks(tgl, true)}. Halaman ini memperbarui diri tiap ${PERBARUI} menit.${galatLive ? ` <span class="luar">Pembaruan terakhir gagal: ${aman(galatLive)}</span>` : ''}`;
}

function kartuKecepatan(nama, pilih) {
  const h = hitungLive(pilih, nama);
  return `<section class="kaca kartu kpi"><h3>${ikon(nama === 'Picking' ? 'lv1' : 'keluar')}${nama}${h.capaian === null ? '' : `<small>${nilai(h.capaian)}</small>`}</h3>
    <div class="kpi-angka"><p class="besar">${h.perJam === null ? '-' : satuKoma(h.perJam)}</p><small>${SATUAN[nama]} per jam<br>per orang</small></div>
    ${h.capaian === null ? '' : batang(h.capaian)}
    <small>${h.target ? `${angka(h.dinilai)} dari target ${angka(h.target)} sampai jam ini` : 'Belum ada yang dinilai'}</small>
    ${h.hasil > h.dinilai ? `<small>+ ${angka(h.hasil - h.dinilai)} tanpa target</small>` : ''}</section>`;
}

/** Semua jam dalam shift yang dipilih, termasuk yang belum lewat. */
function daftarJam(pilih) {
  const awal = Math.min(...pilih.map(o => o.mulai)), akhir = Math.max(...pilih.map(o => o.akhir));
  return Array.from({ length: Math.max(Math.ceil(akhir) - Math.floor(awal), 0) }, (_, i) => Math.floor(awal) + i);
}

/** Kelompok per area, ditutup baris jumlah semua area yang dipilih. Urutan orangnya mengikuti "urutan". */
function perArea(daftar, urutan, baris) {
  const perKelompok = areaTampil().map(a => {
    const isi = daftar.filter(o => o.area === a), tampil = isi.filter(cocokCari).sort(urutan);
    return tampil.length ? `<tr class="grup a${a}"><th scope="row" colspan="2">Area ${a} <small>${tampil.length} orang</small></th>${baris(isi, 'Area ' + a)}</tr>` +
      tampil.map(o => `<tr><td>${o.nik}</td><th scope="row" title="${aman(o.nama)}, ${aman(o.job.map(j => j.nama).join(', '))}">${aman(o.nama)}</th>${baris([o], o.nama, o)}</tr>`).join('') : '';
  }).filter(Boolean);
  return perKelompok.join('') + (perKelompok.length > 1 ? `<tr class="grup semua"><th scope="row" colspan="2">${teksArea()} <small>${daftar.length} orang</small></th>${baris(daftar, teksArea())}</tr>` : '');
}

/** NIK, nama, target hari ini, hasil, persen yang sudah dicapai, dan hasil tiap jam. Picking ditambah total scan DS, tanpa target. Warna = dibanding target sampai saat itu. */
function tabelJam(nama, pilih) {
  const jam = daftarJam(pilih), kini = DATA.live.jamData;
  const pakaiDs = nama === 'Picking', totalDs = daftar => jumlah(daftar, o => jumlah(Object.values(o.ds), n => n));
  const ikut = pilih.filter(o => o.job.some(j => j.sumber === nama) || Object.keys(o[LIVE[nama]]).length || (pakaiDs && totalDs([o])));
  const baris = (daftar, judul, o) => {
    const h = hitungLive(daftar, nama), target = hitungLive(daftar, nama, 0, 48).target; // sampai 48 = sepanjang shift
    const sel = jam.map(j => {
      const x = hitungLive(daftar, nama, j, Math.min(j + 1, kini));
      if (!x.hasil && !x.jam) return `<td class="${o && irisan(j, j + 1, ...o.istirahat) ? 'istirahat' : ''}"></td>`;
      const warna = !x.target ? 'tanpa' : j + 1 <= kini ? kelas(x.dinilai / x.target) : ''; // jam yang masih berjalan belum diberi warna
      return `<td class="${warna}" title="${aman(judul)}, ${jamTeks(j)}: ${x.hasil}${x.target ? ', target ' + angka(x.target) : ', tanpa target'}">${angka(x.hasil)}</td>`;
    }).join('');
    const persen = target ? `<span class="nilai ${h.capaian === null ? 'netral' : kelas(h.capaian)}" title="${h.capaian === null ? 'Baru mulai' : Math.round(h.capaian * 100) + '% dari target sampai jam ini'}">${Math.round(h.dinilai / target * 100)}%</span>` : '-';
    return `<td>${target ? angka(target) : '-'}</td><td><b>${angka(h.hasil)}</b></td>${pakaiDs ? `<td>${angka(totalDs(daftar))}</td>` : ''}<td>${persen}</td><td><b>${h.perJam === null ? '-' : satuKoma(h.perJam)}</b></td>${sel}`;
  };
  const skor = o => hitungLive([o], nama).capaian ?? 99;
  const isi = perArea(ikut, (a, b) => skor(a) - skor(b) || a.nama.localeCompare(b.nama), baris);
  const lebarJam = jam.length > 11 ? 29 : 42; // dua shift sekaligus: lebih rapat supaya tetap muat
  const teksPilihan = (saring.shift.length ? 'shift ' + [...saring.shift].sort().join(' + ') : 'semua shift') + ', ' + tanggalTeks(DATA.live.tgl, true) + ', data sampai ' + jamTeks(kini);
  return `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>${nama} per orang</h2><small>${teksPilihan}</small></div>
    ${isi ? `<div class="gulir"><table class="live" style="min-width:${(pakaiDs ? 500 : 448) + jam.length * lebarJam}px"><thead><tr><th>NIK</th><th>Nama</th><th class="sedang">Target</th><th class="sedang">${pakaiDs ? 'Pack' : 'Total'}</th>${pakaiDs ? '<th class="sedang">DS</th>' : ''}<th class="capai">Dicapai</th><th class="sedang">Per jam</th>${jam.map(j => `<th style="width:${lebarJam}px">${jamTeks(j).slice(0, 2)}</th>`).join('')}</tr></thead>
    <tbody>${isi}</tbody></table></div>
    <p class="ket-live">Hijau = sesuai target sampai jam ini, kuning = 80-99%, merah = di bawah 80%. Miring = tanpa target.${pakaiDs ? ' Target, dicapai, per jam, dan kolom jam hanya untuk pack.' : ''}</p>` : `<p class="hampa">Belum ada ${nama.toLowerCase()} untuk pilihan ini.</p>`}</section>`;
}

/** Semua aktivitas dalam angka total, termasuk scan DS, replenish, dan pressing yang tidak dinilai per jam. */
function tabelTotal(pilih) {
  const kolom = [['Picking', 'picking'], ['Putaway', 'putaway'], ['Scan DS', 'ds'], ['Replenish', 'replenish'], ['Pressing', 'pressing']];
  const isiKolom = (o, kunci) => typeof o[kunci] === 'number' ? o[kunci] : jumlah(Object.values(o[kunci]), n => n);
  const baris = (daftar, judul, o) => `<td>${o ? aman(o.job.map(j => j.nama).join(', ')) : ''}</td>` + kolom.map(([, k]) => { const n = jumlah(daftar, x => isiKolom(x, k)); return `<td class="angka">${n ? angka(n) : '-'}</td>`; }).join('');
  const isi = perArea(pilih, (a, b) => a.nama.localeCompare(b.nama), baris);
  return `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>Total per orang</h2><small>Sampai ${jamTeks(DATA.live.jamData)}</small></div>
    ${isi ? `<table class="total-live"><thead><tr><th>NIK</th><th>Nama</th><th>Jobdesk</th>${kolom.map(([n]) => `<th class="angka">${n}</th>`).join('')}</tr></thead><tbody>${isi}</tbody></table>` : HAMPA}</section>`;
}
