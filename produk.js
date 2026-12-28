// Menu Produktivitas: Picking, Putaway, Replenish, dan Pressing per area dan per orang, satu kolom per tanggal.

const HAL_PRODUK = { picking: 'Picking', putaway: 'Putaway', replenish: 'Replenish', pressing: 'Pressing' };

function isiProduk() {
  const nama = HAL_PRODUK[halaman];
  const areaHari = new Map(DATA.harian.filter(dalamPeriode).map(h => [h.tgl + h.nik, h.area])); // area orang itu pada tanggal itu
  const data = DATA.aktivitas.filter(a => a.jobdesk.includes(nama) && (a.target || a.hasil) && areaHari.has(a.tgl + a.nik))
    .map(a => ({ ...a, area: areaHari.get(a.tgl + a.nik) })).filter(a => areaCocok(a.area));
  const hitung = daftar => perJobdesk(daftar).find(j => j.nama === nama) || { hasil: 0, target: 0, tanpa: 0, persen: null };

  const kartu = (judul, daftar) => {
    const j = hitung(daftar);
    return `<section class="kaca kartu sejajar"><div><h2>${judul}</h2><p class="besar">${angka(j.hasil)}</p>
      <small>${j.target ? `dari ${angka(j.target)} ${SATUAN[nama]}` : j.hasil ? SATUAN[nama] + ' tanpa target' : 'belum ada hasil'}</small>
      ${j.target && j.tanpa ? `<small class="luar">${angka(j.tanpa)} tanpa target</small>` : ''}</div>${lingkaran(j.persen)}</section>`;
  };
  const kartuArea = areaTampil().map(a => kartu('Area ' + a, data.filter(x => x.area === a)));
  if (kartuArea.length > 1) kartuArea.unshift(kartu(teksArea(), data));

  const akhir = DATA.harian.map(h => h.tgl).sort().at(-1); // tanggal yang belum ada datanya tidak dibuatkan kolom
  const hari = [];
  for (let t = new Date(saring.dari); t <= new Date(saring.sampai < akhir ? saring.sampai : akhir); t.setUTCDate(t.getUTCDate() + 1)) hari.push(t.toISOString().slice(0, 10));
  const bulan = [...new Set(hari.map(t => t.slice(0, 7)))];

  return `<section class="kaca kartu saringan">${DATA.pengguna.area ? '' : pilihan('area', 'Area', [1, 2, 3].map(a => [a, 'Area ' + a]))}
      <p class="ket-tabel">Merah = di bawah target hari itu. Miring = dikerjakan tanpa target atau di luar plot, jadi tidak ikut persen. Arahkan kursor ke angka untuk melihat targetnya.</p>
      <button class="atur-ulang" data-ulang>Atur ulang</button></section>
    <div class="kisi empat">${kartuArea.join('')}</div>
    ${data.length ? bulan.map(b => tabelProduk(nama, data, hari.filter(t => t.startsWith(b)), hitung)).join('') : `<section class="kaca kartu"><p class="hampa">Belum ada hasil ${nama.toLowerCase()} untuk periode ini.</p></section>`}`;
}

/** Satu tabel per bulan: total tiap area, lalu satu baris per orang. */
function tabelProduk(nama, semua, hari, hitung) {
  const data = semua.filter(a => hari.includes(a.tgl));
  const baris = (judul, daftar) => {
    const sel = (j, saat) => !j.hasil && !j.target ? '<td></td>'
      : `<td class="${!j.target ? 'tanpa' : j.persen < 1 ? 'bawah' : ''}" title="${aman(judul)}, ${saat}: ${angka(j.hasil)}${j.target ? ' dari ' + angka(j.target) : ' tanpa target'} ${SATUAN[nama]}">${angka(j.hasil)}</td>`;
    const total = hitung(daftar);
    return `<td class="total">${angka(total.hasil)}</td><td class="persen" data-rata>${total.persen === null ? '-' : Math.round(total.persen * 100) + '%'}</td>`
      + hari.map(t => sel(hitung(daftar.filter(a => a.tgl === t)), tanggalTeks(t))).join('');
  };
  const isi = areaTampil().map(a => {
    const diArea = data.filter(x => x.area === a);
    const nik = [...new Set(diArea.map(x => x.nik))].filter(n => cocokCari(orang.get(n))).sort((x, y) => orang.get(x).nama.localeCompare(orang.get(y).nama));
    if (!nik.length) return '';
    return `<tr class="grup a${a}"><th scope="row">Area ${a} <small>${nik.length} orang</small></th>${baris('Area ' + a, diArea)}</tr>` + nik.map(n =>
      `<tr data-nik="${n}"><th scope="row"><button class="nama" title="${aman(orang.get(n).nama)}, ${n}">${aman(orang.get(n).nama)}</button></th>${baris(orang.get(n).nama, diArea.filter(x => x.nik === n))}</tr>`).join('');
  }).join('');
  const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], sedikit = hari.length < 15;
  return `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>${nama} per hari</h2><small>${teksRentang(hari[0], hari.at(-1))}, dalam ${SATUAN[nama]}</small></div>
    ${isi ? `<div class="gulir"><table class="gerakan produk" style="${sedikit ? 'width' : 'min-width'}:${252 + hari.length * (sedikit ? 56 : 38)}px"><thead><tr><th>Nama</th><th class="total">Total</th><th class="persen">Capaian</th>${hari.map(t => `<th>${Number(t.slice(8))}<small>${HARI[new Date(t).getUTCDay()]}</small></th>`).join('')}</tr></thead>
    <tbody>${isi}${areaTampil().length > 1 ? `<tr class="grup semua"><th scope="row">${teksArea()}</th>${baris(teksArea(), data)}</tr>` : ''}</tbody></table></div>` : HAMPA}</section>`;
}
