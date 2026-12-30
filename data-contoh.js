// Data karangan. Susunannya sama dengan tab MPP, Harian, Aktivitas, Persentase Picking, dan Demand Putaway di database, ditambah data Managemen Case ID,
// dan bentuknya sama dengan yang dikirim Apps Script. Dipakai selama ALAMAT_API masih kosong.
const CONTOH = (() => {
  let benih = 7;
  const acak = () => (benih = (benih * 16807) % 2147483647) / 2147483647; // selalu menghasilkan angka yang sama
  const pilih = daftar => daftar[Math.floor(acak() * daftar.length)];

  const depan = ['Arga', 'Bima', 'Candra', 'Danu', 'Edo', 'Fikri', 'Galih', 'Hanif', 'Ilham', 'Joko', 'Krisna', 'Lukman'];
  const belakang = ['Pratama', 'Santoso', 'Wijaya'];
  const jobdesk = ['Coordinator', 'Putaway', 'Putaway', 'Replenish', 'Pressing', 'Picking', 'Picking', 'Picking', 'Picking', 'Picking', 'Picking', 'Picking'];
  const target = { Picking: 400, Putaway: 80, Replenish: 80, Pressing: 80 };

  const mpp = [];
  for (let a = 1; a <= 3; a++) depan.forEach((nama, i) => mpp.push({ nik: 900000 + a * 100 + i, nama: nama + ' ' + belakang[a - 1], area: a, jobdesk: jobdesk[i], kemampuan: 0.7 + acak() * 0.45 }));

  const harian = [], aktivitas = [];
  const tanggal = [];
  for (let d = new Date(2026, 10, 1); d <= new Date(2026, 11, 26); d.setDate(d.getDate() + 1)) {
    tanggal.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
  }
  tanggal.forEach((tgl, h) => mpp.forEach((o, i) => {
    const shift = (Math.floor(h / 7) + i) % 2 + 1;
    const r = acak();
    const kehadiran = (h + i) % 7 === 0 ? 'Libur' : r < 0.02 ? 'Cuti' : r < 0.04 ? 'Tidak hadir' : 'Hadir';
    const dinilai = kehadiran === 'Hadir' && o.jobdesk !== 'Coordinator';
    const baris = { tgl, nik: o.nik, area: o.area, shift, kehadiran, ...(kehadiran === 'Tidak hadir' && { alasan: (h + i) % 3 ? 'Sakit' : 'Izin' }), jam: dinilai ? 7 : 0, skor: null };
    harian.push(baris);
    if (kehadiran !== 'Hadir') return;
    if (!dinilai) { aktivitas.push({ tgl, nik: o.nik, jobdesk: 'Coordinator', jam: 7, target: null, hasil: null }); return; }

    const bagian = acak() < 0.2 ? [[o.jobdesk, 5], [o.jobdesk === 'Picking' ? 'Replenish' : 'Picking', 2]] : [[o.jobdesk, 7]];
    let nilai = 0;
    const tambah = (nama, jam, hasil) => {
      aktivitas.push({ tgl, nik: o.nik, jobdesk: nama, jam, target: jam ? Math.round(target[nama] / 7 * jam) : null, hasil });
      nilai += hasil / (target[nama] / 7);
    };
    bagian.forEach(([nama, jam]) => tambah(nama, jam, Math.round(target[nama] / 7 * jam * o.kemampuan * (0.85 + acak() * 0.3))));
    if (acak() < 0.08) { const lain = pilih(['Putaway', 'Replenish'].filter(n => !bagian.some(b => b[0] === n))); tambah(lain, 0, 3 + Math.floor(acak() * 15)); } // jam 0 = di luar plot
    baris.skor = nilai / 7;
  }));

  // Case ID per lorong: jumlah sehari, bagian level 1, bagian level 1 + 2
  const lorong = [[13, 1, 1260, 0.7, 0.87], [14, 1, 1850, 0.66, 0.91], [15, 1, 1400, 0.62, 0.8], [16, 1, 790, 0.7, 0.83], [17, 1, 200, 0.85, 0.9], [9, 2, 560, 0.81, 0.94], [10, 2, 450, 0.95, 0.99],
    [11, 2, 280, 0.78, 0.93], [12, 2, 970, 0.88, 0.98], [6, 3, 80, 0.97, 0.99], [7, 3, 480, 0.68, 0.78], [8, 3, 110, 0.7, 0.96]];
  const persen = tanggal.flatMap(tgl => lorong.map(([nomor, a, n, satu, dua]) => {
    const total = Math.round(n * (0.85 + acak() * 0.3)), geser = (acak() - 0.5) * 0.12;
    return { tgl, lorong: nomor, area: a, total, lv1: Math.round(total * Math.min(satu + geser, 1)), lv12: Math.round(total * Math.min(dua + geser / 3, 1)) };
  }));
  const petugas = [...lorong, [3, 3], [4, 3], [5, 3]].map(([nomor, a], i) => ({ lorong: nomor, area: a, spv: depan[a + 8], pic: depan[i % 8] }));

  // Managemen Case ID
  const release = tanggal.flatMap(tgl => [1, 2, 3].map(a => ({ tgl, area: a, total: Math.round(3000 + acak() * 2000) })));
  const barang = ['Kotak simpan', 'Rak dinding', 'Lampu meja', 'Karpet pintu', 'Gantungan baju', 'Botol minum', 'Keranjang buah', 'Sikat lantai', 'Bantal leher', 'Jam dinding'];
  const artikel = barang.flatMap((nama, i) => ['kecil', 'sedang', 'besar', 'putih', 'hitam', 'biru'].map((jenis, j) => ({ sku: 90000000 + i * 100 + j, nama: nama + ' ' + jenis })));
  const alasan = ['Barang tidak ada di lokasi', 'Barang tidak ada di lokasi', 'Barang tidak ada di lokasi', 'Rusak', 'Break', 'Kurang Part'];
  const balikan = tanggal.flatMap((tgl, h) => Array.from({ length: 8 + Math.floor(acak() * 24) }, (_, i) => {
    const b = artikel[Math.floor(acak() ** 2 * artikel.length)], n = b.sku % 7, lama = tanggal.length - h, r = acak();
    const status = r * 30 > lama ? 'On proses' : n % 2 ? 'Sudah adjustment' : 'Done';
    return { tgl, order: 7000000 + h * 100 + i, caseId: 25000000 + h * 100 + i, sku: b.sku, nama: b.nama, qty: 1 + Math.floor(acak() * 12), lokasi: String(3 + n * 2).padStart(2, '0') + '.0' + (10 + i) + '.1A',
      area: n % 3 + 1, alasan: alasan[(b.sku + (r > 0.9 ? 1 : 0)) % 6], batch: 1 + i % 4, ket: status === 'On proses' ? 'proses pencarian' : 'ketemu di lokasi lain', tenggat: status === 'On proses' ? tgl : '', status, tglSelesai: status === 'Sudah adjustment' ? tgl : '' };
  }));

  // Heatmap: 15 lorong, tiap rak punya level 1 sampai 8, kotak A dan B
  const heatmap = [];
  for (let l = 3; l <= 17; l++) for (let r = l < 8 ? 60 : 1; r <= (l > 15 ? 58 : 108); r++) {
    heatmap.push({ lorong: l, rak: r, isi: Array.from({ length: 16 }, (_, i) => acak() > l / 22 ? 0 : i < 2 ? 1 + Math.floor(acak() ** 3 * 8) : acak() < 0.05 ? 2 : 1) });
  }

  const namaSku = {};
  ['Karpet pintu sedang', 'Kotak simpan besar', 'Sikat lantai putih', 'Rak sepatu 4 susun', 'Lampu meja', 'Bantal sofa', 'Gantungan baju', 'Kursi lipat']
    .forEach((nama, i) => namaSku[90001001 + i] = nama);
  heatmap.forEach(r => {
    r.stok = {};
    r.isi.forEach((jumlah, i) => { if (jumlah) r.stok[i] = Object.fromEntries(Object.keys(namaSku).slice(0, jumlah).map(sku => [sku, 1 + Math.floor(acak() * 90)])); });
  });

  // Demand putaway: LPN masuk FLR, LPN ke racking, dan sisanya, per area dan semua area
  const sisaArea = [0, 90, 60, 40];
  const demand = tanggal.flatMap(tgl => {
    const perArea = [1, 2, 3].map(a => {
      const masuk = Math.round((160 - a * 30) * (0.6 + acak() * 0.8)), keluar = Math.min(sisaArea[a] + masuk, Math.round((160 - a * 30) * (0.6 + acak() * 0.8)));
      sisaArea[a] += masuk - keluar;
      return { tgl, area: a, masuk, keluar, sisa: sisaArea[a], masukBaru: masuk, keluarBaru: keluar };
    });
    const total = kunci => perArea.reduce((n, d) => n + d[kunci], 0);
    return [...perArea, { tgl, area: 'Semua', masuk: total('masuk'), keluar: total('keluar'), sisa: total('sisa'), masukBaru: total('masuk'), keluarBaru: total('keluar') }];
  });

  // Produktivitas Live: shift 1 sudah selesai, shift 2 berjalan sampai 19.24
  const jamData = 19.4;
  const live = { tgl: '2026-12-26', jamData, akhirTarikan: { picking: jamData, putaway: jamData - 0.1 }, orang: mpp.filter((o, i) => i % 7).map((o, i) => {
    const shift = i % 2 + 1, mulai = shift * 8, istirahat = shift === 1 ? [12, 13] : [18, 19], sumber = o.jobdesk === 'Coordinator' ? '' : o.jobdesk;
    const job = [{ nama: o.jobdesk, dari: mulai, sampai: mulai + 8, sumber, target: sumber ? target[sumber] / 7 : null }];
    if (i % 9 === 3 && sumber === 'Picking') { job[0].sampai = mulai + 2; job.push({ nama: 'Putaway', dari: mulai + 2, sampai: mulai + 8, sumber: 'Putaway', target: 80 / 7 }); }
    const baris = { nik: o.nik, nama: o.nama, area: o.area, shift, mulai, akhir: mulai + 8, istirahat, job, picking: {}, putaway: {}, ds: {}, replenish: 0, pressing: 0 };
    const berhenti = i % 8 === 1 ? jamData - 2.5 : jamData; // beberapa orang berhenti lebih awal
    job.forEach(j => {
      for (let jam = j.dari; jam < j.sampai && jam < berhenti; jam++) {
        if (!j.sumber || jam === istirahat[0]) continue;
        const n = Math.round(j.target * Math.min(1, berhenti - jam) * o.kemampuan * (0.75 + acak() * 0.5));
        if (j.sumber === 'Replenish' || j.sumber === 'Pressing') baris[j.sumber.toLowerCase()] += Math.round(n / 3);
        else if (n) baris[j.sumber.toLowerCase()][jam] = n;
        if (j.sumber === 'Picking') baris.ds[jam] = Math.round(n * 0.9);
      }
    });
    return baris;
  }) };

  mpp.forEach(o => delete o.kemampuan);
  return { mpp, live, harian, aktivitas, persen, demand, petugas, release, balikan, heatmap, artikel: namaSku, disimpan: '26/12/2026 23.50', status: 'Data lengkap', pengguna: { nik: 0, nama: 'Contoh Pengguna', peran: 'contoh', area: null } };
})();
