// Managemen Case ID: kartu Fulfillment di Summary, halaman Balikan berulang, dan halaman Detail balikan.

const TARGET_FULFILLMENT = 0.99;
const BATAS_BARIS = 100; // baris tabel yang langsung tampil

const persenDua = p => (p * 100).toFixed(2).replace('.', ',') + '%';
const namaArea = a => a ? 'Area ' + aman(a) : 'Tanpa area';

/** Balikan berulang selalu satu bulan penuh: bulan dari tanggal akhir periode. */
function bulanDipilih() {
  return saring.sampai.slice(0, 7);
}

function balikanTerpilih(dari, sampai) {
  return DATA.balikan.filter(b => b.tgl >= dari && b.tgl <= sampai && areaCocok(b.area));
}

// ---------- Kartu di Summary ----------

/** Release dibanding balikan. Seperti sheet Managemen Case ID, yang dihitung hanya balikan Area 1 sampai 3. */
function isiFulfillment() {
  const hitung = daftarArea => {
    const release = jumlah(DATA.release.filter(r => dalamPeriode(r) && daftarArea.includes(r.area)), r => r.total);
    const balik = DATA.balikan.filter(b => dalamPeriode(b) && daftarArea.includes(b.area)).length;
    return { release, balik, persen: release ? 1 - balik / release : null };
  };
  const judul = '<h2 class="bagian">Fulfillment picking</h2>';
  const total = hitung(areaTampil());
  if (!total.release) return judul + '<section class="kaca kartu"><p class="hampa">Data release belum ada untuk periode ini.</p></section>';

  const tgl = DATA.release.filter(dalamPeriode).map(r => r.tgl).sort();
  const label = x => x === null ? '-' : `<span class="nilai ${x >= TARGET_FULFILLMENT ? 'baik' : 'kurang'}">${persenDua(x)}</span>`;
  const perArea = areaTampil().map(a => {
    const h = hitung([a]);
    return `<tr><td><b>Area ${a}</b></td><td class="angka">${angka(h.release)}</td><td class="angka">${angka(h.balik)}</td><td class="angka">${label(h.persen)}</td></tr>`;
  }).join('');

  return judul + `<section class="kaca kartu fulfil">
    <div class="fulfil-angka">
      <div><small>Release</small><p class="besar">${angka(total.release)}</p><small>Case ID</small></div>
      <div><small>Balikan</small><p class="besar">${angka(total.balik)}</p><small>${persenDua(total.balik / total.release)}</small></div>
      <div><small>Fulfillment</small><p class="besar">${persenDua(total.persen)}</p>
        <span class="nilai ${total.persen >= TARGET_FULFILLMENT ? 'baik">Sesuai' : 'kurang">Di bawah'} target ${TARGET_FULFILLMENT * 100}%</span></div>
      <p class="ket-batang">${saring.area.length ? teksArea() : 'Area 1 sampai 3'}, ${teksRentang(tgl[0], tgl.at(-1))}</p>
    </div>
    <table class="padat"><thead><tr><th>Area</th><th class="angka">Release</th><th class="angka">Balikan</th><th class="angka">Fulfillment</th></tr></thead><tbody>${perArea}</tbody></table>
  </section>`;
}

// ---------- Bagian yang dipakai kedua halaman ----------

function kartuAngka(daftar) {
  return `<div class="kisi empat">${daftar.map(([nama, nilaiKartu, ket]) => `<section class="kaca kartu"><h2>${nama}</h2><p class="besar">${angka(nilaiKartu)}</p><small>${ket}</small></section>`).join('')}</div>`;
}

function labelStatus(status) {
  const warna = { 'On proses': 'dekat', 'Sebagian selesai': 'info', 'Sudah adjustment': 'baik', Done: 'baik' };
  return `<span class="nilai ${warna[status]}">${status}</span>`;
}

/** Saringan yang bisa memilih beberapa opsi. Isi daftar: teks, atau [nilai, teks]. Tidak ada yang dicentang = Semua. */
function pilihan(kunci, judul, daftar) {
  const opsi = daftar.map(d => [d].flat()).map(([nilaiOpsi, teks = nilaiOpsi]) => [String(nilaiOpsi), String(teks)]);
  const dipilih = opsi.filter(([n]) => saring[kunci].includes(n)).map(([, teks]) => teks).join(', ') || 'Semua';
  const centang = (n, teks, aktif) => `<label><input type="checkbox" data-saring="${kunci}" value="${aman(n)}"${aktif ? ' checked' : ''}>${aman(teks)}</label>`;
  return `<div class="saring"><span>${judul}</span><details name="saringan"${saring.buka === kunci ? ' open' : ''}><summary aria-label="${judul}: ${aman(dipilih)}" title="${aman(dipilih)}">${aman(dipilih)}</summary>
    <div class="opsi">${centang('', 'Semua', !saring[kunci].length)}${opsi.map(([n, teks]) => centang(n, teks, saring[kunci].includes(n))).join('')}</div></details></div>`;
}

