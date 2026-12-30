// Persentase picking: hitungan untuk Summary dan halaman pergerakan per lorong per tanggal.

const LORONG = { 1: [13, 14, 15, 16, 17], 2: [9, 10, 11, 12], 3: [3, 4, 5, 6, 7, 8] };
const LEVEL = [{ nama: 'Level 1', kunci: 'lv1', target: 0.8 }, { nama: 'Level 1 + 2', kunci: 'lv12', target: 0.9 }];

const persenSatu = p => (p * 100).toFixed(1).replace('.', ',') + '%';

/** Persentase = Case ID yang diambil dari level bawah dibanding semua Case ID di lokasi gudang baru. */
function hitungPersen(data, kunci) {
  const total = jumlah(data, p => p.total), hasil = jumlah(data, p => p[kunci]);
  return { total, hasil, persen: total ? hasil / total : null };
}

function kartuPersen() {
  const data = DATA.persen.filter(dalamPeriode);
  if (!data.length) return '<section class="kaca kartu"><p class="hampa">Persentase picking belum disimpan untuk periode ini.</p></section>';
  return `<div class="kisi dua">${LEVEL.map(({ nama, kunci, target }) => {
    const label = p => p === null ? '<span class="nilai netral">Tidak ada</span>' : `<span class="nilai ${p >= target ? 'baik' : 'kurang'}">${persenSatu(p)}</span>`;
    const utama = hitungPersen(data.filter(p => areaCocok(p.area)), kunci);
    const perArea = areaTampil().map(a => {
      const h = hitungPersen(data.filter(p => p.area === a), kunci);
      return `<div class="baris"><div class="baris-atas"><span><b>Area ${a}</b> <small>${angka(h.hasil)} dari ${angka(h.total)}</small></span>${label(h.persen)}</div>
        <div class="batang" style="--target:${target * 100}%"><i style="width:${(h.persen || 0) * 100}%"></i></div></div>`;
    }).join('');
    return `<section class="kaca kartu"><h3>${ikon(kunci)}${nama}</h3>
      <div class="persen-utama"><p class="besar">${utama.persen === null ? '-' : persenSatu(utama.persen)}</p>
        <div>${utama.persen === null ? '' : `<span class="nilai ${utama.persen >= target ? 'baik">Sesuai target' : 'kurang">Di bawah target'}</span>`}
          <small>${teksArea()}, ${angka(utama.hasil)} dari ${angka(utama.total)} Case ID</small></div></div>
      ${perArea}<p class="ket-batang">Garis tegak = target ${target * 100}%.</p></section>`;
  }).join('')}</div>`;
}

function isiPersentase() {
  const hari = hariTren(), bulan = [...new Set(hari.map(t => t.slice(0, 7)))]; // satu tabel per bulan supaya tetap muat satu layar
  return kartuPersen() + LEVEL.map(l => bulan.map(b => tabelPersen(l, hari.filter(t => t.startsWith(b)))).join('')).join('') +
    '<p class="info">Angka tabel dalam persen. Merah = di bawah target. Rata-rata = rata-rata persen harian. Arahkan kursor ke satu angka untuk melihat jumlah Case ID-nya.</p>';
}

/** Satu baris per lorong, satu kolom per tanggal, dan total di atas tiap area. */
function tabelPersen({ nama, kunci, target }, hari) {
  const data = DATA.persen.filter(p => hari.includes(p.tgl) && areaCocok(p.area));
  const petugas = new Map(DATA.petugas.map(p => [p.lorong, p]));
  const sel = (p, judul) => p === null ? '<td></td>' : `<td${p < target ? ' class="bawah"' : ''} title="${judul}">${Math.round(p * 100)}</td>`;
  const angkaBaris = (baris, judul) => {
    const harian = hari.map(t => ({ t, ...hitungPersen(baris.filter(p => p.tgl === t), kunci) }));
    const ada = harian.filter(h => h.persen !== null);
    const rata = ada.length ? jumlah(ada, h => h.persen) / ada.length : null;
    return sel(rata, 'Rata-rata ' + judul).replace('<td', '<td data-rata') + harian.map(h => sel(h.persen, `${judul}, ${tanggalTeks(h.t)}: ${h.persen === null ? '' : persenSatu(h.persen)} (${angka(h.hasil)} dari ${angka(h.total)})`)).join('');
  };
  const isi = areaTampil().map(a => {
    const spv = (petugas.get(LORONG[a][0]) || {}).spv;
    return `<tr class="grup a${a}"><th colspan="2" scope="row">Area ${a}${spv ? ` <small>${aman(spv)}</small>` : ''}</th>${angkaBaris(data.filter(p => p.area === a), 'Area ' + a)}</tr>` +
      LORONG[a].map(l => `<tr><th scope="row">${String(l).padStart(2, '0')}</th><td class="pic">${aman((petugas.get(l) || {}).pic || '')}</td>${angkaBaris(data.filter(p => p.lorong === l), 'Lorong ' + l)}</tr>`).join('');
  }).join('');
  const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  return `<section class="kaca kartu berisi"><div class="kartu-atas"><h2>Pergerakan ${nama}</h2><small>${namaBulan(hari[0].slice(0, 7))}, target ${target * 100}%</small></div>
    <div class="gulir"><table class="gerakan"><thead><tr><th>Lorong</th><th class="pic">PIC</th><th>Rata</th>${hari.map(t => `<th>${Number(t.slice(8))}<small>${HARI[new Date(t).getUTCDay()]}</small></th>`).join('')}</tr></thead>
    <tbody>${isi}${areaTampil().length > 1 ? `<tr class="grup semua"><th colspan="2" scope="row">${teksArea()}</th>${angkaBaris(data, teksArea())}</tr>` : ''}</tbody></table></div></section>`;
}
