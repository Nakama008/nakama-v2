import { useState } from 'react';
import { supabase } from './supabaseClient';

export default function Auth() {
  const [isRegister, setIsRegister] = useState(false);

  // State Form Login & Daftar
  const [username, setUsername] = useState('');
  const [confirmUsername, setConfirmUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [namaIc, setNamaIc] = useState('');
  const [noWa, setNoWa] = useState('');
  const [buktiFile, setBuktiFile] = useState(null);
  const [keteranganBukti, setKeteranganBukti] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const formatVirtualEmail = (uname) => {
    const clean = uname.trim().toLowerCase();
    return `${clean}@nakama.fam`;
  };

  const resetForm = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmUsername('');
    setPassword('');
    setConfirmPassword('');
    setBuktiFile(null);
    setKeteranganBukti('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    const cleanUsername = username.trim().toLowerCase();

    try {
      if (isRegister) {
        // 1. Validasi Username (3-30 karakter: huruf kecil, angka, titik, _, -)
        const usernameRegex = /^[a-z0-9._-]{3,30}$/;
        if (!usernameRegex.test(cleanUsername)) {
          throw new Error(
            'Username harus 3–30 karakter (huruf kecil, angka, titik, _, atau -).'
          );
        }

        if (cleanUsername !== confirmUsername.trim().toLowerCase()) {
          throw new Error('Ejaan ulangi username tidak sama dengan username di atas.');
        }

        // 2. Validasi Kata Sandi
        if (password.length < 8) {
          throw new Error('Kata sandi minimal 8 karakter.');
        }

        if (password !== confirmPassword) {
          throw new Error('Ulangi kata sandi harus sama persis.');
        }

        // 3. Validasi Nama IC & Nomor WA
        if (!namaIc.trim()) {
          throw new Error('Nama karakter / nama IC wajib diisi.');
        }

        if (!noWa.trim()) {
          throw new Error('Nomor HP / WhatsApp wajib diisi untuk kontak admin.');
        }

        // 4. Validasi Screenshot Bukti Administrasi (Maks 2 MB)
        if (!buktiFile) {
          throw new Error('Wajib mengunggah screenshot bukti administrasi.');
        }

        if (buktiFile.size > 2 * 1024 * 1024) {
          throw new Error('Ukuran gambar maksimal 2 MB. Perkecil ukuran gambar lalu pilih kembali.');
        }

        // Cek apakah username sudah dipakai anggota lain
        const { data: existingUser } = await supabase
          .from('profiles')
          .select('username')
          .eq('username', cleanUsername)
          .maybeSingle();

        if (existingUser) {
          throw new Error('Username sudah digunakan anggota lain. Silakan pilih username lain.');
        }

        // 5. Upload Screenshot Bukti Administrasi ke Bucket 'bukti-kas'
        const fileExt = buktiFile.name.split('.').pop();
        const fileName = `registrasi_${cleanUsername}_${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('bukti-kas')
          .upload(fileName, buktiFile);

        if (uploadError) {
          throw new Error('Gagal mengunggah screenshot bukti: ' + uploadError.message);
        }

        const { data: publicUrlData } = supabase.storage
          .from('bukti-kas')
          .getPublicUrl(fileName);

        // 6. Daftarkan ke Supabase Auth (email virtual internal tanpa Gmail)
        const virtualEmail = formatVirtualEmail(cleanUsername);
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: virtualEmail,
          password: password,
        });

        if (signUpError) throw signUpError;

        // 7. Simpan Profil dengan Status 'pending' (Menunggu ACC Admin Utama)
        if (signUpData?.user) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: signUpData.user.id,
            username: cleanUsername,
            nama_ic: namaIc.trim(),
            no_wa: noWa.trim(),
            bukti_admin_url: publicUrlData.publicUrl,
            keterangan_bukti: keteranganBukti.trim() || null,
            role: 'member',
            status: 'pending',
            balance_days: 0,
            arrears_days: 0,
          });

          if (profileError) throw profileError;
        }

        // Logout otomatis sampai admin melakukan ACC
        await supabase.auth.signOut();
        setSuccessMsg(
          'Pendaftaran berhasil dikirim! Akses baru aktif setelah disetujui admin utama.'
        );
        setIsRegister(false);
        resetForm();
      } else {
        // PROSES LOGIN
        if (!cleanUsername || !password) {
          throw new Error('Masukkan username dan kata sandi.');
        }

        const virtualEmail = formatVirtualEmail(cleanUsername);
        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: virtualEmail,
            password: password,
          });

        if (signInError) {
          throw new Error('Username atau kata sandi salah.');
        }

        if (signInData?.user) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('status')
            .eq('id', signInData.user.id)
            .single();

          if (prof && prof.status !== 'approved') {
            await supabase.auth.signOut();
            throw new Error(
              'Akun baru berstatus menunggu sampai disetujui admin utama.'
            );
          }
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat memproses data.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07060a] text-white flex items-center justify-center p-4 py-8 relative overflow-x-hidden">
      {/* Efek Glow Pink Neon Latar Belakang */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[520px] h-[280px] bg-[#ff1e8a]/15 blur-[130px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md bg-[#110f14] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(255,30,138,0.12)] relative z-10">
        {/* Header Logo & Identitas Fam */}
        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#ff1e8a] flex items-center justify-center font-black text-2xl text-black shadow-[0_0_18px_rgba(255,30,138,0.75)] shrink-0">
            N
          </div>
          <div>
            <h2 className="font-extrabold tracking-wider text-sm text-white uppercase">
              NAKAMA FAM WEBSITE
            </h2>
            <p className="text-[11px] text-zinc-400 tracking-wide">
              NAKAMA • Catatan Kas Fam NAKAMA
            </p>
          </div>
        </div>

        {/* Badge Versi */}
        <div className="inline-flex items-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-[#ff1e8a] shadow-[0_0_8px_#ff1e8a]" />
          <span className="text-[11px] font-bold tracking-widest text-[#ff4da6] uppercase">
            WEBKAS FAM NAKAMA V2
          </span>
        </div>

        {/* Judul Halaman */}
        {isRegister ? (
          <>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2">
              Daftar <span className="text-[#ff1e8a]">anggota</span>
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed mb-5">
              Buat akun anggota. Akses baru aktif setelah disetujui admin utama.
            </p>

            {/* Kotak Urutan Pendaftaran (Persis Seperti Video) */}
            <div className="bg-[#18151d] border border-white/10 rounded-2xl p-4 mb-6">
              <p className="text-xs font-bold text-white mb-2">Urutan pendaftaran</p>
              <ol className="list-decimal list-inside text-xs text-zinc-300 space-y-1">
                <li>Buat username untuk login</li>
                <li>Buat kata sandi</li>
                <li>Isi nama karakter / nama IC</li>
                <li>Unggah screenshot bukti administrasi di bagian paling bawah</li>
              </ol>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-4xl sm:text-5xl font-black leading-none tracking-tight mb-3">
              Masuk ke
              <span className="block text-[#ff1e8a] drop-shadow-[0_0_18px_rgba(255,30,138,0.65)] mt-1">
                WEBKAS
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 mb-6">
              Gunakan username dan kata sandi akun kas kamu.
            </p>
          </>
        )}

        {/* Pesan Error & Sukses */}
        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs leading-relaxed">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-[#ff1e8a]/15 border border-[#ff1e8a]/50 text-pink-200 text-xs leading-relaxed">
            {successMsg}
          </div>
        )}

        {/* FORM INPUT */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Username */}
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="username_kamu"
              className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
            />
            <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
              {isRegister
                ? 'Username ini akan dipakai untuk login. Gunakan 3–30 karakter: huruf kecil, angka, titik, _, atau -. Username tidak boleh sama dengan anggota lain.'
                : 'Masukkan username yang kamu gunakan saat mendaftar.'}
            </p>
          </div>

          {/* Field Tambahan Khusus Daftar Anggota */}
          {isRegister && (
            <>
              {/* 2. Ulangi Username */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Ulangi username
                </label>
                <input
                  type="text"
                  required
                  value={confirmUsername}
                  onChange={(e) => setConfirmUsername(e.target.value)}
                  placeholder="Ketik ulang username dengan tepat"
                  className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                />
                <p className="text-[11px] text-zinc-400 mt-1.5">
                  Pastikan ejaan sama dengan username di atas.
                </p>
              </div>
            </>
          )}

          {/* 3. Kata Sandi */}
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">
              Kata sandi
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
            />
          </div>

          {isRegister && (
            <>
              {/* 4. Ulangi Kata Sandi */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Ulangi kata sandi
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi"
                  className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                />
                <p className="text-[11px] text-zinc-400 mt-1.5">
                  Minimal 8 karakter; kedua kata sandi harus sama.
                </p>
              </div>

              {/* 5. Nama karakter / nama IC */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Nama karakter / nama IC
                </label>
                <input
                  type="text"
                  required
                  value={namaIc}
                  onChange={(e) => setNamaIc(e.target.value)}
                  placeholder="Nama karakter di dalam game"
                  className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                />
              </div>

              {/* 6. Nomor HP / WhatsApp */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Nomor HP / WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={noWa}
                  onChange={(e) => setNoWa(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                />
                <p className="text-[11px] text-zinc-400 mt-1.5">
                  Wajib diisi untuk kontak admin. Tidak ada verifikasi OTP.
                </p>
              </div>

              {/* 7. Screenshot bukti administrasi */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Screenshot bukti administrasi
                </label>
                <div className="w-full bg-[#18151d] border border-white/15 rounded-xl p-2.5">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setBuktiFile(e.target.files[0])}
                    className="w-full text-xs text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#ff1e8a] file:text-black hover:file:bg-[#ff3396] cursor-pointer"
                  />
                </div>
                <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                  Letakkan bukti administrasi di langkah terakhir. Format JPG, PNG, atau WEBP; maksimal 2 MB. Jika gagal, perkecil ukuran gambar lalu pilih kembali.
                </p>
              </div>

              {/* 8. Keterangan bukti (opsional) */}
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  Keterangan bukti (opsional)
                </label>
                <textarea
                  rows="3"
                  value={keteranganBukti}
                  onChange={(e) => setKeteranganBukti(e.target.value)}
                  placeholder="Boleh dikosongkan. Contoh: keterangan pembayaran."
                  className="w-full bg-[#18151d] border border-white/15 focus:border-[#ff1e8a] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition"
                />
              </div>

              {/* Kotak Peringatan Sebelum Mengirim (Persis Seperti Video) */}
              <div className="bg-[#18151d] border border-[#ff1e8a]/30 rounded-2xl p-4">
                <p className="text-xs font-bold text-[#ff1e8a] mb-1">
                  Sebelum mengirim
                </p>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Periksa kembali username dan kata sandi untuk login. Pendaftaran baru aktif setelah disetujui admin. Screenshot hanya untuk pemeriksaan administrasi dan bukan otomatis saldo atau pembayaran tercatat.
                </p>
              </div>
            </>
          )}

          {/* Tombol Submit Utama */}
          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-[#ff1e8a] hover:bg-[#ff3396] text-black font-black tracking-wider text-sm py-3.5 rounded-xl shadow-[0_0_25px_rgba(255,30,138,0.55)] transition disabled:opacity-50 cursor-pointer uppercase"
          >
            {loading
              ? 'MEMPROSES...'
              : isRegister
              ? 'KIRIM PENDAFTARAN'
              : 'MASUK'}
          </button>
        </form>

        {/* Tautan Pindah Halaman Masuk / Daftar */}
        <div className="text-center mt-6 text-xs text-zinc-300">
          {isRegister ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              resetForm();
            }}
            className="text-[#ff1e8a] font-bold hover:underline cursor-pointer"
          >
            {isRegister ? 'Kembali masuk' : 'Daftar anggota'}
          </button>
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 mt-6 pt-5">
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Akun baru berstatus menunggu sampai disetujui admin utama. Jangan bagikan kata sandi kepada siapa pun.
          </p>
          <p className="text-[11px] text-zinc-500 mt-4">
            © by Moonveil
          </p>
        </div>
      </div>
    </div>
  );
}