function saringan(isi) {
  const reason = [...new Set(DATA.balikan.map(b => b.alasan))].filter(Boolean).sort();
  const pilihanArea = DATA.pengguna.area ? '' : pilihan('area', 'Area', [1, 2, 3, ...(DATA.balikan.some(b => b.area === 4) ? [4] : [])].map(a => [a, 'Area ' + a]));
  return `<section class="kaca kartu saringan">${isi.awal}${pilihanArea}${pilihan('alasan', 'Reason', reason)}${isi.akhir}
    <button class="atur-ulang" data-ulang>Atur ulang</button></section>`;
}

function lolos(kunci, isi) {
  return !saring[kunci].length || saring[kunci].includes(String(isi));
}

/** Mencentang atau melepas satu opsi. Isi kosong = Semua. */
function centang(kunci, isi) {
  saring[kunci] = !isi ? [] : saring[kunci].includes(isi) ? saring[kunci].filter(x => x !== isi) : [...saring[kunci], isi];
}

function kosongkanSaringan() {
  Object.assign(saring, { area: areaAwal(), alasan: [], batch: [], status: [], proses: [], lorong: lorongAwal(), penuh: false });
}

function ubahSaringan(input) {
  const kunci = input.dataset.saring, isi = input.value;
  if (!input.validity.valid) return; // tanggal belum selesai diketik
  if (input.type === 'checkbox') {
    centang(kunci, isi);
    saring.buka = kunci; // daftar tetap terbuka supaya bisa mencentang beberapa
  } else if (kunci === 'bulan') pilihBulan(isi);
  else ubahTanggal(kunci, isi);
  tampilkan();
  saring.buka = '';
  document.querySelector(`[data-saring="${kunci}"]${input.type === 'checkbox' ? `[value="${CSS.escape(isi)}"]` : ''}`).focus();
}

/** Daftar pilihan ditutup kalau klik di luarnya atau tombol Esc ditekan. */
function tutupPilihan(e) {
  const terbuka = document.querySelector('.saring details[open]');
  if (!terbuka || (e.type === 'keydown' ? e.key !== 'Escape' : terbuka.contains(e.target) || !e.target.isConnected)) return;
  terbuka.open = false;
}

function cocokTeks(...isi) {
  return isi.join(' ').toLowerCase().includes($('cari').value.trim().toLowerCase());
}

/** Tabel panjang dipotong dulu supaya halaman tetap ringan di laptop. */
function tabelPanjang(kepala, baris) {
  const tampil = saring.penuh ? baris : baris.slice(0, BATAS_BARIS);
  return `<div class="gulir"><table class="case"><thead><tr>${kepala}</tr></thead><tbody>${tampil.join('')}</tbody></table></div>
    ${tampil.length < baris.length ? `<button class="lagi" data-penuh>Tampilkan semua ${angka(baris.length)} baris</button>` : ''}`;
}

const HAMPA_BALIKAN = '<section class="kaca kartu"><p class="hampa">Tidak ada data yang cocok. Ubah pencarian atau pilihan di atas.</p></section>';

// ---------- Balikan berulang ----------

/** Satu kelompok = SKU + alasan yang sama dalam sebulan. Berulang = balik di 2 tanggal atau lebih. */
function kelompokBalikan(daftar) {
  const kelompok = new Map();
  daftar.forEach(b => {
    const kunci = b.sku + '|' + b.alasan;
    if (!kelompok.has(kunci)) kelompok.set(kunci, { kunci, sku: b.sku, nama: b.nama, alasan: b.alasan, isi: [] });
    kelompok.get(kunci).isi.push(b);
  });
  return [...kelompok.values()].map(k => {
    const proses = k.isi.filter(b => b.status === 'On proses').length;
    const status = proses === k.isi.length ? 'On proses' : proses ? 'Sebagian selesai' : k.isi.every(b => b.status === 'Sudah adjustment') ? 'Sudah adjustment' : 'Done';
    return { ...k, proses, status, tanggal: [...new Set(k.isi.map(b => b.tgl))].sort(), area: [...new Set(k.isi.map(b => b.area))].sort(), selesai: k.isi.map(b => b.tglSelesai).sort().pop() };
  }).sort((a, b) => b.tanggal.length - a.tanggal.length || b.isi.length - a.isi.length);
}

