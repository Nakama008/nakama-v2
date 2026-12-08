import { useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';

export default function InstallButton({ compact = false }) {
  const [showIosGuide, setShowIosGuide] = useState(false);

  const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

  // Sembunyikan tombol jika sudah dibuka dari aplikasi terpasang
  if (isStandalone) return null;

  if (compact) {
    return isIos ? (
      <>
        <button
          type="button"
          onClick={() => setShowIosGuide(true)}
          className="flex items-center gap-1.5 text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 px-3 py-2 rounded-xl border border-emerald-500/40 transition cursor-pointer font-bold"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Pasang</span>
        </button>
        {showIosGuide && <IosModal onClose={() => setShowIosGuide(false)} />}
      </>
    ) : (
      <a
        href="/NAKAMA-KAS.apk"
        download="NAKAMA-KAS.apk"
        className="flex items-center gap-1.5 text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 px-3 py-2 rounded-xl border border-emerald-500/40 transition cursor-pointer font-bold"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Unduh APK</span>
      </a>
    );
  }

  return (
    <div className="space-y-2">
      {/* Tombol Download Langsung File .APK Android */}
      <a
        href="/NAKAMA-KAS.apk"
        download="NAKAMA-KAS.apk"
        className="w-full flex items-center justify-center gap-2.5 bg-[#18161d] hover:bg-[#221f29] text-zinc-100 font-bold text-xs py-3.5 px-4 rounded-xl border border-white/10 hover:border-emerald-400/50 transition cursor-pointer"
      >
        <Download className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Unduh Aplikasi Android (.APK)</span>
      </a>

      {/* Tombol Panduan Khusus Pengguna iPhone (iOS) */}
      <button
        type="button"
        onClick={() => setShowIosGuide(true)}
        className="w-full flex items-center justify-center gap-2 text-[11px] text-zinc-400 hover:text-[#ff4da6] py-1.5 transition cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>Pengguna iPhone (iOS)? Cara Pasang di Layar Utama</span>
      </button>

      {showIosGuide && <IosModal onClose={() => setShowIosGuide(false)} />}
    </div>
  );
}

function IosModal({ onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111015] border border-[#ff1e8a]/40 rounded-3xl max-w-sm w-full p-6 space-y-4 text-left">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-sm text-white">Pasang di iPhone / iPad</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-zinc-300">
          <div className="flex items-start gap-2.5 bg-[#18161d] p-3 rounded-xl border border-white/5">
            <Share className="w-4 h-4 text-[#ff1e8a] shrink-0 mt-0.5" />
            <p>
              1. Buka link web ini di browser <strong>Safari</strong>, lalu ketuk ikon{' '}
              <strong>Share</strong> di bagian bawah layar.
            </p>
          </div>
          <div className="flex items-start gap-2.5 bg-[#18161d] p-3 rounded-xl border border-white/5">
            <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p>
              2. Gulir ke bawah dan pilih{' '}
              <strong>Add to Home Screen (Tambah ke Layar Utama)</strong>, lalu ketuk{' '}
              <strong>Add</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}