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
    masuk: jumlah(baris, d => satuHari ? d.masuk : d.masukBaru),
    keluar: jumlah(baris, d => satuHari ? d.keluar : d.keluarBaru),
    sisa: jumlah(baris.filter(d => d.tgl === akhir), d => d.sisa)
  };
}

function kartuDemand() {
  const judul = '<h2 class="bagian">Demand putaway</h2>';
  const tgl = DATA.demand.filter(dalamPeriode).map(d => d.tgl).sort();
  if (!tgl.length) return judul + '<section class="kaca kartu"><p class="hampa">Demand putaway belum disimpan untuk periode ini.</p></section>';

  // Angka semua area dihitung server sendiri, karena satu LPN bisa pernah ada di dua area
  const total = hitungDemand(areaTampil().length === 3 ? ['Semua'] : areaTampil());
  const persen = d => d.masuk ? persenSatu(d.keluar / d.masuk) : '-';
  const perArea = areaTampil().map(a => {
    const d = hitungDemand([a]);
    return `<tr><td><b>Area ${a}</b></td><td class="angka">${angka(d.masuk)}</td><td class="angka">${angka(d.keluar)}</td><td class="angka">${persen(d)}</td><td class="angka">${angka(d.sisa)}</td></tr>`;
  }).join('');

  return judul + `<section class="kaca kartu fulfil">
    <div class="fulfil-angka">
      <div><small>Demand in</small><p class="besar">${angka(total.masuk)}</p><small>LPN masuk FLR</small></div>
      <div><small>Demand out</small><p class="besar">${angka(total.keluar)}</p><small>${persen(total)} dari demand in</small></div>
      <div><small>Belum putaway</small><p class="besar">${angka(total.sisa)}</p><small>LPN, akhir ${tanggalTeks(tgl.at(-1))}</small></div>
      <p class="ket-batang">${teksArea()}, ${teksRentang(tgl[0], tgl.at(-1))}. Satu hari = jam 06.00 sampai 05.59 besoknya.<br>LPN yang pindah area dihitung di kedua area, tapi hanya sekali di total.</p>
    </div>
    <table class="padat"><thead><tr><th>Area</th><th class="angka">Demand in</th><th class="angka">Demand out</th><th class="angka">Out / in</th><th class="angka">Sisa</th></tr></thead><tbody>${perArea}</tbody></table>
  </section>`;
}
