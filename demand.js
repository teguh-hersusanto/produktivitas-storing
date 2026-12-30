// Demand putaway di Summary: LPN yang masuk FLR (demand in), yang sudah ke racking (demand out), dan sisanya.
// Datanya dari tab Demand Putaway di database, diisi tombol Simpan & Ringkas.

/**
 * Satu hari memakai jumlah LPN hari itu. Rentang memakai LPN yang baru pertama kali tercatat,
 * supaya LPN yang bergerak di dua hari tidak dihitung dua kali. Dua cara ini sama dengan Dashboard Putaway LPN.
 */
function hitungDemand(daftarArea) {
  const baris = DATA.demand.filter(d => dalamPeriode(d) && daftarArea.includes(d.area));
  const satuHari = saring.dari === saring.sampai, akhir = baris.map(d => d.tgl).sort().at(-1);
  return {
    akhir, // kosong = belum ada data di periode ini
    masuk: jumlah(baris, d => satuHari ? d.masuk : d.masukBaru),
    keluar: jumlah(baris, d => satuHari ? d.keluar : d.keluarBaru),
    sisa: jumlah(baris.filter(d => d.tgl === akhir), d => d.sisa)
  };
}