function balikanSebulan() {
  const hari = hariDalamBulan(bulanDipilih());
  return kelompokBalikan(balikanTerpilih(hari[0], hari.at(-1)));
}

function isiBerulang() {
  const hari = hariDalamBulan(bulanDipilih());
  const bulan = [...new Set(DATA.balikan.map(b => b.tgl.slice(0, 7)).concat(bulanDipilih()))].sort().reverse();
  const atas = saringan({
    awal: `<label>Bulan<select data-saring="bulan">${bulan.map(b => `<option value="${b}"${b === bulanDipilih() ? ' selected' : ''}>${namaBulan(b)}</option>`).join('')}</select></label>`,
    akhir: pilihan('status', 'Status', ['Berulang', 'Baru ada balikan']) + pilihan('proses', 'Proses', ['On proses', 'Sebagian selesai', 'Sudah adjustment', 'Done'])
  });
  const daftar = balikanSebulan().filter(k => lolos('alasan', k.alasan) && lolos('proses', k.status) &&
    lolos('status', k.tanggal.length > 1 ? 'Berulang' : 'Baru ada balikan') && cocokTeks(k.sku, k.nama));
  if (!daftar.length) return atas + HAMPA_BALIKAN;
  const banyak = status => daftar.filter(k => k.status === status).length;

  const baris = daftar.map(k => {
    const per = {};
    k.isi.forEach(b => per[b.tgl] = (per[b.tgl] || 0) + 1);
    return `<tr data-kelompok="${aman(k.kunci)}"><td><button class="nama">${aman(k.nama)}</button><small>${aman(k.sku)}</small></td>
      <td>${aman(k.alasan)}<small>${k.area.map(namaArea).join(', ')}</small></td><td class="angka">${k.isi.length}</td><td class="angka"><b>${k.tanggal.length}</b></td>
      <td><div class="jejak" role="img" aria-label="Balik tanggal ${k.tanggal.map(t => Number(t.slice(8))).join(', ')}">${hari.map(t => `<i${per[t] ? ` class="ada" title="${tanggalTeks(t)}: ${per[t]} case"` : ''}></i>`).join('')}</div>
        <small>${tanggalTeks(k.tanggal[0])}${k.tanggal.length > 1 ? ' sampai ' + tanggalTeks(k.tanggal.at(-1)) : ''}</small></td>
      <td>${labelStatus(k.status)}<small>${k.proses ? k.proses + ' case on proses' : k.selesai ? 'Adjustment ' + tanggalTeks(k.selesai) : ''}</small></td></tr>`;
  });
  return atas + kartuAngka([
    ['Total SKU balikan', daftar.length, `dari ${angka(jumlah(daftar, k => k.isi.length))} Case ID`],
    ['Berulang', daftar.filter(k => k.tanggal.length > 1).length, 'SKU balik di 2 tanggal atau lebih'],
    ['Belum selesai', banyak('On proses') + banyak('Sebagian selesai'), `${banyak('On proses')} on proses, ${banyak('Sebagian selesai')} sebagian selesai`],
    ['Selesai', banyak('Sudah adjustment') + banyak('Done'), `${banyak('Sudah adjustment')} adjustment, ${banyak('Done')} done`]
  ]) + `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>${angka(daftar.length)} SKU</h2></div>
    ${tabelPanjang('<th>Artikel</th><th>Reason</th><th class="angka">Case</th><th class="angka">Tanggal</th><th>Jejak 1-' + hari.length + ' ' + namaBulan(bulanDipilih()) + '</th><th>Penyelesaian</th>', baris)}</section>
    <p class="info">SKU yang sama dengan reason berbeda dihitung terpisah, seperti di sheet.</p>`;
}

/** Panel samping berisi semua Case ID dari satu SKU. */
function bukaKelompok(kunci) {
  const k = balikanSebulan().find(x => x.kunci === kunci);
  $('detail').innerHTML = `
    <div class="detail-kepala"><div><h2 id="detailNama">${aman(k.nama)}</h2><small>SKU ${aman(k.sku)}, ${aman(k.alasan)}</small></div><button id="tutup" class="tutup">Tutup</button></div>
    <h3>${k.isi.length} Case ID di ${k.tanggal.length} tanggal</h3>
    <ul class="daftar-case">${[...k.isi].sort((a, b) => b.tgl.localeCompare(a.tgl)).map(b => `<li><div class="baris-atas"><b>${tanggalTeks(b.tgl)}</b>${labelStatus(b.status)}</div>
      <p>Case ID ${aman(b.caseId)}, batch ${aman(b.batch || '-')}, qty ${angka(b.qty)}, lokasi ${aman(b.lokasi || '-')}, ${namaArea(b.area)}</p><small>${aman(b.ket)}</small></li>`).join('')}</ul>`;
  $('tutup').onclick = () => $('detail').close();
  $('detail').showModal();
  $('detail').scrollTop = 0;
}

