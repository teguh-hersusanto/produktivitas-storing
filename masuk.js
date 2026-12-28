// Login dan akun. Password hanya dikirim ke Apps Script dan tidak pernah disimpan di browser.
// Tanda masuk (token) disimpan sampai tab ditutup, paling lama 6 jam.

async function minta(aksi, isi) {
  let jawaban;
  try {
    const r = await fetch(ALAMAT_API, { method: 'POST', body: JSON.stringify({ aksi, token: sessionStorage.getItem('token'), ...isi }) });
    jawaban = await r.json();
  } catch {
    throw new Error('Server belum bisa dihubungi. Cek internet, lalu coba lagi.');
  }
  if (jawaban.masukLagi) {
    sessionStorage.removeItem('token');
    layarMasuk(jawaban.galat);
  }
  if (jawaban.galat) throw new Error(jawaban.galat);
  if (jawaban.token) sessionStorage.setItem('token', jawaban.token);
  return jawaban;
}

/** Menampilkan formulir. "kirim" menerima isian, dan kesalahannya ditulis di bawah formulir. */
function formulir(tempat, html, tombol, kirim) {
  tempat.innerHTML = `<form>${html}<p class="pesan" role="alert"></p><button class="utama">${tombol}</button></form>`;
  const form = tempat.querySelector('form'), pesan = form.querySelector('.pesan'), kirimTombol = form.querySelector('button.utama');
  form.onsubmit = async e => {
    e.preventDefault();
    pesan.textContent = '';
    kirimTombol.disabled = true;
    kirimTombol.textContent = 'Sebentar...';
    try {
      await kirim(Object.fromEntries(new FormData(form)));
    } catch (galat) {
      pesan.textContent = galat.message;
    }
    kirimTombol.disabled = false;
    kirimTombol.textContent = tombol;
  };
  const pertama = form.querySelector('input');
  if (pertama) pertama.focus();
}

const isian = (nama, label, atribut) => `<label class="isian">${label}<input name="${nama}" required ${atribut}></label>`;
const SANDI_BARU = isian('baru', 'Password baru, minimal 8 huruf atau angka', 'type="password" minlength="8" maxlength="100" autocomplete="new-password"')
  + isian('ulang', 'Ulangi password baru', 'type="password" autocomplete="new-password"');

function layarMasuk(pesan) {
  document.body.className = 'di-luar';
  if ($('akun').open) $('akun').close();
  if ($('detail').open) $('detail').close();
  formulir($('gerbang'), '<h1>Halo,<br>selamat datang!</h1><p>Produktivitas Storing AHI Sidoarjo</p>'
    + isian('nik', 'NIK', 'inputmode="numeric" autocomplete="username"')
    + isian('sandi', 'Password', 'type="password" autocomplete="current-password"'), 'Masuk', async d => {
    const hasil = await minta('masuk', d);
    if (hasil.wajibGanti) layarSandiPertama(d.sandi);
    else await muatData();
  });
  $('gerbang').insertAdjacentHTML('beforeend', '<p class="bantuan">Lupa password atau belum punya akun? <b>Hubungi admin.</b></p>');
  if (pesan) $('gerbang').querySelector('.pesan').textContent = pesan;
}

function layarSandiPertama(lama) {
  formulir($('gerbang'), '<h1>Buat password baru</h1><p>Password awal hanya untuk masuk pertama kali.</p>' + SANDI_BARU, 'Simpan dan masuk', async d => {
    await gantiSandi(lama, d);
    await muatData();
  });
}

function gantiSandi(lama, d) {
  if (d.baru !== d.ulang) throw new Error('Kedua password baru belum sama.');
  return minta('gantiSandi', { lama, baru: d.baru });
}

async function muatData() {
  $('gerbang').innerHTML = '<p class="memuat">Memuat data...</p>';
  try {
    const data = await minta('data');
    document.body.className = ''; // dibuka dulu, karena penanda menu perlu ukuran yang sudah tampil
    pakaiData(data);
  } catch (galat) {
    document.body.className = 'di-luar';
    if (!sessionStorage.getItem('token')) return; // sudah kembali ke layar masuk
    formulir($('gerbang'), `<h1>Data belum tampil</h1><p>${aman(galat.message)}</p>`, 'Coba lagi', muatData);
  }
}

// ---------- Kotak akun ----------

function kotakAkun(judul) {
  $('akun').innerHTML = `<div class="detail-kepala"><h2 id="akunJudul">${judul}</h2><button class="tutup">Tutup</button></div><div></div>`;
  $('akun').querySelector('.tutup').onclick = () => $('akun').close();
  $('akun').showModal();
  return $('akun').lastElementChild;
}

function kotakSandi() {
  const tempat = kotakAkun('Ganti password');
  formulir(tempat, isian('lama', 'Password sekarang', 'type="password" autocomplete="current-password"') + SANDI_BARU, 'Simpan', async d => {
    await gantiSandi(d.lama, d);
    tempat.innerHTML = '<p class="hampa">Password sudah diganti. Perangkat lain yang masih masuk otomatis keluar.</p>';
  });
}

function kotakBuatAkun() {
  const tempat = kotakAkun('Buat akun atau reset password');
  formulir(tempat, isian('nik', 'NIK', 'inputmode="numeric" autocomplete="off"')
    + '<label class="isian">Akses<select name="peran"><option value="anggota">Anggota, hanya areanya sendiri</option><option value="semua">Atasan, semua area</option></select></label>'
    + '<label class="isian">Nama, diisi kalau NIK tidak ada di tab MPP<input name="nama" maxlength="60" autocomplete="off"></label>', 'Buat password awal', async d => {
    const h = await minta('buatSandi', d);
    tempat.innerHTML = `<p class="isian">Password awal untuk <b>${aman(h.nama)}</b> (${aman(h.nik)}):</p><p class="besar sandi-awal">${aman(h.sandiAwal)}</p>
      <p>Catat sekarang, karena hanya tampil sekali. Password ini wajib diganti saat pertama masuk.</p>`;
  });
}

async function keluar() {
  try { await minta('keluar'); } catch { /* tetap keluar walau internet putus */ }
  sessionStorage.removeItem('token');
  location.reload(); // membuang semua data dari layar
}

$('menuAkun').onclick = e => {
  const b = e.target.closest('button');
  if (b) ({ sandi: kotakSandi, buat: kotakBuatAkun, keluar })[b.value]();
};
$('akun').onclick = e => { if (e.target === $('akun')) $('akun').close(); };

if (!ALAMAT_API) pakaiData(CONTOH);
else if (sessionStorage.getItem('token')) { document.body.className = 'di-luar'; muatData(); }
else layarMasuk();
