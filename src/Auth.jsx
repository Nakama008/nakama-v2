import { useState } from 'react';
import { supabase } from './supabaseClient';
import { User, Lock, Phone, Upload, BadgeCheck, FileText } from 'lucide-react';
import InstallButton from './InstallButton';

export default function Auth() {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [namaIc, setNamaIc] = useState('');
  const [noWa, setNoWa] = useState('');
  const [keteranganBukti, setKeteranganBukti] = useState('');
  const [buktiFile, setBuktiFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const formatVirtualEmail = (uname) => {
    const clean = uname.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    return `${clean}@nakama.fam`;
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    setLoading(true);

    try {
      const cleanUname = username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(cleanUname)) {
        throw new Error('Username harus 3–30 karakter (huruf kecil, angka, titik, _, atau -).');
      }

      const virtualEmail = formatVirtualEmail(cleanUname);

      if (isRegister) {
        if (!namaIc.trim()) throw new Error('Nama IC / Karakter wajib diisi.');
        if (!noWa.trim()) throw new Error('Nomor WhatsApp wajib diisi untuk konfirmasi Admin.');
        if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
        if (!buktiFile) throw new Error('Wajib mengunggah screenshot bukti administrasi.');

        const { data: existing } = await supabase
          .from('profiles')
          .select('username')
          .eq('username', cleanUname)
          .maybeSingle();

        if (existing) throw new Error('Username sudah terdaftar, silakan pilih yang lain.');

        const fileExt = buktiFile.name.split('.').pop();
        const fileName = `admin_${cleanUname}_${Date.now()}.${fileExt}`;

        const { error: uploadErr } = await supabase.storage
          .from('bukti-kas')
          .upload(fileName, buktiFile);

        if (uploadErr) throw new Error('Gagal upload bukti: ' + uploadErr.message);

        const { data: pubUrl } = supabase.storage
          .from('bukti-kas')
          .getPublicUrl(fileName);

        const { data: authData, error: signUpErr } = await supabase.auth.signUp({
          email: virtualEmail,
          password: password,
        });

        if (signUpErr) throw signUpErr;

        if (authData.user) {
          const { error: profErr } = await supabase.from('profiles').insert({
            id: authData.user.id,
            username: cleanUname,
            nama_ic: namaIc.trim(),
            no_wa: noWa.trim(),
            bukti_admin_url: pubUrl.publicUrl,
            keterangan_bukti: keteranganBukti.trim(),
            role: 'member',
            status: 'pending',
          });

          if (profErr) throw profErr;
        }

        await supabase.auth.signOut();
        setMessage({
          type: 'success',
          text: 'Pendaftaran berhasil dikirim! Tunggu Admin mengecek screenshot & meng-ACC akun kamu.',
        });
        setIsRegister(false);
        setPassword('');
        setBuktiFile(null);
      } else {
        const { data: loginData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: virtualEmail,
          password: password,
        });

        if (signInErr) throw new Error('Username atau kata sandi salah.');

        const { data: profData, error: profFetchErr } = await supabase
          .from('profiles')
          .select('status')
          .eq('id', loginData.user.id)
          .single();

        if (profFetchErr || !profData) {
          await supabase.auth.signOut();
          throw new Error('Data profil tidak ditemukan.');
        }

        if (profData.status !== 'approved') {
          await supabase.auth.signOut();
          throw new Error('Akun kamu masih menunggu persetujuan (ACC) dari Admin.');
        }
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070609] text-white flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-[#ff1e8a]/20 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md bg-[#111015]/95 border border-white/10 rounded-3xl p-7 shadow-2xl relative z-10">
        {/* Foto Profil & Judul Keluarga NAKAMA */}
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/icon-512.png"
            alt="Logo NAKAMA"
            className="w-16 h-16 rounded-2xl object-cover border-2 border-[#ff1e8a] shadow-[0_0_25px_rgba(255,30,138,0.55)] mb-3"
          />
          <h1 className="text-2xl font-black tracking-wide">
            NAKAMA <span className="text-[#ff1e8a]">FAMILY</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Sistem Kas & Administrasi Keluarga · 1.000 UIC / Hari
          </p>
        </div>

        {/* Tab Switcher Masuk / Daftar */}
        <div className="grid grid-cols-2 bg-[#1a1820] p-1 rounded-2xl mb-6 border border-white/5">
          <button
            type="button"
            onClick={() => { setIsRegister(false); setMessage({ type: '', text: '' }); }}
            className={`py-2.5 text-xs font-bold rounded-xl transition cursor-pointer ${
              !isRegister ? 'bg-[#ff1e8a] text-black shadow-[0_0_15px_rgba(255,30,138,0.5)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Masuk Akun
          </button>
          <button
            type="button"
            onClick={() => { setIsRegister(true); setMessage({ type: '', text: '' }); }}
            className={`py-2.5 text-xs font-bold rounded-xl transition cursor-pointer ${
              isRegister ? 'bg-[#ff1e8a] text-black shadow-[0_0_15px_rgba(255,30,138,0.5)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Daftar Anggota
          </button>
        </div>

        {message.text && (
          <div
            className={`mb-5 p-3.5 rounded-2xl text-xs font-medium border ${
              message.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-pink-500/10 border-[#ff1e8a]/40 text-pink-200'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Nama Karakter / Nama IC
                </label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={namaIc}
                    onChange={(e) => setNamaIc(e.target.value)}
                    placeholder="Contoh: User_Name"
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Nomor WhatsApp Aktif
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={noWa}
                    onChange={(e) => setNoWa(e.target.value)}
                    placeholder="Contoh: 081222333444"
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-zinc-200 mb-1.5">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="huruf kecil, angka, titik, _, -"
                className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-200 mb-1.5">Kata sandi</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
              />
            </div>
          </div>

          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Screenshot Bukti Administrasi (Wajib)
                </label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-white/15 hover:border-[#ff1e8a] rounded-2xl p-4 cursor-pointer transition bg-[#18161d]/60">
                  <Upload className="w-5 h-5 text-[#ff1e8a] mb-1.5" />
                  <span className="text-xs text-zinc-300 text-center">
                    {buktiFile ? buktiFile.name : 'Pilih foto screenshot bukti'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setBuktiFile(e.target.files[0])}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Keterangan Bukti (Opsional)
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={keteranganBukti}
                    onChange={(e) => setKeteranganBukti(e.target.value)}
                    placeholder="Contoh: Sudah bayar uang pangkal ke Admin"
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 outline-none transition"
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#ff1e8a] hover:bg-[#ff3396] disabled:opacity-50 text-black font-black tracking-wider text-sm py-3.5 rounded-xl shadow-[0_0_25px_rgba(255,30,138,0.5)] transition cursor-pointer mt-2"
          >
            {loading ? 'MEMPROSES...' : isRegister ? 'DAFTAR SEKARANG' : 'MASUK SEKARANG'}
          </button>
        </form>

        {/* Tombol Unduh Aplikasi Android (.APK) & Panduan iPhone */}
        <div className="mt-4 pt-4 border-t border-white/10">
          <InstallButton />
        </div>
      </div>
    </div>
  );
}