// ---------- Detail balikan ----------

function isiDetail() {
  const tanggalData = DATA.balikan.map(b => b.tgl).concat(saring.dari, saring.sampai).sort();
  const kotakTanggal = (kunci, judul) => `<label>${judul}<input type="date" required data-saring="${kunci}" value="${saring[kunci]}" min="${tanggalData[0]}" max="${tanggalData.at(-1)}"></label>`;
  const batch = [...new Set(DATA.balikan.map(b => String(b.batch)))].filter(Boolean).sort();
  const atas = saringan({
    awal: kotakTanggal('dari', 'Dari tanggal') + kotakTanggal('sampai', 'Sampai tanggal'),
    akhir: pilihan('batch', 'Batch', batch.map(b => [b, 'Batch ' + b])) + pilihan('proses', 'Proses', ['On proses', 'Sudah adjustment', 'Done'])
  });
  const daftar = balikanTerpilih(saring.dari, saring.sampai).filter(b => lolos('alasan', b.alasan) && lolos('batch', b.batch) &&
    lolos('proses', b.status) && cocokTeks(b.caseId, b.order, b.sku, b.nama, b.lokasi))
    .sort((a, b) => b.tgl.localeCompare(a.tgl) || a.alasan.localeCompare(b.alasan));
  if (!daftar.length) return atas + HAMPA_BALIKAN;
  const proses = daftar.filter(b => b.status === 'On proses').length;
  const perAlasan = Object.entries(daftar.reduce((o, b) => ({ ...o, [b.alasan]: (o[b.alasan] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const luar = daftar.filter(b => ![1, 2, 3].includes(b.area)).length;
  const tenggat = t => /^\d{4}-/.test(t) ? tanggalTeks(t) : aman(t || '-');

  const baris = daftar.map(b => `<tr><td>${tanggalTeks(b.tgl)}</td><td class="angka">${aman(b.batch || '-')}</td><td>${aman(b.caseId)}<small>Order ${aman(b.order)}</small></td>
    <td>${aman(b.nama)}<small>${aman(b.sku)}</small></td><td class="angka">${angka(b.qty)}</td><td>${aman(b.lokasi || '-')}<small>${namaArea(b.area)}</small></td>
    <td>${aman(b.alasan)}<small>${aman(b.ket)}</small></td><td>${tenggat(b.tenggat)}</td><td>${labelStatus(b.status)}<small>${b.tglSelesai ? tanggalTeks(b.tglSelesai) : ''}</small></td></tr>`);
  return atas + kartuAngka([
    ['Total balikan', daftar.length, 'Case ID'],
    ['SKU unik', new Set(daftar.map(b => String(b.sku))).size, 'artikel'],
    ['Total qty', jumlah(daftar, b => b.qty), 'pcs'],
    ['Belum selesai', proses, `${Math.round(proses / daftar.length * 100)}% dari balikan`]
  ]) + `<section class="kaca kartu alasan"><h3>Reason balikan</h3><div>${perAlasan.map(([nama, n]) => `<div class="baris"><div class="baris-atas"><span>${aman(nama || 'Tanpa reason')}</span><span><b>${angka(n)}</b> <small>${Math.round(n / daftar.length * 100)}%</small></span></div>
      <div class="batang polos"><i style="width:${n / daftar.length * 100}%"></i></div></div>`).join('')}</div></section>
    <section class="kaca kartu berisi"><div class="kartu-atas"><h2>${angka(daftar.length)} Case ID</h2></div>
    ${tabelPanjang('<th>Tanggal</th><th class="angka">Batch</th><th>Case ID</th><th>Artikel</th><th class="angka">Qty</th><th>Lokasi awal</th><th>Reason dan keterangan</th><th>Deadline</th><th>Penyelesaian</th>', baris)}</section>
    ${luar ? `<p class="info">Termasuk ${angka(luar)} Case ID di luar Area 1 sampai 3, yang tidak dihitung di Summary.</p>` : ''}`;
}
