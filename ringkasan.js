// Halaman Summary: delapan kartu angka di atas, lalu satu kartu per area (kalau areanya lebih dari satu).

/** Satu kartu angka. Kalau target diisi, muncul label status dan batang dengan garis target. */
function kartuKpi(gambar, nama, isi, ket, persen, target) {
  const adaTarget = target !== undefined;
  return `<section class="kaca kartu kpi"><h3>${ikon(gambar)}${nama}${adaTarget ? `<small>target ${target * 100}%</small>` : ''}</h3>
    <div class="kpi-angka"><p class="besar">${isi}</p>${adaTarget && persen !== null ? labelTarget(persen, target) : ''}</div>
    ${persen !== undefined ? `<div class="batang${adaTarget ? `" style="--target:${target * 100}%` : ' polos'}"><i style="width:${(persen || 0) * 100}%"></i></div>` : ''}
    <small>${ket}</small></section>`;
}

function labelTarget(persen, target) {
  return `<span class="nilai ${persen >= target ? 'baik">Sesuai' : 'kurang">Di bawah'} target</span>`;
}

function hitungAbsensi(daftarArea) {
  const h = DATA.harian.filter(x => dalamPeriode(x) && daftarArea.includes(x.area));
  const n = cocok => h.filter(cocok).length;
  return { ada: h.length > 0, hadir: n(x => x.kehadiran === 'Hadir'), tidak: n(x => x.kehadiran === 'Tidak hadir'),
    sakit: n(x => x.alasan === 'Sakit'), izin: n(x => x.alasan === 'Izin'), tanpa: n(x => x.alasan === 'Tanpa keterangan') };
}

function isiRingkasan() {
  const area = areaTampil(), satuHari = saring.dari === saring.sampai;
  const f = hitungFulfillment(area), a = hitungAbsensi(area);
  // Demand semua area dihitung server sendiri, karena satu LPN bisa pernah ada di dua area
  const d = hitungDemand(area.length === 3 ? ['Semua'] : area);
  const persen = DATA.persen.filter(p => dalamPeriode(p) && areaCocok(p.area));
  const kartuLevel = ({ nama, kunci, target }) => {
    const h = hitungPersen(persen, kunci);
    return kartuKpi(kunci, 'Picking ' + nama.replace('Level', 'Lv').replace(' + ', '+'), h.total ? persenSatu(h.persen) : '-', h.total ? `${angka(h.hasil)} dari ${angka(h.total)} Case ID` : 'Belum ada data', h.persen, target);
  };
  const ketAbsen = DATA.pengguna.area ? `${angka(a.tidak)} tidak hadir` : `${angka(a.sakit)} sakit, ${angka(a.izin)} izin` + (a.tanpa ? `, ${angka(a.tanpa)} tanpa keterangan` : '');

  return `<div class="kisi empat">
      ${kartuKpi('cek', 'Fulfillment', f.release ? persenDua(f.persen) : '-', f.release ? `${angka(f.balik)} balikan dari ${angka(f.release)} Case ID` : 'Belum ada data', f.persen, TARGET_FULFILLMENT)}
      ${LEVEL.map(kartuLevel).join('')}
      ${kartuKpi('gudang', 'Occupancy', '-', 'Data belum tersedia', null)}
    </div>
    <div class="kisi empat">
      ${kartuKpi('masuk', 'Demand in', d.akhir ? angka(d.masuk) : '-', d.akhir ? 'LPN masuk FLR' : 'Belum disimpan')}
      ${kartuKpi('keluar', 'Demand out', d.akhir ? angka(d.keluar) : '-', d.akhir ? `${d.masuk ? persenSatu(d.keluar / d.masuk) : '-'} dari demand in` : 'Belum disimpan')}
      ${kartuKpi('sisa', 'Belum putaway', d.akhir ? angka(d.sisa) : '-', d.akhir ? 'LPN, akhir ' + tanggalTeks(d.akhir) : 'Belum disimpan')}
      ${kartuKpi('orang', satuHari ? 'Orang hadir' : 'Hari kerja hadir', a.ada ? angka(a.hadir) : '-', a.ada ? ketAbsen : 'Belum ada data')}
    </div>
    ${area.length > 1 ? `<div class="kisi per-area">${area.map(kartuArea).join('')}</div>` : ''}
    <p class="info">Satu hari = jam 06.00 sampai 05.59 besoknya. LPN yang pindah area dihitung di kedua area, tapi hanya sekali di total.${f.release ? ` Data release ${teksRentang(f.awal, f.akhir)}.` : ''}</p>`;
}

function kartuArea(nomor) {
  const f = hitungFulfillment([nomor]), d = hitungDemand([nomor]), a = hitungAbsensi([nomor]);
  const [lv1, lv12] = LEVEL.map(l => ({ ...l, ...hitungPersen(DATA.persen.filter(p => dalamPeriode(p) && p.area === nomor), l.kunci) }));
  const label = (p, target, teks) => p === null ? '-' : `<span class="nilai ${p >= target ? 'baik' : 'kurang'}">${teks(p)}</span>`;
  const baris = (nama, isi) => `<div><dt>${nama}</dt><dd>${isi}</dd></div>`;
  const absen = DATA.pengguna.area ? [['Hadir', a.hadir], ['Tidak hadir', a.tidak]] : [['Hadir', a.hadir], ['Sakit', a.sakit], ['Izin', a.izin]];
  const kelompok = (judul, daftar, ada) => `<h4>${judul}</h4><dl class="tiga">${daftar.map(([nama, n]) => baris(nama, ada ? angka(n) : '-')).join('')}</dl>`;
  return `<section class="kaca kartu"><h3>${ikon('area')}Area ${nomor}<small>Lorong ${LORONG[nomor][0]} sampai ${LORONG[nomor].at(-1)}</small></h3>
    <div class="area-atas"><div>${lingkaran(lv1.persen, lv1.persen >= lv1.target ? 'baik' : 'kurang')}<small>Level 1<br>target ${lv1.target * 100}%</small></div>
      <dl>${baris('Level 1 + 2', label(lv12.persen, lv12.target, persenSatu))}${baris('Fulfillment', label(f.persen, TARGET_FULFILLMENT, persenDua))}${baris('Release', angka(f.release))}${baris('Balikan', angka(f.balik))}</dl></div>
    ${kelompok('Demand putaway, LPN', [['In', d.masuk], ['Out', d.keluar], ['Sisa', d.sisa]], d.akhir)}
    ${kelompok(saring.dari === saring.sampai ? 'Absensi, orang' : 'Absensi, hari kerja', absen, a.ada)}</section>`;
}
