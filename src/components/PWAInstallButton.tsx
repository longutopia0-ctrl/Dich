import React, { useState } from 'react';
import { Download, ExternalLink, FolderArchive, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenAndroidGuide?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onOpenAndroidGuide }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);

  const standaloneUrl = typeof window !== 'undefined' ? window.location.origin : '/';
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2563EB] active:scale-[0.98] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        Cài vào máy
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowInstallModal(true)}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#2563EB] active:scale-[0.98] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        Tải / Cài App
      </button>

      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171A21] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#3B82F6]" />
                <h3 className="text-base font-semibold text-white">Cài &amp; Tải về máy Honor X50</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="text-xs leading-relaxed text-slate-300">
                1. Chạm nút <strong>Chia sẻ</strong> trên thanh công cụ Safari.<br />
                2. Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>.
              </p>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                <div className="rounded-xl border border-white/10 bg-[#1E222D] p-3.5 space-y-2.5">
                  <p className="font-semibold text-sky-300">1. Cài App trực tiếp lên điện thoại (PWA)</p>
                  <p>
                    {inIframe
                      ? 'Bạn đang xem trong khung nhúng nên trình duyệt ẩn nút cài đặt tự động. Bấm mở trực tiếp bên dưới bằng Chrome trên Honor X50 rồi chọn Menu ⋮ > Thêm vào Màn hình chính.'
                      : 'Trong Chrome trên Honor X50, bấm Menu ⋮ góc trên phải > Cài đặt ứng dụng / Thêm vào Màn hình chính.'}
                  </p>
                  <a
                    href={standaloneUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Mở link cài App (1 Click)
                  </a>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-[#1E222D] p-3.5 space-y-2.5">
                  <p className="font-semibold text-emerald-300">2. Tải gói mã nguồn APK Android 15 (.ZIP)</p>
                  <p>
                    Tải trọn bộ dự án Android Studio / GitHub Actions về máy để xuất file `.apk` có bong bóng nổi đè lên game.
                  </p>
                  <a
                    href="/api/download/android-project.zip"
                    download="VietGameLens-Android15-HonorX50.zip"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <FolderArchive className="h-4 w-4" />
                    Tải Dự án APK (.ZIP · 1 Click)
                  </a>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {onOpenAndroidGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setShowInstallModal(false);
                    onOpenAndroidGuide();
                  }}
                  className="min-h-[40px] rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/5"
                >
                  Xem hướng dẫn chi tiết
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="min-h-[40px] rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
