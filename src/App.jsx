import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import Auth from './Auth';
import InstallButton from './InstallButton';
import {
  Home, Megaphone, Wallet, Users, Send, History, ShieldCheck, LogOut, Settings,
  Upload, CheckCircle2, XCircle, UserCheck, Phone, Landmark, RefreshCw,
  Pencil, Trash2, Eye, KeyRound, UserCog, BadgeCheck, AlertTriangle
} from 'lucide-react';

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [activeMenu, setActiveMenu] = useState('beranda');
  const [loadingApp, setLoadingApp] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data Aplikasi
  const [announcements, setAnnouncements] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [members, setMembers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [profileRequests, setProfileRequests] = useState([]);

  // Modal Histori Anggota (Khusus Admin)
  const [selectedMemberHistory, setSelectedMemberHistory] = useState(null);

  // Form Setor Kas
  const [amountInput, setAmountInput] = useState('1000');
  const [proofFile, setProofFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Admin (Pengumuman: Tambah & Edit)
  const [editingAnnId, setEditingAnnId] = useState(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');

  // Form Admin (Catat Brankas Manual: Pemasukan & Pengeluaran)
  const [brankasInAmount, setBrankasInAmount] = useState('');
  const [brankasInDesc, setBrankasInDesc] = useState('');
  const [brankasOutAmount, setBrankasOutAmount] = useState('');
  const [brankasOutDesc, setBrankasOutDesc] = useState('');

  // Form Pengaturan Akun
  const [newUsername, setNewUsername] = useState('');
  const [newNamaIc, setNewNamaIc] = useState('');
  const [newNoWa, setNewNoWa] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchProfileAndData(session.user.id);
      else setLoadingApp(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchProfileAndData(session.user.id);
      else {
        setProfile(null);
        setLoadingApp(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfileAndData = async (userId) => {
    setLoadingApp(true);
    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (!prof || prof.status !== 'approved') {
      await supabase.auth.signOut();
      setLoadingApp(false);
      return;
    }

    setProfile(prof);
    setNewUsername(prof.username || '');
    setNewNamaIc(prof.nama_ic || '');
    setNewNoWa(prof.no_wa || '');
    await fetchAllData();
    setLoadingApp(false);
  };

  const fetchAllData = async () => {
    const [annRes, trxRes, memRes, reqRes, profReqRes] = await Promise.all([
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
      supabase.from('kas_transactions').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('payment_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('profile_update_requests').select('*').order('created_at', { ascending: false }),
    ]);

    if (annRes.data) setAnnouncements(annRes.data);
    if (trxRes.data) setTransactions(trxRes.data);
    if (memRes.data) setMembers(memRes.data);
    if (reqRes.data) setRequests(reqRes.data);
    if (profReqRes.data) setProfileRequests(profReqRes.data);
  };

  // TOMBOL SEGARKAN DATA
  const handleManualRefresh = async () => {
    if (refreshing || !profile) return;
    setRefreshing(true);
    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profile.id)
        .single();
      if (prof) setProfile(prof);
      await fetchAllData();
    } finally {
      setTimeout(() => setRefreshing(false), 350);
    }
  };

  // KALKULATOR OTOMATIS KAS 1.000 UIC / HARI SEJAK TANGGAL ACC MASUK
  const calculateMemberKas = (member) => {
    if (!member) return { elapsedDays: 0, totalPaidUic: 0, depositUic: 0, arrearsUic: 0, depositDays: 0, arrearsDays: 0 };

    const startDate = new Date(member.approved_at || member.created_at || Date.now());
    const now = new Date();
    const diffMs = Math.max(0, now.getTime() - startDate.getTime());
    const elapsedDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
    const requiredUic = elapsedDays * 1000;

    const approvedPayments = requests.filter(
      (r) => r.user_id === member.id && r.status === 'approved'
    );
    const totalPaidUic = approvedPayments.reduce((sum, r) => sum + (r.amount || 0), 0);

    const netUic = totalPaidUic - requiredUic;
    const depositUic = netUic > 0 ? netUic : 0;
    const arrearsUic = netUic < 0 ? Math.abs(netUic) : 0;

    return {
      elapsedDays,
      totalPaidUic,
      depositUic,
      arrearsUic,
      depositDays: Math.floor(depositUic / 1000),
      arrearsDays: Math.ceil(arrearsUic / 1000),
    };
  };

  // Hitung Saldo Awal, Pemasukan, Pengeluaran, dan Saldo Akhir Berantai untuk Brankas
  const brankasHistoryCards = (() => {
    const chronological = [...transactions].reverse();
    let runningSaldo = 0;
    const calculated = chronological.map((trx) => {
      const saldoAwal = runningSaldo;
      const pemasukan =
        trx.income_amount !== undefined && trx.income_amount !== null
          ? trx.income_amount
          : trx.type === 'in'
          ? trx.amount || 0
          : 0;
      const pengeluaran =
        trx.expense_amount !== undefined && trx.expense_amount !== null
          ? trx.expense_amount
          : trx.type === 'out'
          ? trx.amount || 0
          : 0;

      const ketMasuk =
        trx.income_desc && trx.income_desc !== '—'
          ? trx.income_desc
          : trx.type === 'in'
          ? trx.description || '—'
          : '—';
      const ketKeluar =
        trx.expense_desc && trx.expense_desc !== '—'
          ? trx.expense_desc
          : trx.type === 'out'
          ? trx.description || '—'
          : '—';

      const saldoAkhir = saldoAwal + pemasukan - pengeluaran;
      runningSaldo = saldoAkhir;

      return {
        ...trx,
        saldoAwal,
        pemasukan,
        ketMasuk,
        pengeluaran,
        ketKeluar,
        saldoAkhir,
      };
    });
    return calculated.reverse();
  })();

  const totalKas =
    brankasHistoryCards.length > 0 ? brankasHistoryCards[0].saldoAkhir : 0;

  // Kirim Setoran Kas Anggota
  const handleSendPayment = async (e) => {
    e.preventDefault();
    const nominal = parseInt(amountInput, 10);
    if (!nominal || nominal < 1000) return alert('Minimal setoran 1.000 UIC.');
    if (!proofFile) return alert('Harap unggah gambar bukti transfer.');

    setSubmitting(true);
    try {
      const fileExt = proofFile.name.split('.').pop();
      const fileName = `setor_${profile.id}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('bukti-kas')
        .upload(fileName, proofFile);

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('bukti-kas')
        .getPublicUrl(fileName);

      const daysCovered = Math.floor(nominal / 1000);

      const { error: reqError } = await supabase.from('payment_requests').insert({
        user_id: profile.id,
        username: profile.username,
        nama_ic: profile.nama_ic,
        amount: nominal,
        days_covered: daysCovered,
        proof_url: publicUrlData.publicUrl,
        status: 'pending',
      });

      if (reqError) throw reqError;

      alert('Pengajuan setoran kas berhasil dikirim! Menunggu ACC Admin.');
      setAmountInput('1000');
      setProofFile(null);
      setActiveMenu('histori');
      fetchAllData();
    } catch (err) {
      alert('Gagal mengirim: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ADMIN: ACC Anggota Baru
  const handleApproveMember = async (memberId) => {
    const { error } = await supabase
      .from('profiles')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
      })
      .eq('id', memberId);

    if (!error) {
      alert('Anggota baru berhasil di-ACC! Hitungan kas 1.000 UIC/hari dimulai hari ini.');
      fetchAllData();
    }
  };

  // ADMIN: Tolak Anggota Baru
  const handleRejectMember = async (memberId) => {
    if (!confirm('Yakin menolak dan menghapus pendaftaran ini?')) return;
    const { error } = await supabase.from('profiles').delete().eq('id', memberId);
    if (!error) fetchAllData();
  };

  // ADMIN: ACC Setoran Kas Anggota
  const handleApprovePayment = async (req) => {
    const { error } = await supabase
      .from('payment_requests')
      .update({ status: 'approved' })
      .eq('id', req.id);

    if (!error) {
      alert(
        `Setoran ${req.amount.toLocaleString('id-ID')} UIC dari ${req.nama_ic} disetujui! Saldo/tunggakan anggota otomatis ter-update.`
      );
      fetchAllData();
    }
  };

  // ADMIN: Tolak Setoran Kas
  const handleRejectPayment = async (reqId) => {
    await supabase.from('payment_requests').update({ status: 'rejected' }).eq('id', reqId);
    fetchAllData();
  };

  // ADMIN: Tambah / Ubah Pengumuman
  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    if (editingAnnId) {
      await supabase
        .from('announcements')
        .update({ title: annTitle.trim(), content: annContent.trim() })
        .eq('id', editingAnnId);
      alert('Pengumuman berhasil diperbarui!');
    } else {
      await supabase
        .from('announcements')
        .insert({ title: annTitle.trim(), content: annContent.trim() });
      alert('Pengumuman baru berhasil diterbitkan!');
    }

    setEditingAnnId(null);
    setAnnTitle('');
    setAnnContent('');
    fetchAllData();
  };

  const handleEditAnnouncementClick = (ann) => {
    setEditingAnnId(ann.id);
    setAnnTitle(ann.title);
    setAnnContent(ann.content);
    setActiveMenu('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteAnnouncement = async (annId) => {
    if (!confirm('Hapus pengumuman ini?')) return;
    await supabase.from('announcements').delete().eq('id', annId);
    fetchAllData();
  };

  // ADMIN: Catat Brankas Manual (Pemasukan &/atau Pengeluaran)
  const handleManualBrankas = async (e) => {
    e.preventDefault();
    const inVal = parseInt(brankasInAmount, 10) || 0;
    const outVal = parseInt(brankasOutAmount, 10) || 0;

    if (inVal <= 0 && outVal <= 0) {
      return alert('Isi minimal salah satu nominal Pemasukan atau Pengeluaran.');
    }

    const { error } = await supabase.from('kas_transactions').insert({
      type: inVal >= outVal ? 'in' : 'out',
      amount: inVal > 0 ? inVal : outVal,
      description: brankasInDesc.trim() || brankasOutDesc.trim() || 'Catatan Brankas',
      income_amount: inVal,
      income_desc: inVal > 0 ? brankasInDesc.trim() || '—' : '—',
      expense_amount: outVal,
      expense_desc: outVal > 0 ? brankasOutDesc.trim() || '—' : '—',
      created_by: profile.id,
      recorded_by_name: profile.nama_ic || profile.username,
      recorded_by_role: 'Admin · Pencatat Brankas',
    });

    if (error) return alert('Gagal menyimpan catatan brankas: ' + error.message);

    setBrankasInAmount('');
    setBrankasInDesc('');
    setBrankasOutAmount('');
    setBrankasOutDesc('');
    alert('Catatan brankas berhasil ditambahkan!');
    fetchAllData();
  };

  // PENGATURAN: Ajukan / Simpan Perubahan Profil
  const handleUpdateProfileInfo = async (e) => {
    e.preventDefault();
    const cleanUname = newUsername.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(cleanUname)) {
      return alert('Username harus 3–30 karakter (huruf kecil, angka, titik, _, atau -).');
    }
    if (!newNamaIc.trim() || !newNoWa.trim()) {
      return alert('Nama IC dan Nomor WA wajib diisi.');
    }

    setSavingSettings(true);
    try {
      if (cleanUname !== profile.username) {
        const { data: exist } = await supabase
          .from('profiles')
          .select('id')
          .eq('username', cleanUname)
          .maybeSingle();
        if (exist) throw new Error('Username tersebut sudah dipakai anggota lain.');
      }

      if (profile.role === 'admin') {
        if (cleanUname !== profile.username) {
          const { error: authErr } = await supabase.auth.updateUser({
            email: `${cleanUname}@nakama.fam`,
          });
          if (authErr) throw authErr;
        }

        const { error } = await supabase
          .from('profiles')
          .update({
            username: cleanUname,
            nama_ic: newNamaIc.trim(),
            no_wa: newNoWa.trim(),
          })
          .eq('id', profile.id);

        if (error) throw error;
        alert('Data profil Admin berhasil diperbarui!');
        fetchProfileAndData(profile.id);
      } else {
        const { error } = await supabase.from('profile_update_requests').insert({
          user_id: profile.id,
          old_username: profile.username,
          new_username: cleanUname,
          new_nama_ic: newNamaIc.trim(),
          new_no_wa: newNoWa.trim(),
          status: 'pending',
        });

        if (error) throw error;
        alert('Permintaan perubahan profil dikirim! Perubahan akan aktif setelah di-ACC Admin.');
        fetchAllData();
      }
    } catch (err) {
      alert('Gagal menyimpan: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // PENGATURAN: Ganti Kata Sandi
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) return alert('Kata sandi baru minimal 8 karakter.');
    if (newPassword !== confirmNewPassword) return alert('Konfirmasi kata sandi tidak sama.');

    setSavingSettings(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      alert('Kata sandi berhasil diperbarui!');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      alert('Gagal mengganti sandi: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // ADMIN: ACC Perubahan Profil Anggota
  const handleApproveProfileUpdate = async (req) => {
    const { error } = await supabase
      .from('profiles')
      .update({
        username: req.new_username,
        nama_ic: req.new_nama_ic,
        no_wa: req.new_no_wa,
      })
      .eq('id', req.user_id);

    if (error) {
      return alert('Gagal ACC perubahan (username mungkin sudah terpakai): ' + error.message);
    }

    await supabase
      .from('profile_update_requests')
      .update({ status: 'approved' })
      .eq('id', req.id);

    alert('Perubahan profil disetujui!');
    fetchAllData();
  };

  // ADMIN: Tolak Perubahan Profil Anggota
  const handleRejectProfileUpdate = async (reqId) => {
    await supabase
      .from('profile_update_requests')
      .update({ status: 'rejected' })
      .eq('id', reqId);
    fetchAllData();
  };

  if (loadingApp) {
    return (
      <div className="min-h-screen bg-[#070609] text-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-[#ff1e8a] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs tracking-widest text-zinc-400 uppercase">Memuat NAKAMA V2...</p>
        </div>
      </div>
    );
  }

  if (!session || !profile) {
    return <Auth />;
  }

  const isAdmin = profile.role === 'admin';
  const myKas = calculateMemberKas(profile);
  const approvedMembers = members.filter((m) => m.status === 'approved');
  const pendingMembers = members.filter((m) => m.status === 'pending');
  const pendingPayments = requests.filter((r) => r.status === 'pending');
  const pendingProfileUpdates = profileRequests.filter((p) => p.status === 'pending');
  const myPersonalHistory = requests.filter((r) => r.user_id === profile.id);

  // KELOMPOK ANGGOTA MENUNGGAK >= 5 HARI (>= 5.000 UIC), DIURUTKAN DARI TERBESAR
  const overdueMembers5Days = approvedMembers
    .map((m) => ({ ...m, stats: calculateMemberKas(m) }))
    .filter((m) => m.stats.arrearsDays >= 5 || m.stats.arrearsUic >= 5000)
    .sort((a, b) => b.stats.arrearsUic - a.stats.arrearsUic);

  return (
    <div className="min-h-screen bg-[#070609] text-white pb-24">
      {/* Header Atas dengan Foto Profil NAKAMA & Tombol Pasang / Segarkan */}
      <header className="sticky top-0 z-30 bg-[#0d0c11]/90 backdrop-blur-md border-b border-white/10 px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon-512.png"
              alt="Logo NAKAMA"
              className="w-10 h-10 rounded-xl object-cover border border-[#ff1e8a]/70 shadow-[0_0_15px_rgba(255,30,138,0.55)] shrink-0"
            />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <h1 className="font-black text-sm tracking-wider">
                  NAKAMA <span className="text-[#ff1e8a]">KAS</span>
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ff1e8a]/20 text-[#ff4da6] border border-[#ff1e8a]/40 uppercase">
                  {profile.role}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {profile.nama_ic} (@{profile.username})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <InstallButton compact />

            <button
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Segarkan Data"
              className="flex items-center gap-1.5 text-xs bg-[#ff1e8a]/15 hover:bg-[#ff1e8a]/25 text-[#ff4da6] px-3 py-2 rounded-xl border border-[#ff1e8a]/40 transition cursor-pointer font-bold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>

            <button
              onClick={() => supabase.auth.signOut()}
              className="flex items-center gap-1.5 text-xs bg-white/5 hover:bg-red-500/20 text-zinc-300 hover:text-red-300 px-3 py-2 rounded-xl border border-white/10 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {/* MENU BERANDA */}
        {activeMenu === 'beranda' && (
          <>
            <div className="bg-gradient-to-br from-[#17121c] to-[#0f0e13] border border-[#ff1e8a]/30 rounded-3xl p-6 shadow-[0_0_35px_rgba(255,30,138,0.12)]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold tracking-widest text-[#ff4da6] uppercase">
                  TOTAL BRANKAS NAKAMA
                </span>
                <Wallet className="w-5 h-5 text-[#ff1e8a]" />
              </div>
              <div className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {totalKas.toLocaleString('id-ID')}{' '}
                <span className="text-base font-bold text-[#ff1e8a]">UIC</span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-1">
                Tarif wajib kas: <span className="text-white font-semibold">1.000 UIC / hari</span> (aktif {myKas.elapsedDays} hari sejak ACC)
              </p>

              <div className="grid grid-cols-2 gap-3 mt-5 pt-5 border-t border-white/10">
                <div className="bg-black/40 rounded-2xl p-3.5 border border-white/5">
                  <p className="text-[11px] text-zinc-400">Saldo Deposit Kamu</p>
                  <p className="text-lg font-extrabold text-[#ff1e8a] mt-0.5">
                    {myKas.depositUic.toLocaleString('id-ID')} UIC
                  </p>
                  <p className="text-[10px] text-zinc-400">({myKas.depositDays} Hari ke depan)</p>
                </div>
                <div className="bg-black/40 rounded-2xl p-3.5 border border-white/5">
                  <p className="text-[11px] text-zinc-400">Tunggakan Kamu</p>
                  <p className="text-lg font-extrabold text-red-400 mt-0.5">
                    {myKas.arrearsUic.toLocaleString('id-ID')} UIC
                  </p>
                  <p className="text-[10px] text-zinc-400">({myKas.arrearsDays} Hari tertunggak)</p>
                </div>
              </div>
            </div>

            {/* Papan Pengumuman */}
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#ff1e8a]" />
                  <h2 className="font-bold text-sm tracking-wide">Pengumuman Keluarga</h2>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setEditingAnnId(null);
                      setAnnTitle('');
                      setAnnContent('');
                      setActiveMenu('admin');
                    }}
                    className="text-[11px] font-bold text-[#ff1e8a] hover:underline cursor-pointer"
                  >
                    + Kelola Pengumuman
                  </button>
                )}
              </div>

              {announcements.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada pengumuman terbaru.</p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((ann) => (
                    <div key={ann.id} className="bg-[#18161d] border border-white/5 rounded-2xl p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm text-[#ff4da6]">{ann.title}</h3>
                        {isAdmin && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleEditAnnouncementClick(ann)}
                              className="text-zinc-400 hover:text-[#ff1e8a] cursor-pointer"
                              title="Ubah pengumuman"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteAnnouncement(ann.id)}
                              className="text-zinc-400 hover:text-red-400 cursor-pointer"
                              title="Hapus pengumuman"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300 mt-1.5 leading-relaxed whitespace-pre-line">
                        {ann.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* MENU SETOR KAS */}
        {activeMenu === 'setor' && (
          <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
            <h2 className="text-lg font-black mb-1">Setor Kas Harian</h2>
            <p className="text-xs text-zinc-400 mb-5">
              Tarif tetap <span className="text-[#ff1e8a] font-bold">1.000 UIC / hari</span>. Pembayaran berlebih otomatis menjadi saldo deposit kamu.
            </p>

            <form onSubmit={handleSendPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Nominal Setoran (UIC)
                </label>
                <input
                  type="number"
                  step="1000"
                  min="1000"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl px-4 py-3 text-sm text-white outline-none"
                />
                <p className="text-xs text-[#ff4da6] mt-1.5 font-medium">
                  Setara dengan {Math.floor((parseInt(amountInput, 10) || 0) / 1000)} hari kas.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                  Upload Bukti Transfer
                </label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-white/15 hover:border-[#ff1e8a] rounded-2xl p-6 cursor-pointer transition bg-[#18161d]/50">
                  <Upload className="w-6 h-6 text-[#ff1e8a] mb-2" />
                  <span className="text-xs text-zinc-300">
                    {proofFile ? proofFile.name : 'Klik untuk pilih foto bukti transfer'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setProofFile(e.target.files[0])}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#ff1e8a] hover:bg-[#ff3396] text-black font-black text-sm py-3.5 rounded-xl shadow-[0_0_20px_rgba(255,30,138,0.5)] transition cursor-pointer"
              >
                {submitting ? 'MENGIRIM...' : 'KIRIM PENGAJUAN KAS'}
              </button>
            </form>
          </div>
        )}

        {/* MENU ANGGOTA / PROFIL SAYA */}
        {activeMenu === 'anggota' && (
          <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
            {isAdmin ? (
              <>
                <h2 className="text-lg font-black mb-1">
                  Data Seluruh Anggota ({approvedMembers.length})
                </h2>
                <p className="text-xs text-zinc-400 mb-4">
                  Hitungan kas otomatis 1.000 UIC/hari sejak tanggal anggota disetujui.
                </p>

                <div className="space-y-3">
                  {approvedMembers.map((m) => {
                    const stats = calculateMemberKas(m);
                    return (
                      <div
                        key={m.id}
                        className="bg-[#18161d] border border-white/10 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-white">{m.nama_ic}</span>
                              <span className="text-[10px] bg-[#ff1e8a]/20 text-[#ff4da6] border border-[#ff1e8a]/40 px-2 py-0.5 rounded-full font-bold uppercase">
                                {m.role}
                              </span>
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold uppercase">
                                AKTIF ({stats.elapsedDays} HARI)
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 mt-1">@{m.username}</p>

                            {m.no_wa && m.no_wa !== '-' && (
                              <a
                                href={`https://wa.me/${m.no_wa.replace(/^0/, '62').replace(/[^0-9]/g, '')}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-[#ff4da6] hover:underline mt-1 font-medium"
                              >
                                <Phone className="w-3 h-3" /> {m.no_wa}
                              </a>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            {stats.arrearsUic > 0 ? (
                              <>
                                <span className="text-xs font-black text-red-400 block">
                                  Tunggakan: {stats.arrearsUic.toLocaleString('id-ID')} UIC
                                </span>
                                <span className="text-[10px] text-zinc-400">
                                  ({stats.arrearsDays} hari)
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-black text-[#ff1e8a] block">
                                  Saldo Lebih: +{stats.depositUic.toLocaleString('id-ID')} UIC
                                </span>
                                <span className="text-[10px] text-zinc-400">
                                  ({stats.depositDays} hari)
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/5 flex items-center justify-between">
                          <span className="text-[11px] text-zinc-400">
                            Total disetor: {stats.totalPaidUic.toLocaleString('id-ID')} UIC
                          </span>
                          <button
                            onClick={() => setSelectedMemberHistory(m)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-white/5 hover:bg-[#ff1e8a] hover:text-black px-3 py-1.5 rounded-xl transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Lihat Histori
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-lg font-black mb-1">Kartu Identitas & Status Kas Saya</h2>
                <p className="text-xs text-zinc-400 mb-5">
                  Informasi keanggotaan dan kewajiban kas harian pribadi kamu.
                </p>

                <div className="bg-[#18161d] border border-[#ff1e8a]/30 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <div>
                      <p className="text-xs text-zinc-400">Nama IC</p>
                      <p className="text-base font-black text-white">{profile.nama_ic}</p>
                      <p className="text-xs text-zinc-400">@{profile.username}</p>
                    </div>
                    <div className="text-right space-y-1">
                      <span className="block text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full font-bold uppercase">
                        STATUS: AKTIF
                      </span>
                      <span className="block text-[10px] bg-[#ff1e8a]/20 text-[#ff4da6] border border-[#ff1e8a]/40 px-2.5 py-0.5 rounded-full font-bold uppercase">
                        ROLE: {profile.role}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                      <p className="text-zinc-400">Nomor WhatsApp</p>
                      <p className="font-bold text-white mt-0.5">{profile.no_wa}</p>
                    </div>
                    <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                      <p className="text-zinc-400">Masa Aktif Web</p>
                      <p className="font-bold text-white mt-0.5">{myKas.elapsedDays} Hari</p>
                    </div>
                    <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                      <p className="text-zinc-400">Saldo Deposit (Lebih)</p>
                      <p className="font-bold text-[#ff1e8a] mt-0.5">
                        +{myKas.depositUic.toLocaleString('id-ID')} UIC ({myKas.depositDays} hari)
                      </p>
                    </div>
                    <div className="bg-black/40 p-3 rounded-xl border border-white/5">
                      <p className="text-zinc-400">Tunggakan Kas</p>
                      <p className="font-bold text-red-400 mt-0.5">
                        {myKas.arrearsUic.toLocaleString('id-ID')} UIC ({myKas.arrearsDays} hari)
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* MODAL HISTORI ANGGOTA (KHUSUS ADMIN) */}
        {selectedMemberHistory && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#111015] border border-[#ff1e8a]/40 rounded-3xl max-w-md w-full p-6 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-black text-base text-white">
                    Histori Kas: {selectedMemberHistory.nama_ic}
                  </h3>
                  <p className="text-xs text-zinc-400">@{selectedMemberHistory.username}</p>
                </div>
                <button
                  onClick={() => setSelectedMemberHistory(null)}
                  className="text-xs bg-white/10 hover:bg-red-500/30 px-3 py-1.5 rounded-xl cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              <div className="space-y-2.5">
                {requests.filter((r) => r.user_id === selectedMemberHistory.id).length === 0 ? (
                  <p className="text-xs text-zinc-500">Anggota ini belum pernah mengirim setoran.</p>
                ) : (
                  requests
                    .filter((r) => r.user_id === selectedMemberHistory.id)
                    .map((r) => (
                      <div
                        key={r.id}
                        className="bg-[#18161d] border border-white/10 rounded-xl p-3 flex items-center justify-between"
                      >
                        <div>
                          <p className="text-xs font-bold text-white">
                            {r.amount.toLocaleString('id-ID')} UIC ({r.days_covered} hari)
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            {new Date(r.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            r.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : r.status === 'rejected'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* MENU 1: HISTORI SETORAN PRIBADI */}
        {activeMenu === 'histori' && (
          <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
            {isAdmin ? (
              <>
                <h2 className="text-lg font-black mb-1">Histori Setoran Semua Anggota</h2>
                <p className="text-xs text-zinc-400 mb-4">
                  Seluruh riwayat pengajuan setoran kas harian dari para anggota.
                </p>
                {requests.length === 0 ? (
                  <p className="text-xs text-zinc-500">Belum ada riwayat setoran kas anggota.</p>
                ) : (
                  <div className="space-y-3">
                    {requests.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#18161d] border border-white/5 rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-white">
                            {item.nama_ic || item.username} — {item.amount.toLocaleString('id-ID')} UIC ({item.days_covered} hari)
                          </p>
                          <p className="text-[10px] text-zinc-500 mt-0.5">
                            {new Date(item.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase shrink-0 ${
                            item.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : item.status === 'rejected'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {item.status === 'approved'
                            ? 'DISETUJUI'
                            : item.status === 'rejected'
                            ? 'DITOLAK'
                            : 'MENUNGGU ACC'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <h2 className="text-lg font-black mb-1">Histori Setoran Saya</h2>
                <p className="text-xs text-zinc-400 mb-4">
                  Riwayat pengajuan setoran kas pribadi kamu beserta status ACC Admin.
                </p>
                {myPersonalHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">Kamu belum memiliki riwayat setoran kas.</p>
                ) : (
                  <div className="space-y-3">
                    {myPersonalHistory.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#18161d] border border-white/5 rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-white">
                            Setoran {item.amount.toLocaleString('id-ID')} UIC ({item.days_covered} hari)
                          </p>
                          <p className="text-[10px] text-zinc-500 mt-0.5">
                            {new Date(item.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase shrink-0 ${
                            item.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : item.status === 'rejected'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {item.status === 'approved'
                            ? 'DISETUJUI'
                            : item.status === 'rejected'
                            ? 'DITOLAK'
                            : 'MENUNGGU ACC'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* MENU 2: BRANKAS */}
        {activeMenu === 'brankas' && (
          <div className="bg-[#111015] border border-white/10 rounded-3xl p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <span className="text-[10px] font-extrabold tracking-widest text-[#ff4da6] uppercase block">
                  CATATAN KAS BERSAMA
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <Landmark className="w-6 h-6 text-[#ff1e8a]" />
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    Histori Brankas
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleManualRefresh}
                  disabled={refreshing}
                  className="text-xs font-bold bg-white/5 hover:bg-[#ff1e8a]/20 text-zinc-300 hover:text-[#ff4da6] px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                  Segarkan
                </button>
                <span className="text-xs font-bold bg-[#ff1e8a]/20 text-[#ff4da6] border border-[#ff1e8a]/40 px-3 py-1.5 rounded-full">
                  {brankasHistoryCards.length} catatan
                </span>
              </div>
            </div>

            {brankasHistoryCards.length === 0 ? (
              <p className="text-xs text-zinc-500">Belum ada catatan brankas yang dimasukkan Admin.</p>
            ) : (
              <div className="space-y-4">
                {brankasHistoryCards.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#16131c] border border-[#ff1e8a]/25 rounded-2xl p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ff1e8a] to-[#9b1155] flex items-center justify-center font-black text-[10px] text-black border border-white/20 shrink-0">
                          ADM
                        </div>
                        <div>
                          <p className="font-bold text-sm text-white leading-tight">
                            {item.recorded_by_name || 'Admin NAKAMA'}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {item.recorded_by_role || 'Admin · Pencatat Brankas'}
                          </p>
                        </div>
                      </div>

                      <span className="text-[11px] text-zinc-400 text-right shrink-0">
                        {new Date(item.created_at).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                        ,{' '}
                        {new Date(item.created_at).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-[#0e0c12] border border-white/10 rounded-xl p-3.5">
                        <p className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                          SALDO AWAL
                        </p>
                        <p className="text-base font-black text-white mt-1">
                          {item.saldoAwal.toLocaleString('id-ID')} UIC
                        </p>
                      </div>

                      <div className="bg-[#0e0c12] border border-white/10 rounded-xl p-3.5">
                        <p className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                          PEMASUKAN
                        </p>
                        <p
                          className={`text-base font-black mt-1 ${
                            item.pemasukan > 0 ? 'text-[#ff1e8a]' : 'text-zinc-500'
                          }`}
                        >
                          {item.pemasukan > 0
                            ? `+ ${item.pemasukan.toLocaleString('id-ID')} UIC`
                            : '+ 0'}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                          {item.ketMasuk}
                        </p>
                      </div>

                      <div className="bg-[#0e0c12] border border-white/10 rounded-xl p-3.5">
                        <p className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                          PENGELUARAN
                        </p>
                        <p
                          className={`text-base font-black mt-1 ${
                            item.pengeluaran > 0 ? 'text-red-400' : 'text-red-400/80'
                          }`}
                        >
                          {item.pengeluaran > 0
                            ? `- ${item.pengeluaran.toLocaleString('id-ID')} UIC`
                            : '- 0'}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                          {item.ketKeluar}
                        </p>
                      </div>

                      <div className="bg-[#0e0c12] border border-[#ff1e8a]/45 rounded-xl p-3.5 shadow-[inset_0_0_20px_rgba(255,30,138,0.08)]">
                        <p className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                          TOTAL SALDO AKHIR
                        </p>
                        <p className="text-base font-black text-[#ff4da6] mt-1">
                          {item.saldoAkhir.toLocaleString('id-ID')} UIC
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MENU PENGATURAN AKUN */}
        {activeMenu === 'pengaturan' && (
          <div className="space-y-6">
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <div className="flex items-center gap-2 mb-1">
                <UserCog className="w-5 h-5 text-[#ff1e8a]" />
                <h2 className="text-base font-black">Ubah Identitas Profil</h2>
              </div>
              <p className="text-xs text-zinc-400 mb-5">
                {isAdmin
                  ? 'Sebagai Admin, perubahan identitas akan langsung diterapkan.'
                  : 'Perubahan Nama IC, Username, atau Nomor WA membutuhkan persetujuan (ACC) Admin terlebih dahulu.'}
              </p>

              <form onSubmit={handleUpdateProfileInfo} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                    Nama Karakter / Nama IC
                  </label>
                  <div className="relative">
                    <BadgeCheck className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={newNamaIc}
                      onChange={(e) => setNewNamaIc(e.target.value)}
                      className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl px-4 py-3 text-sm text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                    Nomor WhatsApp
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={newNoWa}
                      onChange={(e) => setNewNoWa(e.target.value)}
                      className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl pl-10 pr-4 py-3 text-sm text-white outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full bg-[#ff1e8a] hover:bg-[#ff3396] text-black font-black text-xs py-3.5 rounded-xl shadow-[0_0_20px_rgba(255,30,138,0.45)] transition cursor-pointer uppercase"
                >
                  {savingSettings
                    ? 'MEMPROSES...'
                    : isAdmin
                    ? 'SIMPAN PERUBAHAN PROFIL'
                    : 'AJUKAN PERUBAHAN KE ADMIN'}
                </button>
              </form>
            </div>

            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <div className="flex items-center gap-2 mb-1">
                <KeyRound className="w-5 h-5 text-[#ff1e8a]" />
                <h2 className="text-base font-black">Ganti Kata Sandi</h2>
              </div>
              <p className="text-xs text-zinc-400 mb-5">
                Gunakan minimal 8 karakter untuk keamanan akun kamu.
              </p>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                    Kata Sandi Baru
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl px-4 py-3 text-sm text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                    Ulangi Kata Sandi Baru
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi baru"
                    className="w-full bg-[#18161d] border border-white/10 focus:border-[#ff1e8a] rounded-xl px-4 py-3 text-sm text-white outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full bg-white hover:bg-zinc-200 text-black font-black text-xs py-3.5 rounded-xl transition cursor-pointer uppercase"
                >
                  PERBARUI KATA SANDI
                </button>
              </form>
            </div>
          </div>
        )}

        {/* MENU PANEL ADMIN */}
        {activeMenu === 'admin' && isAdmin && (
          <div className="space-y-6">
            {/* 0. RADAR TUNGGAKAN >= 5 HARI (>= 5.000 UIC) */}
            <div className="bg-[#181014] border border-red-500/45 rounded-3xl p-6 shadow-[0_0_25px_rgba(239,68,68,0.12)]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                  <h2 className="text-base font-black text-red-300">
                    Radar Tunggakan ≥ 5 Hari (≥ 5.000 UIC)
                  </h2>
                </div>
                <span className="text-xs font-black bg-red-500/20 text-red-300 border border-red-500/40 px-3 py-1 rounded-full shrink-0">
                  {overdueMembers5Days.length} orang
                </span>
              </div>
              <p className="text-xs text-zinc-400 mb-4">
                Daftar otomatis anggota dengan tunggakan 5 hari / 5.000 UIC ke atas (diurutkan dari yang terbesar).
              </p>

              {overdueMembers5Days.length === 0 ? (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 text-xs text-emerald-300 font-medium">
                  Aman! Tidak ada anggota yang menunggak hingga 5 hari (5.000 UIC).
                </div>
              ) : (
                <div className="space-y-2.5">
                  {overdueMembers5Days.map((om, idx) => (
                    <div
                      key={om.id}
                      className="bg-[#120d10] border border-red-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black bg-red-500 text-black px-2 py-0.5 rounded-full">
                            #{idx + 1}
                          </span>
                          <p className="font-bold text-sm text-white">{om.nama_ic}</p>
                          <span className="text-xs text-zinc-400">(@{om.username})</span>
                        </div>
                        <p className="text-xs font-black text-red-400 mt-1">
                          Nunggak {om.stats.arrearsDays} Hari · {om.stats.arrearsUic.toLocaleString('id-ID')} UIC
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setSelectedMemberHistory(om)}
                          className="text-xs font-bold bg-white/5 hover:bg-white/15 text-zinc-200 px-3 py-2 rounded-xl transition cursor-pointer"
                        >
                          Histori
                        </button>
                        {om.no_wa && om.no_wa !== '-' && (
                          <a
                            href={`https://wa.me/${om.no_wa.replace(/^0/, '62').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                              `Halo ${om.nama_ic}, pengingat kas NAKAMA kamu sudah menunggak ${om.stats.arrearsDays} hari (${om.stats.arrearsUic.toLocaleString('id-ID')} UIC). Mohon segera disetor ya.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-black bg-red-500 hover:bg-red-400 text-black px-3.5 py-2 rounded-xl transition"
                          >
                            <Phone className="w-3.5 h-3.5" /> Tagih WA
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 1. CATAT BRANKAS MANUAL */}
            <div className="bg-[#111015] border border-[#ff1e8a]/40 rounded-3xl p-6">
              <div className="flex items-center gap-2 mb-1">
                <Landmark className="w-5 h-5 text-[#ff1e8a]" />
                <h2 className="text-base font-black">Catat Mutasi Brankas (Manual Admin)</h2>
              </div>
              <p className="text-xs text-zinc-400 mb-4">
                Saldo Awal & Total Saldo Akhir otomatis dihitung dari catatan sebelumnya. Isi Pemasukan, Pengeluaran, atau keduanya sekaligus.
              </p>

              <form onSubmit={handleManualBrankas} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-[#18161d] border border-white/10 rounded-2xl p-3.5 space-y-2">
                    <label className="block text-[11px] font-bold text-[#ff4da6] uppercase">
                      Pemasukan Brankas (+)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Nominal UIC (kosongkan jika 0)"
                      value={brankasInAmount}
                      onChange={(e) => setBrankasInAmount(e.target.value)}
                      className="w-full bg-[#0e0c12] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Keterangan pemasukan (misal: pagi)"
                      value={brankasInDesc}
                      onChange={(e) => setBrankasInDesc(e.target.value)}
                      className="w-full bg-[#0e0c12] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="bg-[#18161d] border border-white/10 rounded-2xl p-3.5 space-y-2">
                    <label className="block text-[11px] font-bold text-red-400 uppercase">
                      Pengeluaran Brankas (-)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Nominal UIC (kosongkan jika 0)"
                      value={brankasOutAmount}
                      onChange={(e) => setBrankasOutAmount(e.target.value)}
                      className="w-full bg-[#0e0c12] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Keterangan pengeluaran"
                      value={brankasOutDesc}
                      onChange={(e) => setBrankasOutDesc(e.target.value)}
                      className="w-full bg-[#0e0c12] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#ff1e8a] hover:bg-[#ff3396] text-black font-black text-xs py-3.5 rounded-xl shadow-[0_0_20px_rgba(255,30,138,0.45)] cursor-pointer uppercase"
                >
                  SIMPAN KE HISTORI BRANKAS
                </button>
              </form>
            </div>

            {/* 2. ACC ANGGOTA BARU */}
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <UserCheck className="w-5 h-5 text-[#ff1e8a]" />
                <h2 className="text-base font-black">
                  ACC Pendaftaran Anggota Baru ({pendingMembers.length})
                </h2>
              </div>

              {pendingMembers.length === 0 ? (
                <p className="text-xs text-zinc-500">Tidak ada pendaftar baru yang menunggu ACC.</p>
              ) : (
                <div className="space-y-3">
                  {pendingMembers.map((pm) => (
                    <div
                      key={pm.id}
                      className="bg-[#18161d] border border-white/10 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-white">{pm.nama_ic}</p>
                          <p className="text-xs text-zinc-400">Username: @{pm.username}</p>
                          <p className="text-xs text-[#ff4da6] flex items-center gap-1 mt-1">
                            <Phone className="w-3 h-3" /> WA: {pm.no_wa}
                          </p>
                          {pm.keterangan_bukti && (
                            <p className="text-xs text-zinc-300 mt-1.5 bg-black/40 p-2 rounded-lg border border-white/5">
                              Catatan: {pm.keterangan_bukti}
                            </p>
                          )}
                        </div>
                        {pm.bukti_admin_url && (
                          <a
                            href={pm.bukti_admin_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-[#ff1e8a] underline hover:text-[#ff4da6] shrink-0"
                          >
                            Lihat Screenshot Bukti
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                        <button
                          onClick={() => handleApproveMember(pm.id)}
                          className="bg-[#ff1e8a] hover:bg-[#ff3396] text-black font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> ACC Gabung
                        </button>
                        <button
                          onClick={() => handleRejectMember(pm.id)}
                          className="bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. ACC SETORAN KAS ANGGOTA */}
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <h2 className="text-base font-black mb-1">
                ACC Setoran Kas Anggota ({pendingPayments.length})
              </h2>
              <p className="text-xs text-zinc-400 mb-4">
                ACC di sini otomatis memperbarui status deposit/tunggakan anggota (tidak masuk ke catatan brankas).
              </p>
              {pendingPayments.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada pengajuan setoran kas baru.</p>
              ) : (
                <div className="space-y-3">
                  {pendingPayments.map((req) => (
                    <div
                      key={req.id}
                      className="bg-[#18161d] border border-white/10 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-sm">{req.nama_ic || req.username}</p>
                          <p className="text-xs text-[#ff1e8a] font-bold">
                            {req.amount.toLocaleString('id-ID')} UIC ({req.days_covered} Hari)
                          </p>
                        </div>
                        {req.proof_url && (
                          <a
                            href={req.proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs underline text-zinc-300 hover:text-[#ff1e8a]"
                          >
                            Lihat Bukti
                          </a>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApprovePayment(req)}
                          className="bg-[#ff1e8a] text-black font-bold text-xs px-4 py-2 rounded-xl cursor-pointer"
                        >
                          ACC Setoran
                        </button>
                        <button
                          onClick={() => handleRejectPayment(req.id)}
                          className="bg-red-500/20 text-red-300 font-bold text-xs px-4 py-2 rounded-xl cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. ACC PERUBAHAN PROFIL ANGGOTA */}
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <h2 className="text-base font-black mb-4">
                ACC Perubahan Data Anggota ({pendingProfileUpdates.length})
              </h2>
              {pendingProfileUpdates.length === 0 ? (
                <p className="text-xs text-zinc-500">Tidak ada pengajuan perubahan profil.</p>
              ) : (
                <div className="space-y-3">
                  {pendingProfileUpdates.map((pu) => (
                    <div
                      key={pu.id}
                      className="bg-[#18161d] border border-white/10 rounded-2xl p-4 space-y-2.5"
                    >
                      <p className="text-xs text-zinc-400">
                        Pengajuan dari <span className="text-white font-bold">@{pu.old_username}</span>
                      </p>
                      <div className="text-xs space-y-1 bg-black/40 p-3 rounded-xl">
                        <p>Nama IC Baru: <span className="text-[#ff4da6] font-bold">{pu.new_nama_ic}</span></p>
                        <p>Username Baru: <span className="text-[#ff4da6] font-bold">@{pu.new_username}</span></p>
                        <p>No WA Baru: <span className="text-[#ff4da6] font-bold">{pu.new_no_wa}</span></p>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => handleApproveProfileUpdate(pu)}
                          className="bg-[#ff1e8a] text-black font-bold text-xs px-4 py-2 rounded-xl cursor-pointer"
                        >
                          ACC Perubahan
                        </button>
                        <button
                          onClick={() => handleRejectProfileUpdate(pu.id)}
                          className="bg-red-500/20 text-red-300 font-bold text-xs px-4 py-2 rounded-xl cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5. KELOLA PENGUMUMAN */}
            <div className="bg-[#111015] border border-white/10 rounded-3xl p-6">
              <h2 className="text-base font-black mb-4">
                {editingAnnId ? 'Ubah Pengumuman' : 'Buat Pengumuman Baru'}
              </h2>
              <form onSubmit={handleSaveAnnouncement} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Judul Pengumuman"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full bg-[#18161d] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                />
                <textarea
                  rows="3"
                  required
                  placeholder="Isi pengumuman untuk anggota NAKAMA..."
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  className="w-full bg-[#18161d] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 bg-white text-black font-black text-xs py-3 rounded-xl cursor-pointer"
                  >
                    {editingAnnId ? 'SIMPAN PERUBAHAN' : 'TERBITKAN PENGUMUMAN'}
                  </button>
                  {editingAnnId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAnnId(null);
                        setAnnTitle('');
                        setAnnContent('');
                      }}
                      className="bg-white/10 text-white font-bold text-xs px-4 py-3 rounded-xl cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Navigasi Bawah */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#0d0c11]/95 backdrop-blur-md border-t border-white/10 px-1 py-2 z-30">
        <div className="max-w-3xl mx-auto flex justify-around">
          {[
            { id: 'beranda', label: 'Beranda', icon: Home },
            { id: 'setor', label: 'Setor', icon: Send },
            { id: 'anggota', label: isAdmin ? 'Anggota' : 'Profil', icon: Users },
            { id: 'histori', label: 'Histori', icon: History },
            { id: 'brankas', label: 'Brankas', icon: Landmark },
            { id: 'pengaturan', label: 'Atur', icon: Settings },
            ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: ShieldCheck }] : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveMenu(item.id)}
                className={`flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl transition cursor-pointer relative ${
                  active ? 'text-[#ff1e8a]' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.id === 'admin' && overdueMembers5Days.length > 0 && (
                  <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-red-500" />
                )}
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}