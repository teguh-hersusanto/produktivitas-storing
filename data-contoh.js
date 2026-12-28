// Data karangan. Susunannya sama dengan tab MPP, Harian, dan Aktivitas di database,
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
    const baris = { tgl, nik: o.nik, area: o.area, shift, kehadiran, jam: dinilai ? 7 : 0, skor: null };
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

  mpp.forEach(o => delete o.kemampuan);
  return { mpp, harian, aktivitas, disimpan: '26/12/2026 23.50', status: 'Data lengkap', pengguna: { nik: 0, nama: 'Contoh Pengguna', peran: 'contoh', area: null } };
})();
